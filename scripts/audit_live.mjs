import { chromium } from 'playwright-core';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVIDENCE = path.join(ROOT, '..', '.evidence', 'preora-upstream');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ORIGIN = 'https://www.preora.com';

const PAGES = {
  home: '/',
  catalog: '/catalog/',
  about: '/about/',
  news: '/news/',
  contacts: '/contacts/',
  product: '/catalog/modulnye-ibp-preora-upsp/preora-upsp-mod-100/',
};

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const report = { capturedAt: new Date().toISOString(), viewport: {}, pages: {}, screenshots: [] };

async function collect(page, key, viewport, screenshot) {
  const errors = [];
  const failed = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));
  page.on('requestfailed', (request) => failed.push({ url: request.url(), error: request.failure()?.errorText }));
  const response = await page.goto(ORIGIN + PAGES[key], { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3200);
  let title = '';
  let url = '';
  const data = await page.evaluate(() => {
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const clean = (value) => (value || '').replace(/\s+/g, ' ').trim();
    const sampleStyle = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const s = getComputedStyle(el);
      return {
        tag: el.tagName,
        text: clean(el.textContent).slice(0, 100),
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
        lineHeight: s.lineHeight,
        color: s.color,
        backgroundColor: s.backgroundColor,
        borderRadius: s.borderRadius,
      };
    };
    const interactive = [...document.querySelectorAll('a, button, input, select, textarea')]
      .filter(visible)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          tag: el.tagName,
          text: clean(el.textContent || el.getAttribute('aria-label') || el.getAttribute('placeholder')).slice(0, 70),
          href: el.getAttribute('href') || undefined,
          width: Math.round(r.width),
          height: Math.round(r.height),
          tooSmall: r.width < 44 || r.height < 44,
        };
      });
    const sections = [...document.querySelectorAll('main > *, body > .wrapper > *')]
      .filter(visible)
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { tag: el.tagName, className: String(el.className).slice(0, 90), y: Math.round(r.top + scrollY), height: Math.round(r.height) };
      });
    const styles = {};
    const nodes = [...document.querySelectorAll('body *')].filter(visible);
    for (const el of nodes) {
      const s = getComputedStyle(el);
      for (const prop of ['fontFamily', 'fontSize', 'fontWeight', 'color', 'backgroundColor', 'borderRadius']) {
        styles[prop] ??= {};
        const value = s[prop];
        styles[prop][value] = (styles[prop][value] || 0) + 1;
      }
    }
    const trim = (object, n = 14) =>
      Object.fromEntries(Object.entries(object).sort((a, b) => b[1] - a[1]).slice(0, n));
    for (const prop of Object.keys(styles)) styles[prop] = trim(styles[prop]);
    const forms = [...document.querySelectorAll('form')].map((form) => ({
      className: form.className,
      action: form.getAttribute('action'),
      method: form.getAttribute('method'),
      visible: visible(form),
      fields: [...form.querySelectorAll('input, textarea, select')].map((field) => ({
        type: field.getAttribute('type') || field.tagName.toLowerCase(),
        name: field.getAttribute('name'),
        placeholder: field.getAttribute('placeholder'),
        required: field.required,
        ariaLabel: field.getAttribute('aria-label'),
      })),
    }));
    const headings = [...document.querySelectorAll('h1,h2,h3')]
      .filter(visible)
      .map((el) => ({ level: el.tagName, text: clean(el.innerText).slice(0, 160) }));
    return {
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.content || '',
      lang: document.documentElement.lang,
      viewport: { width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight },
      overflowX: document.documentElement.scrollWidth > innerWidth + 1,
      fontsLoaded: [...document.fonts].reduce((acc, f) => { acc[f.family] = (acc[f.family] || 0) + 1; return acc; }, {}),
      headings,
      h1Count: headings.filter((h) => h.level === 'H1').length,
      images: { total: document.querySelectorAll('img').length, missingAlt: [...document.querySelectorAll('img')].filter((img) => !img.hasAttribute('alt')).length, emptyAlt: [...document.querySelectorAll('img')].filter((img) => img.getAttribute('alt') === '').length },
      forms,
      interactive,
      smallTargets: interactive.filter((i) => i.tooSmall).slice(0, 25),
      smallTargetCount: interactive.filter((i) => i.tooSmall).length,
      styles,
      samples: {
        body: sampleStyle('body'),
        h1: sampleStyle('h1'),
        h2: sampleStyle('h2'),
        h3: sampleStyle('h3'),
        header: sampleStyle('header'),
        button: sampleStyle('button, .btn'),
      },
      sections,
      text: clean(document.body.innerText).slice(0, 4000),
    };
  });
  url = page.url();
  title = await page.title().catch(() => '');
  if (screenshot) {
    const file = path.join(EVIDENCE, `${screenshot}.png`);
    await page.screenshot({ path: file, fullPage: true });
    report.screenshots.push({ file, key, viewport });
    const heroFile = path.join(EVIDENCE, `${screenshot}-viewport.png`);
    await page.screenshot({ path: heroFile, fullPage: false });
  }
  report.pages[`${key}-${viewport.width}`] = {
    url,
    httpStatus: response?.status(),
    ...data,
    consoleErrors: errors.slice(0, 20),
    failedRequests: failed.slice(0, 20),
  };
}

await fs.mkdir(EVIDENCE, { recursive: true });
for (const [name, viewport] of Object.entries({ desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } })) {
  report.viewport[name] = viewport;
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, locale: 'ru-RU' });
  for (const key of Object.keys(PAGES)) {
    if (name === 'mobile' && !['home', 'catalog', 'contacts'].includes(key)) continue;
    const page = await context.newPage();
    try {
      await collect(page, key, viewport, name === 'desktop' || key === 'home' ? `${key}-${name}` : null);
    } catch (error) {
      report.pages[`${key}-${viewport.width}`] = { error: String(error) };
    }
    await page.close();
  }
  await context.close();
}
await browser.close();
await fs.writeFile(path.join(EVIDENCE, 'audit.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`Audit written: ${path.join(EVIDENCE, 'audit.json')}`);
for (const [key, value] of Object.entries(report.pages)) {
  console.log(key, value.httpStatus, value.error || `${value.viewport?.scrollHeight}px height, overflowX=${value.overflowX}, h1=${value.h1Count}, errors=${value.consoleErrors?.length}`);
}
