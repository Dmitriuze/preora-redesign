import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MAX_DOCUMENT_BYTES,
  detectFormat,
  documentsForPrompt,
  extractDocumentText,
  processUploadedDocument,
  sanitizeFileName,
} from '../../server/documents.mjs';

const tempDirs: string[] = [];
async function makeTempDir() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'preora-documents-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe('локальная обработка документов', () => {
  it('поддерживает форматы, безопасно очищает имя и сохраняет оригинал под случайным id', async () => {
    const dir = await makeTempDir();
    expect(detectFormat('Опросный лист.PDF')).toBe('pdf');
    expect(detectFormat('нагрузки.xlsx')).toBe('xlsx');
    expect(sanitizeFileName('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFileName('  мой: опросный? лист.txt ')).toBe('мой опросный лист.txt');

    const result = await processUploadedDocument({
      buffer: Buffer.from('Опросный лист\nСерверная 30 кВт, Москва, автономия 15 минут.', 'utf8'),
      originalName: '  Опросный лист.txt ',
      uploadDir: dir,
    });
    expect(result).toMatchObject({ name: 'Опросный лист.txt', format: 'txt', status: 'parsed' });
    expect(result.excerpt).toContain('30 кВт');
    expect(result.storedFileName).toBe(`${result.id}.txt`);
    const saved = await fs.readFile(path.join(dir, result.storedFileName), 'utf8');
    expect(saved).toContain('Серверная 30 кВт');
    expect(result.id).toMatch(/^DOC-\d{8}-[A-F0-9]{8}$/);
  });

  it('извлекает таблицы XLSX в текст и помечает сканы/бинарный мусор как no_text', async () => {
    const dir = await makeTempDir();
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ['Оборудование', 'Мощность, кВт'],
      ['Серверы', 18],
      ['СХД', 12],
    ]);
    XLSX.utils.book_append_sheet(workbook, sheet, 'Нагрузки');
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    const text = await extractDocumentText(buffer, 'xlsx');
    expect(text).toContain('Лист: Нагрузки');
    expect(text).toContain('Серверы,18');
    expect(text).toContain('СХД,12');

    const parsed = await processUploadedDocument({ buffer, originalName: 'loads.xlsx', uploadDir: dir });
    expect(parsed.status).toBe('parsed');
    expect(parsed.excerpt).toContain('Серверы');

    const broken = await processUploadedDocument({
      buffer: Buffer.from('%PDF-1.4 not really a pdf'),
      originalName: 'scan.pdf',
      uploadDir: dir,
    });
    expect(broken.status).toBe('no_text');
    expect(broken.excerpt).toBe('');
    expect(broken.message).toMatch(/скан|извлечь текст/i);
    expect((await fs.readdir(dir)).some((name) => name.endsWith('.pdf'))).toBe(true);
  });

  it('отклоняет пустые, слишком большие и неподдерживаемые файлы', async () => {
    const dir = await makeTempDir();
    await expect(processUploadedDocument({ buffer: Buffer.alloc(0), originalName: 'empty.txt', uploadDir: dir })).rejects.toMatchObject({ status: 400 });
    await expect(processUploadedDocument({ buffer: Buffer.alloc(MAX_DOCUMENT_BYTES + 1), originalName: 'big.pdf', uploadDir: dir })).rejects.toMatchObject({ status: 413 });
    await expect(processUploadedDocument({ buffer: Buffer.from('MZ'), originalName: 'virus.exe', uploadDir: dir })).rejects.toMatchObject({ status: 415 });
  });

  it('готовит для промпта только обезличенные фрагменты и ограничивает число документов', async () => {
    const docs = [
      { id: 'DOC-1', name: 'brief.txt', format: 'txt', status: 'parsed', charCount: 5000, excerpt: 'Серверная 30 кВт. Контакт: ivan@example.com, +7 (999) 000-00-01. ' + 'x'.repeat(4000) },
      { id: 'DOC-2', name: 'scan.pdf', format: 'pdf', status: 'no_text', charCount: 0, excerpt: '' },
      { id: 'DOC-3', name: 'loads.xlsx', format: 'xlsx', status: 'parsed', charCount: 100, excerpt: 'Серверы 18 кВт' },
      { id: 'DOC-4', name: 'extra.txt', format: 'txt', status: 'parsed', charCount: 50, excerpt: 'четвёртый документ не должен попасть в промпт' },
    ];
    const forPrompt = documentsForPrompt(docs);
    expect(forPrompt).toHaveLength(3);
    expect(forPrompt[0].excerpt).not.toContain('ivan@example.com');
    expect(forPrompt[0].excerpt).not.toContain('999 000-00-01');
    expect(forPrompt[0].excerpt).toContain('[email скрыт]');
    expect(forPrompt[0].excerpt).toContain('[телефон скрыт]');
    expect(forPrompt[0].excerpt.length).toBeLessThanOrEqual(3000);
    expect(forPrompt[1]).toMatchObject({ status: 'no_text', excerpt: '' });
    expect(forPrompt[2].excerpt).toContain('Серверы 18 кВт');
  });
});
