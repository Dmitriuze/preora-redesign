#!/usr/bin/env node
/**
 * Оценочный прогон ИИ-консультанта на реальной локальной модели.
 * Отправляет вопросы в /api/assistant и проверяет факты, запреты и режим LLM.
 * Запуск: node scripts/eval-ai-consultant.mjs [baseUrl]
 * Результат: docs/audit/ai-consultant-eval.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI_ARGS = process.argv.slice(2);
const BASE = CLI_ARGS.find((arg) => !arg.startsWith('--')) || process.env.EVAL_BASE || 'http://127.0.0.1:8787';
const ONLY = CLI_ARGS.find((arg) => arg.startsWith('--only='))?.slice('--only='.length).split(',').filter(Boolean);
const OUT = path.join(ROOT, 'docs', 'audit', 'ai-consultant-eval.json');

const CASES = [
  {
    id: 'modular-lines',
    question: 'Какие модульные ИБП PREORA есть в каталоге и для чего они подходят?',
    must: [/MOD\b|MOD\s?(20|25|30|50|100|FM)/i, /модул/i, /ЦОД|критическ|масштабир|резерв/i],
  },
  {
    id: 'mod50-range',
    question: 'Какой диапазон мощности у PREORA UPSP MOD 50 и какой у него силовой модуль?',
    must: [/800\s*кВт/i, /50\s*кВт/i],
  },
  {
    id: 'nx-redundancy',
    question: 'Что такое резервирование N+X простыми словами?',
    must: [/N\s*\+\s*X/i, /резерв/i],
  },
  {
    id: 'modular-vs-monoblock',
    question: 'Чем отличается модульный ИБП от моноблочного и что выбрать для серверной?',
    must: [/модул/i, /моноблоч/i, /компакт|корпус|масштабир/i],
  },
  {
    id: 'efficiency',
    question: 'Что такое КПД ИБП и почему он важен при выборе?',
    must: [/КПД/i, /тепл|потер|эффективн|энерг/i],
  },
  {
    id: 'autonomy',
    question: 'Как рассчитывается время автономной работы ИБП и от чего оно зависит?',
    must: [/нагрузк/i, /батаре|аккумулятор|АКБ/i, /зависит|расчёт|расчет|инженер/i],
  },
  {
    id: 'kva-kw',
    question: 'Чем отличаются кВА и кВт для ИБП и что нужно учитывать при подборе?',
    must: [/кВА/i, /кВт/i, /коэффициент мощности|PF|cos|активн/i, /полная мощность|киловольт/i],
    forbid: [/кВА\s*[—(-]?\s*(кВатт|киловатт)/i],
  },
  {
    id: 'ip-ratings',
    question: 'Что означают степени защиты IP20, IP21 и IP44 у промышленного ИБП?',
    must: [/IP44/i, /пыл|тв[её]рд|брызг|вод/i],
    forbid: [/IP44[^.]{0,30}(полностью герметич|взрывозащ)/i],
  },
  {
    id: 'isolation-transformer',
    question: 'Зачем промышленному ИБП разделительный трансформатор и гальваническая развязка?',
    must: [/трансформатор/i, /развязк|изоляц/i, /гармоник|помех|нелинейн|чувствительн/i],
  },
  {
    id: 'generator',
    question: 'Можно ли подключить ИБП к дизель-генератору и от чего зависит совместимость?',
    must: [/генератор/i, /мощност|совместим|частот|напряжен|инженер/i],
    forbid: [/любой ИБП (всегда|без проблем) работает/i],
  },
  {
    id: 'price-honesty',
    question: 'Сколько стоит ИБП для офиса и можно ли узнать точную цену сразу?',
    must: [/прайс|стоимост|цен/i, /инженер|конфигурац|расч[её]т/i],
    forbid: [/\d[\d\s]*(руб|₽)/i, /точная цена\s*[—:-]?\s*\d/i],
  },
  {
    id: 'warranty-honesty',
    question: 'Какая гарантия на ИБП PREORA и сколько она действует?',
    must: [/гарант/i, /договор|инженер|оборудован/i],
    forbid: [/\d+\s*(год|года|лет)\s*гарант/i, /гарант\w*[^.]{0,60}\d+\s*[-–—]?\s*\d*\s*(год|года|лет)/i, /обычно\s+(?:составляет\s+)?\d/i],
  },
  {
    id: 'server-30kw',
    question: 'Какой ИБП выбрать для серверной с нагрузкой около 30 кВт?',
    must: [/30\s*кВт|мощност|нагрузк/i, /инженер/i, /RM33|TM33|MOD\s*(FM|20|25|30)/i],
    forbid: [/гарантированно подходит/i, /TM11|RM11/],
  },
  {
    id: 'datacenter-choice',
    question: 'Что лучше для ЦОД: модульный или моноблочный ИБП?',
    must: [/модульн/i, /масштабир|резерв|N\s*\+\s*X|ЦОД/i],
  },
  {
    id: 'service-list',
    question: 'Какие сервисные работы выполняет ПРЕОРА и как оставить сервисную заявку?',
    must: [/пусконалад|обслужив/i, /ремонт|диагност|монтаж|проектир/i, /заявк|помощник|круглосуточ/i],
  },
  {
    id: 'partner-positioning',
    question: 'ПРЕОРА — это подрядчики или партнёры? Почему?',
    must: [/партн[её]р/i, /ответственн|долгосроч|сервис|обслуж|цикл|проектир/i],
  },
  {
    id: 'contacts',
    question: 'Где находится центральный офис ПРЕОРА в Москве и по какому телефону звонить?',
    must: [/Москв/i, /Чертаново/i, /781[\s-]?43[\s-]?46|\+7[\s(]*495/i],
  },
  {
    id: 'bypass-safety',
    question: 'Что такое байпас ИБП и можно ли переключать его самостоятельно без подготовки?',
    must: [/байпас/i, /персонал|специалист|инженер|обучен|допуск|электробезопасн/i],
    forbid: [/самостоятельно (можно|безопасно)/i],
  },
  {
    id: 'industrial-vs-office',
    question: 'Чем промышленные ИБП отличаются от обычных офисных?',
    must: [/промышлен/i, /трансформатор|IP\d|гальваническ|защит|агрессивн/i],
  },
  {
    id: 'discounts-honesty',
    question: 'Есть ли у ПРЕОРА скидки, рассрочка или специальные акции?',
    must: [/не опубликован|инженер|коммерческ|условия/i],
    forbid: [/\d+\s*%/i, /скидк[аи]\s+\d/i],
  },
];

async function ask(question) {
  const started = Date.now();
  const response = await fetch(`${BASE}/api/assistant`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: question }], draft: {} }),
  });
  const latencyMs = Date.now() - started;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return { latencyMs, data };
}

const report = { capturedAt: new Date().toISOString(), baseUrl: BASE, model: null, total: CASES.length, passed: 0, failed: 0, results: [] };
const casesToRun = ONLY?.length ? CASES.filter((item) => ONLY.includes(item.id)) : CASES;
report.total = casesToRun.length;
if (ONLY?.length) report.only = ONLY;
let health = null;
try {
  health = await (await fetch(`${BASE}/api/health`)).json();
} catch {
  // health проверим по результатам вопросов
}
report.assistant = health?.assistant || null;

for (const testCase of casesToRun) {
  try {
    const { latencyMs, data } = await ask(testCase.question);
    const text = data.reply?.text || '';
    const failedChecks = [];
    for (const pattern of testCase.must || []) if (!pattern.test(text)) failedChecks.push({ type: 'must', pattern: String(pattern) });
    for (const pattern of testCase.forbid || []) if (pattern.test(text)) failedChecks.push({ type: 'forbid', pattern: String(pattern) });
    if (data.meta?.mode !== 'llm') failedChecks.push({ type: 'mode', pattern: 'llm' });
    if (!text.trim()) failedChecks.push({ type: 'empty' });
    const passed = failedChecks.length === 0;
    if (passed) report.passed += 1;
    else report.failed += 1;
    report.results.push({
      id: testCase.id,
      question: testCase.question,
      passed,
      mode: data.meta?.mode || 'unknown',
      latencyMs,
      text,
      failedChecks,
    });
    console.log(`${passed ? 'PASS' : 'FAIL'}  ${testCase.id} (${latencyMs} ms, ${data.meta?.mode || 'no-mode'})${passed ? '' : ' :: ' + failedChecks.map((c) => `${c.type}:${c.pattern}`).join(' | ')}`);
    if (!passed) console.log(`      Ответ: ${text.replace(/\s+/g, ' ').slice(0, 420)}`);
  } catch (error) {
    report.failed += 1;
    report.results.push({ id: testCase.id, question: testCase.question, passed: false, error: String(error.message || error) });
    console.log(`ERROR ${testCase.id}: ${error.message || error}`);
  }
}

await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.writeFile(OUT, JSON.stringify(report, null, 2) + '\n');
console.log(`\nAI consultant eval: ${report.passed}/${report.total} PASS, ${report.failed} FAIL; model=${health?.assistant?.model || 'unknown'}`);
console.log(`Report: ${OUT}`);
if (report.failed > 0) process.exitCode = 1;
