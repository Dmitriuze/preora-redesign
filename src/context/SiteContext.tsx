import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';
import { startConversation, createInitialDraft } from '../../shared/assistant.js';
import {
  fetchHealth,
  requestAssistant,
  submitLead,
  uploadDocument,
  type ChatMessagePayload,
  type HealthResponse,
  type LeadPayload,
  type LeadResponse,
  type Recommendation,
  type UploadedDocument,
} from '../lib/api';

export interface AssistantPreset {
  intent?: 'selection' | 'service' | 'contact' | 'price';
  productSlug?: string;
}

export interface LeadPreset {
  source?: 'modal' | 'product' | 'contacts';
  productSlug?: string;
  title?: string;
  subtitle?: string;
  initialComment?: string;
}

export interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  meta?: 'saved-lead' | 'error';
}

interface ChatState {
  messages: ChatItem[];
  draft: Record<string, unknown> | null;
  quickReplies: string[];
  recommendation: Recommendation | null;
  showLeadForm: boolean;
  loading: boolean;
  uploading: boolean;
  error: string | null;
  started: boolean;
  leadSaved: LeadResponse | null;
}

interface LeadDialogState {
  open: boolean;
  preset: LeadPreset;
}

interface SiteContextValue {
  assistantOpen: boolean;
  chat: ChatState;
  openAssistant: (preset?: AssistantPreset) => void;
  closeAssistant: () => void;
  sendChatMessage: (text: string) => Promise<void>;
  attachChatDocuments: (files: File[]) => Promise<void>;
  requestChatLeadForm: () => void;
  retryLastMessage: () => Promise<void>;
  resetChat: () => void;
  submitChatLead: (fields: ChatLeadFields) => Promise<LeadResponse>;
  leadDialog: LeadDialogState;
  openLead: (preset?: LeadPreset) => void;
  closeLead: () => void;
  health: HealthResponse | null;
}

export interface ChatLeadFields {
  name: string;
  phone: string;
  email?: string;
  company?: string;
  comment?: string;
  consent: boolean;
  website?: string;
}

const EMPTY_CHAT: ChatState = {
  messages: [],
  draft: null,
  quickReplies: [],
  recommendation: null,
  showLeadForm: false,
  loading: false,
  uploading: false,
  error: null,
  started: false,
  leadSaved: null,
};

const STORAGE_KEY = 'preora-assistant-session-v1';
const SiteContext = createContext<SiteContextValue | null>(null);
const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const AI_ENGINEER_GREETING =
  'Здравствуйте. Я инженер-консультант PREORA по бесперебойному питанию. Расскажите своими словами, что нужно защитить и что для вас важно — например, «серверная примерно на 30 кВт, хочу запас минут на 15» или пришлите опросный лист. Я задам уточняющие вопросы, подготовлю предварительный расчёт и передам заявку ответственному инженеру: финальное предложение подготовит старший инженер после проверки и отдельной связи с вами.';

function loadSession(): ChatState | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ChatState>;
    if (!parsed || !Array.isArray(parsed.messages) || !parsed.messages.length) return null;
    return {
      ...EMPTY_CHAT,
      ...parsed,
      loading: false,
      uploading: false,
      error: null,
      messages: parsed.messages.filter(
        (item): item is ChatItem =>
          Boolean(item) && typeof item.id === 'string' && typeof item.text === 'string' && (item.role === 'user' || item.role === 'assistant'),
      ),
      leadSaved: parsed.leadSaved || null,
    };
  } catch {
    return null;
  }
}

