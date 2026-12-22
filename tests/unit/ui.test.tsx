import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { SiteProvider } from '../../src/context/SiteContext';

const health = {
  status: 'ok',
  assistant: { aiEnabled: false, model: null, fallback: 'scenario' },
  leads: { localStore: true, webhookConfigured: false },
  workingHours: { schedule: 'Ежедневно, 9:00–18:00 (МСК)', timezone: 'Europe/Moscow', afterHoursNow: false, moscowTime: '23.12.2026, 12:00' },
};

function jsonResponse(data: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  } as Response);
}

function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <SiteProvider>
        <App />
      </SiteProvider>
    </MemoryRouter>,
  );
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/api/health')) return jsonResponse(health);
    if (url.endsWith('/api/assistant')) {
      return jsonResponse({
        reply: {
          text: 'Где планируете разместить ИБП?',
          quickReplies: ['В стойке', 'На полу', 'Пока не знаю'],
          recommendation: null,
          showLeadForm: false,
        },
        draft: { intent: 'selection', loadKw: 100 },
        meta: { aiUsed: false, mode: 'scenario' },
      });
    }
    if (url.endsWith('/api/leads')) {
      return jsonResponse(
        {
          id: 'PR-20261223-ABC123',
          saved: true,
          afterHours: false,
          delivery: 'local',
          message: 'Заявка сохранена. Передадим её инженеру в рабочее время: ежедневно с 9:00 до 18:00 (МСК).',
        },
        201,
      );
    }
    return jsonResponse({ error: 'Unexpected request' }, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
});

describe('главная страница', () => {
  it('рендерит новый оффер, каталог, AI-блок и корректную семантику заголовков', async () => {
    renderApp('/');
    expect(screen.getByRole('heading', { level: 1, name: /Бесперебойность, продуманная/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Три архитектуры/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Не знаете, какой ИБП нужен/ })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: /Смотреть серию/ }).length).toBe(3);
    expect(screen.getByRole('button', { name: /Подобрать ИБП.*Помощник/i })).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/health'));
  });

  it('позиционирует ПРЕОРА как партнёра по бесперебойности, а не как подрядчика', async () => {
    renderApp('/');
    expect(screen.getByText(/Не просто поставка — партнёрство/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Не подрядчики — партнёры по бесперебойности.' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Партнёр по бесперебойности, а не просто поставщик ИБП' })).toBeInTheDocument();
    expect(screen.queryByText(/Один подрядчик/i)).toBeNull();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/health'));
  });
});

describe('помощник', () => {
  it('открывает диалог по CTA, отправляет сообщение и показывает ответ сервера', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(screen.getByRole('button', { name: 'Подобрать ИБП' }));
    const dialog = screen.getByRole('dialog', { name: /Помощник по подбору ИБП/ });
    expect(within(dialog).getByText(/Какая ожидаемая мощность нагрузки/)).toBeInTheDocument();
    expect(within(dialog).getAllByText(/сценарный режим/).length).toBeGreaterThan(0);

    await user.click(within(dialog).getByRole('button', { name: '100 кВт' }));
    expect(await within(dialog).findByText('Где планируете разместить ИБП?')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'В стойке' })).toBeInTheDocument();
    const assistantCall = fetchMock.mock.calls.find(([url]) => String(url) === '/api/assistant');
    expect(assistantCall).toBeTruthy();
    const body = JSON.parse(String((assistantCall?.[1] as RequestInit).body));
    expect(body.messages.at(-1)).toEqual({ role: 'user', content: '100 кВт' });
    expect(body.draft.intent).toBe('selection');
  });

  it('закрывается по кнопке закрытия и открывается снова из плавающей кнопки', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(screen.getByRole('button', { name: /Подобрать ИБП.*Помощник/i }));
    const dialog = screen.getByRole('dialog', { name: /Помощник по подбору ИБП/ });
    expect(dialog).toHaveAttribute('open');
    await user.click(within(dialog).getByRole('button', { name: 'Закрыть помощника' }));
    expect(dialog).not.toHaveAttribute('open');
    await user.click(screen.getByRole('button', { name: /Подобрать ИБП.*Помощник/i }));
    expect(dialog).toHaveAttribute('open');
  });
});

describe('форма заявки', () => {
  it('показывает ошибки валидации и успешно сохраняет обращение', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(screen.getByRole('button', { name: 'Оставить заявку' }));
    const dialog = screen.getByRole('dialog', { name: /Обсудить задачу/ });
    await user.click(within(dialog).getByRole('button', { name: /Отправить заявку/ }));
    expect(within(dialog).getByText('Укажите имя — как к вам обращаться.')).toBeInTheDocument();
    expect(within(dialog).getByText(/Укажите телефон в формате/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Нужно согласие на обработку/)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url) === '/api/leads')).toBe(false);

    await user.type(within(dialog).getByLabelText(/Имя и фамилия/), 'Иван Тестов');
    await user.type(within(dialog).getByLabelText(/^Телефон/), '+7 999 000-00-02');
    await user.type(within(dialog).getByLabelText(/^Компания/), 'ООО Тест');
    await user.click(within(dialog).getByLabelText(/Согласен на обработку/));
    await user.click(within(dialog).getByRole('button', { name: /Отправить заявку/ }));

    expect(await within(dialog).findByRole('heading', { name: 'Заявка сохранена' })).toBeInTheDocument();
    expect(within(dialog).getByText('Номер обращения: PR-20261223-ABC123')).toBeInTheDocument();
    const leadCall = fetchMock.mock.calls.find(([url]) => String(url) === '/api/leads');
    const body = JSON.parse(String((leadCall?.[1] as RequestInit).body));
    expect(body).toMatchObject({ name: 'Иван Тестов', phone: '+7 999 000-00-02', company: 'ООО Тест', consent: true, source: 'modal' });
    expect(body.website).toBe('');
  });
});

describe('каталог', () => {
  it('фильтрует модели по поиску и категории, сбрасывает фильтры', async () => {
    const user = userEvent.setup();
    renderApp('/catalog');
    expect(screen.getAllByRole('link', { name: /Подробнее/ })).toHaveLength(18);
    await user.type(screen.getByLabelText('Модель или серия'), 'MOD 50');
    expect(screen.getByRole('status').textContent).toMatch(/Найдено моделей: 1/);
    expect(screen.getAllByRole('link', { name: /Подробнее/ })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Сбросить фильтры' }));
    expect(screen.getAllByRole('link', { name: /Подробнее/ })).toHaveLength(18);

    await user.click(screen.getByRole('button', { name: /Моноблочные ИБП/ }));
    expect(screen.getAllByRole('link', { name: /Подробнее/ })).toHaveLength(6);
    expect(screen.getByRole('heading', { name: 'Моноблочные ИБП PREORA UPSP' })).toBeInTheDocument();
  });

  it('открывает помощника с выбранной моделью', async () => {
    const user = userEvent.setup();
    renderApp('/catalog?category=modular');
    const firstCard = screen.getAllByRole('article')[0];
    await user.click(within(firstCard).getByRole('button', { name: 'Подобрать' }));
    const dialog = screen.getByRole('dialog', { name: /Помощник по подбору ИБП/ });
    expect(within(dialog).getByText(/PREORA UPSP MOD 100/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Уточню пару деталей/)).toBeInTheDocument();
  });
});

describe('страница 404', () => {
  it('показывает понятный экран и возвращает в каталог', async () => {
    renderApp('/does-not-exist');
    expect(screen.getByRole('heading', { name: 'Такой страницы нет' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'В каталог' })).toHaveAttribute('href', '/catalog');
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/health'));
  });
});
