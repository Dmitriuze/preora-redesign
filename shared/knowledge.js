import {
  CATEGORIES,
  COMPANY,
  FAQ,
  HISTORY,
  INDUSTRIES,
  NEWS,
  OFFICES,
  PROCESS_STEPS,
  PRODUCTS,
  PROJECTS,
  SERVICES,
  SITE_URL,
  TRUST_FACTS,
} from './catalog.js';
import { LEGAL_DOCUMENTS } from './legal.js';
import { ENGINEERING_NOTES } from './engineering-knowledge.js';

const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
const chunks = [];

function addChunk(id, type, title, text, tags = [], source = '') {
  const normalized = clean(text);
  if (!normalized) return;
  chunks.push({
    id,
    type,
    title: clean(title),
    text: normalized,
    tags: [...new Set([type, ...tags.map((tag) => clean(tag).toLowerCase())].filter(Boolean))],
    source,
  });
}

// 1. Компания, позиционирование и доверие.
addChunk(
  'company-about',
  'company',
  'О компании ПРЕОРА',
  `ПРЕОРА работает с ${COMPANY.since} года. Компания занимается поставкой, установкой и обслуживанием ИБП, энергоустановок и комплексными проектами. С 2014 года развивает собственное производство, с 2022 года поставляет ИБП под брендом PREORA UPSP. Позиционирование: ПРЕОРА — партнёр по бесперебойности, а не подрядчик и не просто поставщик. На сайте заявлены: ${TRUST_FACTS.map((f) => `${f.value} ${f.label}`).join(', ')}. Телефон: ${COMPANY.phone}. Почта: ${COMPANY.email}. Адрес: ${COMPANY.address}.`,
  ['преора', 'preora', 'о компании', 'партнёр', 'бесперебойность', 'опыт', 'контакты'],
  `${SITE_URL}/about`,
);
addChunk(
  'company-partner-positioning',
  'company',
  'Партнёрство ПРЕОРА',
  'Позиционирование ПРЕОРА: «Не подрядчики — партнёры по бесперебойности». Партнёрство означает не разовую поставку, а ответственность на всём цикле: инженерный подбор, поставка, монтаж, пусконаладка, гарантийное и постгарантийное обслуживание. Компания не обещает «нулевой простой» на словах: проектирует защиту под нагрузку, резервирование и площадку, а условия ответственности фиксирует в договоре.',
  ['партнёр', 'партнерство', 'подрядчик', 'поставщик', 'ответственность', 'сервис', 'договор'],
  `${SITE_URL}/`,
);
addChunk(
  'company-process',
  'company',
  'Как работает ПРЕОРА',
  PROCESS_STEPS.map((step) => `${step.num} ${step.title}: ${step.text}`).join(' '),
  ['процесс', 'этапы', 'подбор', 'поставка', 'запуск', 'сервис'],
  `${SITE_URL}/service`,
);
addChunk(
  'company-history',
  'company',
  'История компании ПРЕОРА',
  HISTORY.map((item) => `${item.year}: ${item.text}`).join(' '),
  ['история', '2007', '2014', '2022', 'производство', 'факты'],
  `${SITE_URL}/about`,
);
addChunk(
  'company-projects',
  'company',
  'Проекты ПРЕОРА',
  PROJECTS.map((project) => `${project.title} — ${project.text}`).join(' '),
  ['проекты', 'магнит', 'пятерочка', 'greif', 'лукойл', 'роснефть', 'вкусно и точка', 'кейсы'],
  `${SITE_URL}/about`,
);
OFFICES.forEach((office, index) => {
  addChunk(
    `office-${index + 1}`,
    'office',
    `${office.city} — ${office.role}`,
    `${office.role} в городе ${office.city}: ${office.address}. Телефон: ${office.phone}. Почта: ${office.email}. График работы компании: ${COMPANY.hours}.`,
    ['офис', 'контакты', 'город', office.city, office.role],
    `${SITE_URL}/contacts`,
  );
});

