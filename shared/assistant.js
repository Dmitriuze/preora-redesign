import { PRODUCTS, getProduct, getCategory } from './catalog.js';

/**
 * Детерминированный сценарий помощника по подбору ИБП.
 * Работает без внешних ключей и используется как надёжный fallback для LLM-режима.
 * Модуль не зависит от DOM и сервера, поэтому покрывается быстрыми unit-тестами.
 */

export const INITIAL_QUICK_REPLIES = ['Подобрать ИБП', 'Нужен сервис', 'Сроки и стоимость', 'Позвать инженера'];

const SELECTION_START_REPLY =
  'Помогу подобрать ИБП по нагрузке и условиям площадки. Отвечу на вопросы, а при необходимости передам задачу инженеру.';

const SERVICE_START_REPLY =
  'Подскажу по сервису: обслуживание, диагностика, ремонт, пусконаладка или проектирование. Что требуется?';

const CONTACT_START_REPLY =
  'Хорошо, зафиксирую обращение для инженера. Заполните короткую форму ниже: она сохранится, даже если сейчас нерабочее время. Инженеры работают ежедневно с 9:00 до 18:00 по Москве.';

const CITY_REPLIES = ['Москва', 'Санкт-Петербург', 'Новосибирск', 'Краснодар', 'Владивосток', 'Другой город'];
const PLACEMENT_REPLIES = ['В стойке', 'На полу', 'Пока не знаю'];
const PRIORITY_REPLIES = ['Масштабирование', 'Компактность', 'Промышленное исполнение', 'Надёжность'];
const CONTACT_REPLIES = ['Подготовить заявку', 'Позвать инженера'];
const SERVICE_REPLIES = ['Техническое обслуживание', 'Диагностика и ремонт', 'Пусконаладка', 'Проектирование и монтаж'];

