import { Link } from 'react-router-dom';
import { COMPANY } from '../../shared/catalog.js';
import { Icon } from './Icon';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__top">
          <div className="site-footer__brand">
            <Link to="/" aria-label="ПРЕОРА — на главную">
              <img src="/brand/logo-light.svg" alt="ПРЕОРА" width="150" height="28" />
            </Link>
            <p className="site-footer__lead">
              Бесперебойное питание для критической инфраструктуры: подбор, поставка, монтаж и сервис.
            </p>
            <p className="site-footer__address">
              Юридический адрес: {COMPANY.address}, этаж 3 (над ТРЦ «Авентура»).
            </p>
          </div>
          <div className="site-footer__col">
            <p className="site-footer__heading">Решения</p>
            <Link to="/catalog?category=modular">Модульные ИБП</Link>
            <Link to="/catalog?category=monoblock">Моноблочные ИБП</Link>
            <Link to="/catalog?category=industrial">Промышленные ИБП</Link>
            <Link to="/service">Сервис и обслуживание</Link>
          </div>
          <div className="site-footer__col">
            <p className="site-footer__heading">Компания</p>
            <Link to="/about">О компании</Link>
            <Link to="/news">Новости и статьи</Link>
            <Link to="/contacts">Контакты и офисы</Link>
            <a href="https://www.preora.com/privacy-policy/" target="_blank" rel="noopener noreferrer">
              Политика обработки данных
            </a>
          </div>
          <div className="site-footer__col site-footer__contacts">
            <p className="site-footer__heading">Связаться</p>
            <a href={COMPANY.phoneHref} className="site-footer__contact-link">
              <Icon name="phone" size={17} /> {COMPANY.phone}
            </a>
            <a href={`mailto:${COMPANY.email}`} className="site-footer__contact-link">
              <Icon name="mail" size={17} /> {COMPANY.email}
            </a>
            <p className="site-footer__hours">
              <Icon name="clock" size={17} /> {COMPANY.hours}
            </p>
            <p className="site-footer__assistant-note">
              Помощник по подбору ИБП принимает сообщения круглосуточно. Обращения, оставленные в нерабочее время,
              сохраняются и передаются инженеру в рабочее время.
            </p>
          </div>
        </div>
        <div className="site-footer__bottom">
          <p>© 2007—2026 {COMPANY.legalName}. Все права защищены.</p>
          <div className="site-footer__legal">
            <a href="https://www.preora.com/privacy-policy/" target="_blank" rel="noopener noreferrer">
              Политика обработки персональных данных
            </a>
            <a href="https://www.preora.com/confidentiality/" target="_blank" rel="noopener noreferrer">
              Политика конфиденциальности
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
