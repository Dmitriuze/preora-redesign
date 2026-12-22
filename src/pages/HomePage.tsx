import { Link } from 'react-router-dom';
import {
  CATEGORIES,
  COMPANY,
  INDUSTRIES,
  NEWS,
  PROCESS_STEPS,
  PRODUCTS,
  SERVICES,
  SITE_URL,
  TRUST_FACTS,
} from '../../shared/catalog.js';
import { useSite } from '../context/SiteContext';
import { Icon, type IconName } from '../components/Icon';
import { useSeo } from '../lib/seo';

const industryIcons: IconName[] = ['layers', 'wrench', 'shield', 'bolt', 'users', 'spark', 'layers', 'check'];

const ORGANIZATION_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: COMPANY.name,
      legalName: COMPANY.legalName,
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/brand/logo-dark.png`,
      email: COMPANY.email,
      telephone: '+7-495-781-43-46',
      foundingDate: '2007',
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'мкр. Чертаново Северное, д. 1А, этаж 3',
        addressLocality: 'Москва',
        postalCode: '117648',
        addressCountry: 'RU',
      },
      contactPoint: {
        '@type': 'ContactPoint',
        telephone: '+7-495-781-43-46',
        contactType: 'customer service',
        areaServed: 'RU',
        availableLanguage: 'ru',
      },
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: 'ПРЕОРА',
      inLanguage: 'ru-RU',
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
  ],
};

export function HomePage() {
  const { openAssistant, openLead } = useSite();
  useSeo({
    title: 'ПРЕОРА — бесперебойность для критической инфраструктуры',
    description:
      'ПРЕОРА — партнёр по бесперебойности: ИБП PREORA UPSP от 1 кВт до 4 800 кВА, инженерный подбор, поставка, монтаж и сервис. Помощник принимает обращения круглосуточно.',
    path: '/',
    jsonLd: ORGANIZATION_JSON_LD,
  });
  const openSelection = () => openAssistant({ intent: 'selection' });
  const openService = () => openAssistant({ intent: 'service' });

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero__bg" aria-hidden="true">
          <img src="brand/hero-data-center.webp" alt="" width="1920" height="900" />
        </div>
        <div className="container hero__inner">
          <div className="hero__copy">
            <p className="eyebrow eyebrow--light hero__eyebrow">
              <span>ИБП для критической инфраструктуры</span>
              <span className="hero__eyebrow-tail">с 2007 года</span>
            </p>
            <h1 id="hero-title" className="hero__title">
              <span className="hero__keep">Бесперебойность,</span> продуманная <em>до последнего модуля</em>
            </h1>
            <p className="hero__lead">
              ИБП PREORA UPSP, инженерный подбор и сервис. Не просто поставка — партнёрство: берём на себя бесперебойность
              вашей инфраструктуры от расчёта нагрузки до обслуживания.
            </p>
            <div className="hero__actions">
              <button type="button" className="btn btn-primary btn-lg" onClick={openSelection}>
                Подобрать ИБП <Icon name="arrow-right" size={20} />
              </button>
              <Link to="/catalog" className="btn btn-ghost btn-lg">
                Смотреть каталог
              </Link>
            </div>
            <p className="hero__micro">
              <span><Icon name="spark" size={16} /> Помощник отвечает круглосуточно</span>
              <span><Icon name="clock" size={16} /> Инженеры — ежедневно 9:00–18:00 (МСК)</span>
            </p>
          </div>

          <div className="hero__visual" aria-label="Модульный ИБП PREORA UPSP MOD">
            <div className="hero-product">
              <div className="hero-product__top">
                <span className="hero-product__label">PREORA UPSP · MOD</span>
                <span className="hero-product__status"><i aria-hidden="true" /> N+X</span>
              </div>
              <div className="hero-product__media">
                <img src="brand/products/modular-hero.webp" alt="Модульный ИБП PREORA UPSP MOD в шкафу" width="800" height="700" />
              </div>
              <div className="hero-product__specs">
                <div><strong>до 1 200 кВт</strong><span>на систему</span></div>
                <div><strong>до 4 800 кВА</strong><span>в параллели</span></div>
                <div><strong>от 10 кВт</strong><span>силовой модуль</span></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="trust-strip" aria-label="ПРЕОРА в цифрах">
        <div className="container trust-strip__grid">
          {TRUST_FACTS.map((fact) => (
            <div className="trust-fact" key={fact.label}>
              <strong>{fact.value}</strong>
              <span>{fact.label}</span>
              <small>{fact.note}</small>
            </div>
          ))}
        </div>
      </section>

      <section className="section section--paper" id="products" aria-labelledby="products-title">
        <div className="container">
          <div className="section-head section-head--split">
            <div>
              <p className="eyebrow">каталог решений</p>
              <h2 id="products-title" className="section-title">Три архитектуры — одна задача: защитить питание</h2>
            </div>
            <p className="section-head__lead">
              От компактного стоечного ИБП для серверного шкафа до модульной системы для ЦОД. Подберём линейку под нагрузку,
              площадку и требования к резервированию.
            </p>
          </div>

          <div className="line-grid">
            {CATEGORIES.map((category) => {
              const count = PRODUCTS.filter((product: { categoryId: string }) => product.categoryId === category.id).length;
              return (
                <article className="line-card" key={category.id}>
                  <div className="line-card__media">
                    <span className="line-card__badge">{category.range}</span>
                    <img src={category.image} alt={`${category.name} — ${category.range}`} width="400" height="400" loading="lazy" />
                    <span className="line-card__eyebrow-tag">{category.eyebrow}</span>
                  </div>
                  <div className="line-card__body">
                    <h3>{category.name}</h3>
                    <p>{category.description}</p>
                    <div className="line-card__meta">
                      <span><Icon name="shield" size={16} /> {category.parallel}</span>
                      <span>{count} моделей в линейке</span>
                    </div>
                    <div className="line-card__actions">
                      <Link className="text-link" to={`/catalog?category=${category.id}`}>
                        Смотреть серию <Icon name="arrow-right" size={17} />
                      </Link>
                      <button type="button" className="btn btn-secondary btn-sm" onClick={openSelection}>
                        Подобрать
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section selector-section" aria-labelledby="selector-title">
        <div className="container selector-grid">
          <div className="selector-copy">
            <p className="eyebrow eyebrow--light">помощник по подбору</p>
            <h2 id="selector-title" className="section-title section-title--light">
              Не знаете, какой ИБП нужен? <span>Начнём с задачи.</span>
            </h2>
            <p className="selector-copy__lead">
              Помощник задаст несколько вопросов о нагрузке, размещении и приоритетах, предложит подходящую линейку и
              сохранит заявку для инженера. Даже если вы зашли на сайт вечером или в выходной.
            </p>
            <ol className="selector-steps">
              <li><span>01</span><div><strong>Опишите нагрузку</strong><p>Мощность в кВт или кВА, размещение, город объекта.</p></div></li>
              <li><span>02</span><div><strong>Получите ориентир</strong><p>Предварительная рекомендация по публичному каталогу PREORA UPSP.</p></div></li>
              <li><span>03</span><div><strong>Оставьте контакт</strong><p>Заявка с параметрами сохранится и попадёт инженеру в рабочее время.</p></div></li>
            </ol>
            <div className="selector-copy__actions">
              <button type="button" className="btn btn-primary btn-lg" onClick={openSelection}>
                Подобрать с помощником <Icon name="arrow-right" size={20} />
              </button>
              <span className="selector-copy__note">Без обязательств · ответы по каталогу</span>
            </div>
          </div>

          <div className="selector-demo" aria-hidden="true">
            <div className="selector-demo__window">
              <div className="selector-demo__bar">
                <span className="selector-demo__avatar"><Icon name="spark" size={18} /></span>
                <div>
                  <strong>Помощник по подбору ИБП</strong>
                  <span><i /> отвечает круглосуточно</span>
                </div>
                <span className="selector-demo__badge">24/7</span>
              </div>
              <div className="selector-demo__chat">
                <div className="demo-bubble demo-bubble--assistant">
                  Здравствуйте! Помогу подобрать ИБП. Какая ожидаемая мощность нагрузки?
                </div>
                <div className="demo-bubble demo-bubble--user">100 кВт</div>
                <div className="demo-bubble demo-bubble--assistant">
                  Где планируете разместить ИБП?
                </div>
                <div className="demo-chips">
                  <span>В стойке</span><span className="is-selected">На полу</span><span>Пока не знаю</span>
                </div>
              </div>
              <div className="selector-demo__footer">
                <span>Заявка сохранится для инженера</span>
                <span className="selector-demo__send"><Icon name="send" size={16} /></span>
              </div>
            </div>
            <div className="selector-demo__float">
              <Icon name="shield" size={20} />
              <div><strong>Параметры не потеряются</strong><span>в нерабочее время</span></div>
            </div>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="process-title">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow">как мы работаем</p>
            <h2 id="process-title" className="section-title">Ответственность не заканчивается на отгрузке</h2>
            <p className="section-head__lead section-head__lead--center">
              Проектируем, поставляем, запускаем и обслуживаем. Один партнёр и одна зона ответственности на всём пути.
            </p>
          </div>
          <div className="process-grid">
            {PROCESS_STEPS.map((step) => (
              <article className="process-card" key={step.num}>
                <span className="process-card__num">{step.num}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
          <div className="promise-band">
            <div className="promise-band__mark"><Icon name="shield" size={30} /></div>
            <div className="promise-band__text">
              <p className="eyebrow eyebrow--light">наша позиция</p>
              <h3>Не подрядчики — партнёры по бесперебойности.</h3>
              <p>
                Партнёрство для нас — не разовая поставка: проектируем защиту под вашу нагрузку, остаёмся на сервисе и
                фиксируем ответственность в договоре. Поэтому не обещаем «нулевой простой» на словах и не называем
                гарантированный процент доступности без расчёта.
              </p>
            </div>
            <Link to="/about" className="btn btn-light-ghost promise-band__cta">
              О компании <Icon name="arrow-right" size={18} />
            </Link>
          </div>
        </div>
      </section>

      <section className="section section--paper" id="service" aria-labelledby="services-title">
        <div className="container">
          <div className="section-head section-head--split">
            <div>
              <p className="eyebrow">сервис</p>
              <h2 id="services-title" className="section-title">Оборудование работает — сервис рядом</h2>
            </div>
            <div className="section-head__aside">
              <p className="section-head__lead">
                Поставляем, устанавливаем и обслуживаем объекты по России и ближнему зарубежью. Подключаемся на этапе монтажа
                и остаёмся после запуска.
              </p>
              <Link to="/service" className="text-link">
                Все сервисные направления <Icon name="arrow-right" size={17} />
              </Link>
            </div>
          </div>
          <div className="service-grid">
            {SERVICES.map((service) => (
              <article className="service-card" key={service.id}>
                <img src={service.image} alt={service.alt} width="600" height="500" loading="lazy" />
                <div className="service-card__body">
                  <h3>{service.title}</h3>
                  <p>{service.description}</p>
                </div>
              </article>
            ))}
          </div>
          <div className="service-cta-row">
            <p><Icon name="wrench" size={18} /> Нужно обслуживание или ремонт уже установленного ИБП?</p>
            <button type="button" className="btn btn-dark btn-sm" onClick={openService}>
              Обсудить сервис с помощником <Icon name="arrow-right" size={17} />
            </button>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="industries-title">
        <div className="container industries-grid">
          <div className="industries-intro">
            <p className="eyebrow">отрасли</p>
            <h2 id="industries-title" className="section-title">Где простой стоит дороже всего</h2>
            <p className="section-head__lead">
              Подбираем решения для объектов, где перерыв в питании влияет на пациентов, данные, производство или выручку.
            </p>
            <div className="industries-photo">
              <img src="brand/industry-data-center.webp" alt="Серверные стойки в центре обработки данных" loading="lazy" width="900" height="600" />
              <div className="industries-photo__caption">
                <span><Icon name="layers" size={18} /> ЦОД и телекоммуникации</span>
                <p>Защита ИТ-нагрузки и сетевой инфраструктуры.</p>
              </div>
            </div>
          </div>
          <div className="industries-list">
            {INDUSTRIES.map((industry: { id: string; title: string; description: string }, index: number) => (
              <article className="industry-item" key={industry.id}>
                <span className="industry-item__icon"><Icon name={industryIcons[index % industryIcons.length]} size={21} /></span>
                <div>
                  <h3>{industry.title}</h3>
                  <p>{industry.description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--paper about-teaser-section" aria-labelledby="about-teaser-title">
        <div className="container about-teaser">
          <div className="about-teaser__copy">
            <p className="eyebrow">о компании</p>
            <h2 id="about-teaser-title" className="section-title">Партнёр по бесперебойности, а не просто поставщик ИБП</h2>
            <p>
              ПРЕОРА работает с 2007 года: поставляет и устанавливает ИБП, обслуживает энергоустановки и выполняет комплексные
              проекты. С 2014 года развиваем собственное производство, с 2022 года поставляем ИБП под брендом PREORA UPSP.
            </p>
            <p>
              В команде — инженеры, сервис и офисы в пяти городах России. Нам доверяют объекты от медицинских центров и ЦОД
              до промышленных предприятий и банков.
            </p>
            <Link to="/about" className="btn btn-secondary">
              Подробнее о ПРЕОРА <Icon name="arrow-right" size={18} />
            </Link>
          </div>
          <div className="about-teaser__facts">
            <div className="fact-tile fact-tile--large">
              <span className="fact-tile__kicker">на рынке</span>
              <strong>с 2007</strong>
              <p>года — более 18 лет в энергоснабжении</p>
            </div>
            <div className="fact-tile">
              <strong>1000+</strong>
              <p>заказчиков по данным компании</p>
            </div>
            <div className="fact-tile">
              <strong>5</strong>
              <p>городов присутствия и центральный склад</p>
            </div>
            <div className="fact-tile fact-tile--accent">
              <span className="fact-tile__kicker">собственный бренд</span>
              <strong>PREORA UPSP</strong>
              <p>от 1 кВт до 4 800 кВА в модульной параллели</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="news-title">
        <div className="container">
          <div className="section-head section-head--split">
            <div>
              <p className="eyebrow">новости и статьи</p>
              <h2 id="news-title" className="section-title">Что нового в ПРЕОРА</h2>
            </div>
            <Link to="/news" className="text-link section-head__link">
              Все материалы <Icon name="arrow-right" size={17} />
            </Link>
          </div>
          <div className="news-grid">
            {NEWS.slice(0, 3).map((item: { slug: string; title: string; date: string; category: string; excerpt: string; image: string; imageAlt: string }) => (
              <article className="news-card" key={item.slug}>
                <Link to={`/news/${item.slug}`} className="news-card__image" tabIndex={-1} aria-hidden="true">
                  <img src={item.image} alt="" loading="lazy" width="600" height="400" />
                </Link>
                <div className="news-card__body">
                  <p className="news-card__meta">{item.date} · {item.category}</p>
                  <h3><Link to={`/news/${item.slug}`}>{item.title}</Link></h3>
                  <p>{item.excerpt}</p>
                  <Link to={`/news/${item.slug}`} className="text-link">
                    Читать <Icon name="arrow-right" size={16} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cta-band" aria-labelledby="cta-title">
        <div className="container cta-band__inner">
          <div>
            <p className="eyebrow eyebrow--light">следующий шаг</p>
            <h2 id="cta-title">Опишите задачу — подготовим следующий шаг к расчёту</h2>
            <p>
              Оставьте контакты и параметры объекта. Инженер вернётся к вам в рабочее время: {COMPANY.hours}. Обращение
              сохранится, даже если вы пишете ночью.
            </p>
          </div>
          <div className="cta-band__actions">
            <button
              type="button"
              className="btn btn-primary btn-lg"
              onClick={() => openLead({ source: 'modal', title: 'Получить предложение', subtitle: 'Оставьте контакты и коротко опишите задачу. Инженер свяжется с вами в рабочее время: ежедневно с 9:00 до 18:00 (МСК).' })}
            >
              Получить предложение <Icon name="arrow-right" size={20} />
            </button>
            <button type="button" className="btn btn-light-ghost btn-lg" onClick={openSelection}>
              Подобрать с помощником
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