function normalizeModelText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[_\-/.,:;()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function productAliases(product) {
  const full = normalizeModelText(product.name);
  const short = full.replace(/^preora upsp\s+/, '').trim();
  const addSpaced = (value) => value.replace(/([a-zа-я]+)\s*(\d+)/g, '$1 $2');
  const translit = short
    .replace(/^mod(?=\s|\d|$)/, 'мод')
    .replace(/^tm(?=\s|\d|$)/, 'тм')
    .replace(/^rm(?=\s|\d|$)/, 'рм');
  const aliases = new Set();
  for (const value of [full, short, short.replace(/\s+/g, ''), addSpaced(short), translit, translit.replace(/\s+/g, ''), addSpaced(translit), product.slug]) {
    if (value && value.length >= 2) aliases.add(value);
  }
  if (product.slug.includes('-ana-')) aliases.add('ana');
  if (product.slug.includes('-anr-')) aliases.add('anr');
  return [...aliases];
}

const PRODUCT_ALIAS_INDEX = PRODUCTS.map((product) => ({
  product,
  aliases: productAliases(product),
}));

/** Находит конкретную модель/серию в свободном тексте: «MOD 50», «TM33», «мод 50», «ADP 100». */
export function findProductByText(text) {
  const normalized = normalizeModelText(text);
  if (!normalized) return null;
  let best = null;
  for (const entry of PRODUCT_ALIAS_INDEX) {
    for (const alias of entry.aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(`(^|[^a-zа-я0-9])${escaped}(?=$|[^a-zа-я0-9])`, 'i');
      if (pattern.test(normalized) && (!best || alias.length > best.aliasLength)) {
        best = { product: entry.product, aliasLength: alias.length };
      }
    }
  }
  return best ? best.product : null;
}

export function createInitialDraft(overrides = {}) {
  return {
    intent: null,
    loadKw: null,
    loadUnit: null,
    placement: null,
    priority: null,
    productSlug: null,
    city: null,
    serviceType: null,
    readyForContact: false,
    recommended: false,
    sourceProduct: null,
    ...overrides,
  };
}

function compactDraft(draft) {
  return {
    intent: draft.intent || null,
    loadKw: typeof draft.loadKw === 'number' && Number.isFinite(draft.loadKw) ? draft.loadKw : null,
    loadUnit: draft.loadUnit || null,
    placement: draft.placement || null,
    priority: draft.priority || null,
    productSlug: draft.productSlug && getProduct(draft.productSlug) ? draft.productSlug : null,
    city: draft.city || null,
    serviceType: draft.serviceType || null,
    readyForContact: Boolean(draft.readyForContact),
    recommended: Boolean(draft.recommended),
    sourceProduct: draft.sourceProduct && getProduct(draft.sourceProduct) ? draft.sourceProduct : null,
  };
}

export function startConversation(preset = {}) {
  const allowed = ['selection', 'service', 'contact', 'price'];
  let intent = allowed.includes(preset.intent) ? preset.intent : null;
  const product = preset.productSlug ? getProduct(preset.productSlug) : null;
  if (product && !intent) intent = 'selection';
  const draft = createInitialDraft({
    intent: intent === 'price' ? 'selection' : intent,
    productSlug: product ? product.slug : null,
    sourceProduct: product ? product.slug : null,
  });

  if (product) {
    return {
      text: `Вы выбрали ${product.name} — ${product.rangeLabel}. Уточню пару деталей, чтобы подготовить корректное обращение. Какая ожидаемая мощность нагрузки? Напишите число в кВт или кВА.`,
      quickReplies: ['10 кВт', '100 кВт', '500 кВт', 'Позвать инженера'],
      draft,
      showLeadForm: false,
      recommendation: null,
    };
  }
  if (intent === 'contact') {
    draft.intent = 'contact';
    draft.readyForContact = true;
    return { text: CONTACT_START_REPLY, quickReplies: [], draft, showLeadForm: true, recommendation: null };
  }
  if (intent === 'service') {
    return {
      text: `${SERVICE_START_REPLY} Уточните, пожалуйста, тип работ.`,
      quickReplies: SERVICE_REPLIES,
      draft,
      showLeadForm: false,
      recommendation: null,
    };
  }
  if (intent === 'selection') {
    return {
      text: `${SELECTION_START_REPLY} Какая ожидаемая мощность нагрузки? Напишите число в кВт или кВА — например, «200 кВт».`,
      quickReplies: ['10 кВт', '100 кВт', '500 кВт', 'Позвать инженера'],
      draft,
      showLeadForm: false,
      recommendation: null,
    };
  }
  return {
    text: 'Здравствуйте! Я помощник по подбору ИБП ПРЕОРА. Помогу сориентироваться по линейке, мощности и сервису. Можно написать, например, «MOD 50» или «нужен ИБП 100 кВт». Отвечаю круглосуточно; обращения для инженера сохраняются и в нерабочее время.',
    quickReplies: INITIAL_QUICK_REPLIES,
    draft,
    showLeadForm: false,
    recommendation: null,
  };
}

/** Разбирает мощность из свободного текста: «200 кВт», «1,2 МВт», «4800 кВА», «до 100». */
export function parsePower(text) {
  const normalized = String(text || '')
    .toLowerCase()
    .replace(/\u00a0/g, ' ')
    .replace(/(\d)[\s](?=\d{3}(\D|$))/g, '$1');
  const match = normalized.match(/(\d+(?:[.,]\d+)?)\s*(мвт|мва|mw|mva|квт|ква|kw|kva)?/i);
  if (!match) return null;
  let value = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(value) || value <= 0) return null;
  const rawUnit = (match[2] || '').toLowerCase();
  let unit = 'кВт';
  let kw = value;
  if (['мвт', 'мва', 'mw', 'mva'].includes(rawUnit)) {
    unit = rawUnit.startsWith('мв') || rawUnit.startsWith('mv') ? (rawUnit.includes('а') || rawUnit.includes('a') ? 'МВА' : 'МВт') : 'МВт';
    kw = value * 1000;
  } else if (['ква', 'kva'].includes(rawUnit)) {
    unit = 'кВА';
  } else if (['квт', 'kw'].includes(rawUnit)) {
    unit = 'кВт';
  } else if (rawUnit === '') {
    unit = 'кВт';
  }
  if (kw < 0.5 || kw > 100000) return null;
  return { value: Math.round(kw * 100) / 100, unit };
}

export function normalizeCity(text) {
  const value = String(text || '').toLowerCase();
  if (value.includes('москв')) return 'Москва';
  if (value.includes('петербург') || value.includes('спб') || value.includes('питер')) return 'Санкт-Петербург';
  if (value.includes('новосибир')) return 'Новосибирск';
  if (value.includes('краснодар')) return 'Краснодар';
  if (value.includes('владивосток')) return 'Владивосток';
  if (value.includes('другой город') || value.includes('другом городе')) return 'Другой город';
  return null;
}

function placementFrom(text) {
  const value = text.toLowerCase();
  if (/не знаю|не важно|без разницы|пока не/.test(value)) return 'Не важно';
  if (/стойк|rack|19/.test(value)) return 'Стоечное';
  if (/на пол|напол|floor|отдельно|в помещени/.test(value)) return 'Напольное';
  return null;
}

function priorityFrom(text) {
  const value = text.toLowerCase();
  if (/не знаю|не важно|без разницы/.test(value)) return 'Не важно';
  if (/масштаб|рост|расшир|наращ/.test(value)) return 'Масштабирование';
  if (/компакт|минимум места|мало места|стоеч/.test(value)) return 'Компактность';
  if (/промыш|тяжёл|тяжел|агрессив|защит[аы] ip|трансформатор/.test(value)) return 'Промышленное исполнение';
  if (/надёж|надеж|отказоустойч|резерв/.test(value)) return 'Надёжность';
  return null;
}

