#!/usr/bin/env node
/**
 * Браузерная проверка прототипа: production-сборка + реальный API + локальное хранилище заявок.
 * Запуск: npm run test:e2e
 * Требуется Chrome/Chromium; путь можно задать переменной CHROME_PATH.
 * Все контактные данные синтетические. После прогона временные данные удаляются.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.E2E_PORT || 8798);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = await fs.mkdtemp(path.join(os.tmpdir(), 'preora-e2e-'));
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const RESULTS = [];
let server;
let browser;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForServer() {
  let lastError;
  for (let i = 0; i < 80; i += 1) {
    try {
      const response = await fetch(`${BASE}/api/health`);
      if (response.ok) return;
    } catch (error) {
      lastError = error;
    }
    await sleep(150);
  }
  throw new Error(`Сервер не запустился: ${lastError || 'timeout'}`);
}

async function readLeads() {
  try {
    const raw = await fs.readFile(path.join(DATA_DIR, 'leads.jsonl'), 'utf8');
    return raw.split('\n').filter(Boolean).map((line) => JSON.parse(line));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

async function newPage(width, height) {
  const context = await browser.newContext({ viewport: { width, height }, locale: 'ru-RU' });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return { context, page, errors };
}

async function expectNoHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    h1: document.querySelectorAll('h1').length,
  }));
  assert.ok(metrics.scrollWidth <= metrics.innerWidth + 1, `${label}: горизонтальный скролл ${metrics.scrollWidth} > ${metrics.innerWidth}`);
  assert.equal(metrics.h1, 1, `${label}: должен быть ровно один h1`);
}

async function prepareLeadForm(page, { root, prefix = '#chat', name = 'Егор E2E', phone = '+7 999 000-00-10' } = {}) {
  const scope = root || page;
  await scope.locator(`${prefix}-name`).fill(name);
  await scope.locator(`${prefix}-phone`).fill(phone);
  await scope.locator(`${prefix}-consent`).check();
  if (prefix === '#chat') await scope.locator('#chat-company').fill('E2E-стенд');
}

async function run(name, fn) {
  const started = Date.now();
  let pageForShot = null;
  try {
    await fn((p) => { pageForShot = p; });
    RESULTS.push({ name, status: 'PASS', ms: Date.now() - started });
    console.log(`PASS  ${name} (${Date.now() - started} ms)`);
  } catch (error) {
    RESULTS.push({ name, status: 'FAIL', ms: Date.now() - started, error: error.message });
    console.error(`FAIL  ${name}: ${error.message}`);
    if (pageForShot) {
      const shotDir = path.join(ROOT, 'test-results');
      await fs.mkdir(shotDir, { recursive: true });
      await pageForShot.screenshot({ path: path.join(shotDir, `${name.replace(/[^a-z0-9-]/gi, '-')}.png`), fullPage: false }).catch(() => {});
    }
  }
}

try {
  server = spawn(process.execPath, ['server/index.mjs'], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(PORT),
      HOST: '127.0.0.1',
      DATA_DIR,
      LEAD_WEBHOOK_URL: '',
      OPENAI_API_KEY: '',
      LLM_API_KEY: '',
      LLM_PROVIDER: '',
      LLM_BASE_URL: '',
      LLM_MODEL: '',
      LLM_LOCAL: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverErrors = '';
  server.stderr.on('data', (chunk) => { serverErrors += String(chunk); });
  await waitForServer();
  browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage'] });

  await run('seo-prerender-and-production-security', async (savePage) => {
    const homeResponse = await fetch(`${BASE}/`);
    assert.equal(homeResponse.status, 200);
    const csp = homeResponse.headers.get('content-security-policy') || '';
    assert.match(csp, /default-src 'self'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.equal(homeResponse.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(homeResponse.headers.get('x-frame-options'), 'DENY');
    const homeHtml = await homeResponse.text();
    assert.match(homeHtml, /<title>ПРЕОРА —/);
    assert.match(homeHtml, /<h1 id="hero-title"/);
    assert.match(homeHtml, /<link rel="canonical" href="https:\/\/www\.preora\.com\/">/);
    assert.match(homeHtml, /"@type":"Organization"/);
    assert.doesNotMatch(homeHtml, /<div id="root"><\/div>/);

    const productHtml = await (await fetch(`${BASE}/catalog/preora-upsp-mod-50`)).text();
    assert.match(productHtml, /<title>PREORA UPSP MOD 50 — до 800 кВт \| ПРЕОРА<\/title>/);
    assert.match(productHtml, /<h1 id="product-title">PREORA UPSP MOD 50<\/h1>/);
    assert.match(productHtml, /<link rel="canonical" href="https:\/\/www\.preora\.com\/catalog\/preora-upsp-mod-50">/);
    assert.match(productHtml, /"@type":"Product"/);

    const articleHtml = await (await fetch(`${BASE}/news/energiya-kotoroy-mozhno-doveryat`)).text();
    assert.match(articleHtml, /<title>Энергия, которой можно доверять/);
    assert.match(articleHtml, /"@type":"NewsArticle"/);
    assert.match(articleHtml, /<h1>Энергия, которой можно доверять/);

    const privacyHtml = await (await fetch(`${BASE}/privacy-policy`)).text();
    assert.match(privacyHtml, /<title>Политика обработки персональных данных — ПРЕОРА<\/title>/);
    assert.match(privacyHtml, /<h1>Политика обработки персональных данных<\/h1>/);
    assert.match(privacyHtml, /10\. Контактная информация/);
    assert.match(privacyHtml, /"@type":"WebPage"/);
    assert.match(privacyHtml, /<link rel="canonical" href="https:\/\/www\.preora\.com\/privacy-policy">/);
    const privacySlash = await fetch(`${BASE}/privacy-policy/`);
    assert.equal(privacySlash.status, 200);
    const privacySlashHtml = await privacySlash.text();
    assert.match(privacySlashHtml, /<h1>Политика обработки персональных данных<\/h1>/);
    const confidentialityHtml = await (await fetch(`${BASE}/confidentiality`)).text();
    assert.match(confidentialityHtml, /<h1>Политика конфиденциальности<\/h1>/);
    assert.match(confidentialityHtml, /8\. Контакты/);

    const robots = await (await fetch(`${BASE}/robots.txt`)).text();
    assert.match(robots, /Disallow: \/api\//);
    assert.match(robots, /Sitemap: https:\/\/www\.preora\.com\/sitemap\.xml/);
    const sitemap = await (await fetch(`${BASE}/sitemap.xml`)).text();
    assert.equal((sitemap.match(/<loc>/g) || []).length, 30);
    assert.match(sitemap, /https:\/\/www\.preora\.com\/catalog\/preora-upsp-mod-fm<\/loc>/);
    assert.match(sitemap, /https:\/\/www\.preora\.com\/privacy-policy<\/loc>/);

    const missing = await fetch(`${BASE}/definitely-missing-page`);
    assert.equal(missing.status, 404);

    const { context, page, errors } = await newPage(1440, 900);
    savePage(page);
    try {
      await page.goto(`${BASE}/catalog/preora-upsp-mod-50`, { waitUntil: 'networkidle' });
      await expectNoHorizontalOverflow(page, 'prerendered-product');
      assert.match(await page.locator('h1').innerText(), /PREORA UPSP MOD 50/);
      const json = await page.locator('#seo-jsonld').textContent();
      assert.match(json || '', /"@type":"Product"/);
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://www.preora.com/catalog/preora-upsp-mod-50');
      assert.deepEqual(errors, [], `console errors on prerendered page: ${errors.join(' | ')}`);
    } finally {
      await context.close();
    }
  });

  await run('home-desktop-and-chat-open', async (savePage) => {
    const { context, page, errors } = await newPage(1440, 900);
    savePage(page);
    try {
      const response = await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
      assert.equal(response.status(), 200);
      assert.match(await page.title(), /ПРЕОРА/);
      await expectNoHorizontalOverflow(page, 'home-desktop');
      assert.equal(await page.locator('.line-card').count(), 3);
      await page.getByRole('button', { name: 'Подобрать ИБП', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: /Помощник по подбору ИБП/ });
      await dialog.waitFor({ state: 'visible' });
      await dialog.getByText(/Какая ожидаемая мощность нагрузки/).waitFor();
      assert.deepEqual(await dialog.locator('.quick-chip').allTextContents(), ['10 кВт', '100 кВт', '500 кВт', 'Позвать инженера']);
      await dialog.getByRole('button', { name: 'Закрыть помощника' }).click();
      await dialog.waitFor({ state: 'hidden' });
      assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`);
    } finally {
      await context.close();
    }
  });

  await run('assistant-qualifies-and-persists-lead', async (savePage) => {
    const { context, page, errors } = await newPage(1440, 900);
    savePage(page);
    try {
      await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
      await page.locator('.assistant-launcher').click();
      const dialog = page.getByRole('dialog', { name: /Помощник по подбору ИБП/ });
      await dialog.waitFor({ state: 'visible' });
      const chip = async (label) => {
        const button = dialog.locator('.quick-chip', { hasText: label }).first();
        await button.waitFor({ state: 'visible' });
        await button.click();
      };
      await chip('Подобрать ИБП');
      await chip('100 кВт');
      await chip('На полу');
      await chip('Масштабирование');
      await dialog.locator('.quick-chip', { hasText: 'Москва' }).first().waitFor({ state: 'visible' });
      assert.deepEqual(await dialog.locator('.quick-chip').allTextContents(), ['Москва', 'Санкт-Петербург', 'Новосибирск', 'Краснодар', 'Владивосток', 'Другой город']);
      await chip('Москва');
      const recommendation = dialog.locator('.rec-card');
      await recommendation.waitFor({ state: 'visible' });
      assert.match(await recommendation.innerText(), /PREORA UPSP/);
      await chip('Подготовить заявку');
      const form = dialog.locator('.chat-lead-form');
      await form.waitFor({ state: 'visible' });
      await form.getByRole('button', { name: /Сохранить заявку/ }).click();
      assert.equal(await form.locator('.field-error').count(), 3, 'пустая форма должна показать три ошибки');
      assert.equal((await readLeads()).filter((r) => r.type === 'lead').length, 0);
      await prepareLeadForm(page, { prefix: '#chat' });
      await form.getByRole('button', { name: /Сохранить заявку/ }).click();
      const success = dialog.locator('.chat-row--success');
      await success.waitFor({ state: 'visible' });
      const successText = await success.innerText();
      assert.match(successText, /Номер обращения: PR-\d{8}-[A-F0-9]{6}/);
      assert.match(successText, /9:00 до 18:00/);
      assert.match(successText, /нерабочее время|в рабочее время/i);
      const saved = (await readLeads()).filter((r) => r.type === 'lead');
      assert.equal(saved.length, 1);
      assert.equal(saved[0].source, 'assistant');
      assert.equal(saved[0].name, 'Егор E2E');
      assert.equal(saved[0].phoneDigits, '79990000010');
      assert.equal(saved[0].city, 'Москва');
      assert.equal(saved[0].productSlug, 'preora-upsp-mod-fm');
      assert.equal(saved[0].draft.loadKw, 100);
      assert.equal(saved[0].draft.priority, 'Масштабирование');
      assert.equal(typeof saved[0].afterHours, 'boolean');
      assert.match(saved[0].dialogSummary, /Нагрузка: 100/);
      assert.equal(saved[0].consent.granted, true);
      assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`);
    } finally {
      await context.close();
    }
  });

  await run('assistant-answers-product-model-query', async (savePage) => {
    const { context, page, errors } = await newPage(1440, 900);
    savePage(page);
    try {
      await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
      await page.locator('.assistant-launcher').click();
      const dialog = page.getByRole('dialog', { name: /Помощник по подбору ИБП/ });
      await dialog.waitFor({ state: 'visible' });
      await dialog.locator('#assistant-input').fill('Расскажите про MOD 50');
      await dialog.locator('.assistant-send').click();
      const card = dialog.locator('.rec-card');
      await card.waitFor({ state: 'visible' });
      assert.match(await card.innerText(), /PREORA UPSP MOD 50/);
      assert.match(await card.innerText(), /до 800 кВт/);
      assert.equal(await card.locator('a.rec-card__primary').getAttribute('href'), '/catalog/preora-upsp-mod-50');
      const chip = dialog.locator('.quick-chip', { hasText: '100 кВт' }).first();
      await chip.waitFor({ state: 'visible' });
      await chip.click();
      await dialog.locator('.quick-chip', { hasText: 'Москва' }).first().waitFor({ state: 'visible' });
      assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`);
    } finally {
      await context.close();
    }
  });

  await run('catalog-filters-desktop', async (savePage) => {
    const { context, page, errors } = await newPage(1440, 900);
    savePage(page);
    try {
      await page.goto(`${BASE}/catalog`, { waitUntil: 'networkidle' });
      await expectNoHorizontalOverflow(page, 'catalog-desktop');
      assert.equal(await page.getByRole('link', { name: /Подробнее/ }).count(), 18);
      await page.getByLabel('Модель или серия').fill('MOD 50');
      await page.getByText('Найдено моделей: 1').waitFor();
      assert.equal(await page.getByRole('link', { name: /Подробнее/ }).count(), 1);
      await page.getByRole('button', { name: 'Сбросить фильтры' }).click();
      await page.getByRole('button', { name: /^Моноблочные ИБП/ }).click();
      await page.getByText('Найдено моделей: 6').waitFor();
      assert.equal(new URL(page.url()).searchParams.get('category'), 'monoblock');
      await page.getByRole('radio', { name: 'Стоечное' }).check();
      await page.getByText('Найдено моделей: 3').waitFor();
      const firstCard = page.locator('.product-card').first();
      await firstCard.getByRole('button', { name: 'Подобрать' }).click();
      const dialog = page.getByRole('dialog', { name: /Помощник по подбору ИБП/ });
      await dialog.waitFor({ state: 'visible' });
      await dialog.getByText(/PREORA UPSP RM11/).first().waitFor();
      await dialog.getByRole('button', { name: 'Закрыть помощника' }).click();
      assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`);
    } finally {
      await context.close();
    }
  });

  await run('lead-modal-from-product', async (savePage) => {
    const { context, page, errors } = await newPage(1440, 900);
    savePage(page);
    try {
      await page.goto(`${BASE}/catalog/preora-upsp-mod-50`, { waitUntil: 'networkidle' });
      await expectNoHorizontalOverflow(page, 'product-desktop');
      assert.match(await page.locator('h1').innerText(), /PREORA UPSP MOD 50/);
      await page.getByRole('button', { name: /Получить предложение/ }).first().click();
      const dialog = page.getByRole('dialog', { name: /Получить предложение: PREORA UPSP MOD 50/ });
      await dialog.waitFor({ state: 'visible' });
      assert.match(await dialog.innerText(), /Интерес к модели: PREORA UPSP MOD 50/);
      await prepareLeadForm(page, { root: dialog, prefix: '#lead', name: 'Мария E2E', phone: '+7 999 000-00-11' });
      await dialog.getByLabel('Компания').fill('E2E-Компания');
      await dialog.getByRole('button', { name: /Отправить заявку/ }).click();
      const successDialog = page.getByRole('dialog', { name: 'Заявка сохранена' });
      await successDialog.getByRole('heading', { name: 'Заявка сохранена' }).waitFor();
      assert.match(await successDialog.innerText(), /Номер обращения: PR-/);
      const saved = (await readLeads()).filter((r) => r.type === 'lead');
      const last = saved[saved.length - 1];
      assert.equal(last.name, 'Мария E2E');
      assert.equal(last.source, 'product');
      assert.equal(last.productSlug, 'preora-upsp-mod-50');
      assert.equal(last.company, 'E2E-Компания');
      assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`);
    } finally {
      await context.close();
    }
  });

  await run('mobile-navigation-and-responsive-pages', async (savePage) => {
    const { context, page, errors } = await newPage(390, 844);
    savePage(page);
    try {
      await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
      await expectNoHorizontalOverflow(page, 'home-mobile');
      await page.getByRole('button', { name: 'Открыть меню' }).click();
      const mobileMenu = page.locator('#mobile-menu');
      await mobileMenu.waitFor({ state: 'visible' });
      assert.equal(await page.getByRole('button', { name: 'Закрыть меню' }).getAttribute('aria-expanded'), 'true');
      await mobileMenu.getByRole('link', { name: 'Контакты', exact: true }).click();
      await page.waitForURL('**/contacts');
      await page.locator('.office-card').first().waitFor({ state: 'visible' });
      await expectNoHorizontalOverflow(page, 'contacts-mobile');
      assert.equal(await page.locator('.office-card').count(), 6);
      await page.goto(`${BASE}/catalog`, { waitUntil: 'networkidle' });
      await expectNoHorizontalOverflow(page, 'catalog-mobile');
      const toggle = page.getByRole('button', { name: /Фильтры/ });
      await toggle.scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollBy(0, -140));
      await toggle.click();
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      const panel = page.locator('#catalog-filters');
      await panel.waitFor({ state: 'visible' });
      await page.getByLabel('Модель или серия').fill('TM33');
      await page.getByText('Найдено моделей: 1').waitFor();
      for (const route of ['/about', '/service', '/news', '/news/energiya-kotoroy-mozhno-doveryat', '/catalog/preora-upsp-mod-100', '/privacy-policy', '/confidentiality', '/missing-page']) {
        const errorsBefore = errors.length;
        await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
        await expectNoHorizontalOverflow(page, `${route}-mobile`);
        // Для несуществующего адреса сервер обязан вернуть 404; браузер пишет это в консоль.
        if (route === '/missing-page') {
          assert.ok(errors.slice(errorsBefore).every((line) => /404/.test(line)), '404-страница не должна давать других ошибок консоли');
          errors.splice(errorsBefore);
        }
      }
      await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
      await page.locator('.assistant-launcher').click();
      const dialog = page.getByRole('dialog', { name: /Помощник по подбору ИБП/ });
      await dialog.waitFor({ state: 'visible' });
      const box = await dialog.boundingBox();
      assert.ok(box && box.width <= 390.5, 'чат на мобильном должен занимать ширину экрана без горизонтального выхода');
      await dialog.getByRole('button', { name: 'Закрыть помощника' }).click();
      assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`);
    } finally {
      await context.close();
    }
  });

  await run('keyboard-escape-and-focus', async (savePage) => {
    const { context, page } = await newPage(1440, 900);
    savePage(page);
    try {
      await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
      await page.locator('.assistant-launcher').click();
      const dialog = page.getByRole('dialog', { name: /Помощник по подбору ИБП/ });
      await dialog.waitFor({ state: 'visible' });
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: 'Оставить заявку' }).click();
      const lead = page.getByRole('dialog', { name: /Обсудить задачу/ });
      await lead.waitFor({ state: 'visible' });
      await page.keyboard.press('Escape');
      await lead.waitFor({ state: 'hidden' });
    } finally {
      await context.close();
    }
  });

  const health = await (await fetch(`${BASE}/api/health`)).json();
  assert.equal(health.status, 'ok');
  assert.equal(health.assistant.fallback, 'scenario');
  assert.equal(health.leads.localStore, true);
  if (serverErrors) console.error('Серверный stderr:', serverErrors.slice(0, 2000));
  const failed = RESULTS.filter((r) => r.status === 'FAIL');
  console.log(`\nИтого: ${RESULTS.length - failed.length} PASS, ${failed.length} FAIL`);
  if (failed.length) process.exitCode = 1;
} catch (error) {
  console.error('E2E инфраструктурная ошибка:', error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server) {
    server.kill('SIGTERM');
    await sleep(250);
    if (!server.killed) server.kill('SIGKILL');
  }
  await fs.rm(DATA_DIR, { recursive: true, force: true });
}
