#!/usr/bin/env node
/** Проверка доступности по axe-core (WCAG 2.0/2.1/2.2 A/AA + best-practice). */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.argv[2] || process.env.AUDIT_BASE || 'http://127.0.0.1:8787';
const OUT = path.join(ROOT, 'docs', 'audit', 'a11y-audit.json');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const axeSource = await fs.readFile(path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');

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
  notFound: '/missing-page',
};

const TAG_SET = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const report = { capturedAt: new Date().toISOString(), baseUrl: BASE, tagSet: TAG_SET, scans: [] };

async function runAxe(page, label) {
  await page.evaluate(axeSource);
  const results = await page.evaluate(async (tags) => {
    const outcome = await window.axe.run(document, { runOnly: { type: 'tag', values: tags } });
    return {
      violations: outcome.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        helpUrl: v.helpUrl,
        nodes: v.nodes.slice(0, 8).map((node) => ({
          target: node.target,
          html: node.html.slice(0, 240),
          failureSummary: node.failureSummary,
        })),
        nodeCount: v.nodes.length,
      })),
      passes: outcome.passes.length,
      incomplete: outcome.incomplete.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodeCount: v.nodes.length })),
    };
  }, TAG_SET);
  report.scans.push({ label, passes: results.passes, violations: results.violations, incomplete: results.incomplete });
  return results.violations;
}

const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  for (const [vpName, viewport] of Object.entries({ desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } })) {
    const context = await browser.newContext({ viewport, locale: 'ru-RU' });
    const routes = vpName === 'desktop' ? Object.keys(ROUTES) : ['home', 'catalog', 'product', 'contacts', 'service', 'privacy', 'confidentiality'];
    for (const key of routes) {
      const page = await context.newPage();
      await page.goto(BASE + ROUTES[key], { waitUntil: 'networkidle' });
      await page.waitForTimeout(150);
      const violations = await runAxe(page, `${key}-${vpName}`);
      const serious = violations.filter((v) => ['serious', 'critical'].includes(v.impact));
      console.log(`${serious.length ? 'FAIL' : 'PASS'}  ${key}-${vpName}: violations=${violations.length} (serious/critical=${serious.length}) ${violations.map((v) => `${v.id}×${v.nodeCount}`).join(', ')}`);
      await page.close();
    }
    await context.close();
  }

  // Интерактивные состояния.
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU' });
    const page = await context.newPage();
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.locator('.assistant-launcher').click();
    await page.locator('#assistant-dialog').waitFor({ state: 'visible' });
    await page.waitForTimeout(400);
    const v1 = await runAxe(page, 'assistant-open-desktop');
    console.log(`assistant-open-desktop: violations=${v1.length} ${v1.map((v) => `${v.id}×${v.nodeCount}`).join(', ')}`);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Оставить заявку' }).click();
    await page.getByRole('dialog', { name: /Обсудить задачу/ }).waitFor({ state: 'visible' });
    await page.waitForTimeout(400);
    const v2 = await runAxe(page, 'lead-modal-desktop');
    console.log(`lead-modal-desktop: violations=${v2.length} ${v2.map((v) => `${v.id}×${v.nodeCount}`).join(', ')}`);
    await context.close();
  }
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU' });
    const page = await context.newPage();
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.locator('.assistant-launcher').click();
    const dialog = page.locator('#assistant-dialog');
    await dialog.waitFor({ state: 'visible' });
    if ((await dialog.locator('.assistant-attach').count()) > 0) {
      await dialog.locator('.assistant-ai-actions .quick-chip', { hasText: 'Передать инженеру' }).click();
    } else {
      for (const label of ['Подобрать ИБП', '100 кВт', 'На полу', 'Масштабирование', 'Москва', 'Подготовить заявку']) {
        const button = dialog.locator('.quick-chip', { hasText: label }).first();
        await button.waitFor({ state: 'visible' });
        await button.click();
      }
    }
    await dialog.locator('.chat-lead-form').waitFor({ state: 'visible' });
    await page.waitForTimeout(300);
    const v = await runAxe(page, 'assistant-lead-form-desktop');
    console.log(`assistant-lead-form-desktop: violations=${v.length} ${v.map((x) => `${x.id}×${x.nodeCount}`).join(', ')}`);
    await context.close();
  }
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
    const page = await context.newPage();
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Открыть меню' }).click();
    await page.locator('#mobile-menu').waitFor({ state: 'visible' });
    await page.waitForTimeout(200);
    const v1 = await runAxe(page, 'mobile-menu-open');
    console.log(`mobile-menu-open: violations=${v1.length} ${v1.map((v) => `${v.id}×${v.nodeCount}`).join(', ')}`);
    await page.goto(`${BASE}/catalog`, { waitUntil: 'networkidle' });
    const toggle = page.getByRole('button', { name: /Фильтры/ });
    await toggle.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -140));
    await toggle.click();
    await page.locator('#catalog-filters').waitFor({ state: 'visible' });
    const v2 = await runAxe(page, 'catalog-filters-mobile');
    console.log(`catalog-filters-mobile: violations=${v2.length} ${v2.map((v) => `${v.id}×${v.nodeCount}`).join(', ')}`);
    await page.locator('.assistant-launcher').click();
    await page.locator('#assistant-dialog').waitFor({ state: 'visible' });
    await page.waitForTimeout(400);
    const v3 = await runAxe(page, 'assistant-open-mobile');
    console.log(`assistant-open-mobile: violations=${v3.length} ${v3.map((v) => `${v.id}×${v.nodeCount}`).join(', ')}`);
    await context.close();
  }
} finally {
  await browser.close();
}

await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.writeFile(OUT, JSON.stringify(report, null, 2) + '\n');
const failed = report.scans.filter((scan) => scan.violations.length > 0);
const serious = report.scans.flatMap((scan) => scan.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => ({ scan: scan.label, ...v })));
console.log(`\nScans: ${report.scans.length}; scans with violations: ${failed.length}; serious/critical violations: ${serious.length}`);
for (const item of serious.slice(0, 16)) {
  console.log(`- [${item.impact}] ${item.scan} :: ${item.id} — ${item.help} (${item.nodeCount})`);
  if (item.nodes[0]) console.log(`    ${item.nodes[0].target?.join(' ')} :: ${item.nodes[0].failureSummary?.split('\n')[0]}`);
}
if (failed.length > 0) process.exitCode = 1;