function serviceTypeFrom(text) {
  const value = text.toLowerCase();
  if (/диагност|ремонт/.test(value)) return 'Диагностика и ремонт';
  if (/техническ|обслуж/.test(value)) return 'Техническое обслуживание';
  if (/пуско|налад/.test(value)) return 'Пусконаладка';
  if (/проект|монтаж/.test(value)) return 'Проектирование и монтаж';
  return null;
}

function intentFromText(text) {
  const value = text.toLowerCase();
  if (/^(позвать|позовите|соедин|связ|перезвон|нужен инженер|нужна консультац)/.test(value) || /позвать инженера/.test(value)) return 'contact';
  if (/обслужив|сервис|ремонт|диагност|пуско|налад|монтаж|проектир/.test(value) && !/подобрать/.test(value)) return 'service';
  if (/подобрать|подбор|мощност|нагрузк|какой ибп|нужен ибп|модульн|моноблочн|промышленн/.test(value)) return 'selection';
  if (/стоимост|цена|цену|сколько стоит|срок|кп|коммерческ|предложен/.test(value)) return 'price';
  return null;
}

function knowledgeAnswer(text) {
  const value = text.toLowerCase();
  if (/какие.*(модульн|модел|линейк)|какие ибп|что есть в каталоге|какие серии/.test(value)) {
    return 'В каталоге PREORA UPSP представлены модульные серии MOD 20, MOD 25, MOD 30, MOD 50, MOD 100 и MOD FM (до 1 200 кВт на систему, параллельно до 4 800 кВА), моноблочные TM11, RM11, TM31, RM31, TM33 и RM33 (1–200 кВА) и промышленные ANA, ANR, NI, ND, CNG, ADP. Для точного подбора нужны мощность нагрузки, тип оборудования и условия площадки; могу помочь сориентироваться по линейке.';
  }
  if (/ква.*квт|квт.*ква|коэффициент мощности|полная и активная мощность/.test(value)) {
    return 'кВА — полная мощность, кВт — активная мощность; их связывает коэффициент мощности: кВт = кВА × PF. У ИТ-нагрузки PF обычно около 0,9–1,0, у двигателей и насосов он ниже, плюс возможны пусковые токи, поэтому выбирать ИБП только по одной цифре нельзя. Назовите мощность и тип оборудования — помогу сориентироваться, а точный расчёт подтвердит инженер.';
  }
  if (/модульн.*моноблоч|моноблоч.*модульн|чем отлича|в чем разниц/.test(value)) {
    return 'Модульная линейка PREORA UPSP MOD собирается из силовых модулей 10–100 кВт, поддерживает резервирование N+X и «горячую» замену, а параллельно заявлена до 4 800 кВА — это выбор для роста нагрузки и ЦОД. Моноблочные TM/RM — готовый корпус от 1 до 200 кВА, компактнее для серверной или производственного участка. Что важнее: запас на рост или минимальная площадь? Могу подобрать по нагрузке.';
  }
  if (/рассрочк|скидк|акци|оплат[аы] частями/.test(value)) {
    return 'Условия оплаты, скидок и рассрочки в публичном каталоге не опубликованы, поэтому не буду их выдумывать. Инженер подтвердит коммерческие условия после расчёта. Могу зафиксировать задачу и контакт.';
  }
  if (/сколько стоит|цен[аыу]|стоимост|бюджет|прайс/.test(value)) {
    return 'Публичного прайса нет: стоимость зависит от мощности, архитектуры, батарей, исполнения и условий поставки. Назовите мощность нагрузки и тип объекта — зафиксирую параметры, а инженер подготовит расчёт. Помощник не называет цену наугад.';
  }
  if (/для (сервер|офис|цод|медицин|производств|магазин|банк)/.test(value)) {
    const parsed = parsePower(text);
    if (parsed) {
      const load = parsed.value;
      if (load <= 10) {
        return `Для нагрузки около ${load} ${parsed.unit} в небольшой серверной или офисе обычно рассматривают моноблочные серии TM11/RM11 (1–10 кВт) или исполнения с повышенной защитой, если сеть нестабильна. Точную модель, батареи и цену подтверждает инженер после расчёта фаз, типа нагрузки и условий площадки. Могу зафиксировать параметры для инженера.`;
      }
      if (load <= 200) {
        const mono = PRODUCTS.filter((p) => p.categoryId === 'monoblock' && p.powerMin <= load && load <= p.powerMax);
        const modular = PRODUCTS.filter((p) => p.categoryId === 'modular' && p.powerMin <= load && load <= p.powerMax);
        const monoText = mono.length
          ? `Из моноблочных серий по диапазону подходят: ${mono.map((p) => `${p.name} (${p.rangeLabel}, ${p.placement.toLowerCase()})`).join(', ')}.`
          : 'Моноблочные серии в публичном каталоге этот диапазон не перекрывают.';
        const modularText = modular.length
          ? ` При необходимости масштабирования и резервирования N+X можно рассмотреть модульные: ${modular.map((p) => `${p.name} (${p.rangeLabel})`).join(', ')}.`
          : '';
        return `Для серверной или офиса с нагрузкой около ${load} ${parsed.unit}: ${monoText}${modularText} Выбор зависит от фаз, размещения, резервирования и пусковых токов; точную модель, число модулей, батареи и цену подтверждает инженер после расчёта. Могу зафиксировать параметры для инженера.`;
      }
      if (load <= 1200) {
        return `Для нагрузки около ${load} ${parsed.unit} обычно рассматривают модульные серии MOD 20–MOD 100 с резервированием N+X и горячей заменой модулей; возможны и промышленные исполнения при тяжёлых условиях сети. Точную конфигурацию, число модулей, батареи и цену подтверждает инженер после расчёта. Могу зафиксировать параметры для инженера.`;
      }
      if (load <= 4800) {
        return `Для нагрузки около ${load} ${parsed.unit} потребуется параллельная конфигурация модульных ИБП: в каталоге заявлено до 4 800 кВА при параллельной работе. Состав системы, резервирование и батареи рассчитывает инженер; без проекта такие решения не подбирают.`;
      }
    }
    return 'Для небольшой серверной или офиса обычно смотрят моноблочные TM/RM мощностью от 1 до 200 кВА, а для ЦОД и крупных объектов — модульные MOD с резервированием и запасом на рост. Точный выбор зависит от нагрузки, фазы и площадки. Назовите ожидаемую мощность в кВт или кВА — сориентирую по линейке.';
  }
  if (/n\+x|резервир/.test(value)) {
    return 'N+X — схема резервирования: часть силовых модулей находится в работе, а резервные включаются при отказе. В модульной линейке PREORA UPSP заявлены резервирование N+X, «горячая» замена модуля и параллельная работа до 4 800 кВА. Конкретную схему подтверждает инженер по расчёту нагрузки.';
  }
  if (/время автоном|автономи|батаре|акб/.test(value)) {
    return 'Время автономной работы зависит от мощности нагрузки и конфигурации батарей. В каталоге есть разные исполнения, а состав АКБ подбирается под задачу. Назовите нагрузку в кВт или кВА — зафиксирую параметры для расчёта.';
  }
  if (/срок постав|как быстро|сроки постав|доставк|достав/.test(value)) {
    return 'Срок поставки зависит от модели, конфигурации, наличия на складе и города. В открытом каталоге сроки не публикуются, поэтому не буду их выдумывать: инженер подтвердит срок после спецификации. Могу сохранить обращение.';
  }
  if (/гаранти|постгарант/.test(value)) {
    return 'На сайте ПРЕОРА заявлено гарантийное и постгарантийное обслуживание, а также собственный сервис. Точный гарантийный срок зависит от оборудования и договора — его подтвердит инженер.';
  }
  if (/сервис|обслужив|ремонт|диагност|пуско|налад|монтаж|проектир/.test(value)) {
    return 'ПРЕОРА выполняет пусконаладку, техническое обслуживание, диагностику и ремонт, проектирование и монтаж. Опишите, что требуется, и укажите город — зафиксирую заявку для инженера.';
  }
  return null;
}

