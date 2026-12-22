import { Link } from 'react-router-dom';
import { useSite } from '../context/SiteContext';
import { Icon } from '../components/Icon';
import { useSeo } from '../lib/seo';

export function NotFoundPage() {
  const { openAssistant } = useSite();
  useSeo({
    title: 'Страница не найдена — ПРЕОРА',
    description: 'Такой страницы нет. Перейдите в каталог ИБП PREORA UPSP или спросите помощника по подбору.',
    path: '/404',
    noindex: true,
  });
  return (
    <section className="section not-found">
      <div className="container not-found__inner">
        <p className="eyebrow">ошибка 404</p>
        <h1>Такой страницы нет</h1>
        <p>Возможно, адрес изменился. Начните с каталога или попросите помощника подобрать ИБП под вашу задачу.</p>
        <div className="not-found__actions">
          <Link to="/" className="btn btn-primary">На главную</Link>
          <Link to="/catalog" className="btn btn-secondary">В каталог</Link>
          <button type="button" className="btn btn-secondary" onClick={() => openAssistant({ intent: 'selection' })}>
            <Icon name="spark" size={17} /> Подобрать с помощником
          </button>
        </div>
      </div>
    </section>
  );
}
