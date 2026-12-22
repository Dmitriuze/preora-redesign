import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CATEGORIES, PRODUCTS, SITE_URL, getCategory } from '../../shared/catalog.js';
import { useSite } from '../context/SiteContext';
import { Icon } from '../components/Icon';
import { useSeo } from '../lib/seo';

interface CatalogProduct {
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
  summary: string;
  features: string[];
}

const CATEGORY_TABS = [{ id: 'all', label: 'Все решения' }, ...CATEGORIES.map((c: { id: string; shortName: string }) => ({ id: c.id, label: c.shortName }))];
const PLACEMENT_OPTIONS = ['Напольное', 'Стоечное', 'Модульное', 'Промышленный корпус'];

const CATALOG_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  name: 'Каталог ИБП PREORA UPSP',
  url: `${SITE_URL}/catalog`,
  inLanguage: 'ru-RU',
  mainEntity: {
    '@type': 'ItemList',
    numberOfItems: PRODUCTS.length,
    itemListElement: (PRODUCTS as CatalogProduct[]).map((product, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: product.name,
      url: `${SITE_URL}/catalog/${product.slug}`,
    })),
  },
};

export function CatalogPage() {
  const { openAssistant } = useSite();
  useSeo({
    title: 'Каталог ИБП PREORA UPSP — подбор по мощности и исполнению | ПРЕОРА',
    description:
      'Модульные, моноблочные и промышленные ИБП PREORA UPSP: 18 моделей и серий, фильтры по мощности и исполнению, предварительный подбор с помощником.',
    path: '/catalog',
    jsonLd: CATALOG_JSON_LD,
  });
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCategory = searchParams.get('category') || 'all';
  const [query, setQuery] = useState('');
  const [powerFrom, setPowerFrom] = useState('');
  const [powerTo, setPowerTo] = useState('');
  const [placement, setPlacement] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const selectedCategory = activeCategory === 'all' ? null : getCategory(activeCategory);

  const setCategory = (id: string) => {
    const params = new URLSearchParams(searchParams);
    if (id === 'all') params.delete('category');
    else params.set('category', id);
    setSearchParams(params, { replace: true });
  };

  const resetFilters = () => {
    setQuery('');
    setPowerFrom('');
    setPowerTo('');
    setPlacement('');
    setSearchParams({}, { replace: true });
    setFiltersOpen(false);
  };

  const activeFilterCount = [query.trim(), powerFrom, powerTo, placement, activeCategory !== 'all' ? activeCategory : ''].filter(Boolean).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const min = Number.isFinite(Number(powerFrom)) && powerFrom.trim() !== '' ? Number(powerFrom) : null;
    const max = Number.isFinite(Number(powerTo)) && powerTo.trim() !== '' ? Number(powerTo) : null;
    return (PRODUCTS as CatalogProduct[]).filter((product) => {
      if (activeCategory !== 'all' && product.categoryId !== activeCategory) return false;
      if (placement && product.placement !== placement) return false;
      if (min !== null && product.powerMax < min) return false;
      if (max !== null && product.powerMin > max) return false;
      if (q) {
        const haystack = `${product.name} ${product.subtitle} ${product.rangeLabel} ${product.summary}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [activeCategory, placement, powerFrom, powerTo, query]);

  return (
    <>
      <section className="page-hero page-hero--catalog" aria-labelledby="catalog-title">
        <div className="container page-hero__inner">
          <div>
            <nav className="breadcrumbs" aria-label="Хлебные крошки">
              <Link to="/">Главная</Link><span aria-hidden="true">/</span><span aria-current="page">Каталог</span>
            </nav>
            <p className="eyebrow eyebrow--light">PREORA UPSP · подбор по параметрам</p>
            <h1 id="catalog-title">Каталог ИБП для критической нагрузки</h1>
            <p className="page-hero__lead">
              Модульные, моноблочные и промышленные источники бесперебойного питания. Выберите линейку или отфильтруйте
              модели по мощности и исполнению — а если сомневаетесь, помощник задаст несколько вопросов.
            </p>
          </div>
          <div className="page-hero__aside">
            <div><strong>{PRODUCTS.length}</strong><span>моделей и серий в публичном каталоге</span></div>
            <button type="button" className="btn btn-primary" onClick={() => openAssistant({ intent: 'selection' })}>
              <Icon name="spark" size={18} /> Не знаете, что выбрать?
            </button>
          </div>
        </div>
      </section>

      <section className="section catalog-section" aria-label="Список моделей ИБП">
        <div className="container">
          <div className="category-tabs" role="group" aria-label="Линейка ИБП">
            {CATEGORY_TABS.map((tab: { id: string; label: string }) => (
              <button
                key={tab.id}
                type="button"
                className={`filter-chip${activeCategory === tab.id ? ' is-active' : ''}`}
                aria-pressed={activeCategory === tab.id}
                onClick={() => setCategory(tab.id)}
              >
                {tab.label}
                <span>{tab.id === 'all' ? PRODUCTS.length : PRODUCTS.filter((p: CatalogProduct) => p.categoryId === tab.id).length}</span>
              </button>
            ))}
          </div>

          {selectedCategory && (
            <div className="category-note">
              <div>
                <p className="eyebrow">{selectedCategory.eyebrow}</p>
                <h2>{selectedCategory.name}</h2>
              </div>
              <p>{selectedCategory.description}</p>
            </div>
          )}

          <div className="catalog-layout">
            <aside className="catalog-filters-wrap" aria-label="Фильтры каталога">
              <button
                type="button"
                className="btn btn-secondary filters-toggle"
                aria-expanded={filtersOpen}
                aria-controls="catalog-filters"
                onClick={() => setFiltersOpen((value) => !value)}
              >
                <Icon name="layers" size={18} /> Фильтры {activeFilterCount > 0 ? `(${activeFilterCount})` : ''}
                <Icon name="chevron-down" size={17} />
              </button>
              <div id="catalog-filters" className={`catalog-filters${filtersOpen ? ' is-open' : ''}`}>
                <div className="catalog-filters__head">
                  <h2>Подобрать модель</h2>
                  {activeFilterCount > 0 && (
                    <button type="button" className="link-button" onClick={resetFilters}>
                      Сбросить
                    </button>
                  )}
                </div>
                <div className="field">
                  <label htmlFor="catalog-search">Модель или серия</label>
                  <input
                    id="catalog-search"
                    type="search"
                    placeholder="Например, MOD 50"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </div>
                <fieldset className="filter-group">
                  <legend>Диапазон мощности</legend>
                  <div className="range-inputs">
                    <div className="field">
                      <label htmlFor="power-from" className="sr-only">Мощность от</label>
                      <input id="power-from" type="number" min="0" step="1" inputMode="numeric" placeholder="от, кВт/кВА" value={powerFrom} onChange={(event) => setPowerFrom(event.target.value)} />
                    </div>
                    <span aria-hidden="true">—</span>
                    <div className="field">
                      <label htmlFor="power-to" className="sr-only">Мощность до</label>
                      <input id="power-to" type="number" min="0" step="1" inputMode="numeric" placeholder="до, кВт/кВА" value={powerTo} onChange={(event) => setPowerTo(event.target.value)} />
                    </div>
                  </div>
                  <p className="filter-hint">Показываем модели, диапазон которых пересекается с выбранным.</p>
                </fieldset>
                <fieldset className="filter-group">
                  <legend>Исполнение</legend>
                  <div className="filter-options">
                    <label className="filter-radio">
                      <input type="radio" name="placement" value="" checked={placement === ''} onChange={() => setPlacement('')} />
                      <span>Любое</span>
                    </label>
                    {PLACEMENT_OPTIONS.map((option) => (
                      <label className="filter-radio" key={option}>
                        <input type="radio" name="placement" value={option} checked={placement === option} onChange={() => setPlacement(option)} />
                        <span>{option}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="filters-help">
                  <Icon name="spark" size={20} />
                  <p>Не удаётся выбрать? Помощник подберёт линейку по нагрузке и размещению.</p>
                  <button type="button" className="btn btn-primary btn-sm btn-block" onClick={() => openAssistant({ intent: 'selection' })}>
                    Подобрать с помощником
                  </button>
                </div>
              </div>
            </aside>

            <div className="catalog-results">
              <h2 className="sr-only">Результаты подбора</h2>
              <div className="catalog-results__bar">
                <p role="status" aria-live="polite">
                  {filtered.length > 0 ? `Найдено моделей: ${filtered.length}` : 'По заданным фильтрам ничего не найдено'}
                </p>
                {activeFilterCount > 0 && (
                  <button type="button" className="link-button" onClick={resetFilters}>Сбросить фильтры</button>
                )}
              </div>

              {filtered.length > 0 ? (
                <div className="product-grid">
                  {filtered.map((product) => {
                    const category = getCategory(product.categoryId);
                    return (
                      <article className="product-card" key={product.slug}>
                        <Link to={`/catalog/${product.slug}`} className="product-card__media" tabIndex={-1} aria-hidden="true">
                          <img src={category?.image || 'brand/products/modular.webp'} alt="" loading="lazy" width="400" height="400" />
                          <span className="product-card__tag">{category?.shortName}</span>
                        </Link>
                        <div className="product-card__body">
                          <p className="product-card__meta">{product.subtitle}</p>
                          <h3><Link to={`/catalog/${product.slug}`}>{product.name}</Link></h3>
                          <p className="product-card__range">{product.rangeLabel}</p>
                          <p className="product-card__summary">{product.summary}</p>
                          <div className="product-card__specs">
                            <span><Icon name="shield" size={15} /> {product.placement}</span>
                            <span>Фазы: {product.phases}</span>
                          </div>
                          <div className="product-card__actions">
                            <Link to={`/catalog/${product.slug}`} className="text-link">
                              Подробнее <Icon name="arrow-right" size={16} />
                            </Link>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => openAssistant({ intent: 'selection', productSlug: product.slug })}
                            >
                              Подобрать
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-state">
                  <span className="empty-state__icon"><Icon name="layers" size={28} /></span>
                  <h2>Под такие параметры модель не нашлась</h2>
                  <p>Попробуйте расширить диапазон мощности или сбросить фильтры. А можно сразу описать задачу помощнику — он сохранит параметры для инженера.</p>
                  <div className="empty-state__actions">
                    <button type="button" className="btn btn-secondary" onClick={resetFilters}>Сбросить фильтры</button>
                    <button type="button" className="btn btn-primary" onClick={() => openAssistant({ intent: 'selection' })}>Подобрать с помощником</button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <p className="catalog-disclaimer">
            <Icon name="shield" size={17} /> Диапазоны и особенности приведены по открытому каталогу ПРЕОРА на дату снимка.
            Точные технические характеристики, состав батарей, цену и срок поставки подтверждает инженер после расчёта.
          </p>
        </div>
      </section>
    </>
  );
}