function getStep(draft) {
  if (draft.readyForContact) return 'contact';
  if (!draft.intent) return 'intent';
  if (draft.intent === 'contact') return 'contact';
  if (draft.intent === 'selection') {
    if (!draft.loadKw) return 'load';
    if (!draft.productSlug) {
      if (!draft.placement) return 'placement';
      if (!draft.priority) return 'priority';
    }
    if (!draft.city) return 'city';
    return 'recommendation';
  }
  if (draft.intent === 'service') {
    if (!draft.serviceType) return 'service_type';
    if (!draft.city) return 'city';
    return 'recommendation';
  }
  return 'intent';
}

function loadPrompt(draft) {
  if (draft.productSlug) {
    const product = getProduct(draft.productSlug);
    return {
      text: `Какая ожидаемая мощность нагрузки для ${product.name}? Напишите число в кВт или кВА — например, «${product.powerMax >= 100 ? '200' : '10'} ${product.unit}». Если ещё не определились, можно позвать инженера.`,
      quickReplies: ['10 кВт', '100 кВт', '500 кВт', 'Позвать инженера'],
      recommendation: null,
    };
  }
  return {
    text: 'Какая ожидаемая мощность нагрузки? Напишите число в кВт или кВА — например, «200 кВт». Это предварительная оценка, точный расчёт сделает инженер.',
    quickReplies: ['10 кВт', '100 кВт', '500 кВт', 'Позвать инженера'],
    recommendation: null,
  };
}

