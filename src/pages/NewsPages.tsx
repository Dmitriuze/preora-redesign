import { Link, useParams } from 'react-router-dom';
import { NEWS, SITE_URL, getNews } from '../../shared/catalog.js';
import { useSite } from '../context/SiteContext';
import { Icon } from '../components/Icon';
import { absoluteUrl, useSeo } from '../lib/seo';

interface NewsItem {
  slug: string;
  title: string;
  shortTitle: string;
  date: string;
  category: string;
  excerpt: string;
  image: string;
  imageAlt: string;
  paragraphs: string[];
}

export function NewsPage() {
  useSeo({
    title: 'Новости и статьи ПРЕОРА — оборудование, выставки и экспертиза ИБП',
    description:
      'Новости ПРЕОРА и статьи об ИБП: новые серии PREORA UPSP, выставки, выбор модульных решений для медицины и другие материалы для инженеров и руководителей.',
    path: '/news',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Новости и статьи ПРЕОРА',
      url: `${SITE_URL}/news`,
      inLanguage: 'ru-RU',
      mainEntity: {
        '@type': 'ItemList',
        numberOfItems: NEWS.length,
        itemListElement: (NEWS as NewsItem[]).map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: item.title,
          url: `${SITE_URL}/news/${item.slug}`,
        })),
      },
    },
  });

  return (
    <>
      <section className="page-hero page-hero--news" aria-labelledby="news-title">
        <div className="container page-hero__inner">
          <div>
            <nav className="breadcrumbs breadcrumbs--light" aria-label="Хлебные крошки">
              <Link to="/">Главная</Link><span aria-hidden="true">/</span><span aria-current="page">Новости</span>
            </nav>
            <p className="eyebrow eyebrow--light">ПРЕОРА · события и экспертиза</p>
            <h1 id="news-title">Новости и статьи</h1>
            <p className="page-hero__lead">
              Новые серии оборудования, выставки и практические материалы о выборе ИБП для критической инфраструктуры.
            </p>
          </div>
        </div>
      </section>

      <section className="section" aria-label="Материалы">
        <div className="container">
          <div className="news-grid news-grid--all">
            {(NEWS as NewsItem[]).map((item) => (
              <article className="news-card" key={item.slug}>
                <Link to={`/news/${item.slug}`} className="news-card__image" tabIndex={-1} aria-hidden="true">
                  <img src={item.image} alt="" loading="lazy" width="600" height="400" />
                </Link>
                <div className="news-card__body">
                  <p className="news-card__meta">{item.date} · {item.category}</p>
                  <h2><Link to={`/news/${item.slug}`}>{item.title}</Link></h2>
                  <p>{item.excerpt}</p>
                  <Link to={`/news/${item.slug}`} className="text-link">Читать материал <Icon name="arrow-right" size={16} /></Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function NewsArticlePage() {
  const { slug } = useParams<{ slug: string }>();
  const { openAssistant, openLead } = useSite();
  const item = slug ? (getNews(slug) as NewsItem | undefined) : undefined;
  const isoDate = item ? item.date.split('.').reverse().join('-') : '';

  useSeo(
    item
      ? {
          title: `${item.title} | ПРЕОРА`,
          description: item.excerpt,
          path: `/news/${item.slug}`,
          type: 'article',
          image: item.image,
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'NewsArticle',
            headline: item.title,
            description: item.excerpt,
            datePublished: isoDate,
            inLanguage: 'ru-RU',
            image: absoluteUrl(item.image),
            mainEntityOfPage: `${SITE_URL}/news/${item.slug}`,
            author: { '@type': 'Organization', name: 'ПРЕОРА', url: `${SITE_URL}/` },
            publisher: {
              '@type': 'Organization',
              name: 'ПРЕОРА',
              logo: { '@type': 'ImageObject', url: `${SITE_URL}/brand/logo-dark.png` },
            },
          },
        }
      : {
          title: 'Материал не найден — новости ПРЕОРА',
          description: 'Запрошенный материал не найден. Все актуальные материалы собраны в разделе новостей ПРЕОРА.',
          path: '/news',
          noindex: true,
        },
  );

  if (!item) {
    return (
      <section className="section not-found">
        <div className="container not-found__inner">
          <p className="eyebrow">новости</p>
          <h1>Материал не найден</h1>
          <p>Возможно, ссылка устарела. Все актуальные материалы собраны в разделе новостей.</p>
          <div className="not-found__actions">
            <Link to="/news" className="btn btn-primary">К новостям</Link>
            <Link to="/" className="btn btn-secondary">На главную</Link>
          </div>
        </div>
      </section>
    );
  }

  const otherNews = (NEWS as NewsItem[]).filter((news) => news.slug !== item.slug).slice(0, 3);

  return (
    <>
      <article className="article-page">
        <header className="article-hero">
          <div className="container article-hero__inner">
            <nav className="breadcrumbs breadcrumbs--light" aria-label="Хлебные крошки">
              <Link to="/">Главная</Link><span aria-hidden="true">/</span>
              <Link to="/news">Новости</Link><span aria-hidden="true">/</span>
              <span aria-current="page">{item.category}</span>
            </nav>
            <p className="news-card__meta news-card__meta--light">{item.date} · {item.category}</p>
            <h1>{item.title}</h1>
            <p className="article-hero__lead">{item.excerpt}</p>
          </div>
        </header>
        <div className="container article-layout">
          <div className="article-body">
            <img className="article-body__cover" src={item.image} alt={item.imageAlt} width="1200" height="800" />
            {item.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            <div className="article-body__note">
              <Icon name="shield" size={19} />
              <p>Материал перенесён из публичной ленты ПРЕОРА для прототипа редизайна. Даты и формулировки сохранены по смыслу исходных публикаций.</p>
            </div>
            <Link to="/news" className="text-link"><Icon name="arrow-left" size={17} /> Все материалы</Link>
          </div>
          <aside className="article-aside">
            <p className="eyebrow">есть вопрос по теме?</p>
            <h2>Обсудим вашу задачу</h2>
            <p>Помощник поможет сориентироваться по линейке и сохранит обращение для инженера, даже в нерабочее время.</p>
            <button type="button" className="btn btn-primary btn-block" onClick={() => openAssistant({ intent: 'selection' })}>
              Подобрать ИБП <Icon name="arrow-right" size={18} />
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-block"
              onClick={() => openLead({ source: 'modal', title: 'Обсудить задачу', subtitle: 'Оставьте контакты — инженер вернётся к вам в рабочее время: ежедневно с 9:00 до 18:00 (МСК).' })}
            >
              Оставить заявку
            </button>
          </aside>
        </div>
      </article>

      <section className="section section--paper" aria-labelledby="more-news-title">
        <div className="container">
          <div className="section-head section-head--split">
            <div>
              <p className="eyebrow">читать далее</p>
              <h2 id="more-news-title" className="section-title section-title--md">Другие материалы</h2>
            </div>
            <Link to="/news" className="text-link section-head__link">Все новости <Icon name="arrow-right" size={17} /></Link>
          </div>
          <div className="news-grid">
            {otherNews.map((news) => (
              <article className="news-card" key={news.slug}>
                <Link to={`/news/${news.slug}`} className="news-card__image" tabIndex={-1} aria-hidden="true">
                  <img src={news.image} alt="" loading="lazy" width="600" height="400" />
                </Link>
                <div className="news-card__body">
                  <p className="news-card__meta">{news.date} · {news.category}</p>
                  <h3><Link to={`/news/${news.slug}`}>{news.shortTitle}</Link></h3>
                  <p>{news.excerpt}</p>
                  <Link to={`/news/${news.slug}`} className="text-link">Читать <Icon name="arrow-right" size={16} /></Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
