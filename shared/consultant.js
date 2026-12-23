/**
 * Инженерный брифинг клиента и предварительный расчёт.
 * Чистые функции без DOM/сети: используются сервером, клиентом и тестами.
 * Предварительный расчёт — не коммерческое предложение и не проектное решение.
 */
import { PRODUCTS } from './catalog.js';
import { normalizeCity } from './assistant.js';

export const BRIEF_STRING_FIELDS = [
  'object',
  'loadType',
  'phases',
  'autonomy',
  'redundancy',
  'placement',
  'generator',
  'network',
  'siteConditions',
  'city',
  'timeline',
  'notes',
];

export const BRIEF_NUMBER_FIELDS = ['loadKw', 'loadKva', 'powerFactor'];

const EMPTY = Object.freeze({
  object: '',
  loadKw: null,
  loadKva: null,
  powerFactor: null,
  loadType: '',
  phases: '',
  autonomy: '',
  redundancy: '',
  placement: '',
  generator: '',
  network: '',
  siteConditions: '',
  city: '',
  timeline: '',
  notes: '',
});

const cleanText = (value, maxLength = 600) =>
  String(value ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);

const isEmptyAnswer = (value) =>
  /^(?:не\s*известно|не\s*указано|не\s*знаю|нет\s*данных|не\s*определено|unknown|n\/?a|none|null|[-—–_.]+)$/i.test(value.trim());

const CITY_START =
  /^(?:москв|санкт-петербург|петербург|новосибирск|краснодар|владивосток|казан|екатеринбург|нижн|самар|ростов|уфа|красноярск|воронеж|перм|волгоград|омск|тюмен|челяб|саратов|тольятти|иркутск|барнаул|ульяновск|хабаровск|ярославл|владикавказ|махачкал|томск|оренбург|кемерово|рязан|астрахан|пенз|липецк|киров|чебоксар|калининград|курск|сочи|ставропол|тул|ижевск|магнитогорск|новокузнецк|симферопол|севастопол|саранск|тамбов|владимир|белгород|сургут|чита|калуга|смоленск|волжск|курган|орел|архангельск|череповец|вологда|мурманск|петрозаводск|кострома|салехард|сыктывкар)/i;

function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const normalized = value.replace(/\s/g, '').replace(',', '.').replace(/[^\d.-]/g, '');
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function createEmptyBrief() {
  return { ...EMPTY };
}

/** Нормализует и объединяет обновления брифинга, не затирая уже известные поля пустыми значениями. */
export function normalizeBrief(input = {}, base = null) {
  const result = { ...EMPTY, ...(base && typeof base === 'object' ? base : {}) };
  if (!input || typeof input !== 'object') return result;

  for (const field of BRIEF_STRING_FIELDS) {
    if (!(field in input)) continue;
    const value = cleanText(input[field], field === 'notes' ? 1200 : 220);
    if (value && !isEmptyAnswer(value)) result[field] = value;
  }
  if (result.placement && CITY_START.test(result.placement)) result.placement = '';
  for (const field of BRIEF_NUMBER_FIELDS) {
    if (!(field in input)) continue;
    const value = toNumber(input[field]);
    if (value === null) continue;
    if (field === 'loadKw' || field === 'loadKva') {
      if (value >= 0.1 && value <= 100000) result[field] = Math.round(value * 100) / 100;
    } else if (field === 'powerFactor') {
      if (value >= 0.1 && value <= 1) result[field] = Math.round(value * 1000) / 1000;
    }
  }
  return result;
}

/**
 * Дополнительная проверка извлечений LLM по исходному тексту сообщения и документов:
 * не даём модели принимать кВт за кВА, путать город с размещением и терять единицы автономии.
 */
