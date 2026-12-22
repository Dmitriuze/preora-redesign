import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { COMPANY, SITE_URL } from '../../shared/catalog.js';
import { LEGAL_DOCUMENTS, getLegalDocument } from '../../shared/legal.js';
import { Icon } from '../components/Icon';
import { useSeo } from '../lib/seo';

interface LegalBlock {
  type: 'p' | 'list';
  text?: string;
  ordered?: boolean;
  items?: string[];
}

interface LegalSection {
  heading: string;
  blocks: LegalBlock[];
}

interface LegalDocument {
  slug: string;
  path: string;
  title: string;
  shortTitle: string;
  description: string;
  sourceUrl: string;
  intro: string[];
  sections: LegalSection[];
  updated: string;
}

const EMAIL_PHONE_URL = /(info@preora\.com|sklad@preora\.com|zakaz@preora\.com|service@preora\.com)|((?:8|\+7)[\s(]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2})|(preora\.com\/[a-z0-9\-/]+)/gi;

/** Превращает email, телефон и ссылки на preora.com внутри юридического текста в кликабельные, не меняя текст. */
function linkify(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let counter = 0;
  const regex = new RegExp(EMAIL_PHONE_URL.source, EMAIL_PHONE_URL.flags);
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${counter++}`;
    if (token.includes('@')) {
      nodes.push(<a key={key} href={`mailto:${token}`}>{token}</a>);
    } else if (/^preora\.com\//i.test(token)) {
      nodes.push(
        <a key={key} href={`https://www.${token}`} target="_blank" rel="noopener noreferrer">
          {token}
        </a>,
      );
    } else {
      const digits = token.replace(/\D/g, '');
      const normalized = digits.length === 11 && digits.startsWith('8') ? `+7${digits.slice(1)}` : `+${digits}`;
      nodes.push(<a key={key} href={`tel:${normalized}`}>{token}</a>);
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

export function LegalPage({ slug }: { slug: 'privacy-policy' | 'confidentiality' }) {
  const doc = getLegalDocument(slug) as LegalDocument | undefined;

  useSeo({
    title: doc ? `${doc.title} — ПРЕОРА` : 'Документ не найден — ПРЕОРА',
    description: doc?.description || 'Юридический документ сайта ПРЕОРА.',
    path: doc?.path || '/404',
    noindex: !doc,
    jsonLd: doc
      ? {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: doc.title,
          description: doc.description,
          url: `${SITE_URL}${doc.path}`,
          inLanguage: 'ru-RU',
          dateModified: '2026-12-23',
          publisher: { '@type': 'Organization', name: COMPANY.name, url: `${SITE_URL}/` },
        }
      : null,
  });

  if (!doc) {
    return (
      <section className="section not-found">
        <div className="container not-found__inner">
          <p className="eyebrow">правовая информация</p>
          <h1>Документ не найден</h1>
          <p>Проверьте адрес страницы или вернитесь к списку документов.</p>
          <div className="not-found__actions">
            <Link to="/privacy-policy" className="btn btn-primary">Политика обработки данных</Link>
            <Link to="/" className="btn btn-secondary">На главную</Link>
          </div>
        </div>
      </section>
    );
  }

  const other = Object.values(LEGAL_DOCUMENTS).find((item) => (item as LegalDocument).slug !== slug) as LegalDocument | undefined;

  return (
    <>
      <header className="legal-hero">
        <div className="container">
          <nav className="breadcrumbs breadcrumbs--light" aria-label="Хлебные крошки">
            <Link to="/">Главная</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{doc.shortTitle}</span>
          </nav>
          <p className="eyebrow eyebrow--light">правовая информация</p>
          <h1>{doc.title}</h1>
          <p className="legal-hero__meta">
            <span>{doc.updated}</span>
            <span aria-hidden="true">·</span>
            <a href={doc.sourceUrl} target="_blank" rel="noopener noreferrer">
              исходная редакция на preora.com
            </a>
          </p>
        </div>
      </header>

      <section className="section legal-section">
        <div className="container legal-layout">
          <article className="legal-doc">
            {doc.intro.map((paragraph) => (
              <p className="legal-doc__intro" key={paragraph}>{linkify(paragraph, 'intro')}</p>
            ))}
            {doc.sections.map((section, sectionIndex) => {
              const headingId = `legal-section-${sectionIndex}`;
              return (
                <section className="legal-doc__chapter" key={section.heading} aria-labelledby={headingId}>
                  <h2 id={headingId}>{linkify(section.heading, `h-${sectionIndex}`)}</h2>
                  {section.blocks.map((block, blockIndex) => {
                    if (block.type === 'list') {
                      const ListTag = block.ordered ? 'ol' : 'ul';
                      return (
                        <ListTag key={`list-${sectionIndex}-${blockIndex}`}>
                          {(block.items || []).map((item, itemIndex) => (
                            <li key={`item-${sectionIndex}-${blockIndex}-${itemIndex}`}>{linkify(item, `li-${sectionIndex}-${blockIndex}-${itemIndex}`)}</li>
                          ))}
                        </ListTag>
                      );
                    }
                    return (
                      <p key={`p-${sectionIndex}-${blockIndex}`}>
                        {linkify(block.text || '', `p-${sectionIndex}-${blockIndex}`)}
                      </p>
                    );
                  })}
                </section>
              );
            })}
            <div className="legal-doc__note" role="note">
              <Icon name="shield" size={20} />
              <p>
                Текст перенесён из публичной редакции на preora.com без изменения смысла. Это прототип нового контура:
                перед публикацией документ и дату обновления должен подтвердить владелец сайта и юридическая служба.
              </p>
            </div>
          </article>

          <aside className="legal-aside" aria-label="Дополнительная информация">
            <div className="legal-aside__card">
              <p className="eyebrow">документы</p>
              <nav className="legal-aside__nav" aria-label="Правовые документы">
                <Link to={`/${doc.slug}`} aria-current="page">{doc.shortTitle}</Link>
                {other && <Link to={`/${other.slug}`}>{other.shortTitle}</Link>}
              </nav>
            </div>
            <div className="legal-aside__card">
              <p className="eyebrow">вопросы по данным</p>
              <p>По вопросам обработки персональных данных и конфиденциальности:</p>
              <a href={`mailto:${COMPANY.email}`} className="legal-aside__contact">{COMPANY.email}</a>
              <a href={COMPANY.phoneHref} className="legal-aside__contact">{COMPANY.phone}</a>
              <p className="legal-aside__small">Оператор: {COMPANY.legalName}. {COMPANY.address}.</p>
              <Link to="/contacts" className="text-link">Все контакты <Icon name="arrow-right" size={16} /></Link>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