function promptForStep(draft) {
  const step = getStep(draft);
  if (step === 'contact') {
    return { text: CONTACT_START_REPLY, quickReplies: [], showLeadForm: true, recommendation: null };
  }
  if (step === 'load') return { ...loadPrompt(draft), showLeadForm: false };
  if (step === 'placement') {
    return {
      text: 'Где планируете разместить ИБП? Это поможет отсечь неподходящее исполнение.',
      quickReplies: PLACEMENT_REPLIES,
      showLeadForm: false,
      recommendation: null,
    };
  }
  if (step === 'priority') {
    return {
      text: 'Что для вас важнее в решении?',
      quickReplies: PRIORITY_REPLIES,
      showLeadForm: false,
      recommendation: null,
    };
  }
  if (step === 'city') {
    return {
      text: 'В каком городе находится объект? Это нужно, чтобы направить обращение в ближайший офис.',
      quickReplies: CITY_REPLIES,
      showLeadForm: false,
      recommendation: null,
    };
  }
  if (step === 'service_type') {
    return {
      text: 'Уточните, пожалуйста, тип работ.',
      quickReplies: SERVICE_REPLIES,
      showLeadForm: false,
      recommendation: null,
    };
  }
  if (step === 'recommendation') return recommendationPrompt(draft);
  return { text: INITIAL_QUICK_REPLIES.join(' / '), quickReplies: INITIAL_QUICK_REPLIES, showLeadForm: false, recommendation: null };
}

function describeDraft(draft) {
  if (draft.intent === 'service') {
    return `Сервис: ${draft.serviceType || 'уточняется'}, город: ${draft.city || 'не указан'}.`;
  }
  return `Нагрузка: ${draft.loadKw ?? '—'} кВт, размещение: ${draft.placement || 'не указано'}, приоритет: ${draft.priority || 'не указан'}, город: ${draft.city || 'не указан'}.`;
}

export function recommend(draft) {
  const load = draft.loadKw;
  if (draft.intent !== 'selection' || !load) return { primary: null, alternatives: [], note: null };

  if (load > 4800) {
    return {
      primary: null,
      alternatives: [],
      note: 'Публично заявленный диапазон — до 1 200 кВт на систему и до 4 800 кВА при параллельном включении. Для такой нагрузки требуется индивидуальная проработка.',
    };
  }

  let pool = PRODUCTS.filter((p) => p.powerMin <= load && load <= p.powerMax);
  let note = null;
  let parallel = false;

  if (load > 1200) {
    pool = PRODUCTS.filter((p) => p.slug === 'preora-upsp-mod-100');
    parallel = true;
    note = 'Это потребует параллельной конфигурации: в каталоге заявлено до 4 800 кВА при параллельной работе модульных систем.';
  }

  let sourceFitNote = null;
  if (draft.sourceProduct && getProduct(draft.sourceProduct) && load <= 4800) {
    const selected = getProduct(draft.sourceProduct);
    const selectedFits = selected.powerMin <= load && load <= selected.powerMax;
    if (selectedFits || (parallel && selected.slug === 'preora-upsp-mod-100')) {
      pool = [selected, ...pool.filter((p) => p.slug !== selected.slug)];
    } else {
      sourceFitNote = `Модель ${selected.name} рассчитана на ${selected.rangeLabel} и не перекрывает нагрузку ${load} ${draft.loadUnit || 'кВт'} — ниже варианты из каталога, которые стоит рассмотреть.`;
    }
  }

  const withoutPlacement = pool;
  if (draft.placement === 'Стоечное') {
    pool = pool.filter((p) => p.placement === 'Стоечное');
    if (!pool.length) {
      pool = withoutPlacement;
      note = 'В стоечном исполнении в публичном каталоге заявлены серии до 40 кВт. Для этой мощности потребуется другое исполнение — уточним у инженера.';
    }
  } else if (draft.placement === 'Напольное') {
    const floor = pool.filter((p) => p.placement !== 'Стоечное');
    if (floor.length) pool = floor;
  }

  if (!pool.length) {
    return {
      primary: null,
      alternatives: [],
      note: `Для нагрузки ${load} ${draft.loadUnit || 'кВт'} в публичном каталоге нет однозначного соответствия — инженер проверит конфигурацию.`,
    };
  }

  const scored = pool.map((p) => {
    let score = Math.abs(p.powerMax - load) / 1000;
    if (draft.priority === 'Масштабирование') score += p.categoryId === 'modular' ? -2 : 1;
    if (draft.priority === 'Промышленное исполнение') score += p.categoryId === 'industrial' ? -2 : 1;
    if (draft.priority === 'Компактность') score += p.placement === 'Стоечное' ? -1.5 : 0.5;
    if (draft.priority === 'Надёжность') score += p.categoryId === 'industrial' && load >= 40 ? -0.6 : 0;
    if (draft.sourceProduct === p.slug) score -= 3;
    return { product: p, score };
  });
  scored.sort((a, b) => a.score - b.score);
  const primary = scored[0].product;
  const alternatives = scored
    .slice(1)
    .filter((x) => x.product.categoryId !== primary.categoryId || x.product.name !== primary.name)
    .slice(0, 2)
    .map((x) => x.product);

  if (parallel && primary) {
    note = 'Для мощности выше 1 200 кВт рассматривается параллельная конфигурация: производитель заявляет до 4 800 кВА. Точный состав подтверждает инженер.';
  } else if (sourceFitNote && primary) {
    note = [sourceFitNote, note].filter(Boolean).join(' ');
  }

  return { primary, alternatives, note };
}

