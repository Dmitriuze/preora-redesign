import { NEWS, PRODUCTS, SITE_URL } from '../shared/catalog.js';

export { SITE_URL };

export const STATIC_ROUTES = ['/', '/catalog', '/about', '/service', '/news', '/contacts', '/privacy-policy', '/confidentiality'];

export const ROUTES = [
  ...STATIC_ROUTES,
  ...PRODUCTS.map((product) => `/catalog/${product.slug}`),
  ...NEWS.map((news) => `/news/${news.slug}`),
];

export const canonicalFor = (route) => (route === '/' ? `${SITE_URL}/` : `${SITE_URL}${route}`);
