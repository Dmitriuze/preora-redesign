import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CATEGORIES, NEWS, OFFICES, PRODUCTS, SERVICES } from '../../shared/catalog.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('публичный каталог прототипа', () => {
  it('содержит 18 уникальных моделей в трёх линейках', () => {
    expect(CATEGORIES).toHaveLength(3);
    expect(PRODUCTS).toHaveLength(18);
    expect(new Set(PRODUCTS.map((p: { slug: string }) => p.slug)).size).toBe(18);
    for (const category of CATEGORIES) {
      expect(PRODUCTS.filter((p: { categoryId: string }) => p.categoryId === category.id)).toHaveLength(6);
    }
  });

  it('у каждой модели согласованы границы мощности, линейка и ссылка', () => {
    for (const product of PRODUCTS) {
      expect(product.powerMin).toBeGreaterThan(0);
      expect(product.powerMax).toBeGreaterThanOrEqual(product.powerMin);
      expect(CATEGORIES.some((c: { id: string }) => c.id === product.categoryId)).toBe(true);
      expect(product.sourcePath).toMatch(/^\/catalog\//);
      expect(product.features.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('все используемые изображения и шрифты существуют в public', () => {
    const files = [
      ...CATEGORIES.map((c: { image: string }) => c.image),
      ...SERVICES.map((s: { image: string }) => s.image),
      ...NEWS.map((n: { image: string }) => n.image),
      '/brand/products/modular-hero.webp',
      '/brand/hero-data-center.webp',
      '/brand/industry-data-center.webp',
      '/brand/og-preora.jpg',
      '/brand/logo-dark.png',
      '/brand/logo-light.svg',
      '/brand/fonts/bounded-bold.woff',
      '/brand/fonts/inter-regular.woff',
      '/brand/fonts/inter-medium.woff',
    ];
    for (const file of files) {
      expect(fs.existsSync(path.join(ROOT, 'public', file)), file).toBe(true);
    }
  });

  it('у офисов корректные tel-ссылки и непустые адреса', () => {
    expect(OFFICES.length).toBe(6);
    for (const office of OFFICES) {
      expect(office.address.length).toBeGreaterThan(4);
      expect(office.phone.replace(/\D/g, '').length).toBe(11);
      expect(office.phoneHref).toMatch(/^tel:\+\d{11}$/);
    }
  });

  it('новости имеют уникальные slug и достаточный текст для страницы', () => {
    expect(NEWS.length).toBeGreaterThanOrEqual(3);
    expect(new Set(NEWS.map((n: { slug: string }) => n.slug)).size).toBe(NEWS.length);
    for (const news of NEWS) {
      expect(news.paragraphs.length).toBeGreaterThanOrEqual(2);
      expect(news.title.length).toBeGreaterThan(15);
    }
  });
});
