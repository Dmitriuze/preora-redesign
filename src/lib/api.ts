import { processMessage } from '../../shared/assistant.js';

export type ChatRole = 'user' | 'assistant';

export const IS_STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === 'true';

function isAfterHoursMoscow(now = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Moscow', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === 'hour')?.value || 0);
  const minute = Number(parts.find((part) => part.type === 'minute')?.value || 0);
  const minutes = hour * 60 + minute;
  return !(minutes >= 9 * 60 && minutes < 18 * 60);
}

function moscowTime(now = new Date()): string {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(now);
}

export interface ChatMessagePayload {
  role: ChatRole;
  content: string;
}

export interface ProductRecommendation {
  type: 'product';
  primary: Record<string, unknown> | null;
  alternatives: Record<string, unknown>[];
  note: string | null;
  city: string | null;
}

export interface ServiceRecommendation {
  type: 'service';
  title: string;
  city: string;
  note: string | null;
}

export type Recommendation = ProductRecommendation | ServiceRecommendation;

export interface AssistantReply {
  text: string;
  quickReplies: string[];
  recommendation: Recommendation | null;
  showLeadForm: boolean;
}

export interface AssistantResponse {
  reply: AssistantReply;
  draft: Record<string, unknown>;
  meta: { aiUsed: boolean; mode: 'llm' | 'scenario' };
}

export interface UploadedDocument {
  id: string;
  name: string;
  format: 'pdf' | 'docx' | 'xlsx' | 'xls' | 'txt' | 'md' | 'markdown' | 'csv' | 'json';
  mime: string;
  size: number;
  status: 'parsed' | 'no_text';
  charCount: number;
  excerpt: string;
  message?: string;
}

export interface LeadPayload {
  name: string;
  phone: string;
  company?: string;
  email?: string;
  comment?: string;
  consent: boolean;
  source: 'assistant' | 'modal' | 'product' | 'contacts';
  city?: string;
  productSlug?: string;
  draft?: Record<string, unknown>;
  dialog?: ChatMessagePayload[];
  page?: string;
  website?: string;
}

export async function uploadDocument(file: File): Promise<UploadedDocument> {
  if (IS_STATIC_DEMO) {
    throw new Error('В статическом демо загрузка документов недоступна. Опишите задачу и ключевые параметры текстом.');
  }
  const response = await fetch('/api/documents', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
      'X-File-Type': file.type || 'application/octet-stream',
    },
    body: file,
  });
  return readJson<UploadedDocument>(response);
}

export interface LeadResponse {
  id: string | null;
  saved: boolean;
  createdAt?: string;
  afterHours?: boolean;
  delivery?: string;
  message: string;
}

export interface HealthResponse {
  status: 'ok';
  assistant: { aiEnabled: boolean; model: string | null; fallback: string; provider?: string; knowledgeChunks?: number };
  leads: { localStore: boolean; webhookConfigured: boolean };
  workingHours: { schedule: string; timezone: string; afterHoursNow: boolean; moscowTime: string };
}

async function readJson<T>(response: Response): Promise<T> {
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // Сервер мог вернуть HTML ошибки прокси — покажем понятное сообщение ниже.
  }
  if (!response.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : 'Сервис временно недоступен. Попробуйте ещё раз чуть позже.';
    throw new Error(message);
  }
  return data as T;
}

export async function requestAssistant(messages: ChatMessagePayload[], draft: Record<string, unknown>): Promise<AssistantResponse> {
  if (IS_STATIC_DEMO) {
    const lastUser = [...messages].reverse().find((message) => message.role === 'user');
    const engine = processMessage(lastUser?.content || '', draft || {});
    return {
      reply: {
        text: engine.text,
        quickReplies: engine.quickReplies || [],
        recommendation: (engine.recommendation as Recommendation | null) || null,
        showLeadForm: Boolean(engine.showLeadForm),
      },
      draft: engine.draft,
      meta: { aiUsed: false, mode: 'scenario' },
    };
  }
  const response = await fetch('/api/assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, draft }),
  });
  return readJson<AssistantResponse>(response);
}

export async function submitLead(payload: LeadPayload): Promise<LeadResponse> {
  if (IS_STATIC_DEMO) {
    const now = new Date();
    const afterHours = isAfterHoursMoscow(now);
    const id = `DEMO-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    try {
      const key = 'preora-demo-leads-v1';
      const existing = JSON.parse(localStorage.getItem(key) || '[]') as unknown[];
      existing.push({ id, createdAt: now.toISOString(), afterHours, ...payload });
      localStorage.setItem(key, JSON.stringify(existing.slice(-20)));
    } catch {
      // В приватном режиме localStorage может быть недоступен — демо всё равно показывает подтверждение.
    }
    return {
      id,
      saved: true,
      createdAt: now.toISOString(),
      afterHours,
      delivery: 'demo',
      message:
        'Демо-режим GitHub Pages: заявка сохранена только в этом браузере и не отправлена в CRM. На боевом сайте обращение получит инженер в рабочее время: ежедневно с 9:00 до 18:00 (МСК).',
    };
  }
  const response = await fetch('/api/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJson<LeadResponse>(response);
}

export async function fetchHealth(): Promise<HealthResponse> {
  if (IS_STATIC_DEMO) {
    const now = new Date();
    return {
      status: 'ok',
      assistant: { aiEnabled: false, model: null, fallback: 'scenario' },
      leads: { localStore: false, webhookConfigured: false },
      workingHours: {
        schedule: 'Ежедневно, 9:00–18:00 (МСК)',
        timezone: 'Europe/Moscow',
        afterHoursNow: isAfterHoursMoscow(now),
        moscowTime: moscowTime(now),
      },
    };
  }
  const response = await fetch('/api/health');
  return readJson<HealthResponse>(response);
}
