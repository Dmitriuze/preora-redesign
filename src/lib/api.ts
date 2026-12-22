export type ChatRole = 'user' | 'assistant';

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
  page?: string;
  website?: string;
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
  assistant: { aiEnabled: boolean; model: string | null; fallback: string };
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
  const response = await fetch('/api/assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, draft }),
  });
  return readJson<AssistantResponse>(response);
}

export async function submitLead(payload: LeadPayload): Promise<LeadResponse> {
  const response = await fetch('/api/leads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return readJson<LeadResponse>(response);
}

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch('/api/health');
  return readJson<HealthResponse>(response);
}
