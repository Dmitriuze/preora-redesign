import { Link, useParams } from 'react-router-dom';
import { COMPANY, PRODUCTS, SITE_URL, getCategory, getProduct } from '../../shared/catalog.js';
import { useSite } from '../context/SiteContext';
import { Icon } from '../components/Icon';
import { absoluteUrl, useSeo } from '../lib/seo';

interface Product {
  slug: string;
  categoryId: string;
  name: string;
  rangeLabel: string;
  subtitle: string;
  powerMin: number;
  powerMax: number;
  unit: string;
  placement: string;
  phases: string;
  features: string[];
  summary: string;
  note?: string;
  sourcePath: string;
}

export function ProductPage() {
  const { slug } = useParams<{ slug: string }>();
  const { openAssistant, openLead } = useSite();
  const product = slug ? (getProduct(slug) as Product | undefined) : undefined;
  const category = product ? getCategory(product.categoryId) : null;

  useSeo(
    product
      ? {
          title: `${product.name} — ${product.rangeLabel} | ПРЕОРА`,
          description: `${product.summary} Диапазон ${product.rangeLabel}, исполнение: ${product.placement}. Точную конфигурацию, цену и срок подтверждает инженер.`,
          path: `/catalog/${product.slug}`,
          type: 'product',
          image: category?.image || 'brand/products/modular.webp',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: product.name,
            description: product.summary,
            category: category?.name || 'Источники бесперебойного питания',
            brand: { '@type': 'Brand', name: 'PREORA UPSP' },
            manufacturer: { '@type': 'Organization', name: COMPANY.name, url: `${SITE_URL}/` },
            url: `${SITE_URL}/catalog/${product.slug}`,
            image: absoluteUrl(category?.image || 'brand/products/modular.webp'),
            additionalProperty: [
              { '@type': 'PropertyValue', name: 'Диапазон мощности', value: product.rangeLabel },
              { '@type': 'PropertyValue', name: 'Исполнение', value: product.placement },
              { '@type': 'PropertyValue', name: 'Фазы вход/выход', value: product.phases },
            ],
          },
        }
      : {
          title: 'Модель не найдена — каталог ИБП ПРЕОРА',
          description: 'Запрошенная модель не найдена в публичном каталоге. Вернитесь в каталог или подберите линейку с помощником.',
          path: '/catalog',
          noindex: true,
        },
  );

  if (!product) {
    return (
      <section className="section not-found">
        <div className="container not-found__inner">
          <p className="eyebrow">каталог</p>
          <h1>Модель не найдена</h1>
          <p>Возможно, ссылка устарела. Вернитесь в каталог или попросите помощника подобрать линейку по нагрузке.</p>
          <div className="not-found__actions">
            <Link to="/catalog" className="btn btn-primary">В каталог</Link>
            <button type="button" className="btn btn-secondary" onClick={() => openAssistant({ intent: 'selection' })}>Подобрать с помощником</button>
          </div>
        </div>
      </section>
    );
  }

  const related = (PRODUCTS as Product[]).filter((item) => item.categoryId === product.categoryId && item.slug !== product.slug).slice(0, 3);
  const image = category?.image || 'brand/products/modular.webp';

  const requestOffer = () => {
    openLead({
      source: 'product',
      productSlug: product.slug,
      title: `Получить предложение: ${product.name}`,
      subtitle: `${product.name} — ${product.rangeLabel}. Зафиксируем задачу и передадим инженеру; он вернётся с расчётом в рабочее время: ${COMPANY.hours}.`,
      initialComment: `Интересует ${product.name} (${product.rangeLabel}). Нагрузка и объект: `,
    });
  };

  return (
    <>
      <section className="product-hero" aria-labelledby="product-title">
        <div className="container">
          <nav className="breadcrumbs breadcrumbs--light" aria-label="Хлебные крошки">
            <Link to="/">Главная</Link><span aria-hidden="true">/</span>
            <Link to="/catalog">Каталог</Link><span aria-hidden="true">/</span>
            <Link to={`/catalog?category=${product.categoryId}`}>{category?.shortName}</Link><span aria-hidden="true">/</span>
            <span aria-current="page">{product.name}</span>
          </nav>
          <div className="product-hero__grid">
            <div className="product-hero__copy">
              <p className="eyebrow eyebrow--light">{category?.eyebrow} · {category?.shortName}</p>
              <h1 id="product-title">{product.name}</h1>
              <p className="product-hero__range">{product.rangeLabel} <span>· {product.subtitle}</span></p>
              <p className="product-hero__summary">{product.summary}</p>
              <div className="product-hero__actions">
                <button type="button" className="btn btn-primary btn-lg" onClick={requestOffer}>
                  Получить предложение <Icon name="arrow-right" size={20} />
                </button>
                <button
                  type="button"
                  className="btn btn-light-ghost btn-lg"
                  onClick={() => openAssistant({ intent: 'selection', productSlug: product.slug })}
                >
                  <Icon name="spark" size={18} /> Уточнить с помощником
                </button>
              </div>
              <p className="product-hero__micro">
                <Icon name="clock" size={16} /> Заявка сохранится и в нерабочее время. Инженеры работают {COMPANY.hours.toLowerCase()}.
              </p>
            </div>
            <div className="product-hero__visual">
              <div className="product-hero__chips">
                <span><Icon name="shield" size={16} /> {product.placement}</span>
                <span>Фазы: {product.phases}</span>
              </div>
              <img src={image} alt={`${product.name} — ${product.rangeLabel}`} width="400" height="400" />
              <div className="product-hero__glow" aria-hidden="true" />
            </div>
          </div>
        </div>
      </section>

      <section className="section product-details" aria-label="Особенности и характеристики">
        <div className="container">
          {product.note && (
            <div className="info-callout" role="note">
              <Icon name="shield" size={21} />
              <div>
                <strong>Характеристики уточняются у инженера</strong>
                <p>{product.note}</p>
              </div>
            </div>
          )}
          <div className="product-details__grid">
            <div>
              <p className="eyebrow">преимущества</p>
              <h2 className="section-title section-title--md">Ключевые особенности линейки</h2>
              <div className="feature-list">
                {product.features.map((feature, index) => (
                  <article className="feature-item" key={feature}>
                    <span className="feature-item__num">{String(index + 1).padStart(2, '0')}</span>
                    <p>{feature}</p>
                  </article>
                ))}
              </div>
              <p className="source-note">
                Источник: открытая страница модели на preora.com. Данные перенесены в прототип без изменения смысла; перед
                публикацией их должен подтвердить производитель.
              </p>
            </div>
            <aside className="spec-card" aria-labelledby="spec-title">
              <p className="eyebrow">паспорт решения</p>
              <h2 id="spec-title">Что известно по каталогу</h2>
              <dl className="spec-list">
                <div><dt>Серия</dt><dd>{category?.name}</dd></div>
                <div><dt>Диапазон мощности</dt><dd>{product.rangeLabel}</dd></div>
                <div><dt>Исполнение</dt><dd>{product.placement}</dd></div>
                <div><dt>Фазы вход/выход</dt><dd>{product.phases}</dd></div>
                <div><dt>Назначение</dt><dd>{product.subtitle}</dd></div>
              </dl>
              <div className="spec-card__note">
                <Icon name="spark" size={19} />
                <p>Точную конфигурацию, батареи, цену и срок поставки подтверждает инженер после расчёта нагрузки.</p>
              </div>
              <button type="button" className="btn btn-primary btn-block" onClick={requestOffer}>
                Запросить расчёт <Icon name="arrow-right" size={18} />
              </button>
            </aside>
          </div>
        </div>
      </section>

      <section className="section section--paper" aria-labelledby="related-title">
        <div className="container">
          <div className="section-head section-head--split">
            <div>
              <p className="eyebrow">ещё из линейки</p>
              <h2 id="related-title" className="section-title section-title--md">Другие решения {category?.shortName.toLowerCase()}</h2>
            </div>
            <Link to={`/catalog?category=${product.categoryId}`} className="text-link section-head__link">
              Вся линейка <Icon name="arrow-right" size={17} />
            </Link>
          </div>
          <div className="product-grid product-grid--three">
            {related.map((item) => (
              <article className="product-card" key={item.slug}>
                <Link to={`/catalog/${item.slug}`} className="product-card__media" tabIndex={-1} aria-hidden="true">
                  <img src={image} alt="" loading="lazy" width="400" height="400" />
                  <span className="product-card__tag">{category?.shortName}</span>
                </Link>
                <div className="product-card__body">
                  <p className="product-card__meta">{item.subtitle}</p>
                  <h3><Link to={`/catalog/${item.slug}`}>{item.name}</Link></h3>
                  <p className="product-card__range">{item.rangeLabel}</p>
                  <p className="product-card__summary">{item.summary}</p>
                  <div className="product-card__actions">
                    <Link to={`/catalog/${item.slug}`} className="text-link">Подробнее <Icon name="arrow-right" size={16} /></Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cta-band" aria-labelledby="product-cta-title">
        <div className="container cta-band__inner">
          <div>
            <p className="eyebrow eyebrow--light">нужен расчёт под объект</p>
            <h2 id="product-cta-title">Проверим, подходит ли {product.name} под вашу нагрузку</h2>
            <p>Опишите объект и ожидаемую нагрузку. Инженер уточнит конфигурацию и вернётся с расчётом в рабочее время.</p>
          </div>
          <div className="cta-band__actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={requestOffer}>Получить предложение <Icon name="arrow-right" size={20} /></button>
            <button type="button" className="btn btn-light-ghost btn-lg" onClick={() => openAssistant({ intent: 'contact' })}>Позвать инженера</button>
          </div>
        </div>
      </section>
    </>
  );
}