// 2. Категории и все 18 моделей каталога.
CATEGORIES.forEach((category) => {
  addChunk(
    `category-${category.id}`,
    'category',
    category.name,
    `${category.name}: ${category.description} Диапазон: ${category.range}; ${category.parallel}.`,
    ['линейка', 'категория', category.eyebrow, category.shortName, category.id],
    `${SITE_URL}${category.sourcePath}`,
  );
});
PRODUCTS.forEach((product) => {
  const category = CATEGORIES.find((item) => item.id === product.categoryId);
  const categoryTitle = category?.name || product.categoryId;
  addChunk(
    `product-${product.slug}`,
    'product',
    `${product.name} — ${product.rangeLabel}`,
    `${product.name} (${product.subtitle}), линейка: ${categoryTitle}; ${category?.parallel || ''}. Диапазон мощности: ${product.rangeLabel}; исполнение: ${product.placement}; фазы вход/выход: ${product.phases}. ${product.summary} Особенности: ${product.features.join('; ')}. ${product.note || ''} Точную конфигурацию, батареи, цену и срок поставки подтверждает инженер по расчёту нагрузки; публичного прайса нет.`,
    ['модель', 'серия', product.name, product.slug, categoryTitle, product.placement, product.rangeLabel, product.unit],
    `${SITE_URL}${product.sourcePath}`,
  );
});

// 3. Сервис, отрасли и FAQ.
SERVICES.forEach((service) => {
  addChunk(
    `service-${service.id}`,
    'service',
    `${service.title} — сервис ПРЕОРА`,
    `${service.title}: ${service.description} Сервисные работы выполняются по России и ближнему зарубежью; точный объём, стоимость и срок инженер подтверждает после уточнения модели и состояния оборудования. Помощник принимает сервисные обращения круглосуточно.`,
    ['сервис', 'обслуживание', 'ремонт', 'диагностика', 'пусконаладка', 'монтаж', 'проектирование', service.title],
    `${SITE_URL}/service`,
  );
});
INDUSTRIES.forEach((industry) => {
  addChunk(
    `industry-${industry.id}`,
    'industry',
    `${industry.title} — отраслевое решение`,
    `${industry.title}: ${industry.description} Для подбора решения в этой отрасли нужно уточнить нагрузку в кВт или кВА, тип оборудования, требуемую автономию и условия площадки.`,
    ['отрасль', 'применение', industry.title],
    `${SITE_URL}/#industries-title`,
  );
});
FAQ.forEach((item, index) => {
  addChunk(
    `faq-${index + 1}`,
    'faq',
    item.q,
    `${item.q} ${item.a}`,
    ['вопрос', 'faq', item.q],
    `${SITE_URL}/service`,
  );
});

// 4. Новости и публичные материалы.
NEWS.forEach((news) => {
  addChunk(
    `news-${news.slug}`,
    'news',
    news.title,
    `${news.date}. ${news.title}. ${news.paragraphs.join(' ')}`,
    ['новость', 'статья', 'преора', news.category, news.slug],
    `${SITE_URL}/news/${news.slug}`,
  );
});

// 5. Юридические документы (краткие сведения для навигации, не юридическая консультация).
Object.values(LEGAL_DOCUMENTS).forEach((doc) => {
  addChunk(
    `legal-${doc.slug}`,
    'legal',
    doc.title,
    `${doc.title}. ${doc.updated}. ${doc.intro.join(' ')} Разделы: ${doc.sections.map((section) => section.heading).join('; ')}. Полный текст опубликован по адресу ${SITE_URL}${doc.path}.`,
    ['политика', 'персональные данные', 'конфиденциальность', 'cookie', 'юридический', doc.slug],
    `${SITE_URL}${doc.path}`,
  );
});

// 6. Общая инженерная база для экспертных консультаций.
ENGINEERING_NOTES.forEach((note) => {
  addChunk(note.id, 'engineering', note.title, note.text, note.tags, 'Общая инженерная справка PREORA (не проектная документация)');
});

export const KNOWLEDGE_CHUNKS = chunks;

export const KNOWLEDGE_STATS = chunks.reduce(
  (acc, chunk) => {
    acc.total += 1;
    acc.byType[chunk.type] = (acc.byType[chunk.type] || 0) + 1;
    return acc;
  },
  { total: 0, byType: {} },
);

export function getKnowledgeChunk(id) {
  return KNOWLEDGE_CHUNKS.find((chunk) => chunk.id === id) || null;
}
