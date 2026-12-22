import express from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { COMPANY, PRODUCTS, SITE_URL } from '../shared/catalog.js';
import { processMessage, summarizeDraft, createInitialDraft } from '../shared/assistant.js';
import { KNOWLEDGE_STATS } from '../shared/knowledge.js';
import { retrieveKnowledge } from '../shared/retrieval.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

const WORKING_TIMEZONE = 'Europe/Moscow';
const WORKING_HOURS = { startHour: 9, endHour: 18, label: 'Ежедневно, 9:00–18:00 (МСК)' };

export function isAfterHours(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: WORKING_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const minutes = hour * 60 + minute;
  return !(minutes >= WORKING_HOURS.startHour * 60 && minutes < WORKING_HOURS.endHour * 60);
}

function moscowTime(date = new Date()) {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: WORKING_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function redactPII(text) {
  return String(text || '')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email скрыт]')
    .replace(/(?:\+?7|8)?[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}\b/g, '[телефон скрыт]');
}

/** Убирает markdown-разметку из ответа локальной модели, сохраняя абзацы и списки. */
export function cleanLlmText(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '— ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 1800);
}

/**
 * Страховка для рекомендаций: если модель назвала линейку/модель или советует выбор,
 * но забыла оговорку о подтверждении инженером — добавляем её детерминированно.
 */
export function withAdvisoryCaveat(text) {
  const value = String(text || '').trim();
  if (!value) return value;
  const advisory = /PREORA|MOD\s?\d|TM\s?\d|RM\s?\d|ANA|ANR|ADP|CNG|подходит|рекоменд|рассмотреть|выбирайте|стоимост|цен[аыу]|ИБП/i.test(value);
  const hasCaveat = /инженер|расч[её]т|подтверд|конфигурац|прайс/i.test(value);
  if (advisory && !hasCaveat) {
    return `${value} Точную конфигурацию, батареи, цену и срок подтверждает инженер после расчёта.`;
  }
  return value;
}

const draftSchema = z
  .object({
    intent: z.enum(['selection', 'service', 'contact']).nullable().optional(),
    loadKw: z.number().min(0.1).max(100000).nullable().optional(),
    loadUnit: z.string().max(8).nullable().optional(),
    placement: z.string().max(40).nullable().optional(),
    priority: z.string().max(60).nullable().optional(),
    productSlug: z.string().max(80).nullable().optional(),
    city: z.string().max(80).nullable().optional(),
    serviceType: z.string().max(120).nullable().optional(),
    readyForContact: z.boolean().optional(),
    recommended: z.boolean().optional(),
    sourceProduct: z.string().max(80).nullable().optional(),
  })
  .strip();

const leadSchema = z
  .object({
    name: z.string().trim().min(2, 'Укажите имя').max(120, 'Слишком длинное имя'),
    phone: z
      .string()
      .trim()
      .min(6, 'Укажите телефон')
      .max(30, 'Слишком длинный номер')
      .refine((value) => {
        const digits = value.replace(/\D/g, '');
        return digits.length >= 10 && digits.length <= 15;
      }, 'Проверьте номер телефона'),
    company: z.string().trim().max(160).optional().default(''),
    email: z.union([z.literal(''), z.string().trim().email('Проверьте email').max(160)]).optional().default(''),
    comment: z.string().trim().max(1500).optional().default(''),
    consent: z.literal(true, { errorMap: () => ({ message: 'Нужно согласие на обработку данных' }) }),
    source: z.enum(['assistant', 'modal', 'product', 'contacts']).default('modal'),
    city: z.string().trim().max(80).optional().default(''),
    productSlug: z.string().trim().max(80).optional().default(''),
    draft: draftSchema.optional(),
    page: z.string().max(300).optional().default('/'),
    website: z.string().max(200).optional().default(''),
  })
  .strip();

const assistantSchema = z
  .object({
    messages: z
      .array(
        z
          .object({
            role: z.enum(['user', 'assistant']),
            content: z.string().trim().min(1).max(1200),
          })
          .strict(),
      )
      .min(1)
      .max(30),
    draft: draftSchema.optional().default({}),
  })
  .strict();

class LeadStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.queue = Promise.resolve();
  }

  async append(record) {
    this.queue = this.queue.then(async () => {
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      await fs.appendFile(this.filePath, JSON.stringify(record) + '\n', { encoding: 'utf8', mode: 0o600 });
    });
    await this.queue;
  }

  async all() {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      return raw
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line))
        .filter((item) => item.type !== 'delivery');
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      throw error;
    }
  }
}

function createRateLimiter({ windowMs, max }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const entry = hits.get(key);
    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'Слишком много запросов. Попробуйте немного позже.' });
    }
    return next();
  };
}

function buildSystemPrompt(draft, retrieved = []) {
  const lines = PRODUCTS.map(
    (p) =>
      `- ${p.name} — ${p.rangeLabel} (${p.subtitle}); исполнение: ${p.placement}; особенности: ${p.features.join('; ')}.`,
  );
  const knowledgeBlock = retrieved.length
    ? [
        'Релевантные фрагменты базы знаний ПРЕОРА (приоритетный источник фактов; используй их и не противоречь им):',
        ...retrieved.map(
          (chunk, index) => `[${index + 1}] (${chunk.type}/${chunk.id}) ${chunk.title} — ${chunk.source || chunk.type}\n${chunk.text}`,
        ),
      ]
    : ['Релевантные фрагменты базы знаний не найдены: опирайся только на общий каталог и честно скажи, если данных недостаточно.'];
  return [
    'Ты — старший консультант-продавец и инженерный эксперт компании ПРЕОРА (Россия): источники бесперебойного питания, электроника и промышленная электрическая инфраструктура. Ты помогаешь посетителю сайта до обращения к инженеру.',
    'Твоя задача: коротко и по делу ответить на вопрос, помочь клиенту принять взвешенное решение и предложить следующий шаг: подбор по нагрузке, передачу задачи инженеру или заявку. Пиши на русском, 2–5 предложений, простым и точным языком, без давления и лести. Не используй markdown-разметку (**жирный**, ##, таблицы); если перечисляешь модели, пиши каждую с новой строки через тире.',
    'Позиционирование компании: ПРЕОРА — партнёр по бесперебойности, а не подрядчик и не просто поставщик. Подчёркивай партнёрский подход и долгосрочную ответственность за результат, но без лести, давления и неподтверждённых обещаний.',
    'Как эксперт: объясняй термины через пользу для клиента, разделяй общие инженерные принципы и факты о продукции PREORA. Если для рекомендации не хватает данных, задай один короткий уточняющий вопрос (например, мощность нагрузки в кВт или кВА, тип оборудования, нужна ли автономия). Не давай инструкций по работам под напряжением, самостоятельному вскрытию или ремонту ИБП; сложные проектные решения передавай инженеру.',
    'Как продавец: не дави и не выдумывай скидки, наличие или сроки. При интересе к модели коротко объясни, для каких задач она подходит, и предложи проверить её по нагрузке или получить расчёт у инженера. При вопросе «что выбрать» сравни 1–2 линейки по делу и назови, каких данных не хватает для точного вывода.',
    'Термины и единицы: кВА — киловольт-ампер, полная мощность; кВт — киловатт, активная мощность; кВт·ч — киловатт-час, энергия. Не называй кВА «киловаттом» или «киловатт-часом» и не путай эти величины. Если спрашивают, какие модели есть в каталоге, перечисли конкретные названия из контекста: модульные MOD 20, MOD 25, MOD 30, MOD 50, MOD 100, MOD FM; моноблочные TM11, RM11, TM31, RM31, TM33, RM33; промышленные ANA, ANR, NI, ND, CNG, ADP. Если вопрос о сервисе — перечисли пусконаладку, техническое обслуживание, диагностику и ремонт, проектирование и монтаж. Называй только те модели, которые подходят по диапазону мощности из контекста; не предлагай TM11/RM11 для нагрузок выше 10 кВт.',
    'СТРОГИЕ ФАКТЫ. Опирайся только на сведения ниже и на сообщения пользователя. Не придумывай цены, наличие на складе, сроки поставки, срок гарантии, SLA, процент доступности, скидки, имена клиентов и технические параметры, которых нет в контексте.',
    'Не обещай отсутствие простоя и не называй гарантированный срок реакции инженера. Если данных не хватает, скажи об этом и предложи передать задачу инженеру.',
    'Помощник принимает сообщения круглосуточно, но инженеры работают по графику: ' + COMPANY.hours + '. Заявка, оставленная в нерабочее время, сохраняется и передаётся инженеру в рабочее время.',
    'Не запрашивай в чате паспортные данные, платёжные реквизиты или пароли. Для контакта предложи короткую форму заявки в панели помощника.',
    `Компания: ${COMPANY.name}, работает с ${COMPANY.since} года, телефон ${COMPANY.phone}, почта ${COMPANY.email}. На сайте заявлено более 1000 заказчиков и офисы в пяти городах.`,
    `Текущие параметры обращения: ${summarizeDraft(draft)}`,
    'Публичный каталог (данные сайта, не заменяют опросный лист):',
    ...lines,
    ...knowledgeBlock,
  ].join('\n');
}

