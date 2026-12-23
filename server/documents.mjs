/**
 * Локальная обработка документов клиента для инженерного брифинга.
 * Файлы не отправляются третьим лицам: текст извлекается на сервере и передаётся
 * только локальной LLM/инженеру в составе заявки. Оригинал сохраняется в DATA_DIR/uploads.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { PDFParse } from 'pdf-parse';
import * as mammoth from 'mammoth';
import * as XLSX from 'xlsx';

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const MAX_DOCUMENTS_PER_LEAD = 3;
export const MAX_EXCERPT_CHARS = 6000;

export const DOCUMENT_FORMATS = ['pdf', 'docx', 'xlsx', 'xls', 'txt', 'md', 'markdown', 'csv', 'json'];

const FORMAT_INFO = {
  pdf: { mime: 'application/pdf', ext: 'pdf' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: 'docx' },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ext: 'xlsx' },
  xls: { mime: 'application/vnd.ms-excel', ext: 'xls' },
  txt: { mime: 'text/plain', ext: 'txt' },
  md: { mime: 'text/markdown', ext: 'md' },
  markdown: { mime: 'text/markdown', ext: 'md' },
  csv: { mime: 'text/csv', ext: 'csv' },
  json: { mime: 'application/json', ext: 'json' },
};

export function detectFormat(fileName = '') {
  const ext = path.extname(String(fileName).trim()).toLowerCase().replace(/^\./, '');
  return DOCUMENT_FORMATS.includes(ext) ? ext : null;
}

export function sanitizeFileName(name = '') {
  const base = path.basename(String(name).replace(/\\/g, '/')).replace(/[\u0000-\u001f<>:"/|?*]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (base || 'document').slice(0, 120);
}

function cleanExtracted(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^-- \d+ of \d+ --$/gm, '')
    .trim();
}

function decodeText(buffer) {
  const raw = buffer.toString('utf8').replace(/^\uFEFF/, '');
  // Бинарный файл, переименованный в .txt: не пытаемся его интерпретировать как текст.
  const control = (raw.match(/[\u0000-\u0008\u000e-\u001f]/g) || []).length;
  if (raw.length && control / raw.length > 0.02) return '';
  return raw;
}

/**
 * Извлекает текст из поддерживаемых форматов. Ошибка парсера не должна ронять сервер:
 * возвращается пустая строка, а документ помечается статусом no_text.
 */
export async function extractDocumentText(buffer, format) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return '';
  try {
    if (format === 'txt' || format === 'md' || format === 'markdown' || format === 'csv' || format === 'json') {
      return cleanExtracted(decodeText(buffer));
    }
    if (format === 'docx') {
      const result = await mammoth.extractRawText({ buffer });
      return cleanExtracted(result?.value || '');
    }
    if (format === 'xlsx' || format === 'xls') {
      const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: false });
      const parts = [];
      for (const sheetName of workbook.SheetNames.slice(0, 10)) {
        const csv = XLSX.utils.sheet_to_csv(workbook.Sheets[sheetName], { blankrows: false });
        if (csv.trim()) parts.push(`Лист: ${sheetName}\n${csv}`);
      }
      return cleanExtracted(parts.join('\n\n'));
    }
    if (format === 'pdf') {
      const parser = new PDFParse({ data: buffer });
      try {
        const result = await parser.getText();
        return cleanExtracted(result?.text || '');
      } finally {
        await parser.destroy().catch(() => {});
      }
    }
  } catch {
    return '';
  }
  return '';
}

export function maskPersonalData(text) {
  return String(text || '')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email скрыт]')
    .replace(/(?:\+?7|8)?[\s(-]*\d{3}[\s) -]*\d{3}[\s-]*\d{2}[\s-]*\d{2}\b/g, '[телефон скрыт]');
}

/**
 * Валидирует, извлекает текст и сохраняет оригинал в uploads.
 */
export async function processUploadedDocument({ buffer, originalName, uploadDir }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    const error = new Error('Файл пустой.');
    error.status = 400;
    throw error;
  }
  if (buffer.length > MAX_DOCUMENT_BYTES) {
    const error = new Error('Файл больше 10 МБ.');
    error.status = 413;
    throw error;
  }
  const format = detectFormat(originalName);
  if (!format) {
    const error = new Error('Поддерживаются PDF, DOCX, XLSX, XLS, TXT, MD, CSV и JSON.');
    error.status = 415;
    throw error;
  }
  const name = sanitizeFileName(originalName);
  const id = `DOC-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const info = FORMAT_INFO[format];
  const storedFileName = `${id}.${info.ext}`;
  await fs.mkdir(uploadDir, { recursive: true });
  const storagePath = path.join(uploadDir, storedFileName);
  await fs.writeFile(storagePath, buffer, { mode: 0o600 });

  const extracted = await extractDocumentText(buffer, format);
  const charCount = extracted.length;
  const parsed = charCount >= 20;
  return {
    id,
    name,
    format,
    mime: info.mime,
    size: buffer.length,
    storedFileName,
    status: parsed ? 'parsed' : 'no_text',
    charCount,
    excerpt: parsed ? extracted.slice(0, MAX_EXCERPT_CHARS) : '',
    message: parsed
      ? undefined
      : format === 'pdf'
        ? 'Текст в PDF не найден: возможно, это скан. Файл сохранён для инженера — опишите ключевые параметры словами или загрузите текстовый документ.'
        : 'Не удалось извлечь текст. Файл сохранён для инженера — опишите ключевые параметры словами.',
  };
}

/** Для промпта: только метаданные и обезличенный фрагмент, без путей хранения. */
export function documentsForPrompt(documents = []) {
  return (Array.isArray(documents) ? documents : []).slice(0, MAX_DOCUMENTS_PER_LEAD).map((doc) => ({
    id: doc.id,
    name: doc.name,
    format: doc.format,
    status: doc.status,
    charCount: doc.charCount,
    excerpt: doc.excerpt ? maskPersonalData(doc.excerpt).slice(0, 3000) : '',
  }));
}
