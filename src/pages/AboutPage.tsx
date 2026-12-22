import { Link } from 'react-router-dom';
import { COMPANY, HISTORY, PROJECTS, TRUST_FACTS } from '../../shared/catalog.js';
import { useSite } from '../context/SiteContext';
import { Icon } from '../components/Icon';
import { useSeo } from '../lib/seo';

const capabilities = [
  { title: 'Собственное производство', text: 'С 2014 года развиваем производство систем бесперебойного питания. С 2022 года поставляем ИБП под брендом PREORA UPSP.' },
  { title: 'Один партнёр', text: 'Проектирование, поставка, монтаж, пусконаладка и сервис — в одной зоне ответственности.' },
  { title: 'Сервис и комплектующие', text: 'Гарантийное и постгарантийное обслуживание; на сайте заявлено наличие комплектующих.' },
  { title: 'Работа по России', text: 'Офисы в Москве, Санкт-Петербурге, Новосибирске, Краснодаре и Владивостоке, центральный склад в Москве.' },
];

export function AboutPage() {
  const { openAssistant, openLead } = useSite();
  useSeo({
    title: 'О компании ПРЕОРА — инженерные решения для бесперебойного питания с 2007 года',
    description:
      'ПРЕОРА: более 18 лет на рынке, собственное производство PREORA UPSP, офисы в пяти городах и сервис по России. История, компетенции и проекты компании.',
    path: '/about',
    image: '/brand/hero-data-center.webp',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'AboutPage',
      name: 'О компании ПРЕОРА',
      url: 'https://www.preora.com/about',
      inLanguage: 'ru-RU',
      mainEntity: {
        '@type': 'Organization',
        name: COMPANY.name,
        legalName: COMPANY.legalName,
        foundingDate: '2007',
        url: 'https://www.preora.com/',
        telephone: '+7-495-781-43-46',
        email: COMPANY.email,
      },
    },
  });

  return (
    <>
      <section className="page-hero page-hero--about" aria-labelledby="about-title">
        <div className="container page-hero__inner">
          <div>
            <nav className="breadcrumbs breadcrumbs--light" aria-label="Хлебные крошки">
              <Link to="/">Главная</Link><span aria-hidden="true">/</span><span aria-current="page">О компании</span>
            </nav>
            <p className="eyebrow eyebrow--light">ПРЕОРА · с 2007 года</p>
            <h1 id="about-title">Инженерный партнёр с ответственностью за питание</h1>
            <p className="page-hero__lead">
              Более 18 лет занимаемся поставкой и установкой ИБП, обслуживаем энергоустановки и выполняем комплексные проекты
              под ключ — от промышленных предприятий до дата-центров и медицинских организаций.
            </p>
          </div>
          <div className="page-hero__aside">
            <div><strong>с 2007</strong><span>года на рынке энергоснабжения</span></div>
            <div><strong>5</strong><span>городов присутствия и центральный склад</span></div>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="about-intro-title">
        <div className="container about-intro">
          <div className="about-intro__copy">
            <p className="eyebrow">кто мы</p>
            <h2 id="about-intro-title" className="section-title">Знаем, что стоит за бесперебойностью</h2>
            <p>
              Под собственным брендом PREORA создаём системы бесперебойного питания, которые защищают оборудование и
              технологические процессы от рисков отключения электроэнергии. Сопровождаем проекты на всех этапах — от подбора
              оборудования до постгарантийного обслуживания.
            </p>
            <p>
              Работаем с объектами, где важны стабильность и надёжность: ЦОД, промышленность, энергетика, медицинские
              организации и финансовый сектор. Помогаем пройти путь от расчёта нагрузки до запуска и сервисного сопровождения.
            </p>
            <div className="about-intro__actions">
              <button type="button" className="btn btn-primary" onClick={() => openAssistant({ intent: 'selection' })}>
                Обсудить задачу с помощником <Icon name="arrow-right" size={18} />
              </button>
              <Link to="/contacts" className="btn btn-secondary">Офисы и контакты</Link>
            </div>
          </div>
          <div className="about-intro__media">
            <img src="brand/hero-data-center.webp" alt="Ряды серверных стоек в центре обработки данных" width="1920" height="900" loading="lazy" />
            <div className="about-intro__badge">
              <span className="eyebrow eyebrow--light">собственный бренд</span>
              <strong>PREORA UPSP</strong>
              <p>от 1 кВт до 4 800 кВА в модульной параллели</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section section--paper" aria-labelledby="capabilities-title">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow">что умеем</p>
            <h2 id="capabilities-title" className="section-title">Полный цикл — в одной команде</h2>
          </div>
          <div className="capability-grid">
            {capabilities.map((item, index) => (
              <article className="capability-card" key={item.title}>
                <span className="capability-card__num">{String(index + 1).padStart(2, '0')}</span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </article>
            ))}
          </div>
          <div className="trust-strip trust-strip--inline">
            <div className="trust-strip__grid">
              {TRUST_FACTS.map((fact) => (
                <div className="trust-fact" key={fact.label}>
                  <strong>{fact.value}</strong><span>{fact.label}</span><small>{fact.note}</small>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="history-title">
        <div className="container">
          <div className="section-head section-head--split">
            <div>
              <p className="eyebrow">история</p>
              <h2 id="history-title" className="section-title">От интегратора — к собственному производству</h2>
            </div>
            <p className="section-head__lead">
              Ключевые этапы по данным официального сайта. История показывает, как компетенция в проектах переросла в
              собственный продукт.
            </p>
          </div>
          <ol className="timeline">
            {HISTORY.map((item: { year: string; text: string }) => (
              <li className="timeline__item" key={item.year}>
                <span className="timeline__year">{item.year}</span>
                <p>{item.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="section section--paper" aria-labelledby="projects-title">
        <div className="container">
          <div className="section-head section-head--split">
            <div>
              <p className="eyebrow">проекты</p>
              <h2 id="projects-title" className="section-title">Задачи, где нельзя рисковать питанием</h2>
            </div>
            <p className="section-head__lead">
              Примеры проектов из публичной презентации компании: логистика, производство, нефтегазовая инфраструктура и
              сети общественного питания.
            </p>
          </div>
          <div className="projects-grid">
            {PROJECTS.map((project: { title: string; text: string }) => (
              <article className="project-card" key={project.title}>
                <div className="project-card__mark" aria-hidden="true"><Icon name="shield" size={20} /></div>
                <h3>{project.title}</h3>
                <p>{project.text}</p>
              </article>
            ))}
          </div>
          <p className="source-note">Названия и описания проектов приведены по данным страницы «О компании» сайта preora.com.</p>
        </div>
      </section>

      <section className="cta-band" aria-labelledby="about-cta-title">
        <div className="container cta-band__inner">
          <div>
            <p className="eyebrow eyebrow--light">обсудим проект</p>
            <h2 id="about-cta-title">Ищете партнёра, который отвечает за бесперебойность?</h2>
            <p>Опишите задачу: помощник зафиксирует параметры, а инженер вернётся к вам в рабочее время — {COMPANY.hours}.</p>
          </div>
          <div className="cta-band__actions">
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={() => openLead({ source: 'modal', title: 'Обсудить проект', subtitle: 'Оставьте контакты и коротко опишите объект. Инженер свяжется в рабочее время: ежедневно с 9:00 до 18:00 (МСК).' })}
            >
              Оставить заявку <Icon name="arrow-right" size={20} />
            </button>
            <button type="button" className="btn btn-light-ghost btn-lg" onClick={() => openAssistant({ intent: 'selection' })}>
              Подобрать с помощником
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