export function enrichBriefFromText(briefInput = {}, text = '', docsText = '') {
  const brief = normalizeBrief(briefInput);
  const originalText = String(text || '');
  const combined = `${originalText} ${String(docsText || '')}`.toLowerCase();
  const kvaMention = /(?:^|[^а-яёa-z])ква(?![а-яёa-z])|kva|киловольт/.test(combined);
  const kwMention = /(?:^|[^а-яёa-z])квт(?![а-яёa-z])|(?:^|[^a-z])kw(?![a-z])|киловатт/.test(combined);
  const powerMatch = originalText.match(/(\d+(?:[.,]\d+)?)\s*(квт|ква|kw|kva)(?![а-яёa-z])/i);
  if (powerMatch) {
    const powerValue = Number(powerMatch[1].replace(',', '.'));
    if (Number.isFinite(powerValue) && powerValue >= 0.1 && powerValue <= 100000) {
      if (/ква|kva/i.test(powerMatch[2])) {
        brief.loadKva = powerValue;
        if (brief.loadKw === powerValue) brief.loadKw = null;
      } else {
        brief.loadKw = powerValue;
        if (brief.loadKva === powerValue) brief.loadKva = null;
      }
    }
  }
  if (brief.loadKw !== null && brief.loadKva !== null && brief.powerFactor === null) {
    if (!kvaMention && kwMention) brief.loadKva = null;
    else if (!kwMention && kvaMention) brief.loadKw = null;
    else if (brief.loadKva === brief.loadKw && !kvaMention) brief.loadKva = null;
  }
  const autoForward = combined.match(/(\d+(?:[.,]\d+)?)\s*(минут[аы]?|час(?:а|ов)?|ч\.)\b/);
  const autoReverse = combined.match(/(минут[аы]?|час(?:а|ов)?|ч\.)\s+на\s+(\d+(?:[.,]\d+)?)/);
  const autonomyText = autoForward
    ? `${autoForward[1]} ${autoForward[2]}`
    : autoReverse
      ? `${autoReverse[2]} ${autoReverse[1]}`
      : null;
  if (autonomyText && (!brief.autonomy || /^\d+(?:[.,]\d+)?$/.test(brief.autonomy))) {
    brief.autonomy = autonomyText;
  }
  if (!brief.city) {
    const city = normalizeCity(originalText) || normalizeCity(docsText);
    if (city) brief.city = city;
  }
  if (!brief.placement) {
    if (/стойк|rack|19\s*дюйм|в шкаф/i.test(combined)) brief.placement = 'в стойке';
    else if (/напольн|на полу|floor/i.test(combined)) brief.placement = 'напольное размещение';
    else if (/отдельн\w*\s+помещен|в помещени/i.test(combined)) brief.placement = 'в отдельном помещении';
  }
  if (/^серверн/i.test(brief.loadType) || /^серверн/i.test(brief.object) && !brief.object) {
    if (!brief.object) brief.object = 'серверная';
  }
  if (!brief.object) {
    const objectMatch = combined.match(/серверн\w*|цод|дата-центр\w*|офис\w*|производств\w*|магазин\w*|медицин\w*|банк\w*|склад\w*|ритейл\w*/);
    if (objectMatch) {
      const raw = objectMatch[0];
      brief.object = /серверн/.test(raw)
        ? 'серверная'
        : /цод|дата-центр/.test(raw)
          ? 'ЦОД'
          : /офис/.test(raw)
            ? 'офис'
            : /производств/.test(raw)
              ? 'производство'
              : /магазин|ритейл|склад/.test(raw)
                ? 'магазин / склад'
                : /медицин/.test(raw)
                  ? 'медицинский центр'
                  : 'банк';
    }
  }
  if (brief.loadType === 'серверная') brief.loadType = 'серверы и ИТ-оборудование';
  if (!brief.loadType && /сервер|цод|стойк|схд|ит-оборуд/i.test(`${brief.object} ${combined}`)) {
    brief.loadType = 'серверы и ИТ-оборудование';
  }
  if (!brief.phases) {
    if (/3\s*\/\s*3|тр[её]хфаз|три\s+фаз|3\s+фаз/i.test(combined)) brief.phases = 'трёхфазная сеть (уточнить схему входа/выхода)';
    else if (/1\s*\/\s*1|однофаз/i.test(combined)) brief.phases = 'однофазная сеть';
    else if (/3\s*\/\s*1/i.test(combined)) brief.phases = '3/1 (трёхфазный вход, однофазный выход)';
  }
  if ((!brief.generator || /^есть\b/i.test(brief.generator)) && /дгу|дизел[ьн]?\w*\s*генератор|генератор/i.test(combined)) {
    const seconds = combined.match(/(\d+)\s*секунд|секунд\w*\s*(?:за|через|примерно|около)?\s*(\d+)/);
    const delay = seconds ? seconds[1] || seconds[2] : null;
    if (delay) brief.generator = `есть, запуск примерно ${delay} с`;
    else if (!brief.generator) brief.generator = 'есть (время запуска уточнить)';
  }
  if (!brief.redundancy && /n\s*\+\s*x|n\s*\+\s*1|резерв/i.test(combined)) {
    const reserve = combined.match(/n\s*\+\s*x|n\s*\+\s*1/);
    brief.redundancy = reserve ? reserve[0].toUpperCase().replace(/\s+/g, '') : 'нужно резервирование (уточнить схему)';
  }
  if (brief.placement && CITY_START.test(brief.placement)) brief.placement = '';
  return brief;
}

