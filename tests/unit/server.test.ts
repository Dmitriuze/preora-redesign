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
    expect(sent.messages[0].content).toContain('База знаний ПРЕОРА');
    expect(sent.messages[0].content).toContain('КПД ИБП и энергоэффективность');
    expect(sent.messages[0].content).toContain('инженер-консультант PREORA');
    expect(sent.response_format).toEqual({ type: 'json_object' });
    expect(response.body.meta).toEqual({ aiUsed: true, mode: 'llm' });
    expect(response.body.reply.text).toMatch(/КПД показывает/);
  });

  it('отвечает о конкретной модели через LLM без навязчивой карточки и сохраняет интерес к модели в черновике', async () => {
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
    expect(response.body.reply.recommendation).toBeNull();
    expect(response.body.reply.quickReplies).toEqual([]);
    expect(response.body.draft.productSlug).toBe('preora-upsp-mod-50');
    const [, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const sent = JSON.parse(String(options.body));
    expect(sent.messages[0].content).toContain('PREORA UPSP MOD 50 — 50–800 кВт');
    expect(sent.messages[0].content).toContain('MOD 50');
  });

  it('ведёт инженерный диалог через JSON LLM: извлекает брифинг, считает предварительный расчёт и не показывает быстрые ответы', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                reply: 'Понял: серверная примерно на 30 кВт в Москве, автономия 15 минут. Предварительно подходят RM33/TM33 и модульные MOD; старший инженер проверит расчёт и свяжется с вами.',
                brief: {
                  object: 'серверная',
                  loadKw: 30,
                  loadKva: 30,
                  loadType: 'серверная',
                  autonomy: '15',
                  city: 'Москва',
                  placement: 'Москва',
                },
                readyForEngineer: false,
              }),
            },
          },
        ],
      }),
    }));
    const { app } = await setup({ LLM_PROVIDER: 'ollama', LLM_MODEL: 'qwen2.5:7b' }, fetchMock as unknown as typeof fetch);
    const response = await request(app)
      .post('/api/assistant')
      .send({
        messages: [{ role: 'user', content: 'Нужно защитить серверную, примерно 30 кВт, Москва. Хочу запас минут на 15.' }],
        draft: {},
      })
      .expect(200);
    expect(response.body.meta).toEqual({ aiUsed: true, mode: 'llm' });
    expect(response.body.reply.quickReplies).toEqual([]);
    expect(response.body.reply.recommendation).toBeNull();
    expect(response.body.reply.showLeadForm).toBe(true);
    expect(response.body.reply.text).toMatch(/старший инженер/i);
    expect(response.body.draft.brief).toMatchObject({
      object: 'серверная',
      loadKw: 30,
      loadKva: null,
      loadType: 'серверы и ИТ-оборудование',
      autonomy: '15 минут',
      city: 'Москва',
      placement: '',
    });
    expect(response.body.draft.preliminary.status).toBe('preliminary');
    expect(response.body.draft.preliminary.requiresSeniorReview).toBe(true);
    const candidateNames = response.body.draft.preliminary.candidates.map((item: { name: string }) => item.name);
    expect(candidateNames).toEqual(expect.arrayContaining(['PREORA UPSP RM33', 'PREORA UPSP TM33', 'PREORA UPSP MOD 30']));
    expect(candidateNames).not.toContain('PREORA UPSP MOD 50');
    expect(candidateNames).not.toContain('PREORA UPSP TM11');
    expect(response.body.draft.preliminary.missing).toEqual([]);

    const [, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const sent = JSON.parse(String(options.body));
    expect(sent.messages[0].content).toContain('инженер-консультант PREORA');
    expect(sent.messages[0].content).toContain('MOD 30 — 30–300 кВт');
    expect(sent.messages[0].content).toContain('ТЕКУЩИЙ БРИФИНГ КЛИЕНТА');
    const reminder = sent.messages[sent.messages.length - 1];
    expect(reminder.role).toBe('system');
    expect(reminder.content).toContain('СТОП-ПРОВЕРКА ПЕРЕД ОТВЕТОМ');
    expect(reminder.content).toContain('Недостающих ключевых данных нет');
  });

  it('подхватывает контакты из чата для формы, но вырезает их перед отправкой в LLM', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                reply: 'Иван, спасибо. Зафиксировал контакты — осталось заполнить короткую форму и подтвердить согласие, после этого передам заявку инженеру.',
                brief: {},
                readyForEngineer: true,
              }),
            },
          },
        ],
      }),
    }));
    const { app } = await setup({ LLM_PROVIDER: 'ollama', LLM_MODEL: 'qwen2.5:7b' }, fetchMock as unknown as typeof fetch);
    const response = await request(app)
      .post('/api/assistant')
      .send({
        messages: [{ role: 'user', content: 'Меня зовут Иван, телефон +7 999 000-00-01, email ivan@example.com. Хочу оставить заявку.' }],
        draft: {},
      })
      .expect(200);
    expect(response.body.reply.showLeadForm).toBe(true);
    expect(response.body.draft.contact).toMatchObject({ name: 'Иван', email: 'ivan@example.com' });
    expect(response.body.draft.contact.phone).toMatch(/999/);
    const [, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = String(options.body);
    expect(body).not.toContain('ivan@example.com');
    expect(body).not.toContain('999 000-00-01');
    expect(body).not.toContain('9990000001');
    expect(body).toContain('[email скрыт]');
    expect(body).toContain('[телефон скрыт]');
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

  it('сохраняет инженерный брифинг, предварительный расчёт, документы и диалог для старшего инженера', async () => {
    const { app, dataDir } = await setup();
    const draft = {
      intent: 'selection',
      loadKw: 30,
      city: 'Москва',
      brief: {
        object: 'серверная',
        loadKw: 30,
        loadType: 'серверы и ИТ-оборудование',
        autonomy: '15 минут',
        city: 'Москва',
        id: 'ignored-unknown-field',
      },
      documents: [
        {
          id: 'DOC-20261223-ABCD1234',
          name: 'Опросный лист.txt',
          format: 'txt',
          status: 'parsed',
          charCount: 52,
          excerpt: 'Серверная, 30 кВт, Москва. Нужна автономия 15 минут.',
        },
      ],
    };
    const dialog = [
      { role: 'user', content: 'Нужно защитить серверную на 30 кВт, Москва, запас 15 минут.' },
      { role: 'assistant', content: 'Понял задачу. Подготовлю предварительный расчёт и передам инженеру.' },
    ];
    const response = await request(app)
      .post('/api/leads')
      .send({ ...validLead, draft, dialog, comment: 'Прошу проверить расчёт' })
      .expect(201);
    expect(response.body.saved).toBe(true);
    const lead = (await readLeads(dataDir)).find((item) => item.type === 'lead');
    expect(lead.handoff).toEqual({ required: true, status: 'pending_senior_review', responsibleEngineer: 'to_be_assigned' });
    expect(lead.brief).toMatchObject({
      object: 'серверная',
      loadKw: 30,
      loadType: 'серверы и ИТ-оборудование',
      autonomy: '15 минут',
      city: 'Москва',
    });
    expect(lead.brief.id).toBeUndefined();
    expect(lead.preliminary.status).toBe('preliminary');
    expect(lead.preliminary.requiresSeniorReview).toBe(true);
    expect(lead.preliminary.candidates.map((item: { name: string }) => item.name)).toContain('PREORA UPSP RM33');
    expect(lead.documents).toHaveLength(1);
    expect(lead.documents[0]).toMatchObject({
      id: 'DOC-20261223-ABCD1234',
      name: 'Опросный лист.txt',
      storedFile: 'DOC-20261223-ABCD1234.txt',
      status: 'parsed',
    });
    expect(lead.dialog).toEqual(dialog);
    expect(lead.dialogSummary).toMatch(/Нагрузка: 30 кВт/);
    expect(lead.dialogSummary).toMatch(/старшему инженеру/);
    expect(lead.draft.preliminary.status).toBe('preliminary');
  });

  it('принимает документ в /api/documents, извлекает текст и сохраняет оригинал локально', async () => {
    const { app, dataDir } = await setup();
    const response = await request(app)
      .post('/api/documents')
      .set('Content-Type', 'application/octet-stream')
      .set('X-File-Name', encodeURIComponent('Опросный лист.txt'))
      .send(Buffer.from('Серверная, 30 кВт, Москва. Нужна автономия 15 минут.', 'utf8'))
      .expect(201);
    expect(response.body).toMatchObject({ name: 'Опросный лист.txt', format: 'txt', status: 'parsed' });
    expect(response.body.excerpt).toContain('30 кВт');
    expect(response.body.charCount).toBeGreaterThan(20);
    expect(response.body.storedFileName).toBeUndefined();
    const stored = await fs.readdir(path.join(dataDir, 'uploads'));
    expect(stored).toContain(`${response.body.id}.txt`);
    await request(app)
      .post('/api/documents')
      .set('Content-Type', 'application/octet-stream')
      .set('X-File-Name', 'test.exe')
      .send(Buffer.from('MZ'))
      .expect(415);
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
