#!/usr/bin/env node
/**
 * Статическая демо-сборка для GitHub Pages:
 * - HashRouter, чтобы прямые ссылки работали без серверных rewrite-правил;
 * - ассистент и сохранение заявок работают в браузере (localStorage), без API и CRM;
 * - base = /preora-redesign/, assets и brand-файлы доступны из подпапки проекта.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'dist-pages');
const BASE_PATH = '/preora-redesign/';

process.env.VITE_STATIC_DEMO = 'true';
process.env.VITE_BASE_PATH = BASE_PATH;

await fs.rm(OUT_DIR, { recursive: true, force: true });
await build({
  root: ROOT,
  base: BASE_PATH,
  mode: 'production',
  build: { outDir: 'dist-pages', emptyOutDir: true },
});
await fs.writeFile(path.join(OUT_DIR, '.nojekyll'), '', 'utf8');
let index = await fs.readFile(path.join(OUT_DIR, 'index.html'), 'utf8');
if (!index.includes(`<base href="${BASE_PATH}">`) && !index.includes(`<base href="${BASE_PATH}" />`)) {
  throw new Error('Не найден <base> для GitHub Pages');
}
index = index.replace('<meta name="robots" content="index, follow" />', '<meta name="robots" content="noindex, nofollow" />');
await fs.writeFile(path.join(OUT_DIR, 'index.html'), index, 'utf8');
await fs.writeFile(path.join(OUT_DIR, 'robots.txt'), 'User-agent: *\nDisallow: /\n', 'utf8');
await fs.rm(path.join(OUT_DIR, 'sitemap.xml'), { force: true });
console.log(`GitHub Pages demo built: ${OUT_DIR} (base ${BASE_PATH})`);
