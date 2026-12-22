import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildSystemPrompt, cleanLlmText, createApp, isAfterHours, redactPII, withAdvisoryCaveat } from '../../server/index.mjs';

const tempDirs: string[] = [];

async function setup(env: Record<string, string> = {}, fetchImpl?: typeof fetch) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'preora-api-test-'));
  tempDirs.push(dataDir);
  const app = createApp({ env, dataDir, serveStatic: false, fetchImpl });
  return { app, dataDir };
}

async function readLeads(dataDir: string) {
  try {
    const raw = await fs.readFile(path.join(dataDir, 'leads.jsonl'), 'utf8');
    return raw.split('\n').filter(Boolean).map((line) => JSON.parse(line));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

const validLead = {
  name: 'Тест Клиент',
  phone: '+7 (999) 000-00-01',
  company: 'QA-стенд',
  email: 'qa@example.com',
  comment: 'Синтетическая заявка для автотеста',
  consent: true,
  source: 'assistant',
  city: 'Москва',
  productSlug: 'preora-upsp-mod-fm',
  page: '/',
  draft: {
    intent: 'selection',
    loadKw: 100,
    placement: 'Напольное',
    priority: 'Масштабирование',
    city: 'Москва',
    productSlug: 'preora-upsp-mod-fm',
    recommended: true,
  },
};

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe('рабочие часы и приватность', () => {
  it('считает нерабочее время по Москве: 9:00–18:00 ежедневно', () => {
    expect(isAfterHours(new Date('2026-12-23T05:59:00Z'))).toBe(true); // 08:59 МСК
    expect(isAfterHours(new Date('2026-12-23T06:00:00Z'))).toBe(false); // 09:00 МСК
    expect(isAfterHours(new Date('2026-12-23T14:59:00Z'))).toBe(false); // 17:59 МСК
    expect(isAfterHours(new Date('2026-12-23T15:00:00Z'))).toBe(true); // 18:00 МСК
    expect(isAfterHours(new Date('2026-12-23T21:30:00Z'))).toBe(true); // 00:30 МСК
  });

  it('скрывает email и телефон перед отправкой текста во внешнюю LLM', () => {
    const text = 'Мой телефон +7 999 000-00-01 и почта test@example.com. Что такое N+X?';
    const redacted = redactPII(text);
    expect(redacted).not.toContain('test@example.com');
    expect(redacted).not.toContain('999 000-00-01');
    expect(redacted).toContain('[email скрыт]');
    expect(redacted).toContain('[телефон скрыт]');
    expect(redacted).toContain('N+X');
  });

  it('системный промпт LLM сохраняет партнёрское позиционирование и запреты на выдуманные условия', () => {
    const prompt = buildSystemPrompt({});
    expect(prompt).toContain('партнёр по бесперебойности, а не подрядчик');
    expect(prompt).toContain('Не придумывай цены');
    expect(prompt).toContain('Не обещай отсутствие простоя');
    expect(prompt).toContain('PREORA UPSP MOD 100');
    expect(prompt).toContain('9:00–18:00');
  });

  it('очищает markdown в ответе модели и гарантирует оговорку о подтверждении инженером', () => {
    const cleaned = cleanLlmText('**PREORA UPSP MOD 50** — до 800 кВт\n### Детали\n- резервирование N+X\n- горячая замена');
    expect(cleaned).toContain('PREORA UPSP MOD 50 — до 800 кВт');
    expect(cleaned).toContain('Детали');
    expect(cleaned).toContain('— резервирование N+X');
    expect(cleaned).not.toContain('**');
    expect(cleaned).not.toContain('###');
    expect(withAdvisoryCaveat('Рекомендую PREORA UPSP MOD 50 для серверной.')).toMatch(/подтверждает инженер после расчёта/);
    expect(withAdvisoryCaveat('Точную конфигурацию подтверждает инженер.')).toBe('Точную конфигурацию подтверждает инженер.');
    expect(withAdvisoryCaveat('')).toBe('');
  });
});

describe('GET /api/health', () => {
  it('сообщает режим помощника и график без секретов', async () => {
    const { app } = await setup();
    const response = await request(app).get('/api/health').expect(200);
    expect(response.body.status).toBe('ok');
    expect(response.body.assistant.aiEnabled).toBe(false);
    expect(response.body.assistant.fallback).toBe('scenario');
    expect(response.body.workingHours.timezone).toBe('Europe/Moscow');
    expect(typeof response.body.workingHours.afterHoursNow).toBe('boolean');
    expect(JSON.stringify(response.body)).not.toMatch(/api[_-]?key|secret|token/i);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('DENY');
    expect(response.headers['content-security-policy']).toContain("default-src 'self'");
    expect(response.headers['content-security-policy']).toContain("frame-ancestors 'none'");
  });
});

describe('POST /api/assistant', () => {
  it('возвращает сценарный ответ и обновлённый черновик', async () => {
    const { app } = await setup();
    const response = await request(app)
      .post('/api/assistant')
      .send({ messages: [{ role: 'user', content: 'Что такое N+X?' }], draft: {} })
      .expect(200);
    expect(response.body.reply.text).toMatch(/N\+X/);
    expect(response.body.meta).toEqual({ aiUsed: false, mode: 'scenario' });
    expect(Array.isArray(response.body.reply.quickReplies)).toBe(true);
  });

  it('отклоняет некорректную структуру сообщений', async () => {
    const { app } = await setup();
    await request(app).post('/api/assistant').send({ messages: [], draft: {} }).expect(400);
    await request(app).post('/api/assistant').send({ messages: [{ role: 'system', content: 'x' }] }).expect(400);
    await request(app).post('/api/assistant').send({ messages: [{ role: 'user', content: '' }] }).expect(400);
  });

  it('использует LLM, если ключ задан, и не отправляет во внешний сервис email/телефон', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: 'N+X — резервирование модулей. Точную схему подтвердит инженер.' } }] }),
    }));
    const { app } = await setup(
      { OPENAI_API_KEY: 'test-key', LLM_BASE_URL: 'https://llm.example.test/v1', LLM_MODEL: 'test-model' },
      fetchMock as unknown as typeof fetch,
    );
    const health = await request(app).get('/api/health').expect(200);
    expect(health.body.assistant.aiEnabled).toBe(true);
    expect(health.body.assistant.model).toBe('test-model');

    const response = await request(app)
      .post('/api/assistant')
      .send({
        messages: [
          { role: 'assistant', content: 'Здравствуйте! Чем помочь?' },
          { role: 'user', content: 'Что такое N+X? Мой телефон +7 999 000-00-01 и почта test@example.com' },
        ],
        draft: {},
      })
      .expect(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://llm.example.test/v1/chat/completions');
    expect(options.method).toBe('POST');
    const sentBody = String(options.body);
    expect(sentBody).not.toContain('test@example.com');
    expect(sentBody).not.toContain('999 000-00-01');
    expect(sentBody).not.toContain('9990000001');
    expect((options.headers as Record<string, string>).Authorization).toBe('Bearer test-key');
    expect(response.body.reply.text).toContain('резервирование модулей');
    expect(response.body.meta).toEqual({ aiUsed: true, mode: 'llm' });
  });

  it('подключает локальную Ollama без ключа и передаёт в промпт найденные фрагменты базы знаний', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: 'КПД показывает, какая часть входной энергии доходит до нагрузки; остальное рассеивается теплом.' } }],
      }),
    }));
    const { app } = await setup(
      { LLM_PROVIDER: 'ollama', LLM_MODEL: 'qwen2.5:3b', LLM_BASE_URL: 'http://127.0.0.1:11434/v1' },
      fetchMock as unknown as typeof fetch,
    );
    const health = await request(app).get('/api/health').expect(200);
    expect(health.body.assistant).toMatchObject({
      aiEnabled: true,
      provider: 'ollama',
      model: 'qwen2.5:3b',
      knowledgeChunks: 73,
    });

    const response = await request(app)
      .post('/api/assistant')
      .send({ messages: [{ role: 'user', content: 'Что такое КПД инвертора и почему он важен?' }], draft: {} })
      .expect(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://127.0.0.1:11434/v1/chat/completions');
    expect((options.headers as Record<string, string>).Authorization).toBe('Bearer local-ollama');
    const sent = JSON.parse(String(options.body));
    expect(sent.model).toBe('qwen2.5:3b');
    expect(sent.messages[0].content).toContain('Релевантные фрагменты базы знаний ПРЕОРА');
    expect(sent.messages[0].content).toContain('eng-efficiency');
    expect(sent.messages[0].content).toContain('старший консультант-продавец и инженерный эксперт');
    expect(response.body.meta).toEqual({ aiUsed: true, mode: 'llm' });
    expect(response.body.reply.text).toMatch(/КПД показывает/);
  });

  it('обогащает ответ о конкретной модели через LLM, сохраняя карточку товара и черновик', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: 'PREORA UPSP MOD 50 подходит для масштабируемых объектов до 800 кВт; уточните нагрузку в кВт или кВА.' } }],
      }),
    }));
    const { app } = await setup(
      { LLM_PROVIDER: 'ollama', LLM_MODEL: 'qwen2.5:3b' },
      fetchMock as unknown as typeof fetch,
    );
    const response = await request(app)
      .post('/api/assistant')
      .send({ messages: [{ role: 'user', content: 'Расскажите подробнее про MOD 50' }], draft: {} })
      .expect(200);
    expect(response.body.meta.mode).toBe('llm');
    expect(response.body.reply.recommendation.primary.slug).toBe('preora-upsp-mod-50');
    expect(response.body.draft.productSlug).toBe('preora-upsp-mod-50');
    const [, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const sent = JSON.parse(String(options.body));
    expect(sent.messages[0].content).toContain('product-preora-upsp-mod-50');
    expect(sent.messages[0].content).toContain('до 800 кВт');
  });

  it('при сбое LLM возвращает сценарный ответ и не теряет диалог', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchMock = vi.fn(async () => {
      throw new Error('timeout');
    });
    const { app } = await setup({ OPENAI_API_KEY: 'test-key' }, fetchMock as unknown as typeof fetch);
    const response = await request(app)
      .post('/api/assistant')
      .send({ messages: [{ role: 'user', content: 'Что такое N+X?' }], draft: {} })
      .expect(200);
    expect(response.body.meta.mode).toBe('scenario');
    expect(response.body.reply.text).toMatch(/N\+X/);
    expect(warn).toHaveBeenCalled();
  });
});

