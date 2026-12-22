import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LEADS_FILENAME, appendJsonl, pendingLeads, readJsonl, retryDeliveries, summarizeDeliveries } from '../../server/delivery.mjs';

const tempDirs: string[] = [];

async function makeDataDir(records: Array<Record<string, unknown>>) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'preora-delivery-test-'));
  tempDirs.push(dir);
  for (const record of records) await appendJsonl(path.join(dir, LEADS_FILENAME), record);
  return dir;
}

function lead(id: string, status: 'pending' | 'forwarded' = 'pending', channel = 'webhook') {
  return { type: 'lead', id, createdAt: '2026-12-23T00:00:00.000Z', name: 'Тест', phone: '+7 999 000-00-01', delivery: { channel, status } };
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe('журнал доставки заявок', () => {
  it('читает отсутствующий файл как пустой журнал и отклоняет повреждённый JSONL', async () => {
    const dir = await makeDataDir([]);
    expect(await readJsonl(path.join(dir, LEADS_FILENAME))).toEqual([]);
    expect(await readJsonl(path.join(dir, 'missing.jsonl'))).toEqual([]);
    await fs.writeFile(path.join(dir, 'broken.jsonl'), '{"type":"lead"}\nnot-json\n', 'utf8');
    await expect(readJsonl(path.join(dir, 'broken.jsonl'))).rejects.toThrow(/Повреждённая строка JSONL/);
  });

  it('восстанавливает состояние по событиям delivery и отдаёт только недоставленные заявки', () => {
    const records = [
      lead('PR-1', 'pending'),
      { type: 'delivery', leadId: 'PR-1', at: '2026-12-23T00:01:00Z', delivery: 'forwarded', attempt: 1 },
      lead('PR-2', 'pending'),
      { type: 'delivery', leadId: 'PR-2', at: '2026-12-23T00:01:00Z', delivery: 'pending', attempt: 1 },
      lead('PR-3', 'pending', 'local'),
      lead('PR-4', 'forwarded'),
    ];
    const { state } = summarizeDeliveries(records);
    expect(state.get('PR-1')).toMatchObject({ status: 'forwarded', attempts: 1 });
    expect(state.get('PR-2')).toMatchObject({ status: 'pending', attempts: 1 });
    expect(state.get('PR-3')).toMatchObject({ status: 'pending', attempts: 0, channel: 'local' });
    expect(pendingLeads(records).map((item) => item.id)).toEqual(['PR-2', 'PR-3']);
  });
});

describe('повторная доставка в вебхук', () => {
  it('повторяет только pending-заявки, уважает лимит и лимит попыток, пишет результат попыток', async () => {
    const dir = await makeDataDir([
      lead('PR-1'),
      { type: 'delivery', leadId: 'PR-1', at: '2026-12-23T00:01:00Z', delivery: 'forwarded', attempt: 1 },
      lead('PR-2'),
      { type: 'delivery', leadId: 'PR-2', at: '2026-12-23T00:01:00Z', delivery: 'pending', attempt: 1 },
      lead('PR-3', 'pending', 'local'),
      lead('PR-4'),
      { type: 'delivery', leadId: 'PR-4', at: '2026-12-23T00:01:00Z', delivery: 'pending', attempt: 5 },
    ]);
    const fetchImpl = vi.fn(async (_url: string, options: RequestInit) => {
      const payload = JSON.parse(String(options.body));
      if (payload.id === 'PR-3') throw new Error('network down');
      return { ok: true, status: 200 };
    });

    const first = await retryDeliveries({
      dataDir: dir,
      webhookUrl: 'https://crm.example.test/hook',
      fetchImpl: fetchImpl as unknown as typeof fetch,
      limit: 10,
      maxAttempts: 5,
      now: () => new Date('2026-12-23T03:00:00Z'),
    });
    expect(first).toMatchObject({ dryRun: false, totalLeads: 4, pendingBefore: 3, eligibleCount: 2, skippedByAttempts: 1, delivered: 1, failed: 1 });
    expect(first.results).toEqual([
      { id: 'PR-2', status: 'forwarded', attempt: 2 },
      { id: 'PR-3', status: 'pending', attempt: 1 },
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const [url, options] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://crm.example.test/hook');
    expect(options.headers).toMatchObject({ 'Content-Type': 'application/json', 'X-Preora-Delivery-Attempt': '2' });
    expect(JSON.parse(String(options.body))).toMatchObject({ id: 'PR-2', type: 'lead' });

    const afterFirst = await readJsonl(path.join(dir, LEADS_FILENAME));
    const events = afterFirst.filter((item) => item.type === 'delivery');
    expect(events.some((e) => e.leadId === 'PR-2' && e.delivery === 'forwarded' && e.attempt === 2 && e.retry === true)).toBe(true);
    expect(events.some((e) => e.leadId === 'PR-3' && e.delivery === 'pending' && e.attempt === 1 && e.error === 'network down')).toBe(true);
    expect(afterFirst.filter((item) => item.type === 'lead')).toHaveLength(4);
  });

  it('dry-run ничего не отправляет и не меняет журнал', async () => {
    const dir = await makeDataDir([lead('PR-10'), lead('PR-11')]);
    const before = await fs.readFile(path.join(dir, LEADS_FILENAME), 'utf8');
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200 }));
    const result = await retryDeliveries({ dataDir: dir, webhookUrl: 'https://crm.example.test/hook', fetchImpl: fetchImpl as unknown as typeof fetch, dryRun: true, limit: 1 });
    expect(result).toMatchObject({ dryRun: true, pendingBefore: 2, eligibleCount: 2, delivered: 0, failed: 0, results: [] });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(await fs.readFile(path.join(dir, LEADS_FILENAME), 'utf8')).toBe(before);
  });

  it('учитывает limit: за один запуск отправляет не больше указанного числа заявок', async () => {
    const dir = await makeDataDir([lead('PR-20'), lead('PR-21'), lead('PR-22')]);
    const sent: string[] = [];
    const fetchImpl = vi.fn(async (_url: string, options: RequestInit) => {
      sent.push(JSON.parse(String(options.body)).id);
      return { ok: true, status: 200 };
    });
    const first = await retryDeliveries({ dataDir: dir, webhookUrl: 'https://crm.example.test/hook', fetchImpl: fetchImpl as unknown as typeof fetch, limit: 2 });
    expect(first.delivered).toBe(2);
    expect(sent).toEqual(['PR-20', 'PR-21']);
    const second = await retryDeliveries({ dataDir: dir, webhookUrl: 'https://crm.example.test/hook', fetchImpl: fetchImpl as unknown as typeof fetch, limit: 2 });
    expect(second.delivered).toBe(1);
    expect(sent).toEqual(['PR-20', 'PR-21', 'PR-22']);
  });

  it('фиксирует timeout и HTTP-ошибку как pending, не выдавая их за доставку', async () => {
    const dir = await makeDataDir([lead('PR-30'), lead('PR-31')]);
    let call = 0;
    const fetchImpl = vi.fn(async (_url: string, options: RequestInit) => {
      call += 1;
      if (call === 1) return { ok: false, status: 503 };
      return new Promise((_resolve, reject) => {
        options.signal?.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    });
    const result = await retryDeliveries({ dataDir: dir, webhookUrl: 'https://crm.example.test/hook', fetchImpl: fetchImpl as unknown as typeof fetch, timeoutMs: 20 });
    expect(result.delivered).toBe(0);
    expect(result.failed).toBe(2);
    const events = (await readJsonl(path.join(dir, LEADS_FILENAME))).filter((item) => item.type === 'delivery');
    expect(events.map((event) => event.error)).toEqual(['HTTP 503', 'timeout']);
    expect(events.every((event) => event.delivery === 'pending')).toBe(true);
  });

  it('отклоняет отсутствующий или недопустимый URL вебхука и некорректные лимиты', async () => {
    const dir = await makeDataDir([lead('PR-40')]);
    await expect(retryDeliveries({ dataDir: dir, webhookUrl: '' })).rejects.toThrow(/LEAD_WEBHOOK_URL/);
    await expect(retryDeliveries({ dataDir: dir, webhookUrl: 'ftp://crm.example.test/hook' })).rejects.toThrow(/http/);
    await expect(retryDeliveries({ dataDir: dir, webhookUrl: 'https://crm.example.test/hook', limit: 0 })).rejects.toThrow(/limit/);
    await expect(retryDeliveries({ dataDir: dir, webhookUrl: 'https://crm.example.test/hook', maxAttempts: 0 })).rejects.toThrow(/maxAttempts/);
  });
});
