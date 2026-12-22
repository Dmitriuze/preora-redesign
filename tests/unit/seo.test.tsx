import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useSeo, absoluteUrl } from '../../src/lib/seo';
import { ROUTES, canonicalFor } from '../../scripts/seo-routes.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function cleanupHead() {
  document.querySelectorAll('link[rel="canonical"], meta[name="description"], meta[name="robots"], meta[property^="og:"], meta[name^="twitter:"], script#seo-jsonld').forEach((node) => node.remove());
  document.title = '';
}

afterEach(cleanupHead);

function SeoProbe(props: Parameters<typeof useSeo>[0]) {
  useSeo(props);
  return <h1>SEO probe</h1>;
}

describe('SEO-хук', () => {
  it('строит абсолютные URL и корректный canonical для главной и вложенных страниц', () => {
    expect(absoluteUrl('/')).toBe('https://www.preora.com/');
    expect(absoluteUrl('/catalog/preora-upsp-mod-50')).toBe('https://www.preora.com/catalog/preora-upsp-mod-50');
    expect(absoluteUrl('https://cdn.example.test/a.jpg')).toBe('https://cdn.example.test/a.jpg');
    expect(canonicalFor('/')).toBe('https://www.preora.com/');
    expect(canonicalFor('/contacts')).toBe('https://www.preora.com/contacts');
  });

  it('обновляет title, description, canonical, Open Graph и JSON-LD', async () => {
    render(
      <SeoProbe
        title="PREORA UPSP MOD 50 — до 800 кВт | ПРЕОРА"
        description="Модульный ИБП для крупных объектов."
        path="/catalog/preora-upsp-mod-50"
        type="product"
        image="/brand/products/modular.png"
        jsonLd={{ '@context': 'https://schema.org', '@type': 'Product', name: 'PREORA UPSP MOD 50' }}
      />,
    );
    await waitFor(() => expect(document.title).toBe('PREORA UPSP MOD 50 — до 800 кВт | ПРЕОРА'));
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe('Модульный ИБП для крупных объектов.');
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('index, follow');
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://www.preora.com/catalog/preora-upsp-mod-50');
    expect(document.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe('https://www.preora.com/brand/products/modular.png');
    expect(document.querySelector('meta[name="twitter:card"]')?.getAttribute('content')).toBe('summary_large_image');
    const jsonLd = document.querySelector('script#seo-jsonld');
    expect(jsonLd?.textContent).toContain('"@type":"Product"');
    expect(jsonLd?.textContent).toContain('PREORA UPSP MOD 50');
  });

  it('для noindex ставит robots noindex и удаляет прежний JSON-LD', async () => {
    const { rerender } = render(<SeoProbe title="A" description="B" path="/a" jsonLd={{ '@type': 'Thing' }} />);
    await waitFor(() => expect(document.querySelector('script#seo-jsonld')).not.toBeNull());
    rerender(<SeoProbe title="404" description="Нет страницы" path="/404" noindex />);
    await waitFor(() => expect(document.title).toBe('404'));
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow');
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://www.preora.com/404');
    expect(document.querySelector('script#seo-jsonld')).toBeNull();
  });
});

describe('сгенерированные SEO-файлы', () => {
  it('sitemap.xml содержит все публичные маршруты, включая 18 моделей и новости', () => {
    const sitemap = fs.readFileSync(path.join(ROOT, 'public', 'sitemap.xml'), 'utf8');
    expect((sitemap.match(/<loc>/g) || []).length).toBe(ROUTES.length);
    expect(sitemap).toContain('https://www.preora.com/</loc>');
    expect(sitemap).toContain('https://www.preora.com/catalog/preora-upsp-mod-fm</loc>');
    expect(sitemap).toContain('https://www.preora.com/news/ups-mod-medicine</loc>');
    expect(sitemap).toContain('https://www.preora.com/privacy-policy</loc>');
    expect(sitemap).toContain('https://www.preora.com/confidentiality</loc>');
    expect(sitemap).not.toContain('/api/');
    expect(ROUTES.length).toBe(30);
  });

  it('robots.txt запрещает API и указывает sitemap', () => {
    const robots = fs.readFileSync(path.join(ROOT, 'public', 'robots.txt'), 'utf8');
    expect(robots).toContain('User-agent: *');
    expect(robots).toContain('Disallow: /api/');
    expect(robots).toContain('Sitemap: https://www.preora.com/sitemap.xml');
  });

  it('исходный index.html содержит базовые Open Graph и canonical', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    expect(html).toContain('rel="canonical" href="https://www.preora.com/"');
    expect(html).toContain('property="og:title"');
    expect(html).toContain('property="og:image" content="https://www.preora.com/brand/og-preora.jpg"');
    expect(fs.statSync(path.join(ROOT, 'public', 'brand', 'og-preora.jpg')).size).toBeGreaterThan(10000);
  });
});
