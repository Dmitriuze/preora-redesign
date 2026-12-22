import { KNOWLEDGE_CHUNKS } from './knowledge.js';

/**
 * Лёгкий лексический поиск (BM25-подобный) по базе знаний.
 * Без внешних зависимостей и векторной БД: корпус небольшой, зато результат
 * детерминирован, быстр и легко тестируется.
 */

const STOPWORDS = new Set(
  `и в во не что как на с со для по это а но или из от до за у к о об при же бы ли то так какой какая какие какое чем чего где когда почему можно нужно нужен нужна нужно нужно есть вы мы я он она они его ее их мне меня вас нам нас этот эта эти тот та те такой такая такие такое уже еще ещё только либо если чтобы будет будут быть был была были является про под над без между через после перед около более менее очень самый самая самые самое ваш ваша ваши ваше наш наша наши наше пожалуйста подскажите расскажите расскажи скажите дайте хочу хотим надо можете могли вот тут там тогда сейчас потом да нет нету отличается разница отличие the and for with what how is an of to in on it this that`
    .split(/\s+/)
    .filter(Boolean),
);

const ENDINGS = ['иями', 'ями', 'ами', 'ого', 'его', 'ому', 'ему', 'ыми', 'ими', 'иях', 'ией', 'иям', 'ием', 'ях', 'ах', 'ов', 'ев', 'ей', 'ой', 'ый', 'ий', 'ая', 'яя', 'ое', 'ее', 'ые', 'ие', 'ую', 'юю', 'ом', 'ем', 'ам', 'ям', 'ию', 'ия', 'ие', 'ы', 'и', 'а', 'я', 'о', 'е', 'у', 'ю', 'ь'];

export function normalizeQuery(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/n\s*\+\s*x/gi, 'nx резервирование')
    .replace(/n\s*\+\s*1/gi, 'n1 резерв')
    .replace(/\bups\b/gi, 'ибп')
    .replace(/\bkva\b/gi, 'ква')
    .replace(/\bkw\b/gi, 'квт')
    .replace(/[^a-zа-я0-9]+/gi, ' ')
    .trim();
}

export function stemWord(word) {
  if (word.length <= 4) return word;
  for (const ending of ENDINGS) {
    if (word.endsWith(ending) && word.length - ending.length >= 4) {
      return word.slice(0, -ending.length);
    }
  }
  return word;
}

export function tokenize(value) {
  return normalizeQuery(value)
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token))
    .map(stemWord)
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

const INDEX = KNOWLEDGE_CHUNKS.map((chunk) => {
  const titleTokens = tokenize(chunk.title);
  const tagTokens = tokenize(chunk.tags.join(' '));
  const bodyTokens = tokenize(chunk.text);
  const tokens = [...titleTokens, ...titleTokens, ...tagTokens, ...tagTokens, ...bodyTokens];
  const frequencies = new Map();
  for (const token of tokens) frequencies.set(token, (frequencies.get(token) || 0) + 1);
  return { chunk, frequencies, length: tokens.length, titleText: chunk.title.toLowerCase() };
});

const documentFrequency = new Map();
for (const doc of INDEX) {
  for (const token of doc.frequencies.keys()) documentFrequency.set(token, (documentFrequency.get(token) || 0) + 1);
}
const averageLength = INDEX.reduce((sum, doc) => sum + doc.length, 0) / Math.max(INDEX.length, 1);

/**
 * Возвращает top-N релевантных фрагментов базы знаний.
 * @param {string} query
 * @param {{ limit?: number, types?: string[], minScore?: number }} options
 */
export function retrieveKnowledge(query, { limit = 5, types = null, minScore = 0.6 } = {}) {
  const queryTokens = tokenize(query);
  if (!queryTokens.length) return [];
  const uniqueQueryTokens = [...new Set(queryTokens)];
  const normalizedQuery = normalizeQuery(query);
  const k1 = 1.4;
  const b = 0.65;
  const totalDocs = Math.max(INDEX.length, 1);

  const scored = [];
  for (const doc of INDEX) {
    if (types && !types.includes(doc.chunk.type)) continue;
    let score = 0;
    for (const token of uniqueQueryTokens) {
      const tf = doc.frequencies.get(token) || 0;
      if (!tf) continue;
      const df = documentFrequency.get(token) || 0;
      const idf = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
      score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (doc.length / Math.max(averageLength, 1)))));
    }
    if (score > 0 && normalizedQuery.length >= 4 && doc.titleText.includes(normalizedQuery)) {
      score += 2.5;
    }
    if (score > 0) scored.push({ chunk: doc.chunk, score });
  }

  scored.sort((a, b2) => b2.score - a.score || a.chunk.id.localeCompare(b2.chunk.id));
  return scored.slice(0, limit).filter((item) => item.score >= minScore).map((item) => ({ ...item.chunk, score: Math.round(item.score * 100) / 100 }));
}

export const RETRIEVAL_INFO = { documents: INDEX.length, averageLength: Math.round(averageLength * 10) / 10 };
