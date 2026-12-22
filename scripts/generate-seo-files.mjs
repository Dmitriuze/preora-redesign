#!/usr/bin/env node
/** Генерирует robots.txt и sitemap.xml из единого списка маршрутов. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUTES, SITE_URL } from './seo-routes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const LASTMOD = process.env.SITE_LAST_MOD || '2026-12-23';

const priorityFor = (route) => {
  if (route === '/') return '1.0';
  if (route === '/catalog') return '0.9';
  if (route === '/service') return '0.8';
  if (route.startsWith('/catalog/')) return '0.7';
  if (route === '/about') return '0.7';
  if (route === '/contacts') return '0.6';
  if (route === '/privacy-policy' || route === '/confidentiality') return '0.2';
  return '0.6';
};
const changefreqFor = (route) => {
  if (route === '/') return 'weekly';
  if (route === '/catalog' || route === '/news') return 'weekly';
  if (route === '/privacy-policy' || route === '/confidentiality') return 'yearly';
  return 'monthly';
};

const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...ROUTES.map((route) => {
    const loc = route === '/' ? `${SITE_URL}/` : `${SITE_URL}${route}`;
    return [
      '  <url>',
      `    <loc>${loc}</loc>`,
      `    <lastmod>${LASTMOD}</lastmod>`,
      `    <changefreq>${changefreqFor(route)}</changefreq>`,
      `    <priority>${priorityFor(route)}</priority>`,
      '  </url>',
    ].join('\n');
  }),
  '</urlset>',
  '',
].join('\n');

const robots = ['User-agent: *', 'Allow: /', 'Disallow: /api/', '', `Sitemap: ${SITE_URL}/sitemap.xml`, ''].join('\n');

await fs.mkdir(PUBLIC, { recursive: true });
await fs.writeFile(path.join(PUBLIC, 'sitemap.xml'), sitemap, 'utf8');
await fs.writeFile(path.join(PUBLIC, 'robots.txt'), robots, 'utf8');
console.log(`SEO files written: ${ROUTES.length} URLs`);
