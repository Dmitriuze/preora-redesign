import { describe, expect, it } from 'vitest';
import {
  createInitialDraft,
  parsePower,
  processMessage,
  recommend,
  startConversation,
} from '../../shared/assistant.js';

function run(script: string[], preset = {}) {
  let result = startConversation(preset);
  for (const message of script) result = processMessage(message, result.draft);
  return result;
}

describe('assistant engine', () => {
  it('начинает разговор с приветствия и четырёх быстрых действий', () => {
    const result = startConversation();
    expect(result.text).toMatch(/Здравствуйте/);
    expect(result.quickReplies).toEqual(['Подобрать ИБП', 'Нужен сервис', 'Сроки и стоимость', 'Позвать инженера']);
    expect(result.showLeadForm).toBe(false);
  });

  it('разбирает мощность в кВт, кВА и МВт', () => {
    expect(parsePower('200 кВт')).toEqual({ value: 200, unit: 'кВт' });
    expect(parsePower('1,2 МВт')).toEqual({ value: 1200, unit: 'МВт' });
    expect(parsePower('4800 кВА')).toEqual({ value: 4800, unit: 'кВА' });
    expect(parsePower('1 200 кВт')).toEqual({ value: 1200, unit: 'кВт' });
    expect(parsePower('примерно 100')).toEqual({ value: 100, unit: 'кВт' });
    expect(parsePower('нет числа')).toBeNull();
    expect(parsePower('0 кВт')).toBeNull();
  });

  it('проходит подбор до предварительной рекомендации и формы заявки', () => {
    const script = ['Подобрать ИБП', '100 кВт', 'На полу', 'Масштабирование', 'Москва'];
    let result = startConversation();
    for (const message of script) {
      result = processMessage(message, result.draft);
    }
    expect(result.draft).toMatchObject({
      intent: 'selection',
      loadKw: 100,
      placement: 'Напольное',
      priority: 'Масштабирование',
      city: 'Москва',
    });
    expect(result.recommendation?.type).toBe('product');
    expect(result.recommendation?.primary?.name).toMatch(/PREORA UPSP/);
    expect(result.draft.productSlug).toBe(result.recommendation?.primary?.slug);
    expect(result.quickReplies).toContain('Подготовить заявку');
    expect(result.text).toMatch(/предварительная рекомендация/i);

    const contact = processMessage('Подготовить заявку', result.draft);
    expect(contact.showLeadForm).toBe(true);
    expect(contact.quickReplies).toEqual([]);
  });

  it('регрессия: ответ про приоритет не должен подставляться как город', () => {
    const conversation = run(['Подобрать ИБП', '100 кВт', 'На полу', 'Масштабирование']);
    expect(conversation.draft.priority).toBe('Масштабирование');
    expect(conversation.draft.city).toBeNull();
    expect(conversation.draft.recommended).toBe(false);
    expect(conversation.quickReplies).toContain('Москва');
    expect(conversation.text).toMatch(/В каком городе/);
  });

  it('предупреждает, если для стоечного исполнения мощность выше 40 кВт', () => {
    const result = run(['Подобрать ИБП', '60 кВт', 'В стойке', 'Надёжность', 'Москва']);
    expect(result.recommendation?.type).toBe('product');
    expect(result.recommendation?.note).toMatch(/до 40 кВт/);
    expect(result.text).toMatch(/стоечн/i);
  });

  it('для мощности выше 1 200 кВт предлагает только параллельную конфигурацию', () => {
    const result = run(['Подобрать ИБП', '2000 кВт', 'На полу', 'Масштабирование', 'Москва']);
    expect(result.recommendation?.primary?.slug).toBe('preora-upsp-mod-100');
    expect(result.recommendation?.note).toMatch(/параллельн/i);
    expect(result.recommendation?.note).toMatch(/4 800/);
  });

  it('не подбирает модель для нагрузки выше публично заявленных 4 800 кВА', () => {
    const result = run(['Подобрать ИБП', '6000 кВт', 'На полу', 'Надёжность', 'Москва']);
    expect(result.recommendation?.primary).toBeNull();
    expect(result.text).toMatch(/индивидуальн/i);
    const rec = recommend({ ...createInitialDraft({ intent: 'selection', loadKw: 6000 }) });
    expect(rec.primary).toBeNull();
    expect(rec.note).toMatch(/4 800/);
  });

  it('ведёт сервисную заявку: тип работ → город → контакт', () => {
    const start = startConversation({ intent: 'service' });
    expect(start.quickReplies).toContain('Диагностика и ремонт');
    const afterType = processMessage('Диагностика и ремонт', start.draft);
    expect(afterType.draft.serviceType).toBe('Диагностика и ремонт');
    expect(afterType.quickReplies).toContain('Москва');
    const afterCity = processMessage('Казань', afterType.draft);
    expect(afterCity.draft.city).toBe('Казань');
    expect(afterCity.recommendation?.type).toBe('service');
    expect(afterCity.quickReplies).toContain('Подготовить заявку');
    const contact = processMessage('Подготовить заявку', afterCity.draft);
    expect(contact.showLeadForm).toBe(true);
  });

  it('сразу открывает форму, когда просят позвать инженера', () => {
    const start = startConversation({ intent: 'contact' });
    expect(start.showLeadForm).toBe(true);
    expect(start.quickReplies).toEqual([]);
    const fromFlow = processMessage('Позвать инженера', createInitialDraft());
    expect(fromFlow.showLeadForm).toBe(true);
    expect(fromFlow.draft.intent).toBe('contact');
  });

  it('для выбранной модели пропускает вопросы о размещении и приоритете', () => {
    const start = startConversation({ productSlug: 'preora-upsp-rm11-1-10-kvt' });
    expect(start.text).toMatch(/RM11/);
    const afterLoad = processMessage('5 кВт', start.draft);
    expect(afterLoad.text).toMatch(/В каком городе/);
    expect(afterLoad.draft.placement).toBeNull();
    const afterCity = processMessage('Москва', afterLoad.draft);
    expect(afterCity.recommendation?.primary?.slug).toBe('preora-upsp-rm11-1-10-kvt');
  });

  it('отвечает на вопрос о N+X, не запуская подбор мощности', () => {
    const result = processMessage('Что такое N+X?', createInitialDraft());
    expect(result.text).toMatch(/N\+X/);
    expect(result.draft.intent).toBeNull();
    expect(result.quickReplies).toEqual(['Подобрать ИБП', 'Нужен сервис', 'Сроки и стоимость', 'Позвать инженера']);
  });

  it('не выдумывает цену: сообщает, что нужен расчёт, и переводит к сбору параметров', () => {
    const result = processMessage('Сколько стоит ИБП?', createInitialDraft());
    expect(result.text).toMatch(/Публичн\S* прайс\S* нет|Публичного прайса нет/i);
    expect(result.draft.intent).toBe('selection');
    expect(result.quickReplies).toContain('10 кВт');
  });

  it('сбрасывает параметры подбора по команде «Изменить параметры»', () => {
    const rec = run(['Подобрать ИБП', '100 кВт', 'На полу', 'Масштабирование', 'Москва']);
    const reset = processMessage('Изменить параметры', rec.draft);
    expect(reset.draft.loadKw).toBeNull();
    expect(reset.draft.city).toBeNull();
    expect(reset.draft.recommended).toBe(false);
    expect(reset.quickReplies).toContain('100 кВт');
  });

  it('не падает на пустом сообщении', () => {
    const result = processMessage('', createInitialDraft());
    expect(result.text.length).toBeGreaterThan(5);
    expect(result.quickReplies.length).toBeGreaterThan(0);
  });
});
