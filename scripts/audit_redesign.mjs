#!/usr/bin/env node
/**
 * Снимает доказательства по прототипу: скриншоты, DOM/доступность/вес страниц,
 * адаптивную сетку и ключевые сценарии помощника.
 * Запуск: node scripts/audit_redesign.mjs [baseUrl]
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.argv[2] || process.env.AUDIT_BASE || 'http://127.0.0.1:8787';
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const OUT = path.join(ROOT, 'docs', 'audit', 'redesign-audit.json');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const ROUTES = {
  home: '/',
  catalog: '/catalog',
  product: '/catalog/preora-upsp-mod-100',
  about: '/about',
  contacts: '/contacts',
  service: '/service',
  news: '/news',
  article: '/news/energiya-kotoroy-mozhno-doveryat',
  privacy: '/privacy-policy',
  confidentiality: '/confidentiality',
};
const SHOT_ROUTES = new Set(['home', 'catalog', 'product', 'contacts', 'service', 'privacy']);
const FULL_ROUTES = new Set(['home', 'catalog']);

function contrast(hexA, hexB) {
  const lum = (hex) => {
    const [r, g, b] = hex.match(/[0-9a-f]{2}/gi).map((v) => {
      const c = parseInt(v, 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const a = lum(hexA);
  const b = lum(hexB);
  return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100;
}

const report = {
  capturedAt: new Date().toISOString(),
  baseUrl: BASE,
  contrast: {
    'body text #0e1219 on #ffffff': contrast('#0e1219', '#ffffff'),
    'secondary text #526076 on #ffffff': contrast('#526076', '#ffffff'),
    'secondary text #526076 on #f5f6f8': contrast('#526076', '#f5f6f8'),
    'CTA text #241207 on #ff6a00': contrast('#241207', '#ff6a00'),
    'light text #c3beff on #0e1219': contrast('#c3beff', '#0e1219'),
    'hero lead #c9d1df on #090c12': contrast('#c9d1df', '#090c12'),
    'muted #627085 on #ffffff': contrast('#627085', '#ffffff'),
    'link #4b44c2 on #ffffff': contrast('#4b44c2', '#ffffff'),
  },
  pages: {},
  viewportSweep: [],
  interactions: {},
};

async function scrollThrough(page) {
  await page.evaluate(async () => {
    const step = Math.max(420, Math.floor(window.innerHeight * 0.8));
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(350);
}

async function collectMetrics(page) {
  return page.evaluate(() => {
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const clean = (v) => (v || '').replace(/\s+/g, ' ').trim();
    const interactive = [...document.querySelectorAll('a, button, input, select, textarea, summary')].filter(visible);
    const smallTargets = interactive.filter((el) => {
      if (el.matches('input[type="hidden"], input[type="checkbox"], input[type="radio"], input[type="file"]')) return false;
      const r = el.getBoundingClientRect();
      return r.width < 44 || r.height < 38;
    });
    const controls = [...document.querySelectorAll('input:not([type="hidden"]), textarea, select')].filter((el) => !el.closest('.hp-field'));
    const unlabelled = controls.filter((el) => {
      if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return false;
      if (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) return false;
      return !el.closest('label');
    });
    const unnamedButtons = [...document.querySelectorAll('button, a')].filter(visible).filter((el) => {
      const name = clean(el.getAttribute('aria-label') || el.innerText || el.getAttribute('title'));
      return !name;
    });
    const resources = performance.getEntriesByType('resource');
    const byType = {};
    let bytes = 0;
    for (const entry of resources) {
      const pathname = new URL(entry.name).pathname;
      const ext = (pathname.split('.').pop() || 'other').toLowerCase().slice(0, 8);
      byType[ext] = (byType[ext] || 0) + (entry.encodedBodySize || 0);
      bytes += entry.encodedBodySize || 0;
    }
    const nav = performance.getEntriesByType('navigation')[0];
    const h1s = [...document.querySelectorAll('h1')].map((el) => clean(el.innerText));
    return {
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.content || '',
      lang: document.documentElement.lang,
      viewport: { width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight },
      overflowX: document.documentElement.scrollWidth > innerWidth + 1,
      h1s,
      h2Count: document.querySelectorAll('h2').length,
      headings: [...document.querySelectorAll('h1,h2,h3')].map((el) => ({ level: el.tagName, text: clean(el.innerText).slice(0, 110) })),
      landmarks: { header: document.querySelectorAll('header').length, nav: document.querySelectorAll('nav').length, main: document.querySelectorAll('main').length, footer: document.querySelectorAll('footer').length },
      images: { total: document.querySelectorAll('img').length, missingAlt: [...document.querySelectorAll('img')].filter((img) => !img.hasAttribute('alt')).length, emptyAlt: [...document.querySelectorAll('img')].filter((img) => img.getAttribute('alt') === '').length },
      controls: controls.length,
      unlabelledControls: unlabelled.map((el) => el.id || el.getAttribute('name')),
      interactiveCount: interactive.length,
      smallTargetCount: smallTargets.length,
      smallTargetExamples: smallTargets.slice(0, 8).map((el) => clean(el.innerText || el.getAttribute('aria-label')).slice(0, 45)),
      unnamedButtons: unnamedButtons.length,
      resourceCount: resources.length,
      encodedBytes: bytes + (nav?.encodedBodySize || 0),
      byType,
      fonts: [...new Set([...document.fonts].map((f) => f.family))],
      textLength: clean(document.body.innerText).length,
    };
  });
}

const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
await fs.mkdir(SHOTS, { recursive: true });
await fs.mkdir(path.dirname(OUT), { recursive: true });

try {
  for (const [vpName, viewport] of Object.entries({ desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } })) {
    const context = await browser.newContext({ viewport, locale: 'ru-RU' });
    for (const [key, route] of Object.entries(ROUTES)) {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(String(error)));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      const response = await page.goto(BASE + route, { waitUntil: 'networkidle' });
      await scrollThrough(page);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(200);
      const metrics = await collectMetrics(page);
      const entry = { route, status: response?.status(), ...metrics, consoleErrors: errors };
      report.pages[`${key}-${vpName}`] = entry;
      if (SHOT_ROUTES.has(key) || (vpName === 'desktop' && ['about', 'news', 'article'].includes(key))) {
        await page.screenshot({ path: path.join(SHOTS, `${key}-${vpName}.png`), fullPage: false });
        if (FULL_ROUTES.has(key) && ['home', 'catalog'].includes(key)) {
          await page.screenshot({ path: path.join(SHOTS, `${key}-${vpName}-full.png`), fullPage: true });
        }
      }
      await page.close();
    }
    await context.close();
  }

  for (const width of [320, 360, 390, 768, 1024, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 860 }, locale: 'ru-RU' });
    for (const route of ['/', '/catalog', '/contacts', '/news/ups-mod-medicine']) {
      const page = await context.newPage();
      await page.goto(BASE + route, { waitUntil: 'networkidle' });
      await page.waitForTimeout(120);
      const data = await collectMetrics(page);
      report.viewportSweep.push({ width, route, overflowX: data.overflowX, scrollWidth: data.viewport.scrollWidth, smallTargetCount: data.smallTargetCount, h1: data.h1s.length });
      await page.close();
    }
    await context.close();
  }

  // Сценарий AI-помощника: свободный ввод мощности + быстрые ответы + сохранение заявки.
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.locator('.assistant-launcher').click();
    const dialog = page.locator('#assistant-dialog');
    await dialog.waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(SHOTS, 'assistant-open.png') });
    const aiMode = (await dialog.locator('.assistant-attach').count()) > 0;
    if (aiMode) {
      report.interactions.assistantMode = 'ai-engineer';
      await dialog.locator('.assistant-ai-actions .quick-chip', { hasText: 'Передать инженеру' }).click();
    } else {
      report.interactions.assistantMode = 'scenario';
      const chip = async (label) => {
        const button = dialog.locator('.quick-chip', { hasText: label }).first();
        await button.waitFor({ state: 'visible' });
        await button.click();
      };
      await chip('Подобрать ИБП');
      await dialog.locator('#assistant-input').fill('100 кВт');
      await dialog.locator('.assistant-send').click();
      await chip('На полу');
      await chip('Масштабирование');
      await dialog.locator('.quick-chip', { hasText: 'Москва' }).first().waitFor({ state: 'visible' });
      await chip('Москва');
      await dialog.locator('.rec-card').waitFor({ state: 'visible' });
      report.interactions.recommendationText = (await dialog.locator('.rec-card').innerText()).replace(/\n+/g, ' | ');
      await page.screenshot({ path: path.join(SHOTS, 'assistant-recommendation.png') });
      await chip('Подготовить заявку');
    }
    const form = dialog.locator('.chat-lead-form');
    await form.waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(SHOTS, 'assistant-lead-form.png') });
    await form.locator('#chat-name').fill('Демо-клиент');
    await form.locator('#chat-phone').fill('+7 999 000-00-20');
    await form.locator('#chat-company').fill('Демо-компания');
    await form.locator('#chat-consent').check();
    await form.getByRole('button', { name: /Сохранить заявку/ }).click();
    await dialog.locator('.chat-row--success').waitFor({ state: 'visible' });
    report.interactions.assistantSuccessText = (await dialog.locator('.chat-row--success').innerText()).replace(/\n+/g, ' | ');
    await page.screenshot({ path: path.join(SHOTS, 'assistant-success.png') });
    report.interactions.assistantConsoleErrors = errors;
    await context.close();
  }

  // Форма заявки из шапки.
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU' });
    const page = await context.newPage();
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Оставить заявку' }).click();
    await page.getByRole('dialog', { name: /Обсудить задачу/ }).waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(SHOTS, 'lead-modal.png') });
    await context.close();
  }

  // Мобильное меню.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
    const page = await context.newPage();
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Открыть меню' }).click();
    await page.locator('#mobile-menu').waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(SHOTS, 'mobile-menu.png') });
    await page.goto(`${BASE}/catalog`, { waitUntil: 'networkidle' });
    const toggle = page.getByRole('button', { name: /Фильтры/ });
    await toggle.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -180));
    await toggle.click();
    await page.locator('#catalog-filters').waitFor({ state: 'visible' });
    await page.screenshot({ path: path.join(SHOTS, 'catalog-mobile-filters.png') });
    await context.close();
  }

  await fs.writeFile(OUT, JSON.stringify(report, null, 2) + '\n');
  console.log(`Audit saved: ${OUT}`);
  console.log('Contrast:', report.contrast);
  console.log('Pages:');
  for (const [key, value] of Object.entries(report.pages)) {
    console.log(`  ${key}: ${value.status}, overflow=${value.overflowX}, h1=${value.h1s.length}, smallTargets=${value.smallTargetCount}, unlabelled=${value.unlabelledControls.length}, errors=${value.consoleErrors.length}, bytes=${value.encodedBytes}`);
  }
  console.log('Viewport overflow issues:', report.viewportSweep.filter((r) => r.overflowX));
  assert.equal(report.viewportSweep.filter((r) => r.overflowX).length, 0, 'Найдена горизонтальная прокрутка на одном из размеров');
  assert.ok(Object.values(report.pages).every((p) => p.consoleErrors.length === 0), 'Ошибки в консоли');
  assert.ok(Object.values(report.pages).every((p) => p.unlabelledControls.length === 0), 'Есть элементы формы без доступного имени');
} finally {
  await browser.close();
}