describe('POST /api/leads', () => {
  it('сохраняет заявку в нерабочее время и возвращает понятный статус', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-23T22:30:00Z')); // 01:30 МСК
    try {
      const { app, dataDir } = await setup();
      const response = await request(app).post('/api/leads').send(validLead).expect(201);
      expect(response.body.saved).toBe(true);
      expect(response.body.id).toMatch(/^PR-\d{8}-[A-F0-9]{6}$/);
      expect(response.body.afterHours).toBe(true);
      expect(response.body.delivery).toBe('local');
      expect(response.body.message).toMatch(/нерабочее время/i);
      expect(response.body.message).toMatch(/9:00 до 18:00/);
      const records = await readLeads(dataDir);
      expect(records.filter((r) => r.type === 'lead')).toHaveLength(1);
      const lead = records[0];
      expect(lead.afterHours).toBe(true);
      expect(lead.productSlug).toBe('preora-upsp-mod-fm');
      expect(lead.dialogSummary).toMatch(/Нагрузка: 100/);
      expect(lead.consent.granted).toBe(true);
      expect(lead.delivery.status).toBe('pending');
    } finally {
      vi.useRealTimers();
    }
  });

  it('различает рабочее время и передаёт заявку в рабочее окно', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-23T09:15:00Z')); // 12:15 МСК
    try {
      const { app } = await setup();
      const response = await request(app).post('/api/leads').send(validLead).expect(201);
      expect(response.body.afterHours).toBe(false);
      expect(response.body.message).toMatch(/в рабочее время/i);
    } finally {
      vi.useRealTimers();
    }
  });

  it('отклоняет заявку без согласия или с некорректным телефоном и ничего не пишет', async () => {
    const { app, dataDir } = await setup();
    await request(app).post('/api/leads').send({ ...validLead, consent: false }).expect(400);
    await request(app).post('/api/leads').send({ ...validLead, phone: '123' }).expect(400);
    await request(app).post('/api/leads').send({ ...validLead, email: 'not-an-email' }).expect(400);
    expect(await readLeads(dataDir)).toHaveLength(0);
  });

  it('не сохраняет honeypot-заполнение, но отвечает нейтрально', async () => {
    const { app, dataDir } = await setup();
    const response = await request(app).post('/api/leads').send({ ...validLead, website: 'spam.example' }).expect(201);
    expect(response.body.saved).toBe(false);
    expect(response.body.id).toBeNull();
    expect(await readLeads(dataDir)).toHaveLength(0);
  });

  it('форвардит заявку в вебхук и фиксирует результат доставки', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200 }));
    const { app, dataDir } = await setup({ LEAD_WEBHOOK_URL: 'https://crm.example.test/hook' }, fetchMock as unknown as typeof fetch);
    const response = await request(app).post('/api/leads').send(validLead).expect(201);
    expect(response.body.delivery).toBe('forwarded');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(options.body)).id).toBe(response.body.id);
    const records = await readLeads(dataDir);
    expect(records.some((r) => r.type === 'lead')).toBe(true);
    expect(records.some((r) => r.type === 'delivery' && r.delivery === 'forwarded')).toBe(true);
  });

  it('если вебхук недоступен, заявка всё равно сохранена локально', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchMock = vi.fn(async () => {
      throw new Error('network down');
    });
    const { app, dataDir } = await setup({ LEAD_WEBHOOK_URL: 'https://crm.example.test/hook' }, fetchMock as unknown as typeof fetch);
    const response = await request(app).post('/api/leads').send(validLead).expect(201);
    expect(response.body.saved).toBe(true);
    expect(response.body.delivery).toBe('pending');
    expect((await readLeads(dataDir)).filter((r) => r.type === 'lead')).toHaveLength(1);
    expect(warn).toHaveBeenCalled();
  });

  it('ограничивает частоту запросов к API помощника', async () => {
    const { app } = await setup();
    let limited = false;
    for (let i = 0; i < 31; i += 1) {
      const response = await request(app).post('/api/assistant').send({ messages: [{ role: 'user', content: 'Привет' }], draft: {} });
      if (response.status === 429) {
        limited = true;
        expect(response.headers['retry-after']).toBeTruthy();
        break;
      }
    }
    expect(limited).toBe(true);
  });
});
