import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVIDENCE = path.join(ROOT, '..', '.evidence', 'preora-upstream');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ru-RU' });
const page = await context.newPage();
const report = {};

await page.goto('https://www.preora.com/', { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(2500);
report.weight = await page.evaluate(() => {
  const entries = performance.getEntriesByType('resource').map((entry) => ({
    name: entry.name,
    initiatorType: entry.initiatorType,
    transferSize: entry.transferSize || 0,
    encodedBodySize: entry.encodedBodySize || 0,
  }));
  const byType = {};
  let total = 0;
  for (const e of entries) {
    const ext = (new URL(e.name).pathname.split('.').pop() || 'other').toLowerCase().slice(0, 10);
    byType[ext] = byType[ext] || { count: 0, bytes: 0 };
    byType[ext].count += 1;
    byType[ext].bytes += e.encodedBodySize;
    total += e.encodedBodySize;
  }
  const nav = performance.getEntriesByType('navigation')[0];
  return {
    resourceCount: entries.length,
    encodedBodyBytes: total + (nav?.encodedBodySize || 0),
    byType,
    largestResources: entries.sort((a, b) => b.encodedBodySize - a.encodedBodySize).slice(0, 12).map((e) => ({ name: e.name.replace('https://www.preora.com', ''), bytes: e.encodedBodySize })),
  };
});

report.beforeClick = await page.evaluate(() => {
  const trigger = document.querySelector('.header__right-btn');
  const rect = trigger?.getBoundingClientRect();
  const app = document.querySelector('.header__application');
  return {
    triggerTag: trigger?.tagName,
    triggerTabIndex: trigger?.getAttribute('tabindex'),
    triggerRole: trigger?.getAttribute('role'),
    triggerRect: rect ? { width: Math.round(rect.width), height: Math.round(rect.height) } : null,
    triggerIsButtonOrLink: trigger ? ['BUTTON', 'A'].includes(trigger.tagName) : null,
    applicationDisplay: app ? getComputedStyle(app).display : null,
    applicationVisibility: app ? getComputedStyle(app).visibility : null,
    bodyOverflow: getComputedStyle(document.body).overflow,
    htmlLang: document.documentElement.lang,
  };
});

await page.click('.header__right-btn');
await page.waitForTimeout(500);
report.afterClick = await page.evaluate(() => {
  const app = document.querySelector('.header__application');
  const form = app.querySelector('form');
  const rect = app.getBoundingClientRect();
  const labelledInputs = [...form.querySelectorAll('input, textarea, select')].map((field) => {
    const id = field.id;
    const hasLabel = id ? !!document.querySelector(`label[for="${CSS.escape(id)}"]`) : false;
    const wrapped = !!field.closest('label');
    const aria = field.getAttribute('aria-label') || field.getAttribute('aria-labelledby');
    return { name: field.name, type: field.type, hasAssociatedLabel: hasLabel || wrapped || !!aria };
  });
  return {
    applicationDisplay: getComputedStyle(app).display,
    applicationVisibility: getComputedStyle(app).visibility,
    rect: { width: Math.round(rect.width), height: Math.round(rect.height), x: Math.round(rect.x), y: Math.round(rect.y) },
    dialogRole: app.getAttribute('role'),
    ariaModal: app.getAttribute('aria-modal'),
    activeElementTag: document.activeElement?.tagName,
    activeElementClass: document.activeElement?.className,
    labelledInputs,
    visibleFields: [...form.querySelectorAll('input, textarea')].map((f) => ({ name: f.name, type: f.type, disabled: f.disabled, placeholder: f.placeholder })).filter((f) => f.type !== 'hidden' && f.type !== 'file'),
    bodyOverflow: getComputedStyle(document.body).overflow,
    buttons: [...app.querySelectorAll('button')].map((b) => b.textContent.trim()),
    links: [...app.querySelectorAll('a')].map((a) => ({ text: a.textContent.trim().slice(0, 80), href: a.getAttribute('href'), target: a.getAttribute('target') })),
  };
});
await page.screenshot({ path: path.join(EVIDENCE, 'home-modal-desktop.png'), fullPage: false });
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
report.afterEscape = await page.evaluate(() => {
  const app = document.querySelector('.header__application');
  return { display: getComputedStyle(app).display, visibility: getComputedStyle(app).visibility };
});

await page.goto('https://www.preora.com/catalog/', { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(1500);
report.catalog = await page.evaluate(() => ({
  productCards: [...document.querySelectorAll('.product, .catalog__item, [class*="product-card"]')].length,
  catalogLinks: [...new Set([...document.querySelectorAll('a[href*="/catalog/"]')].map((a) => a.getAttribute('href')))].filter((h) => h && h !== '/catalog/').length,
  buttons: [...document.querySelectorAll('button, [role="button"]')].map((el) => el.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 20),
}));

await page.goto('https://www.preora.com/about/', { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(1500);
report.about = await page.evaluate(() => ({
  hasChatWidget: !!document.querySelector('iframe[src*="chat"], [id*="jivo"], [class*="jivo"], [id*="chat"], [class*="chat-widget"], [class*="bitrix24"], [data-widget*="chat"], [class*="callibri"]'),
  bodyTextMentionsOnline: /онлайн[- ]консультант|чат с|онлайн-чат|ии-помощник|ai-помощник/i.test(document.body.innerText),
}));

await fs.writeFile(path.join(EVIDENCE, 'interactions.json'), JSON.stringify(report, null, 2) + '\n');
await browser.close();
console.log(JSON.stringify(report, null, 2));