export function mergeBrief(previous = {}, update = {}) {
  return normalizeBrief(update, normalizeBrief(previous));
}

/** Переносит детерминированно извлечённые старые поля draft в новый брифинг. */
export function briefFromDraft(draft = {}) {
  const brief = normalizeBrief(draft.brief);
  if (brief.loadKw === null && typeof draft.loadKw === 'number' && Number.isFinite(draft.loadKw)) {
    brief.loadKw = Math.round(draft.loadKw * 100) / 100;
  }
  if (!brief.city && typeof draft.city === 'string' && draft.city.trim()) brief.city = cleanText(draft.city, 220);
  if (!brief.placement && typeof draft.placement === 'string' && draft.placement.trim()) {
    const map = { rack: 'в стойке', floor: 'напольное размещение', room: 'отдельное помещение' };
    brief.placement = map[draft.placement] || cleanText(draft.placement, 220);
  }
  if (typeof draft.serviceType === 'string' && draft.serviceType.trim() && !brief.notes) {
    brief.notes = `Сервисная задача: ${cleanText(draft.serviceType, 400)}`;
  }
  return brief;
}

/** Обновляет legacy-поля draft по брифингу, чтобы сохранить совместимость с формой и заявкой. */
export function briefToLegacyDraft(draft = {}, brief = {}) {
  const next = {};
  if (typeof brief.loadKw === 'number' && brief.loadKw > 0) {
    next.loadKw = brief.loadKw;
    next.loadUnit = 'кВт';
  }
  if (brief.city) next.city = brief.city;
  if (!draft.intent && (brief.object || brief.loadKw || brief.notes)) next.intent = draft.serviceType ? 'service' : 'selection';
  return next;
}

/** Извлекает контактные подсказки из свободного текста, не сохраняя их автоматически как согласие. */
export function extractContactHints(text = '') {
  const value = String(text || '');
  const hints = {};
  const email = value.match(/\b[A-Z0-9._%+-]{2,}@[A-Z0-9.-]+\.[A-Z]{2,}\b/i);
  if (email) hints.email = email[0].slice(0, 160);
  const phone = value.match(/(?:\+?7|8)?[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}\b/);
  if (phone) {
    const digits = phone[0].replace(/\D/g, '');
    if (digits.length >= 10 && digits.length <= 15) hints.phone = phone[0].replace(/\s+/g, ' ').trim().slice(0, 30);
  }
  const name =
    value.match(/(?:меня\s+зовут|зовут|мо[её]\s+имя)\s+([А-ЯЁA-Z][а-яёa-z-]+(?:\s+[А-ЯЁA-Z][а-яёa-z-]+){0,2})/i) ||
    value.match(/(?:^|[,.;]\s*)я\s+([А-ЯЁ][а-яё-]{2,}(?:\s+[А-ЯЁ][а-яё-]+)?)(?=[,.;\s]|$)/);
  if (name?.[1]) hints.name = cleanText(name[1], 120);
  return hints;
}