function llmConfig(env = process.env) {
  const apiKey = env.LLM_API_KEY || env.OPENAI_API_KEY || '';
  const requestedBaseUrl = env.LLM_BASE_URL || '';
  const provider = (env.LLM_PROVIDER || '').toLowerCase();
  const localOllama =
    provider === 'ollama' ||
    env.LLM_LOCAL === '1' ||
    /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(requestedBaseUrl);
  if (!apiKey && !localOllama) return null;
  const baseUrl = (requestedBaseUrl || (localOllama ? 'http://127.0.0.1:11434/v1' : 'https://api.openai.com/v1')).replace(/\/$/, '');
  return {
    apiKey: apiKey || 'local-ollama',
    baseUrl,
    model: env.LLM_MODEL || (localOllama ? 'qwen2.5:3b' : 'gpt-4o-mini'),
    provider: localOllama ? 'ollama' : 'openai-compatible',
    local: localOllama,
    timeoutMs: localOllama ? 30000 : 9000,
  };
}

async function enhanceWithLlm({ messages, draft, engineReply, config, fetchImpl = fetch, retrieved = [] }) {
  const recent = messages.slice(-8).map((m) => ({ role: m.role, content: redactPII(m.content) }));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs || 9000);
  try {
    const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.25,
        top_p: 0.9,
        max_tokens: 420,
        messages: [
          { role: 'system', content: buildSystemPrompt(draft, retrieved) },
          ...recent,
          {
            role: 'system',
            content:
              'Черновик ответа сценарного помощника (учти его факты, ограничения и следующий шаг, но перепиши естественно и не противоречь базе знаний): ' +
              engineReply.text,
          },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`LLM HTTP ${response.status}`);
    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== 'string') return null;
    const cleaned = withAdvisoryCaveat(cleanLlmText(text));
    return cleaned || null;
  } finally {
    clearTimeout(timer);
  }
}

