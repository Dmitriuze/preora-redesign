import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { CATEGORIES, COMPANY } from '../../shared/catalog.js';
import { useSite } from '../context/SiteContext';
import { Icon } from './Icon';

const navClass = ({ isActive }: { isActive: boolean }) => `site-nav__link${isActive ? ' is-active' : ''}`;

export function Header() {
  const { openLead } = useSite();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const catalogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMenuOpen(false);
    setCatalogOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!catalogOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (catalogRef.current && !catalogRef.current.contains(event.target as Node)) setCatalogOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setCatalogOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [catalogOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const openLeadDialog = () => {
    setMenuOpen(false);
    openLead({
      source: 'modal',
      title: 'Обсудить задачу',
      subtitle: 'Оставьте контакты — зафиксируем обращение и передадим его инженеру. Инженеры работают ежедневно с 9:00 до 18:00 (МСК).',
    });
  };

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <Link to="/" className="site-header__logo" aria-label="ПРЕОРА — на главную">
          <img src="/brand/logo-dark.png" alt="ПРЕОРА" width="182" height="21" />
        </Link>

        <nav className="site-nav" aria-label="Основная навигация">
          <div className="site-nav__dropdown" ref={catalogRef}>
            <button
              type="button"
              className={`site-nav__link site-nav__dropdown-toggle${catalogOpen ? ' is-open' : ''}`}
              aria-expanded={catalogOpen}
              aria-controls="catalog-menu"
              onClick={() => setCatalogOpen((value) => !value)}
            >
              Каталог
              <Icon name="chevron-down" size={16} />
            </button>
            {catalogOpen && (
              <div className="catalog-menu" id="catalog-menu">
                {CATEGORIES.map((category) => (
                  <Link key={category.id} to={`/catalog?category=${category.id}`} className="catalog-menu__item">
                    <span className="catalog-menu__eyebrow">{category.eyebrow}</span>
                    <span className="catalog-menu__title">{category.shortName}</span>
                    <span className="catalog-menu__range">{category.range}</span>
                  </Link>
                ))}
                <Link to="/catalog" className="catalog-menu__all">
                  Весь каталог <Icon name="arrow-right" size={16} />
                </Link>
              </div>
            )}
          </div>
          <NavLink to="/about" className={navClass}>
            О компании
          </NavLink>
          <NavLink to="/service" className={navClass}>
            Сервис
          </NavLink>
          <NavLink to="/news" className={navClass}>
            Новости
          </NavLink>
          <NavLink to="/contacts" className={navClass}>
            Контакты
          </NavLink>
        </nav>

        <div className="site-header__actions">
          <a href={COMPANY.phoneHref} className="site-header__phone" aria-label={`Позвонить: ${COMPANY.phone}`}>
            <Icon name="phone" size={17} />
            <span>{COMPANY.phone}</span>
          </a>
          <button type="button" className="btn btn-primary btn-sm site-header__cta" onClick={openLeadDialog}>
            Оставить заявку
          </button>
          <button
            type="button"
            className="site-header__burger"
            aria-label={menuOpen ? 'Закрыть меню' : 'Открыть меню'}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen((value) => !value)}
          >
            <Icon name={menuOpen ? 'close' : 'menu'} size={24} />
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="mobile-menu" id="mobile-menu">
          <div className="container mobile-menu__inner">
            <nav aria-label="Мобильная навигация" className="mobile-menu__nav">
              <p className="mobile-menu__label">Каталог</p>
              {CATEGORIES.map((category) => (
                <Link key={category.id} to={`/catalog?category=${category.id}`} className="mobile-menu__sublink">
                  {category.shortName} <span>{category.range}</span>
                </Link>
              ))}
              <Link to="/catalog" className="mobile-menu__link">
                Весь каталог <Icon name="arrow-right" size={18} />
              </Link>
              <div className="mobile-menu__divider" />
              <Link to="/about" className="mobile-menu__link">О компании</Link>
              <Link to="/service" className="mobile-menu__link">Сервис</Link>
              <Link to="/news" className="mobile-menu__link">Новости</Link>
              <Link to="/contacts" className="mobile-menu__link">Контакты</Link>
            </nav>
            <div className="mobile-menu__footer">
              <a href={COMPANY.phoneHref} className="mobile-menu__phone">
                <Icon name="phone" size={18} /> {COMPANY.phone}
              </a>
              <p>{COMPANY.hours}</p>
              <button type="button" className="btn btn-primary btn-block" onClick={openLeadDialog}>
                Оставить заявку
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