function recommendationPrompt(draft) {
  if (draft.intent === 'service') {
    return {
      text: `Зафиксировал: ${draft.serviceType}, объект — ${draft.city}. Точный объём работ и сроки подтвердит инженер после уточнения модели ИБП и состояния оборудования. Подготовить обращение?`,
      quickReplies: [...CONTACT_REPLIES],
      showLeadForm: false,
      recommendation: { type: 'service', title: draft.serviceType, city: draft.city, note: null },
    };
  }
  const rec = recommend(draft);
  let text = '';
  if (rec.primary) {
    text = `По вашим данным предварительно подходит ${rec.primary.name} — ${rec.primary.rangeLabel}. ${rec.primary.summary}`;
    if (rec.alternatives.length) {
      text += ` Также можно рассмотреть: ${rec.alternatives.map((p) => `${p.name} (${p.rangeLabel})`).join(', ')}.`;
    }
  } else {
    text = rec.note || 'Не удалось однозначно подобрать модель по этим параметрам.';
  }
  if (rec.note && rec.primary) text += ` ${rec.note}`;
  text += ' Это предварительная рекомендация по публичному каталогу; точную конфигурацию, батареи, цену и срок подтвердит инженер. Подготовить заявку?';
  return {
    text,
    quickReplies: [...CONTACT_REPLIES, 'Изменить параметры'],
    showLeadForm: false,
    recommendation: {
      type: 'product',
      primary: rec.primary,
      alternatives: rec.alternatives,
      note: rec.note,
      city: draft.city,
    },
  };
}

function resetSelection(draft) {
  return {
    ...draft,
    loadKw: null,
    loadUnit: null,
    placement: null,
    priority: null,
    city: null,
    productSlug: null,
    readyForContact: false,
    recommended: false,
  };
}

function extractFields(text, draft) {
  const value = text.trim();
  const lower = value.toLowerCase();
  let recognized = false;
  const hadServiceIntent = draft.intent === 'service' && !draft.serviceType;
  const stepBefore = getStep(compactDraft(draft));

  if (/^изменить параметры|изменить параметры|начать заново|сброс/.test(lower)) {
    return { draft: resetSelection(draft), matched: true, reset: true };
  }

  if (/подготовить заявку|оставить заявку|получить кп|коммерческое предложение|связаться с инженером/.test(lower)) {
    return { draft: { ...draft, readyForContact: true }, matched: true, contact: true };
  }

  if (lower === 'позвать инженера' || lower === 'позвать инженера?' || /^(позвать инженера|нужен инженер|соедините)/.test(lower)) {
    return { draft: { ...draft, intent: draft.intent || 'contact', readyForContact: true }, matched: true, contact: true };
  }

  if (!draft.intent) {
    const intent = intentFromText(value);
    if (intent === 'contact') return { draft: { ...draft, intent: 'contact', readyForContact: true }, matched: true, contact: true };
    if (intent === 'service') draft = { ...draft, intent: 'service' };
    if (intent === 'selection' || intent === 'price') draft = { ...draft, intent: 'selection' };
    if (intent) recognized = true;
    if (intent === 'price' && /сколько стоит|цен|стоимост|прайс/.test(lower)) {
      // Ответ про цену будет добавлен в текст следующего вопроса.
      draft = { ...draft, priceExplained: true };
    }
  }

  if (draft.intent === 'service' && !draft.serviceType) {
    const serviceType = serviceTypeFrom(value);
    if (serviceType) {
      draft = { ...draft, serviceType };
      recognized = true;
    } else if (hadServiceIntent && getStep(draft) === 'service_type' && value.length >= 3 && value.length <= 120) {
      draft = { ...draft, serviceType: value };
      recognized = true;
    }
  }

  if (draft.intent === 'selection') {
    if (!draft.loadKw) {
      const parsed = parsePower(value);
      if (parsed) {
        draft = {
          ...draft,
          loadKw: parsed.value,
          loadUnit: parsed.unit,
          placement: draft.productSlug ? draft.placement : draft.placement,
          priority: draft.priority,
          priceExplained: undefined,
        };
        recognized = true;
      }
    }
    if (!draft.productSlug && draft.loadKw) {
      if (!draft.placement) {
        const placement = placementFrom(value);
        if (placement) {
          draft = { ...draft, placement };
          recognized = true;
        }
      }
      if (draft.placement && !draft.priority) {
        const priority = priorityFrom(value);
        if (priority) {
          draft = { ...draft, priority };
          recognized = true;
        }
      }
    }
  }

  if (draft.intent && draft.intent !== 'contact') {
    const city = normalizeCity(value);
    if (city && city !== draft.city) {
      draft = { ...draft, city };
      recognized = true;
    } else if (!draft.city && stepBefore === 'city' && value.length >= 2 && value.length <= 80) {
      draft = { ...draft, city: value };
      recognized = true;
    }
  }

  return { draft, matched: recognized };
}

