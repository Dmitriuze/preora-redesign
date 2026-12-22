#!/usr/bin/env node
/**
 * Повторная доставка недоставленных заявок в LEAD_WEBHOOK_URL.
 * Пример для cron (каждые 10 минут):
 *   0,10,20,30,40,50 * * * * cd /opt/preora && /usr/bin/node scripts/retry-deliveries.mjs >> /var/log/preora-retry.log 2>&1
 *
 * Флаги: --dry-run, --limit=20, --max-attempts=5, --data-dir=/path
 * Секреты и PII в вывод не попадают: печатаются только id и статусы.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { retryDeliveries } from '../server/delivery.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(`--${name}`);
const valueOf = (name, fallback) => {
  const prefix = `--${name}=`;
  const found = args.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
};
const intOf = (name, fallback) => {
  const raw = valueOf(name, String(fallback));
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    console.error(`Флаг --${name} должен быть целым числом больше 0`);
    process.exit(2);
  }
  return value;
};

const dataDir = valueOf('data-dir', process.env.DATA_DIR || path.join(ROOT, '.data'));
const webhookUrl = process.env.LEAD_WEBHOOK_URL || '';
const dryRun = hasFlag('dry-run');
const limit = intOf('limit', 20);
const maxAttempts = intOf('max-attempts', 5);

if (!webhookUrl) {
  console.error('LEAD_WEBHOOK_URL не задан. Повторная доставка не выполнялась.');
  process.exit(2);
}

try {
  const result = await retryDeliveries({ dataDir, webhookUrl, limit, maxAttempts, dryRun });
  console.log(
    JSON.stringify(
      {
        mode: dryRun ? 'dry-run' : 'retry',
        totalLeads: result.totalLeads,
        pendingBefore: result.pendingBefore,
        eligible: result.eligibleCount,
        skippedByAttempts: result.skippedByAttempts,
        delivered: result.delivered,
        failed: result.failed,
        results: result.results,
      },
      null,
      2,
    ),
  );
  if (!dryRun && result.failed > 0) process.exitCode = 1;
} catch (error) {
  console.error('Ошибка повторной доставки:', error.message);
  process.exitCode = 2;
}
