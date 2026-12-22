import { describe, expect, it } from 'vitest';
import {
  createInitialDraft,
  findProductByText,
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

describe('запросы о конкретных моделях и консультации', () => {
  it('распознаёт модель или серию в свободном тексте, включая кириллицу и слитное написание', () => {
    expect(findProductByText('Расскажите про PREORA UPSP MOD 50')?.slug).toBe('preora-upsp-mod-50');
    expect(findProductByText('А TM 33 на 150 кВт подойдёт?')?.slug).toBe('preora-upsp-tm33-10-200-kvt');
    expect(findProductByText('что такое RM11?')?.slug).toBe('preora-upsp-rm11-1-10-kvt');
    expect(findProductByText('нужен мод 50')?.slug).toBe('preora-upsp-mod-50');
    expect(findProductByText('ADP 100 кВА')?.slug).toBe('preora-upsp-adp-10-1000-kva');
    expect(findProductByText('CNG для котельной')?.slug).toBe('preora-upsp-cng-10-600-kva');
    expect(findProductByText('нужен ИБП на 100 кВт')).toBeNull();
    expect(findProductByText('Что такое N+X?')).toBeNull();
    expect(findProductByText('гарантия и сервис')).toBeNull();
  });

  it('на вопрос о модели сразу показывает карточку, а затем ведёт к подбору по нагрузке', () => {
    const start = startConversation();
    const about = processMessage('Расскажите про MOD 50', start.draft);
    expect(about.recommendation?.primary?.slug).toBe('preora-upsp-mod-50');
    expect(about.text).toMatch(/MOD 50/);
    expect(about.text).toMatch(/до 800 кВт/);
    expect(about.quickReplies).toContain('100 кВт');
    expect(about.draft).toMatchObject({ intent: 'selection', productSlug: 'preora-upsp-mod-50', sourceProduct: 'preora-upsp-mod-50' });
    expect(about.showLeadForm).toBe(false);

    const afterLoad = processMessage('100 кВт', about.draft);
    expect(afterLoad.text).toMatch(/В каком городе/);
    const afterCity = processMessage('Москва', afterLoad.draft);
    expect(afterCity.recommendation?.primary?.slug).toBe('preora-upsp-mod-50');
    expect(afterCity.draft.recommended).toBe(true);
  });

  it('на вопрос о цене конкретной модели не выдумывает стоимость, но показывает модель', () => {
    const result = processMessage('Сколько стоит MOD 50?', createInitialDraft());
    expect(result.recommendation?.primary?.slug).toBe('preora-upsp-mod-50');
    expect(result.text).toMatch(/Публичного прайса нет/);
    expect(result.text).not.toMatch(/₽|руб\./);
    expect(result.draft.productSlug).toBe('preora-upsp-mod-50');
  });

  it('если выбранная модель не перекрывает нагрузку, предлагает альтернативы и поясняет почему', () => {
    const about = processMessage('MOD 100', createInitialDraft());
    expect(about.recommendation?.primary?.slug).toBe('preora-upsp-mod-100');
    const afterLoad = processMessage('10 кВт', about.draft);
    const rec = processMessage('Москва', afterLoad.draft);
    expect(rec.recommendation?.primary?.slug).not.toBe('preora-upsp-mod-100');
    expect(rec.recommendation?.note).toMatch(/не перекрывает нагрузку/);
    expect(rec.recommendation?.note).toMatch(/до 1 200 кВт/);
    expect(rec.recommendation?.alternatives.length).toBeGreaterThan(0);
  });

  it('отвечает на сравнение модульных и моноблочных ИБП, не уводя сразу в подбор', () => {
    const result = processMessage('Чем отличается модульный ИБП от моноблочного?', createInitialDraft());
    expect(result.text).toMatch(/N\+X/);
    expect(result.text).toMatch(/TM\/RM/);
    expect(result.text).toMatch(/4 800 кВА/);
    expect(result.draft.intent).toBeNull();
    expect(result.quickReplies).toContain('Подобрать ИБП');
  });

  it('даёт ориентир для серверной или офиса без конкретной нагрузки и честно говорит об условиях оплаты', () => {
    const forOffice = processMessage('Какой ИБП нужен для сервера?', createInitialDraft());
    expect(forOffice.text).toMatch(/TM\/RM/);
    expect(forOffice.text).toMatch(/1 до 200 кВА/);
    expect(forOffice.draft.intent).toBeNull();

    const discount = processMessage('Есть ли скидки или рассрочка?', createInitialDraft());
    expect(discount.text).toMatch(/не опубликованы/);
    expect(discount.text).toMatch(/не буду их выдумывать/);
    expect(discount.draft.intent).toBeNull();
  });
});