export function createApp(options = {}) {
  const env = options.env || process.env;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', false);
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'",
    );
    next();
  });
  app.use(express.json({ limit: '64kb' }));

  const dataDir = options.dataDir || env.DATA_DIR || path.join(ROOT, '.data');
  const store = new LeadStore(path.join(dataDir, 'leads.jsonl'));
  const ai = llmConfig(env);
  const fetchImpl = options.fetchImpl || fetch;
  const assistantLimiter = createRateLimiter({ windowMs: 60_000, max: 30 });
  const leadLimiter = createRateLimiter({ windowMs: 10 * 60_000, max: 10 });

  app.get('/api/health', (req, res) => {
    const now = new Date();
    res.json({
      status: 'ok',
      assistant: {
        aiEnabled: Boolean(ai),
        model: ai ? ai.model : null,
        provider: ai ? ai.provider : 'scenario',
        fallback: 'scenario',
        knowledgeChunks: KNOWLEDGE_STATS.total,
      },
      leads: { localStore: true, webhookConfigured: Boolean(env.LEAD_WEBHOOK_URL) },
      workingHours: {
        schedule: WORKING_HOURS.label,
        timezone: WORKING_TIMEZONE,
        afterHoursNow: isAfterHours(now),
        moscowTime: moscowTime(now),
      },
    });
  });

  app.post('/api/assistant', assistantLimiter, async (req, res) => {
    const parsed = assistantSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Проверьте параметры сообщения.' });
    }
    const { messages } = parsed.data;
    const last = [...messages].reverse().find((m) => m.role === 'user');
    const draft = { ...createInitialDraft(), ...parsed.data.draft };
    const engineReply = processMessage(last?.content || '', draft);
    let reply = engineReply;
    let aiUsed = false;
    if (ai) {
      const questionText = last?.content || '';
      const shouldEnhance =
        /\?|как |какие|какой|какая|какое|что такое|почему|зачем|можно ли|нужно ли|стоит ли|отлича|разниц|расскаж|подскаж|объясн|сравн|посовет|порекоменд|что лучше|подойд|для чего|где примен|гарант|срок|стоимост|цен|батаре|автоном|n\+x|кпд|ip\s?\d|дгу|генератор|байпас|трансформатор|фаз|нагрузк|мощност/i.test(
          questionText,
        );
      if (shouldEnhance && !engineReply.showLeadForm) {
        try {
          const retrieved = retrieveKnowledge(questionText, { limit: 5 });
          const enhanced = await enhanceWithLlm({
            messages,
            draft: engineReply.draft,
            engineReply,
            config: ai,
            fetchImpl,
            retrieved,
          });
          if (enhanced) {
            reply = { ...engineReply, text: enhanced };
            aiUsed = true;
          }
        } catch (error) {
          console.warn('[assistant] LLM недоступна, использован сценарный ответ:', error.message);
        }
      }
    }
    res.json({
      reply: {
        text: reply.text,
        quickReplies: reply.quickReplies || [],
        recommendation: reply.recommendation || null,
        showLeadForm: Boolean(reply.showLeadForm),
      },
      draft: reply.draft,
      meta: { aiUsed, mode: aiUsed ? 'llm' : 'scenario' },
    });
  });

  app.post('/api/leads', leadLimiter, async (req, res) => {
    const parsed = leadSchema.safeParse(req.body);
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      const first = Object.values(fieldErrors).flat().find(Boolean) || 'Проверьте поля формы.';
      return res.status(400).json({ error: first, fields: fieldErrors });
    }
    const data = parsed.data;
    // Скрытое honeypot-поле: бот получает нейтральный ответ, запись не создаётся.
    if (data.website) {
      return res.status(201).json({ id: null, saved: false, message: 'Спасибо!' });
    }

    const now = new Date();
    const afterHours = isAfterHours(now);
    const draft = data.draft ? { ...createInitialDraft(), ...data.draft } : null;
    const id = `PR-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const lead = {
      type: 'lead',
      id,
      createdAt: now.toISOString(),
      moscowTime: moscowTime(now),
      afterHours,
      source: data.source,
      page: data.page,
      name: data.name,
      phone: data.phone,
      phoneDigits: data.phone.replace(/\D/g, ''),
      company: data.company,
      email: data.email,
      comment: data.comment,
      city: data.city || draft?.city || '',
      productSlug: data.productSlug || draft?.sourceProduct || '',
      serviceType: draft?.serviceType || '',
      draft,
      dialogSummary: draft ? summarizeDraft(draft) : '',
      consent: { granted: true, at: now.toISOString(), policy: `${SITE_URL}/privacy-policy` },
      delivery: { channel: env.LEAD_WEBHOOK_URL ? 'webhook' : 'local', status: 'pending' },
    };
    try {
      await store.append(lead);
    } catch (error) {
      console.error('[leads] Не удалось сохранить заявку:', error.message);
      return res.status(503).json({ error: 'Не удалось сохранить обращение. Попробуйте ещё раз или позвоните нам.' });
    }

    let delivery = 'local';
    if (env.LEAD_WEBHOOK_URL) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const webhookResponse = await fetchImpl(env.LEAD_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(lead),
          signal: controller.signal,
        });
        if (!webhookResponse.ok) throw new Error(`HTTP ${webhookResponse.status}`);
        delivery = 'forwarded';
      } catch (error) {
        console.warn('[leads] Вебхук недоступен, заявка осталась в локальном хранилище:', error.message);
        delivery = 'pending';
      } finally {
        clearTimeout(timer);
      }
      await store.append({ type: 'delivery', leadId: id, at: new Date().toISOString(), delivery }).catch(() => {});
    }

    res.status(201).json({
      id,
      saved: true,
      createdAt: lead.createdAt,
      afterHours,
      delivery,
      message: afterHours
        ? 'Заявка сохранена. Сейчас нерабочее время — передадим её инженеру, когда начнётся рабочий день: ежедневно с 9:00 до 18:00 (МСК).'
        : 'Заявка сохранена. Передадим её инженеру в рабочее время: ежедневно с 9:00 до 18:00 (МСК).',
    });
  });

  if (options.serveStatic !== false) {
    if (options.staticDir) {
      app.use(express.static(options.staticDir));
    } else if (process.env.NODE_ENV === 'production') {
      const manifestPath = path.join(DIST, 'prerender-manifest.json');
      const spaFallback = path.join(DIST, '_spa.html');
      let prerenderedRoutes = new Set();
      try {
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
        prerenderedRoutes = new Set(Array.isArray(manifest.routes) ? manifest.routes : []);
      } catch {
        // Сборка без prerender всё ещё работает как обычное SPA.
      }
      if (prerenderedRoutes.size > 0) {
        app.use((req, res, next) => {
          if (req.method !== 'GET' || req.path.startsWith('/api/') || path.extname(req.path)) return next();
          const cleanPath = req.path === '/' ? '/' : req.path.replace(/\/+$/, '');
          if (!prerenderedRoutes.has(cleanPath)) return next();
          const file = cleanPath === '/' ? path.join(DIST, 'index.html') : path.join(DIST, cleanPath.replace(/^\//, ''), 'index.html');
          if (!existsSync(file)) return next();
          res.setHeader('Cache-Control', 'no-cache');
          return res.sendFile(file);
        });
      }
      app.use(
        express.static(DIST, {
          setHeaders(res, filePath) {
            if (filePath.includes(`${path.sep}assets${path.sep}`)) {
              res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            } else if (filePath.includes(`${path.sep}brand${path.sep}`)) {
              res.setHeader('Cache-Control', 'public, max-age=604800');
            } else if (filePath.endsWith('index.html')) {
              res.setHeader('Cache-Control', 'no-cache');
            }
          },
        }),
      );
      app.get('/{*splat}', (req, res, next) => {
        if (req.path.startsWith('/api/')) return next();
        res.setHeader('Cache-Control', 'no-cache');
        const fallback = existsSync(spaFallback) ? spaFallback : path.join(DIST, 'index.html');
        if (prerenderedRoutes.size > 0) return res.status(404).sendFile(fallback);
        return res.sendFile(fallback);
      });
    }
  }

  app.use('/api', (req, res) => res.status(404).json({ error: 'Метод API не найден.' }));
  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    if (error?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Некорректный JSON в запросе.' });
    }
    console.error('[server] Внутренняя ошибка:', error.message);
    return res.status(500).json({ error: 'Внутренняя ошибка сервера.' });
  });
  return app;
}

export async function startServer() {
  const port = Number(process.env.PORT || 8787);
  const host = process.env.HOST || '127.0.0.1';
  const app = createApp();
  return new Promise((resolve) => {
    const server = app.listen(port, host, () => {
      console.log(`Preora API and site: http://${host}:${port}`);
      resolve(server);
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startServer().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

export { buildSystemPrompt, enhanceWithLlm, llmConfig, LeadStore };