export function SiteProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const initialSession = useRef<ChatState | null>(null);
  if (initialSession.current === null) initialSession.current = loadSession() || EMPTY_CHAT;

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [chat, setChat] = useState<ChatState>(initialSession.current);
  const [leadDialog, setLeadDialog] = useState<LeadDialogState>({ open: false, preset: {} });
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const pendingRef = useRef(false);
  const aiEnabled = Boolean(health?.assistant.aiEnabled);

  useEffect(() => {
    let alive = true;
    fetchHealth()
      .then((data) => {
        if (alive) setHealth(data);
      })
      .catch(() => {
        // В офлайн-демо health может быть недоступен — интерфейс продолжит работать.
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    try {
      if (chat.started && chat.messages.length) {
        const { loading: _loading, error: _error, ...persisted } = chat;
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(persisted));
      } else {
        sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // sessionStorage может быть отключён настройками приватности — не блокируем чат.
    }
  }, [chat]);

  const startNewChat = useCallback((preset: AssistantPreset = {}) => {
    const started = startConversation(preset);
    setChat({
      ...EMPTY_CHAT,
      started: true,
      messages: [{ id: newId(), role: 'assistant', text: aiEnabled ? AI_ENGINEER_GREETING : started.text }],
      draft: started.draft,
      quickReplies: aiEnabled ? [] : started.quickReplies,
      recommendation: aiEnabled ? null : (started.recommendation as Recommendation | null) || null,
      showLeadForm: aiEnabled ? false : Boolean(started.showLeadForm),
    });
  }, [aiEnabled]);

  const openAssistant = useCallback(
    (preset?: AssistantPreset) => {
      const hasPreset = Boolean(preset && (preset.productSlug || preset.intent));
      if (hasPreset) {
        startNewChat(preset);
      } else {
        setChat((current) => {
          if (current.started) return current;
          const started = startConversation({});
          return {
            ...EMPTY_CHAT,
            started: true,
            messages: [{ id: newId(), role: 'assistant', text: aiEnabled ? AI_ENGINEER_GREETING : started.text }],
            draft: started.draft,
            quickReplies: aiEnabled ? [] : started.quickReplies,
          };
        });
      }
      setAssistantOpen(true);
    },
    [startNewChat, aiEnabled],
  );

  const closeAssistant = useCallback(() => setAssistantOpen(false), []);
  const resetChat = useCallback(() => {
    startNewChat({});
  }, [startNewChat]);

  const requestReply = useCallback(async (history: ChatItem[], draft: Record<string, unknown> | null) => {
    const payload: ChatMessagePayload[] = history.slice(-20).map((message) => ({
      role: message.role,
      content: message.text,
    }));
    try {
      const response = await requestAssistant(payload, draft || createInitialDraft());
      const assistantItem: ChatItem = { id: newId(), role: 'assistant', text: response.reply.text };
      setChat((current) => ({
        ...current,
        messages: [...current.messages, assistantItem],
        draft: response.draft,
        quickReplies: response.reply.quickReplies || [],
        recommendation: response.reply.recommendation,
        showLeadForm: Boolean(response.reply.showLeadForm),
        loading: false,
        uploading: false,
        error: null,
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось получить ответ помощника.';
      setChat((current) => ({ ...current, loading: false, uploading: false, error: message }));
    }
  }, []);

  const sendChatMessage = useCallback(
    async (text: string) => {
      const value = text.trim();
      if (!value || pendingRef.current) return;
      pendingRef.current = true;
      const userItem: ChatItem = { id: newId(), role: 'user', text: value };
      const base = chat.started
        ? chat
        : { ...EMPTY_CHAT, started: true, draft: createInitialDraft() as Record<string, unknown> };
      const history = [...base.messages, userItem];
      setChat({
        ...base,
        messages: history,
        quickReplies: [],
        loading: true,
        uploading: false,
        error: null,
        showLeadForm: false,
        recommendation: null,
      });
      await requestReply(history, base.draft);
      pendingRef.current = false;
    },
    [chat, requestReply],
  );

  const attachChatDocuments = useCallback(
    async (files: File[]) => {
      if (!files.length || pendingRef.current) return;
      const current = chat.started
        ? chat
        : { ...EMPTY_CHAT, started: true, draft: createInitialDraft() as Record<string, unknown> };
      const draft = (current.draft || {}) as Record<string, unknown>;
      const existing = Array.isArray(draft.documents) ? (draft.documents as UploadedDocument[]) : [];
      const freeSlots = 3 - existing.length;
      if (freeSlots <= 0) {
        setChat((state) => ({ ...state, error: 'К заявке можно прикрепить не более трёх документов.' }));
        return;
      }
      pendingRef.current = true;
      setChat((state) => ({ ...state, uploading: true, loading: false, error: null, showLeadForm: false, quickReplies: [], recommendation: null }));
      try {
        const uploaded: UploadedDocument[] = [];
        for (const file of files.slice(0, freeSlots)) {
          if (file.size > 10 * 1024 * 1024) throw new Error(`Файл «${file.name}» больше 10 МБ.`);
          uploaded.push(await uploadDocument(file));
        }
        const nextDraft = { ...(current.draft || createInitialDraft()), ...draft, documents: [...existing, ...uploaded] };
        const note = uploaded
          .map(
            (doc) =>
              `📎 Прикреплён документ: ${doc.name}${doc.status === 'parsed' ? ` (текст извлечён, ${doc.charCount} симв.)` : ' (текст не извлечён — это может быть скан)'}`,
          )
          .join('\n');
        const userItem: ChatItem = { id: newId(), role: 'user', text: note };
        const history = [...current.messages, userItem];
        setChat((state) => ({
          ...state,
          messages: history,
          draft: nextDraft,
          uploading: false,
          loading: true,
          error: null,
          quickReplies: [],
          recommendation: null,
          showLeadForm: false,
        }));
        await requestReply(history, nextDraft);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Не удалось загрузить документ.';
        setChat((state) => ({ ...state, loading: false, uploading: false, error: message }));
      } finally {
        pendingRef.current = false;
      }
    },
    [chat, requestReply],
  );

  const requestChatLeadForm = useCallback(() => {
    setChat((current) => ({
      ...current,
      showLeadForm: true,
      quickReplies: [],
      recommendation: null,
      error: null,
    }));
  }, []);

  const retryLastMessage = useCallback(async () => {
    if (pendingRef.current || !chat.messages.length) return;
    pendingRef.current = true;
    setChat((current) => ({ ...current, loading: true, error: null }));
    const history = chat.messages.slice(-20);
    await requestReply(history, chat.draft);
    pendingRef.current = false;
  }, [chat.draft, chat.messages, requestReply]);

  const submitChatLead = useCallback(
    async (fields: ChatLeadFields): Promise<LeadResponse> => {
      const draft = (chat.draft || {}) as Record<string, unknown>;
      const payload: LeadPayload = {
        name: fields.name.trim(),
        phone: fields.phone.trim(),
        email: fields.email?.trim() || '',
        company: fields.company?.trim() || '',
        comment: fields.comment?.trim() || '',
        consent: fields.consent,
        source: 'assistant',
        city:
          typeof draft.city === 'string'
            ? draft.city
            : typeof (draft.brief as { city?: unknown } | undefined)?.city === 'string'
              ? String((draft.brief as { city?: unknown }).city)
              : '',
        productSlug:
          (typeof draft.sourceProduct === 'string' && draft.sourceProduct) ||
          (typeof draft.productSlug === 'string' && draft.productSlug) ||
          '',
        draft,
        dialog: chat.messages
          .filter((message) => message.meta !== 'saved-lead')
          .slice(-30)
          .map((message) => ({ role: message.role, content: message.text.slice(0, 4000) })),
        page: `${location.pathname}${location.search}`,
        website: fields.website || '',
      };
      const response = await submitLead(payload);
      const documentsCount = Array.isArray((draft as { documents?: unknown[] }).documents) ? (draft as { documents: unknown[] }).documents.length : 0;
      setChat((current) => ({
        ...current,
        showLeadForm: false,
        leadSaved: response,
        quickReplies: [],
        recommendation: null,
        messages: [
          ...current.messages,
          {
            id: newId(),
            role: 'assistant',
            meta: 'saved-lead',
            text: `Готово. ${response.message}${response.id ? ` Номер обращения: ${response.id}.` : ''} Старший инженер проверит предварительный расчёт${documentsCount ? ` и приложенные документы (${documentsCount})` : ''} и свяжется с вами отдельно для уточнения и финального предложения. Если удобнее, позвоните: +7 (495) 781-43-46.`,
          },
        ],
      }));
      return response;
    },
    [chat.draft, chat.messages, location.pathname, location.search],
  );

  const openLead = useCallback((preset: LeadPreset = {}) => {
    setLeadDialog({ open: true, preset });
  }, []);
  const closeLead = useCallback(() => setLeadDialog((current) => ({ ...current, open: false })), []);

  const value = useMemo<SiteContextValue>(
    () => ({
      assistantOpen,
      chat,
      openAssistant,
      closeAssistant,
      sendChatMessage,
      attachChatDocuments,
      requestChatLeadForm,
      retryLastMessage,
      resetChat,
      submitChatLead,
      leadDialog,
      openLead,
      closeLead,
      health,
    }),
    [
      assistantOpen,
      chat,
      openAssistant,
      closeAssistant,
      sendChatMessage,
      attachChatDocuments,
      requestChatLeadForm,
      retryLastMessage,
      resetChat,
      submitChatLead,
      leadDialog,
      openLead,
      closeLead,
      health,
    ],
  );

  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export function useSite(): SiteContextValue {
  const value = useContext(SiteContext);
  if (!value) throw new Error('useSite должен использоваться внутри SiteProvider');
  return value;
}
