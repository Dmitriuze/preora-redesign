#!/usr/bin/env node
/**
 * Статическая prerender-сборка после vite build:
 * сохраняет HTML каждого публичного маршрута с индивидуальными title/description/canonical/JSON-LD.
 * SPA-фолбэк для неизвестных адресов остаётся в dist/_spa.html.
 */
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createApp } from '../server/index.mjs';
import { ROUTES, canonicalFor } from './seo-routes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

if (!existsSync(CHROME)) {
  console.warn(`Prerender пропущен: Chrome не найден (${CHROME}). SPA-сборка остаётся рабочей; задайте CHROME_PATH для статического SEO.`);
  process.exit(0);
}

process.env.NODE_ENV = 'production';
const app = createApp({ env: { ...process.env, NODE_ENV: 'production' } });
const server = await new Promise((resolve) => {
  const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
});
const { port } = server.address();
const base = `http://127.0.0.1:${port}`;

const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const documents = new Map();
const failures = [];

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ru-RU' });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', (error) => failures.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') failures.push(`console: ${message.text()}`);
  });

  for (const route of ROUTES) {
    const url = `${base}${route}`;
    await page.goto(url, { waitUntil: 'load' });
    const expectedCanonical = canonicalFor(route);
    await page.waitForFunction(
      (canonical) => Boolean(document.querySelector('#root h1')) && document.querySelector('link[rel="canonical"]')?.getAttribute('href') === canonical,
      expectedCanonical,
    );
    await page.evaluate(() => document.fonts.ready);
    const title = await page.title();
    const description = await page.locator('meta[name="description"]').getAttribute('content');
    if (!title || !description) throw new Error(`Неполные метаданные для ${route}`);
    const html = `<!doctype html>\n${await page.evaluate(() => document.documentElement.outerHTML)}`;
    documents.set(route, html);
  }
  await context.close();
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

if (failures.length) {
  throw new Error(`Prerender: ошибки в браузере:\n${failures.join('\n')}`);
}
if (documents.size !== ROUTES.length) {
  throw new Error(`Prerender: собрано ${documents.size} из ${ROUTES.length} маршрутов`);
}

const baseIndex = path.join(DIST, 'index.html');
await fs.copyFile(baseIndex, path.join(DIST, '_spa.html'));
for (const [route, html] of documents) {
  const file = route === '/' ? baseIndex : path.join(DIST, route.slice(1), 'index.html');
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, html, 'utf8');
}
await fs.writeFile(
  path.join(DIST, 'prerender-manifest.json'),
  JSON.stringify({ generatedAt: new Date().toISOString(), count: ROUTES.length, routes: ROUTES }, null, 2) + '\n',
  'utf8',
);
console.log(`Prerendered ${documents.size} routes (index + _spa fallback)`);
