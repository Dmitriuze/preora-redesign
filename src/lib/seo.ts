import { useEffect } from 'react';
import { SITE_URL } from '../../shared/catalog.js';

type JsonLd = Record<string, unknown> | Record<string, unknown>[];

export interface SeoOptions {
  title: string;
  description: string;
  path: string;
  noindex?: boolean;
  type?: 'website' | 'article' | 'product';
  image?: string;
  jsonLd?: JsonLd | null;
}

export function absoluteUrl(value: string): string {
  if (/^https?:\/\//i.test(value)) return value;
  if (value === '/') return `${SITE_URL}/`;
  return `${SITE_URL}${value.startsWith('/') ? value : `/${value}`}`;
}

function upsertMeta(attribute: 'name' | 'property', key: string, content: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

function upsertLink(rel: string, href: string): void {
  let element = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!element) {
    element = document.createElement('link');
    element.setAttribute('rel', rel);
    document.head.appendChild(element);
  }
  element.setAttribute('href', href);
}

/**
 * Обновляет метаданные конкретного маршрута в <head>.
 * При prerender-сборке итоговый HTML сохраняется для поисковых роботов и соцсетей.
 */
export function useSeo({ title, description, path, noindex = false, type = 'website', image, jsonLd = null }: SeoOptions): void {
  const canonical = absoluteUrl(path);
  const ogImage = absoluteUrl(image || '/brand/og-preora.jpg');
  const json = jsonLd ? JSON.stringify(jsonLd) : '';
  const staticDemo = import.meta.env.VITE_STATIC_DEMO === 'true';

  useEffect(() => {
    document.title = title;
    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', noindex || staticDemo ? 'noindex, nofollow' : 'index, follow');
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:url', canonical);
    upsertMeta('property', 'og:type', type === 'article' ? 'article' : 'website');
    upsertMeta('property', 'og:locale', 'ru_RU');
    upsertMeta('property', 'og:site_name', 'ПРЕОРА');
    upsertMeta('property', 'og:image', ogImage);
    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'twitter:image', ogImage);
    upsertLink('canonical', canonical);

    let script = document.getElementById('seo-jsonld') as HTMLScriptElement | null;
    if (json) {
      if (!script) {
        script = document.createElement('script');
        script.type = 'application/ld+json';
        script.id = 'seo-jsonld';
        document.head.appendChild(script);
      }
      script.textContent = json;
    } else if (script) {
      script.remove();
    }
  }, [title, description, canonical, noindex, type, ogImage, json]);
}