/**
 * Главная точка входа сервера и unit-тестов.
 * @param {string} text
 * @param {Partial<ReturnType<typeof createInitialDraft>>} incomingDraft
 */
export function processMessage(text, incomingDraft = {}) {
  const value = String(text || '').trim().slice(0, 500);
  if (!value) {
    const draft = compactDraft(createInitialDraft(incomingDraft));
    const prompt = promptForStep(draft);
    return { ...prompt, draft };
  }
  let draft = compactDraft(createInitialDraft(incomingDraft));

  // Запрос о конкретной модели/серии: сразу показываем карточку и уточняем нагрузку.
  if (!draft.intent || (draft.intent === 'selection' && !draft.loadKw)) {
    const mentioned = findProductByText(value);
    if (mentioned) {
      const lower = value.toLowerCase();
      const priceRequest = /сколько стоит|цен[аыу]|стоимост|прайс|бюджет/.test(lower);
      const warrantyRequest = /гаранти/.test(lower);
      const extras = [];
      if (priceRequest) extras.push('Публичного прайса нет: стоимость зависит от конфигурации, батарей и условий поставки.');
      if (warrantyRequest) extras.push('Гарантийные условия зависят от оборудования и договора — их подтвердит инженер.');
      const nextDraft = {
        ...draft,
        intent: 'selection',
        productSlug: mentioned.slug,
        sourceProduct: mentioned.slug,
        recommended: false,
        readyForContact: false,
      };
      return {
        text: `${mentioned.name} — ${mentioned.rangeLabel} (${mentioned.subtitle}). ${mentioned.summary} ${mentioned.features.slice(0, 2).join('; ')}. ${extras.join(' ')}${extras.length ? ' ' : ''}Чтобы проверить, подходит ли модель, назовите ожидаемую мощность нагрузки в кВт или кВА. Точную конфигурацию, батареи, цену и срок подтвердит инженер.`,
        quickReplies: ['10 кВт', '100 кВт', '500 кВт', 'Позвать инженера'],
        draft: nextDraft,
        showLeadForm: false,
        recommendation: { type: 'product', primary: mentioned, alternatives: [], note: null, city: draft.city || null },
      };
    }
  }

  // Вопросы из базы знаний не должны превращаться в выбор мощности.
  if (!draft.intent) {
    const answer = knowledgeAnswer(value);
    const intent = intentFromText(value);
    const isPriceQuestion = /сколько стоит|цен[ауы]|стоимост|прайс|бюджет/.test(value.toLowerCase());
    const strongKnowledge =
      /чем отлича|в чем разниц|рассрочк|скидк|акци|оплат[аы] частями|какие.*(модульн|модел|линейк)|какие ибп|что есть в каталоге|какие серии|ква.*квт|квт.*ква|коэффициент мощности|какие.*(сервис|работ|услуг)|что входит в сервис/.test(value.toLowerCase()) ||
      /для (сервер|офис|цод|медицин|производств|магазин|банк)/.test(value.toLowerCase());
    if (answer && (!intent || strongKnowledge)) {
      return { text: answer, quickReplies: INITIAL_QUICK_REPLIES, draft, showLeadForm: false, recommendation: null };
    }
    if (isPriceQuestion && /^сколько стоит|^цена|^стоимость|^прайс/.test(value.toLowerCase())) {
      draft = { ...draft, intent: 'selection' };
      const prompt = promptForStep(draft);
      return {
        text: `${answer} ${prompt.text}`,
        quickReplies: prompt.quickReplies,
        draft,
        showLeadForm: prompt.showLeadForm,
        recommendation: prompt.recommendation,
      };
    }
  }

  // Прямой запрос контакта или КП обрабатываем до разбора мощности.
  if (/подготовить заявку|оставить заявку|получить кп|позвать инженера|нужен инженер|связаться/.test(value.toLowerCase())) {
    draft = { ...draft, intent: draft.intent || 'contact', readyForContact: true };
    draft.recommended = draft.intent === 'selection' || draft.intent === 'service';
    const prompt = promptForStep(draft);
    return { ...prompt, draft, recommendation: null };
  }

  if (draft.recommended && !/изменить параметры|начать заново|сброс/.test(value.toLowerCase())) {
    if (/^(да|подготов|оформ|заявк)/.test(value.toLowerCase())) {
      draft = { ...draft, readyForContact: true };
      return { ...promptForStep(draft), draft, recommendation: null };
    }
    const answer = knowledgeAnswer(value);
    if (answer) return { text: answer, quickReplies: [...CONTACT_REPLIES, 'Изменить параметры'], draft, showLeadForm: false, recommendation: recommendationPrompt(draft).recommendation };
  }

  const extracted = extractFields(value, draft);
  draft = extracted.draft;

  if (extracted.reset) {
    const prompt = promptForStep(draft);
    return { ...prompt, draft, recommendation: null };
  }
  if (draft.readyForContact) {
    const prompt = promptForStep(draft);
    return { ...prompt, draft, recommendation: null };
  }

  const step = getStep(draft);

  // Если пользователь задал вопрос на любом шаге и мы не извлекли данные — отвечаем по базе знаний.
  if (!extracted.matched && step !== 'intent') {
    const answer = knowledgeAnswer(value);
    if (answer) {
      const prompt = step === 'recommendation' ? recommendationPrompt(draft) : promptForStep(draft);
      return {
        text: `${answer} ${prompt.text}`,
        quickReplies: step === 'recommendation' ? [...CONTACT_REPLIES, 'Изменить параметры'] : prompt.quickReplies,
        draft,
        showLeadForm: false,
        recommendation: prompt.recommendation || null,
      };
    }
  }

  if (!draft.intent) {
    const answer = knowledgeAnswer(value);
    return {
      text: answer || 'Уточните, пожалуйста: вам нужно подобрать ИБП, обсудить сервис или связаться с инженером?',
      quickReplies: INITIAL_QUICK_REPLIES,
      draft,
      showLeadForm: false,
      recommendation: null,
    };
  }

  if (step === 'recommendation') {
    if (draft.recommended) {
      // Повторно в рекомендацию не уходим: либо отвечаем на вопрос, либо мягко возвращаем к действию.
      const answer = knowledgeAnswer(value);
      if (answer) return { text: answer, quickReplies: [...CONTACT_REPLIES, 'Изменить параметры'], draft, showLeadForm: false, recommendation: null };
      return {
        text: 'Чтобы двигаться дальше, подготовьте заявку для инженера или измените параметры подбора.',
        quickReplies: [...CONTACT_REPLIES, 'Изменить параметры'],
        draft,
        showLeadForm: false,
        recommendation: null,
      };
    }
    const prompt = recommendationPrompt(draft);
    draft = {
      ...draft,
      recommended: true,
      productSlug: draft.productSlug || prompt.recommendation?.primary?.slug || null,
    };
    let prefix = '';
    if (draft.priceExplained) prefix = 'Публичного прайса нет: стоимость зависит от конфигурации. ';
    delete draft.priceExplained;
    return { ...prompt, text: prefix + prompt.text, draft, recommendation: prompt.recommendation };
  }

  const prompt = promptForStep(draft);
  let prefix = '';
  if (draft.priceExplained) {
    prefix = 'Публичного прайса нет: стоимость зависит от мощности, конфигурации батарей и условий поставки. ';
    delete draft.priceExplained;
  }
  return { ...prompt, text: prefix + prompt.text, draft, recommendation: prompt.recommendation || null };
}

export function getQuickRepliesForStep(draft) {
  return promptForStep(compactDraft(createInitialDraft(draft))).quickReplies;
}

export function summarizeDraft(draft) {
  return describeDraft(compactDraft(createInitialDraft(draft)));
}

export function getCategoryLabel(categoryId) {
  return getCategory(categoryId)?.shortName || categoryId;
}