export function summarizeBrief(brief = {}) {
  const b = normalizeBrief(brief);
  const parts = [];
  if (b.object) parts.push(`Объект: ${b.object}`);
  if (b.loadKw !== null) parts.push(`Нагрузка: ${b.loadKw} кВт`);
  if (b.loadKva !== null) parts.push(`Полная мощность: ${b.loadKva} кВА`);
  if (b.powerFactor !== null) parts.push(`Коэффициент мощности: ${b.powerFactor}`);
  if (b.loadType) parts.push(`Тип нагрузки: ${b.loadType}`);
  if (b.phases) parts.push(`Фазы: ${b.phases}`);
  if (b.autonomy) parts.push(`Автономия: ${b.autonomy}`);
  if (b.redundancy) parts.push(`Резервирование: ${b.redundancy}`);
  if (b.placement) parts.push(`Размещение: ${b.placement}`);
  if (b.generator) parts.push(`ДГУ: ${b.generator}`);
  if (b.network) parts.push(`Сеть: ${b.network}`);
  if (b.siteConditions) parts.push(`Площадка: ${b.siteConditions}`);
  if (b.city) parts.push(`Город: ${b.city}`);
  if (b.timeline) parts.push(`Сроки: ${b.timeline}`);
  if (b.notes) parts.push(`Примечания: ${b.notes}`);
  return parts.join('; ');
}

/**
 * Предварительный расчёт по публичному каталогу.
 * Не выбирает окончательную модель: показывает подходящие по диапазону серии,
 * отмечает допущения и список недостающих данных для старшего инженера.
 */
