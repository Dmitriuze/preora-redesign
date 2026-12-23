import { describe, expect, it } from 'vitest';
import {
  briefFromDraft,
  briefToLegacyDraft,
  buildPreliminary,
  createEmptyBrief,
  enrichBriefFromText,
  extractContactHints,
  mergeBrief,
  mergeContact,
  normalizeBrief,
  summarizeBrief,
  summarizeConsultation,
} from '../../shared/consultant.js';

describe('инженерный брифинг клиента', () => {
  it('нормализует числа, игнорирует пустые ответы и не путает город с размещением', () => {
    const brief = normalizeBrief({
      object: 'серверная',
      loadKw: '30,5 кВт',
      loadKva: '  ',
      powerFactor: '0.93',
      phases: '—',
      autonomy: 'не знаю',
      placement: 'Москва',
      city: 'Москва',
      timeline: 'до конца квартала',
    });
    expect(brief).toMatchObject({
      object: 'серверная',
      loadKw: 30.5,
      loadKva: null,
      powerFactor: 0.93,
      phases: '',
      autonomy: '',
      placement: '',
      city: 'Москва',
      timeline: 'до конца квартала',
    });
    expect(normalizeBrief({ loadKw: -5, powerFactor: 1.7 })).toMatchObject({ loadKw: null, powerFactor: null });
    expect(createEmptyBrief().loadKw).toBeNull();
  });

  it('объединяет обновления, не затирая известные поля пустыми значениями', () => {
    const first = normalizeBrief({ object: 'серверная', loadKw: 30, city: 'Москва' });
    const merged = mergeBrief(first, { loadKw: 28, loadType: 'серверы', city: '—', notes: 'Есть ДГУ' });
    expect(merged).toMatchObject({ object: 'серверная', loadKw: 28, city: 'Москва', loadType: 'серверы', notes: 'Есть ДГУ' });
    expect(summarizeBrief(merged)).toContain('Нагрузка: 28 кВт');
    expect(summarizeBrief(merged)).toContain('Город: Москва');
  });

  it('переносит legacy-поля сценария в брифинг и обратно', () => {
    const brief = briefFromDraft({ intent: 'selection', loadKw: 100, city: 'Казань', placement: 'rack', productSlug: 'preora-upsp-mod-fm' });
    expect(brief).toMatchObject({ loadKw: 100, city: 'Казань', placement: 'в стойке' });
    expect(briefToLegacyDraft({}, brief)).toEqual({ loadKw: 100, loadUnit: 'кВт', city: 'Казань', intent: 'selection' });
  });

  it('уточняет извлечения LLM по тексту: «минут на 15», ДГУ, кВт/кВА, объект и тип нагрузки', () => {
    const fromText = enrichBriefFromText(
      { loadKw: 30, loadKva: 30, autonomy: '15', placement: 'Москва', phases: '—' },
      'Нужно защитить серверную, примерно 30 кВт, Москва. Хочу запас минут на 15.',
    );
    expect(fromText).toMatchObject({
      object: 'серверная',
      loadKw: 30,
      loadKva: null,
      loadType: 'серверы и ИТ-оборудование',
      autonomy: '15 минут',
      city: 'Москва',
      placement: '',
      generator: '',
    });

    const withGenerator = enrichBriefFromText(
      { object: 'серверная', loadKw: 28, city: 'Москва', autonomy: '15 минут' },
      'В стойках серверы и СХД, 28 кВт. Дизель-генератор есть, запускается секунд за 20.',
    );
    expect(withGenerator.placement).toBe('в стойке');
    expect(withGenerator.generator).toContain('20');
    expect(withGenerator.generator).toMatch(/^есть/);

    const kvaOnly = enrichBriefFromText({ loadKva: 40, loadKw: 40 }, 'Нужен ИБП на 40 кВА для производства');
    expect(kvaOnly.loadKva).toBe(40);
    expect(kvaOnly.loadKw).toBeNull();
    expect(kvaOnly.object).toBe('производство');
  });

  it('извлекает контактные подсказки, но требует отдельного согласия в форме', () => {
    const hints = extractContactHints('Меня зовут Иван Петров, телефон +7 (999) 000-00-01, почта ivan@example.com');
    expect(hints).toMatchObject({ name: 'Иван Петров', email: 'ivan@example.com' });
    expect(hints.phone).toMatch(/999/);
    expect(mergeContact({ phone: '+7 999 111-11-11' }, { email: 'a@b.ru' })).toEqual({ phone: '+7 999 111-11-11', email: 'a@b.ru' });
    expect(extractContactHints('Хочу узнать про ИБП для офиса')).toEqual({});
  });
});

