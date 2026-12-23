import { describe, expect, it } from 'vitest';
import { KNOWLEDGE_CHUNKS, KNOWLEDGE_STATS, getKnowledgeChunk } from '../../shared/knowledge.js';
import { RETRIEVAL_INFO, retrieveKnowledge, tokenize } from '../../shared/retrieval.js';
import { buildSystemPrompt, llmConfig } from '../../server/index.mjs';

describe('база знаний PREORA', () => {
  it('покрывает весь каталог, сервис, компанию, новости, политики и инженерные основы', () => {
    expect(KNOWLEDGE_STATS.total).toBe(73);
    expect(KNOWLEDGE_STATS.byType).toMatchObject({
      product: 18,
      category: 3,
      service: 4,
      industry: 8,
      company: 5,
      office: 6,
      news: 4,
      faq: 4,
      legal: 2,
      engineering: 19,
    });
    expect(RETRIEVAL_INFO.documents).toBe(73);
    for (const chunk of KNOWLEDGE_CHUNKS) {
      expect(chunk.id).toBeTruthy();
      expect(chunk.title.length).toBeGreaterThan(3);
      expect(chunk.text.length).toBeGreaterThan(30);
      expect(chunk.source).toMatch(/^https?:\/\/|^Общая инженерная/);
    }
    expect(new Set(KNOWLEDGE_CHUNKS.map((chunk) => chunk.id)).size).toBe(KNOWLEDGE_CHUNKS.length);
    expect(getKnowledgeChunk('product-preora-upsp-mod-100')?.text).toContain('до 1 200 кВт');
    expect(getKnowledgeChunk('product-preora-upsp-mod-100')?.text).toContain('до 4 800 кВА');
    expect(getKnowledgeChunk('unknown')).toBeNull();
  });
});

describe('поиск по базе знаний', () => {
  it('находит инженерные, продуктовые, сервисные, юридические и контактные фрагменты', () => {
    expect(retrieveKnowledge('Что такое N+X?')[0]?.id).toBe('eng-redundancy');
    expect(retrieveKnowledge('аккумуляторные батареи и время автономии')[0]?.id).toBe('eng-autonomy');
    expect(retrieveKnowledge('Чем отличается модульный от моноблочного?')[0]?.id).toBe('eng-modular-vs-monoblock');
    expect(retrieveKnowledge('IP44 влажная среда')[0]?.id).toBe('eng-ip-rating');
    expect(retrieveKnowledge('ИБП и дизель-генератор')[0]?.id).toBe('eng-generator');
    expect(retrieveKnowledge('Расскажите про MOD 50')[0]?.id).toBe('product-preora-upsp-mod-50');
    expect(retrieveKnowledge('политика конфиденциальности')[0]?.id).toBe('legal-confidentiality');
    expect(['office-1', 'office-6']).toContain(retrieveKnowledge('контакты офиса в Москве')[0]?.id);
    expect(retrieveKnowledge('гарантия и сервис')[0]?.type).toBe('faq');
    const server = retrieveKnowledge('Какой ИБП нужен для сервера 30 кВт?', { limit: 5 });
    expect(server.length).toBeGreaterThanOrEqual(3);
    expect(server.some((chunk) => chunk.id === 'eng-kva-kw-pf')).toBe(true);
    expect(server.some((chunk) => chunk.type === 'product')).toBe(true);
  });

  it('поддерживает лимит, фильтр по типу, пустой запрос и синонимы', () => {
    expect(retrieveKnowledge('', { limit: 5 })).toEqual([]);
    expect(retrieveKnowledge('и в на для', { limit: 5 })).toEqual([]);
    const products = retrieveKnowledge('модульный ИБП', { limit: 4, types: ['product'] });
    expect(products).toHaveLength(4);
    expect(products.every((chunk) => chunk.type === 'product')).toBe(true);
    expect(retrieveKnowledge('N + X резервирование')[0]?.id).toBe('eng-redundancy');
    expect(retrieveKnowledge('N+1 резерв')[0]?.id).toBe('eng-redundancy');
    expect(tokenize('UPS 100 kVA')).toEqual(expect.arrayContaining(['ибп', 'ква']));
    expect(retrieveKnowledge('MOD 50', { limit: 1 })).toHaveLength(1);
  });
});

describe('подключение локальной бесплатной модели', () => {
  it('включает Ollama без API-ключа и сохраняет облачный OpenAI-совместимый режим', () => {
    expect(llmConfig({})).toBeNull();
    expect(llmConfig({ LLM_PROVIDER: 'ollama' })).toMatchObject({
      provider: 'ollama',
      local: true,
      baseUrl: 'http://127.0.0.1:11434/v1',
      model: 'qwen2.5:7b',
    });
    expect(llmConfig({ LLM_BASE_URL: 'http://127.0.0.1:11434/v1' })).toMatchObject({ provider: 'ollama', local: true });
    expect(llmConfig({ LLM_BASE_URL: 'http://localhost:11434/v1', LLM_MODEL: 'qwen2.5:1.5b' })).toMatchObject({ model: 'qwen2.5:1.5b' });
    expect(llmConfig({ OPENAI_API_KEY: 'test-key' })).toMatchObject({
      provider: 'openai-compatible',
      local: false,
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
    });
    expect(llmConfig({ LLM_PROVIDER: 'ollama', LLM_MODEL: 'custom:latest' })).toMatchObject({ model: 'custom:latest' });
  });

  it('вставляет найденные фрагменты базы знаний и партнёрские правила в системный промпт', () => {
    const context = retrieveKnowledge('аккумуляторные батареи и время автономии', { limit: 3 });
    const prompt = buildSystemPrompt({}, context);
    expect(prompt).toContain('инженер-консультант по бесперебойному питанию PREORA');
    expect(prompt).toContain('партнёр по бесперебойности, а не подрядчик');
    expect(prompt).toContain('Релевантные фрагменты базы знаний ПРЕОРА');
    expect(prompt).toContain('Время автономной работы зависит');
    expect(prompt).toContain('eng-autonomy');
    expect(prompt).toContain('Не придумывай цены');
    expect(prompt).toContain('Не обещай отсутствие простоя');
  });
});
