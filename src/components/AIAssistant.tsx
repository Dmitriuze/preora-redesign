import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
  type KeyboardEvent,
} from 'react';
import { Link } from 'react-router-dom';
import { COMPANY } from '../../shared/catalog.js';
import { summarizeDraft } from '../../shared/assistant.js';
import { useSite, type ChatLeadFields } from '../context/SiteContext';
import type { Recommendation } from '../lib/api';
import { Icon } from './Icon';

interface ProductLike {
  slug: string;
  name: string;
  rangeLabel: string;
  subtitle?: string;
  summary?: string;
  categoryId?: string;
}

function RecommendationCard({ recommendation, onNavigate }: { recommendation: Recommendation; onNavigate: () => void }) {
  if (recommendation.type === 'service') {
    return (
      <div className="rec-card rec-card--service">
        <span className="rec-card__eyebrow">Сервисная задача</span>
        <strong>{recommendation.title}</strong>
        <span>{recommendation.city || 'Город не указан'}</span>
      </div>
    );
  }
  const primary = recommendation.primary as unknown as ProductLike | null;
  return (
    <div className="rec-card">
      <span className="rec-card__eyebrow">
        <Icon name="spark" size={14} /> Предварительный подбор
      </span>
      {primary ? (
        <Link to={`/catalog/${primary.slug}`} className="rec-card__primary" onClick={onNavigate}>
          <span className="rec-card__meta">{primary.categoryId === 'modular' ? 'Модульные ИБП' : primary.categoryId === 'monoblock' ? 'Моноблочные ИБП' : 'Промышленные ИБП'}</span>
          <strong>{primary.name}</strong>
          <span className="rec-card__range">{primary.rangeLabel}</span>
          <span className="rec-card__link">
            Открыть карточку <Icon name="arrow-up-right" size={15} />
          </span>
        </Link>
      ) : (
        <p className="rec-card__note">{recommendation.note || 'Нужна консультация инженера.'}</p>
      )}
      {recommendation.alternatives.length > 0 && (
        <div className="rec-card__alternatives">
          <span>Ещё варианты:</span>
          <ul>
            {recommendation.alternatives.map((item) => {
              const product = item as unknown as ProductLike;
              return (
                <li key={product.slug}>
                  <Link to={`/catalog/${product.slug}`} onClick={onNavigate}>
                    {product.name} <span>{product.rangeLabel}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {recommendation.note && primary && <p className="rec-card__note">{recommendation.note}</p>}
      <p className="rec-card__disclaimer">
        Это ориентир по публичному каталогу. Конфигурацию, батареи, цену и срок подтверждает инженер.
      </p>
    </div>
  );
}

function ChatLeadForm() {
  const { submitChatLead, chat } = useSite();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [comment, setComment] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [errors, setErrors] = useState<{ name?: string; phone?: string; consent?: string }>({});
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const summary = chat.draft ? summarizeDraft(chat.draft) : '';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const next: { name?: string; phone?: string; consent?: string } = {};
    if (name.trim().length < 2) next.name = 'Укажите имя.';
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) next.phone = 'Укажите телефон в формате +7 (999) 123-45-67.';
    if (!consent) next.consent = 'Нужно согласие на обработку данных.';
    setErrors(next);
    if (Object.keys(next).length) return;
    setSubmitting(true);
    setServerError('');
    try {
      await submitChatLead({ name, phone, company, comment, consent, website });
    } catch (error) {
      setServerError(error instanceof Error ? error.message : 'Не удалось сохранить заявку. Попробуйте ещё раз.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="chat-lead-form" onSubmit={handleSubmit} noValidate aria-label="Контакты для инженера">
      <div className="chat-lead-form__heading">
        <span className="chat-lead-form__step">Заявка инженеру</span>
        <span>Сохраним в базе и передадим в рабочее время</span>
      </div>
      {summary && (
        <p className="chat-lead-form__summary">
          <Icon name="shield" size={15} /> {summary}
        </p>
      )}
      <div className="field">
        <label htmlFor="chat-name">Имя *</label>
        <input
          id="chat-name"
          name="name"
          autoComplete="name"
          placeholder="Как к вам обращаться"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'chat-name-error' : undefined}
        />
        {errors.name && <p className="field-error" id="chat-name-error">{errors.name}</p>}
      </div>
      <div className="field">
        <label htmlFor="chat-phone">Телефон *</label>
        <input
          id="chat-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="+7 (999) 123-45-67"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          aria-invalid={Boolean(errors.phone)}
          aria-describedby={errors.phone ? 'chat-phone-error' : undefined}
        />
        {errors.phone && <p className="field-error" id="chat-phone-error">{errors.phone}</p>}
      </div>
      <div className="field">
        <label htmlFor="chat-company">Компания</label>
        <input
          id="chat-company"
          name="company"
          autoComplete="organization"
          placeholder="Необязательно"
          value={company}
          onChange={(event) => setCompany(event.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="chat-comment">Уточнение</label>
        <textarea
          id="chat-comment"
          name="comment"
          rows={2}
          placeholder="Модель ИБП, особенности объекта — если важно"
          value={comment}
          onChange={(event) => setComment(event.target.value)}
        />
      </div>
      <div className="hp-field" aria-hidden="true">
        <label htmlFor="chat-website">Не заполняйте это поле</label>
        <input id="chat-website" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} />
      </div>
      <div className="field field--checkbox">
        <label className="checkbox-row" htmlFor="chat-consent">
          <input
            id="chat-consent"
            type="checkbox"
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
            aria-invalid={Boolean(errors.consent)}
            aria-describedby={errors.consent ? 'chat-consent-error' : undefined}
          />
          <span>
            Согласен на обработку персональных данных по{' '}
            <a href="https://www.preora.com/privacy-policy/" target="_blank" rel="noopener noreferrer">
              политике
            </a>
            . *
          </span>
        </label>
        {errors.consent && <p className="field-error" id="chat-consent-error">{errors.consent}</p>}
      </div>
      {serverError && (
        <p className="form-error" role="alert">
          {serverError}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-block btn-sm" disabled={submitting}>
        {submitting ? 'Сохраняем…' : 'Сохранить заявку'}
        {!submitting && <Icon name="arrow-right" size={17} />}
      </button>
    </form>
  );
}

export function AIAssistant() {
  const {
    assistantOpen,
    chat,
    openAssistant,
    closeAssistant,
    sendChatMessage,
    retryLastMessage,
    resetChat,
    health,
  } = useSite();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (assistantOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [assistantOpen]);

  useEffect(() => {
    if (!assistantOpen) return;
    const node = messagesRef.current;
    if (!node) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    node.scrollTo({ top: node.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
  }, [assistantOpen, chat.messages.length, chat.loading, chat.showLeadForm, chat.quickReplies.length, chat.recommendation]);

  const handleBackdrop = (event: ReactMouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) closeAssistant();
  };

  const submitInput = async (event?: FormEvent) => {
    event?.preventDefault();
    const value = input.trim();
    if (!value || chat.loading) return;
    setInput('');
    await sendChatMessage(value);
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submitInput();
    }
  };

  const lastAssistantIndex = chat.messages.reduce((last, message, index) => (message.role === 'assistant' ? index : last), -1);
  const afterHoursNow = Boolean(health?.workingHours.afterHoursNow);
  const aiEnabled = Boolean(health?.assistant.aiEnabled);

  return (
    <>
      <button
        type="button"
        className="assistant-launcher"
        aria-haspopup="dialog"
        aria-controls="assistant-dialog"
        onClick={() => openAssistant()}
      >
        <span className="assistant-launcher__icon">
          <Icon name="chat" size={22} />
        </span>
        <span className="assistant-launcher__text">
          <strong>Подобрать ИБП</strong>
          <small>Помощник · 24/7</small>
        </span>
      </button>

      <dialog
        ref={dialogRef}
        id="assistant-dialog"
        className="assistant-dialog"
        aria-labelledby="assistant-title"
        onClose={closeAssistant}
        onClick={handleBackdrop}
      >
        <div className="assistant-panel">
          <header className="assistant-header">
            <div className="assistant-header__identity">
              <span className="assistant-avatar" aria-hidden="true">
                <Icon name="spark" size={22} />
              </span>
              <div>
                <h2 id="assistant-title">Помощник по подбору ИБП</h2>
                <p className="assistant-status">
                  <span className="status-dot" aria-hidden="true" /> Отвечает круглосуточно
                  <span className="assistant-mode" title={aiEnabled ? 'Подключена ИИ-модель' : 'Демо-режим без внешней ИИ-модели'}>
                    {aiEnabled ? 'ИИ' : 'сценарный режим'}
                  </span>
                </p>
              </div>
            </div>
            <div className="assistant-header__actions">
              <button type="button" className="icon-button" aria-label="Начать разговор заново" title="Начать разговор заново" onClick={resetChat}>
                <Icon name="refresh" size={19} />
              </button>
              <button type="button" className="icon-button" aria-label="Закрыть помощника" title="Закрыть" onClick={closeAssistant}>
                <Icon name="close" size={21} />
              </button>
            </div>
          </header>

          <div className="assistant-context" role="note">
            <Icon name="clock" size={16} />
            <span>
              {health
                ? afterHoursNow
                  ? 'Сейчас нерабочее время. Заявка сохранится и попадёт к инженеру в рабочее время: ' + health.workingHours.schedule + '.'
                  : `Инженеры на связи по графику: ${health.workingHours.schedule}. Заявку можно оставить прямо в чате.`
                : `Инженеры работают ${COMPANY.hours}. Помощник принимает обращения круглосуточно.`}
            </span>
          </div>

          <div className="assistant-messages" ref={messagesRef} role="log" aria-live="polite" aria-label="Сообщения помощника">
            {chat.messages.map((message, index) => (
              <div key={message.id} className={`chat-row chat-row--${message.role}${message.meta === 'saved-lead' ? ' chat-row--success' : ''}`}>
                {message.role === 'assistant' && (
                  <span className="chat-avatar" aria-hidden="true">
                    <Icon name="spark" size={16} />
                  </span>
                )}
                <div className="chat-bubble">
                  <p>{message.text}</p>
                  {index === lastAssistantIndex && chat.recommendation && message.role === 'assistant' && (
                    <RecommendationCard recommendation={chat.recommendation} onNavigate={closeAssistant} />
                  )}
                  {message.role === 'assistant' && message.meta === 'saved-lead' && (
                    <a className="chat-call-link" href={COMPANY.phoneHref}>
                      <Icon name="phone" size={16} /> {COMPANY.phone}
                    </a>
                  )}
                </div>
              </div>
            ))}

            {chat.loading && (
              <div className="chat-row chat-row--assistant">
                <span className="chat-avatar" aria-hidden="true">
                  <Icon name="spark" size={16} />
                </span>
                <div className="chat-bubble chat-bubble--typing" role="status">
                  <span className="typing-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span className="sr-only">Помощник печатает…</span>
                </div>
              </div>
            )}

            {chat.error && !chat.loading && (
              <div className="chat-error" role="alert">
                <p>{chat.error}</p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => void retryLastMessage()}>
                  <Icon name="refresh" size={16} /> Повторить
                </button>
              </div>
            )}

            {chat.showLeadForm && !chat.leadSaved && !chat.loading && <ChatLeadForm />}
          </div>

          {!chat.loading && !chat.showLeadForm && !chat.leadSaved && chat.quickReplies.length > 0 && (
            <div className="assistant-quick" aria-label="Быстрые ответы">
              {chat.quickReplies.map((reply) => (
                <button key={reply} type="button" className="quick-chip" onClick={() => void sendChatMessage(reply)}>
                  {reply}
                </button>
              ))}
            </div>
          )}

          {chat.leadSaved ? (
            <div className="assistant-new">
              <button type="button" className="btn btn-secondary btn-block btn-sm" onClick={resetChat}>
                <Icon name="refresh" size={16} /> Начать новый подбор
              </button>
            </div>
          ) : (
            <form className="assistant-composer" onSubmit={submitInput}>
              <label htmlFor="assistant-input" className="sr-only">
                Сообщение помощнику
              </label>
              <input
                id="assistant-input"
                name="message"
                type="text"
                autoComplete="off"
                maxLength={500}
                placeholder="Напишите сообщение или выберите вариант…"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleComposerKeyDown}
                disabled={chat.loading}
              />
              <button type="submit" className="assistant-send" aria-label="Отправить сообщение" disabled={chat.loading || !input.trim()}>
                <Icon name="send" size={20} />
              </button>
            </form>
          )}

          <footer className="assistant-footer">
            {health && !aiEnabled ? (
              <p>
                <Icon name="lock" size={13} /> Демо-режим: ответы по сценарию, без подключённой внешней ИИ-модели. Данные формы
                остаются на сервере ПРЕОРА.
              </p>
            ) : (
              <p>
                <Icon name="lock" size={13} /> Помощник не называет цены и сроки без расчёта. Точные условия подтверждает инженер.
              </p>
            )}
          </footer>
        </div>
      </dialog>
    </>
  );
}
