import { useEffect, useRef, useState, type FormEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { COMPANY, getProduct } from '../../shared/catalog.js';
import { submitLead, type LeadResponse } from '../lib/api';
import { useSite } from '../context/SiteContext';
import { Icon } from './Icon';

interface FieldErrors {
  name?: string;
  phone?: string;
  email?: string;
  consent?: string;
}

export function LeadDialog() {
  const { leadDialog, closeLead, health } = useSite();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [comment, setComment] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<LeadResponse | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (leadDialog.open) {
      setName('');
      setPhone('');
      setCompany('');
      setEmail('');
      setComment(leadDialog.preset.initialComment || '');
      setConsent(false);
      setWebsite('');
      setErrors({});
      setSubmitError('');
      setSubmitting(false);
      setResult(null);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [leadDialog.open, leadDialog.preset]);

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};
    if (name.trim().length < 2) next.name = 'Укажите имя — как к вам обращаться.';
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) next.phone = 'Укажите телефон в формате +7 (999) 123-45-67.';
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) next.email = 'Проверьте адрес электронной почты.';
    if (!consent) next.consent = 'Нужно согласие на обработку персональных данных.';
    return next;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const response = await submitLead({
        name: name.trim(),
        phone: phone.trim(),
        company: company.trim(),
        email: email.trim(),
        comment: comment.trim(),
        consent,
        source: leadDialog.preset.source === 'product' ? 'product' : leadDialog.preset.source === 'contacts' ? 'contacts' : 'modal',
        productSlug: leadDialog.preset.productSlug || '',
        page: `${window.location.pathname}${window.location.search}`,
        website,
      });
      setResult(response);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Не удалось отправить заявку. Попробуйте ещё раз.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBackdrop = (event: ReactMouseEvent<HTMLDialogElement>) => {
    if (event.target === dialogRef.current) closeLead();
  };
  const presetProduct = leadDialog.preset.productSlug ? getProduct(leadDialog.preset.productSlug) : null;

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog lead-dialog"
      aria-labelledby="lead-dialog-title"
      onClose={closeLead}
      onClick={handleBackdrop}
    >
      <div className="modal-panel">
        <button type="button" className="modal-close" aria-label="Закрыть форму заявки" onClick={closeLead}>
          <Icon name="close" size={22} />
        </button>
        {result ? (
          <div className="lead-success" role="status">
            <span className="lead-success__icon">
              <Icon name="check" size={30} />
            </span>
            <p className="eyebrow">Обращение зафиксировано</p>
            <h2 id="lead-dialog-title">Заявка сохранена</h2>
            <p>{result.message}</p>
            {result.id && <p className="lead-success__id">Номер обращения: {result.id}</p>}
            <p className="form-note">{COMPANY.hours}. Телефон для связи: {COMPANY.phone}.</p>
            <button type="button" className="btn btn-primary btn-block" onClick={closeLead}>
              Готово
            </button>
          </div>
        ) : (
          <>
            <div className="modal-heading">
              <p className="eyebrow">ПРЕОРА · обратная связь</p>
              <h2 id="lead-dialog-title">{leadDialog.preset.title || 'Оставить заявку'}</h2>
              <p>
                {leadDialog.preset.subtitle ||
                  'Зафиксируем задачу и передадим инженеру. Инженеры работают ежедневно с 9:00 до 18:00 (МСК); обращение сохранится и в нерабочее время.'}
              </p>
            </div>
            {presetProduct && (
              <div className="preset-chip">
                <Icon name="layers" size={18} />
                <span>
                  Интерес к модели: {presetProduct.name} — {presetProduct.rangeLabel}
                </span>
              </div>
            )}
            {health?.workingHours.afterHoursNow && (
              <div className="offhours-note" role="status">
                <Icon name="clock" size={18} />
                <span>Сейчас нерабочее время. Заявка сохранится и попадёт к инженеру в рабочее время.</span>
              </div>
            )}
            <form className="lead-form" onSubmit={handleSubmit} noValidate>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="lead-name">Имя и фамилия *</label>
                  <input
                    id="lead-name"
                    name="name"
                    autoComplete="name"
                    placeholder="Как к вам обращаться"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? 'lead-name-error' : undefined}
                    required
                  />
                  {errors.name && <p className="field-error" id="lead-name-error">{errors.name}</p>}
                </div>
                <div className="field">
                  <label htmlFor="lead-phone">Телефон *</label>
                  <input
                    id="lead-phone"
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="+7 (999) 123-45-67"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    aria-invalid={Boolean(errors.phone)}
                    aria-describedby={errors.phone ? 'lead-phone-error' : undefined}
                    required
                  />
                  {errors.phone && <p className="field-error" id="lead-phone-error">{errors.phone}</p>}
                </div>
                <div className="field">
                  <label htmlFor="lead-company">Компания</label>
                  <input
                    id="lead-company"
                    name="company"
                    autoComplete="organization"
                    placeholder="Название организации"
                    value={company}
                    onChange={(event) => setCompany(event.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="lead-email">Электронная почта</label>
                  <input
                    id="lead-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@company.ru"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'lead-email-error' : undefined}
                  />
                  {errors.email && <p className="field-error" id="lead-email-error">{errors.email}</p>}
                </div>
              </div>
              <div className="field">
                <label htmlFor="lead-comment">Задача</label>
                <textarea
                  id="lead-comment"
                  name="comment"
                  rows={4}
                  placeholder="Например: подобрать ИБП для серверной, нагрузка 60 кВт, объект в Москве"
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                />
              </div>
              <div className="hp-field" aria-hidden="true">
                <label htmlFor="lead-website">Не заполняйте это поле</label>
                <input
                  id="lead-website"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(event) => setWebsite(event.target.value)}
                />
              </div>
              <div className="field field--checkbox">
                <label className="checkbox-row" htmlFor="lead-consent">
                  <input
                    id="lead-consent"
                    name="consent"
                    type="checkbox"
                    checked={consent}
                    onChange={(event) => setConsent(event.target.checked)}
                    aria-invalid={Boolean(errors.consent)}
                    aria-describedby={errors.consent ? 'lead-consent-error' : undefined}
                  />
                  <span>
                    Согласен на обработку персональных данных в соответствии с{' '}
                    <Link to="/privacy-policy" target="_blank" rel="noopener noreferrer">
                      политикой
                    </Link>
                    . *
                  </span>
                </label>
                {errors.consent && <p className="field-error" id="lead-consent-error">{errors.consent}</p>}
              </div>
              {submitError && (
                <p className="form-error" role="alert">
                  {submitError}
                </p>
              )}
              <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
                {submitting ? 'Сохраняем заявку…' : 'Отправить заявку'}
                {!submitting && <Icon name="arrow-right" size={18} />}
              </button>
              <p className="form-note">
                Нажимая кнопку, вы соглашаетесь с обработкой данных. Мы не запрашиваем платёжные или паспортные данные.
              </p>
            </form>
          </>
        )}
      </div>
    </dialog>
  );
}
