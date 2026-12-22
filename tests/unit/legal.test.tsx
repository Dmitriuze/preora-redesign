import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEGAL_DOCUMENTS, getLegalDocument } from '../../shared/legal.js';
import App from '../../src/App';
import { SiteProvider } from '../../src/context/SiteContext';

const privacy = LEGAL_DOCUMENTS.privacy as {
  slug: string;
  title: string;
  intro: string[];
  sections: { heading: string; blocks: { type: string; text?: string; items?: string[] }[] }[];
  updated: string;
};
const confidentiality = LEGAL_DOCUMENTS.confidentiality as typeof privacy;

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SiteProvider>
        <App />
      </SiteProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({
          status: 'ok',
          assistant: { aiEnabled: false, model: null, fallback: 'scenario' },
          leads: { localStore: true, webhookConfigured: false },
          workingHours: { schedule: 'Ежедневно, 9:00–18:00 (МСК)', timezone: 'Europe/Moscow', afterHoursNow: false, moscowTime: '23.12.2026, 12:00' },
        }),
      } as Response),
    ),
  );
});

describe('юридические документы', () => {
  it('перенесены полностью: 10 разделов политики ПДн и 8 разделов политики конфиденциальности', () => {
    expect(privacy.sections).toHaveLength(10);
    expect(confidentiality.sections).toHaveLength(8);
    expect(privacy.intro[0]).toContain('152-ФЗ');
    expect(privacy.sections.map((s) => s.heading)).toContain('10. Контактная информация');
    expect(privacy.sections.map((s) => s.heading)).toContain('6. Срок хранения персональных данных');
    expect(confidentiality.sections.map((s) => s.heading)).toContain('8. Контакты');
    expect(privacy.updated).toContain('23.12.2026');
    expect(confidentiality.updated).toContain('23.12.2026');
    const allText = JSON.stringify(LEGAL_DOCUMENTS);
    expect(allText).toContain('не более 3 (трёх) лет');
    expect(allText).toContain('info@preora.com');
  });

  it('getLegalDocument находит документ по slug и не находит неизвестный', () => {
    expect(getLegalDocument('privacy-policy')?.title).toBe('Политика обработки персональных данных');
    expect(getLegalDocument('confidentiality')?.title).toBe('Политика конфиденциальности');
    expect(getLegalDocument('unknown')).toBeUndefined();
  });

  it('страница политики ПДн рендерит все разделы, кликабельные контакты и локальные ссылки в футере', async () => {
    renderApp('/privacy-policy');
    expect(screen.getByRole('heading', { level: 1, name: 'Политика обработки персональных данных' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).length).toBeGreaterThanOrEqual(10);
    expect(screen.getByRole('heading', { level: 2, name: '6. Срок хранения персональных данных' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: '10. Контактная информация' })).toBeInTheDocument();
    const doc = screen.getByRole('article');
    expect(within(doc).getAllByRole('link', { name: 'info@preora.com' }).length).toBeGreaterThan(0);
    expect(within(doc).getByRole('link', { name: 'preora.com/privacy-policy/' })).toHaveAttribute('href', 'https://www.preora.com/privacy-policy/');
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByRole('link', { name: 'Политика обработки персональных данных' })).toHaveAttribute('href', '/privacy-policy');
    expect(within(footer).getByRole('link', { name: 'Политика конфиденциальности' })).toHaveAttribute('href', '/confidentiality');
    await waitFor(() => expect(document.title).toBe('Политика обработки персональных данных — ПРЕОРА'));
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://www.preora.com/privacy-policy');
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('index, follow');
    expect(document.querySelector('script#seo-jsonld')?.textContent).toContain('"@type":"WebPage"');
  });

  it('страница политики конфиденциальности доступна по своему маршруту и содержит оглавление документа', async () => {
    renderApp('/confidentiality');
    expect(screen.getByRole('heading', { level: 1, name: 'Политика конфиденциальности' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: '1. Информация, которую мы собираем' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: '8. Контакты' })).toBeInTheDocument();
    const aside = screen.getByRole('complementary', { name: 'Дополнительная информация' });
    expect(within(aside).getByRole('link', { name: 'Политика обработки данных' })).toHaveAttribute('href', '/privacy-policy');
    expect(within(aside).getByRole('link', { name: 'Политика конфиденциальности' })).toHaveAttribute('href', '/confidentiality');
    await waitFor(() => expect(document.title).toBe('Политика конфиденциальности — ПРЕОРА'));
  });
});
