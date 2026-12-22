import { Link } from 'react-router-dom';
import { COMPANY, PROCESS_STEPS, SERVICES, SITE_URL } from '../../shared/catalog.js';
import { useSite } from '../context/SiteContext';
import { Icon } from '../components/Icon';
import { useSeo } from '../lib/seo';

const serviceFaq = [
  { q: 'С какими ИБП работаете?', a: 'На сайте заявлено обслуживание любых источников бесперебойного питания, а также поставка комплектующих и постгарантийный сервис. Точный объём работ по вашей модели уточнит инженер.' },
  { q: 'Можно ли заказать только диагностику?', a: 'Да, в перечне сервисных направлений есть диагностика и ремонт. Опишите симптом и модель — помощник зафиксирует обращение.' },
  { q: 'Как быстро приедет инженер?', a: 'Срок выезда и стоимость работ зависят от региона, модели и характера неисправности. Помощник не обещает срок без проверки — его подтвердит сервисная служба в рабочее время.' },
  { q: 'Работаете в нерабочее время?', a: 'Помощник принимает заявки круглосуточно. Инженеры работают по графику: ежедневно 9:00–18:00 (МСК); обращение сохраняется и передаётся в работу.' },
];

const SERVICE_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Service',
      name: 'Сервис ИБП ПРЕОРА',
      serviceType: 'Пусконаладка, техническое обслуживание, диагностика и ремонт ИБП',
      provider: { '@type': 'Organization', name: COMPANY.name, url: `${SITE_URL}/` },
      areaServed: { '@type': 'Country', name: 'Россия' },
      url: `${SITE_URL}/service`,
      description:
        'Поставка, установка и обслуживание источников бесперебойного питания: пусконаладочные работы, техническое обслуживание, диагностика, ремонт, проектирование и монтаж.',
    },
    {
      '@type': 'FAQPage',
      mainEntity: serviceFaq.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: { '@type': 'Answer', text: item.a },
      })),
    },
  ],
};

export function ServicePage() {
  const { openAssistant, openLead } = useSite();
  useSeo({
    title: 'Сервис ИБП ПРЕОРА — пусконаладка, обслуживание, диагностика и ремонт',
    description:
      'Сервис источников бесперебойного питания по России: пусконаладочные работы, техническое обслуживание, диагностика и ремонт, проектирование и монтаж. Помощник принимает заявки круглосуточно.',
    path: '/service',
    image: '/brand/services/maintenance.webp',
    jsonLd: SERVICE_JSON_LD,
  });
  const openService = () => openAssistant({ intent: 'service' });

  return (
    <>
      <section className="page-hero page-hero--service" aria-labelledby="service-title">
        <div className="container page-hero__inner">
          <div>
            <nav className="breadcrumbs breadcrumbs--light" aria-label="Хлебные крошки">
              <Link to="/">Главная</Link><span aria-hidden="true">/</span><span aria-current="page">Сервис</span>
            </nav>
            <p className="eyebrow eyebrow--light">сервис PREORA</p>
            <h1 id="service-title">Сервис ИБП: от пусконаладки до ремонта</h1>
            <p className="page-hero__lead">
              Поставляем оборудование, устанавливаем и обслуживаем объекты по России и ближнему зарубежью. Поможем запустить
              новый ИБП или вернуть в строй уже установленный.
            </p>
          </div>
          <div className="page-hero__aside page-hero__aside--stack">
            <button type="button" className="btn btn-primary btn-lg" onClick={openService}>
              <Icon name="wrench" size={19} /> Обсудить сервис с помощником
            </button>
            <p><Icon name="clock" size={17} /> Помощник — круглосуточно. Инженеры — {COMPANY.hours}.</p>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="service-list-title">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow">направления</p>
            <h2 id="service-list-title" className="section-title">Что делает сервисная служба</h2>
            <p className="section-head__lead section-head__lead--center">
              Перечень работ соответствует публичному описанию сервиса на сайте ПРЕОРА. Конкретный состав и сроки фиксируются
              после уточнения модели и состояния оборудования.
            </p>
          </div>
          <div className="service-page-grid">
            {SERVICES.map((service: { id: string; title: string; description: string; image: string; alt: string }, index: number) => (
              <article className="service-page-card" key={service.id}>
                <div className="service-page-card__media">
                  <img src={service.image} alt={service.alt} loading="lazy" width="600" height="500" />
                  <span>{String(index + 1).padStart(2, '0')}</span>
                </div>
                <div className="service-page-card__body">
                  <h3>{service.title}</h3>
                  <p>{service.description}</p>
                  <button type="button" className="text-link" onClick={openService}>
                    Обсудить задачу <Icon name="arrow-right" size={17} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--paper" aria-labelledby="service-process-title">
        <div className="container">
          <div className="section-head section-head--split">
            <div>
              <p className="eyebrow">как проходит работа</p>
              <h2 id="service-process-title" className="section-title">Понятный процесс без потерянных договорённостей</h2>
            </div>
            <p className="section-head__lead">
              На каждом этапе понятно, что происходит и кто отвечает за следующий шаг. Параметры обращения сохраняются в заявке.
            </p>
          </div>
          <div className="process-grid">
            {PROCESS_STEPS.map((step: { num: string; title: string; text: string }) => (
              <article className="process-card" key={step.num}>
                <span className="process-card__num">{step.num}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
          <div className="service-page-cta">
            <div>
              <h3>Уже установлен ИБП и нужна помощь?</h3>
              <p>Опишите модель, симптом и город. Помощник сохранит заявку, даже если вы обращаетесь вечером.</p>
            </div>
            <button type="button" className="btn btn-primary" onClick={openService}>Оставить сервисную заявку <Icon name="arrow-right" size={18} /></button>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="service-faq-title">
        <div className="container faq-layout">
          <div>
            <p className="eyebrow">частые вопросы</p>
            <h2 id="service-faq-title" className="section-title section-title--md">Коротко о важном</h2>
            <p className="section-head__lead">Если ответа нет в списке, спросите помощника или оставьте контакт для инженера.</p>
            <div className="faq-layout__actions">
              <button type="button" className="btn btn-secondary" onClick={openService}>Спросить помощника</button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openLead({ source: 'modal', title: 'Сервисная заявка', subtitle: 'Оставьте контакты и опишите, что требуется по сервису. Заявка сохранится и будет передана инженеру в рабочее время.' })}
              >
                Оставить заявку <Icon name="arrow-right" size={18} />
              </button>
            </div>
          </div>
          <div className="faq-list">
            {serviceFaq.map((item) => (
              <details className="faq-item" key={item.q}>
                <summary>{item.q}<Icon name="chevron-down" size={19} /></summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