describe('предварительный инженерный расчёт', () => {
  it('для серверной 30 кВт подбирает подходящие по диапазону серии и исключает неподходящие', () => {
    const brief = enrichBriefFromText(
      { object: 'серверная', loadKw: 30, city: 'Москва', autonomy: '15 минут' },
      'Нужно защитить серверную, примерно 30 кВт, Москва, запас минут на 15.',
    );
    const preliminary = buildPreliminary(brief, []);
    expect(preliminary.status).toBe('preliminary');
    expect(preliminary.requiresSeniorReview).toBe(true);
    expect(preliminary.effectiveLoadKw).toBe(30);
    const names = preliminary.candidates.map((item: { name: string }) => item.name);
    expect(names).toEqual(expect.arrayContaining(['PREORA UPSP RM33', 'PREORA UPSP TM33', 'PREORA UPSP MOD 30', 'PREORA UPSP MOD FM']));
    expect(names).not.toContain('PREORA UPSP MOD 50');
    expect(names).not.toContain('PREORA UPSP MOD 100');
    expect(names).not.toContain('PREORA UPSP TM11');
    expect(preliminary.candidates.every((item: { unit: string }) => item.unit === 'кВт')).toBe(true);
    expect(preliminary.missing).toEqual([]);
    expect(preliminary.note).toMatch(/Не является коммерческим предложением/);
    expect(preliminary.note).toMatch(/старший инженер/);
    expect(preliminary.documents).toEqual({ count: 0, parsed: 0, names: [] });
  });

  it('не смешивает кВт и кВА без коэффициента мощности и отмечает допущения при пересчёте', () => {
    const onlyKw = buildPreliminary({ object: 'производство', loadKw: 40 }, []);
    expect(onlyKw.candidates.every((item: { unit: string }) => item.unit === 'кВт')).toBe(true);
    expect(onlyKw.candidates.map((item: { name: string }) => item.name)).not.toContain('PREORA UPSP ANA');

    const onlyKva = buildPreliminary({ object: 'производство', loadKva: 40 }, []);
    expect(onlyKva.candidates.every((item: { unit: string }) => item.unit === 'кВА')).toBe(true);
    expect(onlyKva.candidates.map((item: { name: string }) => item.name)).toContain('PREORA UPSP ANA');

    const withPf = buildPreliminary({ object: 'производство', loadKw: 27, powerFactor: 0.9 }, []);
    expect(withPf.effectiveLoadKva).toBe(30);
    expect(withPf.assumptions[0]).toContain('27 кВт / 0.9');
    expect(withPf.candidates.map((item: { name: string }) => item.name)).toEqual(expect.arrayContaining(['PREORA UPSP ANA', 'PREORA UPSP RM33']));
  });

  it('показывает недостающие данные, учитывает документы и формирует сводку для формы', () => {
    const preliminary = buildPreliminary(
      { object: 'серверная', loadKw: 30, city: 'Москва', autonomy: '15 минут', loadType: 'серверы и ИТ-оборудование' },
      [{ name: 'Опросный лист.pdf', status: 'no_text', excerpt: '' }],
    );
    expect(preliminary.missing.some((item: string) => item.includes('текст из документа не извлечён'))).toBe(true);
    expect(preliminary.documents).toEqual({ count: 1, parsed: 0, names: ['Опросный лист.pdf'] });
    const draft = { brief: preliminary.brief, preliminary, documents: [{ name: 'Опросный лист.pdf', status: 'no_text' }] };
    const summary = summarizeConsultation(draft);
    expect(summary).toContain('Нагрузка: 30 кВт');
    expect(summary).toContain('Предварительно по диапазону');
    expect(summary).toContain('старшему инженеру');
    expect(summary).toContain('Опросный лист.pdf');
  });
});
