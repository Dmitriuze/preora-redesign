import { Link } from 'react-router-dom';
import { COMPANY, OFFICES, SITE_URL } from '../../shared/catalog.js';
import { useSite } from '../context/SiteContext';
import { Icon } from '../components/Icon';
import { useSeo } from '../lib/seo';

const departments = [
  { email: 'info@preora.com', label: 'Общие вопросы и корреспонденция', href: 'mailto:info@preora.com' },
  { email: 'zakaz@preora.com', label: 'Заявки на оборудование и консультации по подбору ИБП', href: 'mailto:zakaz@preora.com' },
  { email: 'service@preora.com', label: 'Заказ работ по сервисному обслуживанию', href: 'mailto:service@preora.com' },
];

interface Office {
  city: string;
  role: string;
  address: string;
  phone: string;
  phoneHref: string;
  email: string;
}

export function ContactsPage() {
  const { openAssistant, openLead } = useSite();
  useSeo({
    title: 'Контакты ПРЕОРА — офисы в Москве, Санкт-Петербурге, Новосибирске, Краснодаре и Владивостоке',
    description:
      'Центральный офис и склад в Москве, офисы в Санкт-Петербурге, Новосибирске, Краснодаре и Владивостоке. Телефон +7 (495) 781-43-46, почта info@preora.com.',
    path: '/contacts',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'ContactPage',
      name: 'Контакты ПРЕОРА',
      url: `${SITE_URL}/contacts`,
      inLanguage: 'ru-RU',
      mainEntity: {
        '@type': 'Organization',
        name: COMPANY.name,
        url: `${SITE_URL}/`,
        telephone: '+7-495-781-43-46',
        email: COMPANY.email,
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'мкр. Чертаново Северное, д. 1А, этаж 3',
          addressLocality: 'Москва',
          postalCode: '117648',
          addressCountry: 'RU',
        },
        contactPoint: (OFFICES as Office[]).map((office) => ({
          '@type': 'ContactPoint',
          telephone: office.phoneHref.replace('tel:', ''),
          email: office.email,
          contactType: office.role.toLowerCase(),
          areaServed: 'RU',
          availableLanguage: 'ru',
        })),
      },
    },
  });

  return (
    <>
      <section className="page-hero page-hero--contacts" aria-labelledby="contacts-title">
        <div className="container page-hero__inner">
          <div>
            <nav className="breadcrumbs breadcrumbs--light" aria-label="Хлебные крошки">
              <Link to="/">Главная</Link><span aria-hidden="true">/</span><span aria-current="page">Контакты</span>
            </nav>
            <p className="eyebrow eyebrow--light">офисы ПРЕОРА</p>
            <h1 id="contacts-title">Контакты</h1>
            <p className="page-hero__lead">
              Центральный офис и склад в Москве, представительства в Санкт-Петербурге, Новосибирске, Краснодаре и
              Владивостоке. Работаем с объектами по всей России.
            </p>
          </div>
          <div className="page-hero__aside page-hero__aside--contacts">
            <a href={COMPANY.phoneHref} className="page-hero__contact-big">
              <Icon name="phone" size={22} /> {COMPANY.phone}
            </a>
            <p><Icon name="clock" size={17} /> {COMPANY.hours}</p>
            <p><Icon name="spark" size={17} /> Помощник принимает обращения круглосуточно</p>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="offices-title">
        <div className="container">
          <div className="section-head section-head--split">
            <div>
              <p className="eyebrow">города присутствия</p>
              <h2 id="offices-title" className="section-title">Офисы и центральный склад</h2>
            </div>
            <p className="section-head__lead">
              Контакты приведены по официальной странице «Контакты». Для обращения по проекту удобнее оставить заявку через
              помощника или форму — она сохранится и в нерабочее время.
            </p>
          </div>
          <div className="office-grid">
            {(OFFICES as Office[]).map((office, index) => (
              <article className="office-card" key={`${office.city}-${office.role}`}>
                <div className="office-card__top">
                  <span className="office-card__num">{String(index + 1).padStart(2, '0')}</span>
                  <span className="office-card__role">{office.role}</span>
                </div>
                <h3>{office.city}</h3>
                <p className="office-card__address"><Icon name="pin" size={17} /> {office.address}</p>
                <a href={office.phoneHref} className="office-card__link"><Icon name="phone" size={17} /> {office.phone}</a>
                <a href={`mailto:${office.email}`} className="office-card__link"><Icon name="mail" size={17} /> {office.email}</a>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--paper" aria-labelledby="departments-title">
        <div className="container contacts-grid">
          <div>
            <p className="eyebrow">другие полезные контакты</p>
            <h2 id="departments-title" className="section-title section-title--md">Пишите по адресу задачи</h2>
            <p className="section-head__lead">
              Так обращение быстрее попадёт к нужному специалисту. Если не уверены, к кому обратиться, — спросите помощника.
            </p>
            <div className="department-list">
              {departments.map((department) => (
                <a href={department.href} className="department-card" key={department.email}>
                  <span className="department-card__icon"><Icon name="mail" size={20} /></span>
                  <div>
                    <strong>{department.email}</strong>
                    <p>{department.label}</p>
                  </div>
                  <Icon name="arrow-up-right" size={18} />
                </a>
              ))}
            </div>
          </div>
          <aside className="contacts-aside">
            <p className="eyebrow eyebrow--light">не знаете, с чего начать?</p>
            <h2>Опишите задачу помощнику</h2>
            <p>
              Он уточнит нагрузку, тип работ и город, а затем сохранит обращение для инженера. Если сейчас нерабочее время,
              заявка всё равно не потеряется.
            </p>
            <ul>
              <li><Icon name="check" size={17} /> Подбор ИБП по нагрузке и размещению</li>
              <li><Icon name="check" size={17} /> Сервис, диагностика и ремонт</li>
              <li><Icon name="check" size={17} /> Заявка инженеру в пару шагов</li>
            </ul>
            <button type="button" className="btn btn-primary btn-block" onClick={() => openAssistant({ intent: 'selection' })}>
              Открыть помощника <Icon name="arrow-right" size={18} />
            </button>
            <button
              type="button"
              className="btn btn-light-ghost btn-block"
              onClick={() => openLead({ source: 'contacts', title: 'Написать в ПРЕОРА', subtitle: 'Оставьте контакты и вопрос — обращение сохранится и будет передано в работу в ближайшее рабочее время.' })}
            >
              Оставить заявку без чата
            </button>
          </aside>
        </div>
      </section>

      <section className="section contacts-requisites" aria-label="Юридический адрес">
        <div className="container contacts-requisites__inner">
          <div>
            <p className="eyebrow">юридический адрес</p>
            <p className="contacts-requisites__address">{COMPANY.address}, этаж 3 (над ТРЦ «Авентура»).</p>
          </div>
          <p className="source-note">Контакты и график работы приведены по данным сайта preora.com.</p>
        </div>
      </section>
    </>
  );
}
