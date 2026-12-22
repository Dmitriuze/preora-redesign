import fs from 'node:fs/promises';
import path from 'node:path';

export const LEADS_FILENAME = 'leads.jsonl';

/** Читает JSONL-журнал заявок. Повреждённая строка — явная ошибка, а не тихий пропуск. */
export async function readJsonl(filePath) {
  let raw;
  try {
    raw = await fs.readFile(filePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  return raw
    .split('\n')
    .filter(Boolean)
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch {
        throw new Error(`Повреждённая строка JSONL №${index + 1} в ${path.basename(filePath)}`);
      }
    });
}

export async function appendJsonl(filePath, record) {
  await fs.mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
  await fs.appendFile(filePath, JSON.stringify(record) + '\n', { encoding: 'utf8', mode: 0o600 });
}

/**
 * Восстанавливает состояние доставки:
 * - lead: { id, delivery: { channel, status } }
 * - delivery: { type:'delivery', leadId, delivery:'forwarded'|'pending', attempt, at }
 */
export function summarizeDeliveries(records) {
  const leads = new Map();
  const state = new Map();
  for (const record of records) {
    if (!record || typeof record !== 'object') continue;
    if (record.type === 'lead' && typeof record.id === 'string') {
      leads.set(record.id, record);
      state.set(record.id, {
        status: record.delivery?.status || 'pending',
        channel: record.delivery?.channel || 'local',
        attempts: 0,
        lastAttemptAt: null,
      });
    } else if (record.type === 'delivery' && typeof record.leadId === 'string') {
      const current = state.get(record.leadId) || { status: 'pending', channel: 'webhook', attempts: 0, lastAttemptAt: null };
      current.status = record.delivery === 'forwarded' ? 'forwarded' : 'pending';
      current.attempts = Math.max(current.attempts + 1, Number.isFinite(record.attempt) ? Number(record.attempt) : 0);
      current.lastAttemptAt = record.at || null;
      state.set(record.leadId, current);
    }
  }
  return { leads, state };
}

/** Заявки, которые ещё не подтверждены CRM как доставленные. */
export function pendingLeads(records) {
  const { leads, state } = summarizeDeliveries(records);
  return [...leads.values()].filter((lead) => {
    const deliveryState = state.get(lead.id);
    return Boolean(deliveryState) && deliveryState.status !== 'forwarded';
  });
}

/**
 * Повторно отправляет недоставленные заявки в вебхук CRM.
 * Ничего не удаляет из журнала; результат каждой попытки фиксируется событием delivery.
 */
export async function retryDeliveries({
  dataDir,
  webhookUrl,
  fetchImpl = fetch,
  limit = 20,
  maxAttempts = 5,
  dryRun = false,
  timeoutMs = 5000,
  now = () => new Date(),
}) {
  if (!webhookUrl) throw new Error('LEAD_WEBHOOK_URL не задан');
  const parsedUrl = new URL(webhookUrl);
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error('LEAD_WEBHOOK_URL должен использовать http или https');
  if (!Number.isInteger(limit) || limit < 1) throw new Error('limit должен быть целым числом больше 0');
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new Error('maxAttempts должен быть целым числом больше 0');

  const filePath = path.join(dataDir, LEADS_FILENAME);
  const records = await readJsonl(filePath);
  const { leads, state } = summarizeDeliveries(records);

  const allPending = [...leads.values()].filter((lead) => state.get(lead.id)?.status !== 'forwarded');
  const eligible = allPending.filter((lead) => (state.get(lead.id)?.attempts || 0) < maxAttempts);
  const skippedByAttempts = allPending.length - eligible.length;
  const batch = eligible.slice(0, limit);

  const base = {
    dryRun,
    totalLeads: leads.size,
    pendingBefore: allPending.length,
    eligibleCount: eligible.length,
    skippedByAttempts,
    delivered: 0,
    failed: 0,
  };

  if (dryRun) {
    return { ...base, results: [] };
  }

  const results = [];
  for (const lead of batch) {
    const attempt = (state.get(lead.id)?.attempts || 0) + 1;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Preora-Delivery-Attempt': String(attempt) },
        body: JSON.stringify(lead),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await appendJsonl(filePath, {
        type: 'delivery',
        leadId: lead.id,
        at: now().toISOString(),
        delivery: 'forwarded',
        attempt,
        retry: true,
      });
      base.delivered += 1;
      results.push({ id: lead.id, status: 'forwarded', attempt });
    } catch (error) {
      const message = error?.name === 'AbortError' ? 'timeout' : String(error?.message || error).slice(0, 180);
      await appendJsonl(filePath, {
        type: 'delivery',
        leadId: lead.id,
        at: now().toISOString(),
        delivery: 'pending',
        attempt,
        retry: true,
        error: message,
      });
      base.failed += 1;
      results.push({ id: lead.id, status: 'pending', attempt });
    } finally {
      clearTimeout(timer);
    }
  }

  return { ...base, results };
}