export function buildPreliminary(briefInput = {}, documents = []) {
  const brief = normalizeBrief(briefInput);
  const docs = Array.isArray(documents) ? documents : [];
  const docsWithText = docs.filter((doc) => doc && doc.status === 'parsed' && doc.excerpt);
  const assumptions = [];
  let loadKw = brief.loadKw;
  let loadKva = brief.loadKva;

  if (loadKw === null && loadKva !== null && brief.powerFactor !== null) {
    loadKw = Math.round(loadKva * brief.powerFactor * 100) / 100;
    assumptions.push(`Активная мощность оценена как ${loadKva} кВА × ${brief.powerFactor} = ${loadKw} кВт.`);
  }
  if (loadKva === null && loadKw !== null && brief.powerFactor !== null) {
    loadKva = Math.round((loadKw / brief.powerFactor) * 100) / 100;
    assumptions.push(`Полная мощность оценена как ${loadKw} кВт / ${brief.powerFactor} = ${loadKva} кВА.`);
  }

  const candidates = [];
  const seen = new Set();
  const addCandidate = (product, matchedBy) => {
    if (seen.has(product.slug)) return;
    seen.add(product.slug);
    candidates.push({
      slug: product.slug,
      name: product.name,
      categoryId: product.categoryId,
      rangeLabel: product.rangeLabel,
      placement: product.placement,
      unit: product.unit,
      matchedBy,
    });
  };
  if (loadKw !== null) {
    PRODUCTS.filter((p) => p.unit === 'кВт' && p.powerMin <= loadKw && loadKw <= p.powerMax).forEach((p) => addCandidate(p, 'кВт'));
  }
  if (loadKva !== null) {
    PRODUCTS.filter((p) => p.unit === 'кВА' && p.powerMin <= loadKva && loadKva <= p.powerMax).forEach((p) => addCandidate(p, 'кВА'));
  }
  candidates.sort((a, b) => {
    const span = (p) => {
      const product = PRODUCTS.find((item) => item.slug === p.slug);
      return product ? product.powerMax - product.powerMin : Number.MAX_SAFE_INTEGER;
    };
    return span(a) - span(b) || a.name.localeCompare(b.name);
  });

  const missing = [];
  if (!brief.object) missing.push('что именно защищаем: серверная, ЦОД, производство, магазин, медицинский центр и т. п.');
  if (loadKw === null && loadKva === null) missing.push('мощность нагрузки в кВт или кВА');
  if (!brief.autonomy && !brief.generator) missing.push('требуемое время автономии или наличие ДГУ и время её запуска');
  if (!brief.city) missing.push('город или населённый пункт объекта');
  if (!brief.loadType && !/сервер|цод|стойк|схд|ит-оборуд/i.test(brief.object)) missing.push('тип нагрузки: серверы, двигатели, кассы, смешанная и т. п.');
  if (docs.some((doc) => doc.status === 'no_text')) missing.push('текст из документа не извлечён — попросите клиента описать ключевые параметры словами или передайте файл инженеру');

  const groups = [...new Set(candidates.map((item) => item.categoryId))].map((categoryId) => {
    const names = candidates.filter((item) => item.categoryId === categoryId).map((item) => item.name);
    return { categoryId, names };
  });

  return {
    status: 'preliminary',
    requiresSeniorReview: true,
    createdAt: new Date().toISOString(),
    brief,
    effectiveLoadKw: loadKw,
    effectiveLoadKva: loadKva,
    candidates,
    groups,
    assumptions,
    missing,
    documents: {
      count: docs.length,
      parsed: docsWithText.length,
      names: docs.map((doc) => doc.name).filter(Boolean).slice(0, 5),
    },
    autonomyNote: brief.autonomy ? `Заявлено клиентом: ${brief.autonomy}.` : 'Время автономии не рассчитывалось: нужны требования клиента и параметры батарей.',
    note: 'Предварительный расчёт по публичному каталогу. Не является коммерческим предложением или проектом. Точную модель, число модулей, батареи, цену и срок подтверждает старший инженер после проверки и отдельной связи с клиентом.',
  };
}

/** Краткая сводка для формы заявки и сохранения в лиде. */
export function summarizeConsultation(draft = {}) {
  const brief = normalizeBrief(draft.brief);
  const preliminary = draft.preliminary && typeof draft.preliminary === 'object' ? draft.preliminary : buildPreliminary(brief, draft.documents);
  const briefText = summarizeBrief(brief);
  const candidates = Array.isArray(preliminary.candidates) ? preliminary.candidates.map((item) => `${item.name} (${item.rangeLabel})`) : [];
  const docs = Array.isArray(draft.documents) ? draft.documents.map((doc) => doc.name).filter(Boolean) : [];
  const lines = [];
  if (briefText) lines.push(briefText);
  if (candidates.length) lines.push(`Предварительно по диапазону: ${candidates.slice(0, 6).join(', ')}${candidates.length > 6 ? ' и др.' : ''}`);
  if (preliminary.missing?.length) lines.push(`Уточнить у клиента: ${preliminary.missing.slice(0, 4).join('; ')}`);
  if (docs.length) lines.push(`Документы: ${docs.join(', ')}`);
  lines.push('Предварительный расчёт передаётся старшему инженеру на проверку; финальное предложение готовится после связи с клиентом.');
  return lines.join('\n');
}

export function mergeContact(previous = null, hints = {}) {
  const next = previous && typeof previous === 'object' ? { ...previous } : {};
  for (const field of ['name', 'phone', 'email']) {
    const value = cleanText(hints?.[field], field === 'email' ? 160 : field === 'phone' ? 30 : 120);
    if (value) next[field] = value;
  }
  return next;
}
