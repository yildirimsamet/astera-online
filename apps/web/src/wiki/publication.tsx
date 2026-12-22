import { renderToStaticMarkup } from 'react-dom/server';
import { LANGUAGES } from '../i18n/languages.js';
import { PUBLISHER_ORIGIN, publisherPaths } from '../lib/publisherPages.js';
import { wikiLabels } from './labels.js';
import type { WikiLanguage } from './model.js';
import { siteArticles, sitePages, sitePath, siteRoot, type SiteArticle, type SitePage } from './site.js';
import { WikiSections } from './WikiContent.js';

const absolute = (path: string): string => `${PUBLISHER_ORIGIN}${path}`;
const articleOf = (page: SitePage): SiteArticle | undefined => siteArticles[page.language].find((article) => article.slug === page.slug);

function metadata(page: SitePage): { title: string; description: string } {
  const words = wikiLabels[page.language].site; const article = articleOf(page);
  return { title: `${article?.title ?? wikiLabels[page.language].home} | Astera Online ${page.language === 'en' ? 'Wiki' : 'Türkçe Wiki'}`, description: article?.description ?? words.description };
}

function structuredData(page: SitePage): string {
  const words = wikiLabels[page.language]; const meta = metadata(page); const article = articleOf(page); const root = siteRoot(page.language);
  const crumbs = [{ name: words.home, path: root }, ...(article ? [{ name: article.title, path: page.path }] : [])];
  const data = { '@context': 'https://schema.org', '@graph': [
    { '@type': article ? 'Article' : 'CollectionPage', '@id': `${absolute(page.path)}#page`, url: absolute(page.path), name: meta.title, headline: meta.title, description: meta.description, inLanguage: page.language, isPartOf: { '@id': `${absolute(root)}#wiki` } },
    { '@type': 'WebSite', '@id': `${absolute(root)}#wiki`, name: 'Astera Online Wiki', url: absolute(root), inLanguage: page.language },
    { '@type': 'BreadcrumbList', itemListElement: crumbs.map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, name: crumb.name, item: absolute(crumb.path) })) },
  ] };
  return JSON.stringify(data).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026');
}

/** Every page, one under another: fourteen need no headings between them. */
function Pages({ page }: { page: SitePage }) {
  const words = wikiLabels[page.language];
  return <nav className="wiki-navigation" aria-label={words.site.pages}>
    <a href={siteRoot(page.language)} className="wiki-nav-home" aria-current={page.slug === undefined ? 'page' : undefined}>{words.home}</a>
    {siteArticles[page.language].map((article) => <a key={article.slug} href={sitePath(page.language, article.slug)} aria-current={page.slug === article.slug ? 'page' : undefined}>{article.title}</a>)}
  </nav>;
}

function Front({ language }: { language: WikiLanguage }) {
  const words = wikiLabels[language];
  return <>
    <header className="wiki-hero"><div className="wiki-hero-orbit" aria-hidden="true"><i /><i /><i /><span /></div><p className="wiki-eyebrow">ASTERA ONLINE / WIKI</p><h1>{words.title}</h1><p className="wiki-lede">{words.site.lede}</p></header>
    <section className="wiki-index"><h2>{words.site.pages}</h2><div className="wiki-article-list">{siteArticles[language].map((article) => <a key={article.slug} href={sitePath(language, article.slug)} className="wiki-article-row">
      <img src={article.image} width={64} height={64} alt="" loading="lazy" /><span><span className="wiki-row-title">{article.title}</span><span className="wiki-row-description">{article.description}</span></span>
    </a>)}</div></section>
  </>;
}

function Article({ page, article }: { page: SitePage; article: SiteArticle }) {
  const words = wikiLabels[page.language];
  const all = siteArticles[page.language]; const next = all[(all.indexOf(article) + 1) % all.length]!;
  return <>
    <nav aria-label={page.language === 'en' ? 'Breadcrumb' : 'Sayfa yolu'} className="wiki-breadcrumbs"><ol><li><a href={siteRoot(page.language)}>{words.home}</a></li><li aria-current="page">{article.title}</li></ol></nav>
    <article className="wiki-article">
      <header className="wiki-article-head wiki-with-art"><div><h1>{article.title}</h1><p className="wiki-lede">{article.description}</p></div><img src={article.image} width={180} height={180} alt="" className="wiki-art" /></header>
      <nav className="wiki-toc" aria-label={words.toc}><span className="wiki-eyebrow">{words.toc}</span>{article.sections.map((section) => <a href={`#${section.id}`} key={section.id}>{section.title}</a>)}</nav>
      <WikiSections sections={article.sections} language={page.language} />
    </article>
    <section className="wiki-related"><h2>{words.site.next}</h2><div className="wiki-related-links"><a href={sitePath(page.language, next.slug)}>{next.title}</a></div></section>
  </>;
}

export function renderWikiPage(page: SitePage): string {
  const words = wikiLabels[page.language]; const meta = metadata(page); const url = absolute(page.path); const article = articleOf(page);
  return '<!doctype html>' + renderToStaticMarkup(<html lang={page.language}><head>
    <meta charSet="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="theme-color" content="#04060b" />
    <title>{meta.title}</title><meta name="description" content={meta.description} /><meta name="robots" content="index,follow" /><link rel="canonical" href={url} />
    {(['en', 'tr'] as const).map((language) => <link key={language} rel="alternate" hrefLang={language} href={absolute(sitePath(language, page.slug))} />)}<link rel="alternate" hrefLang="x-default" href={absolute(sitePath('en', page.slug))} />
    <meta property="og:type" content={article ? 'article' : 'website'} /><meta property="og:site_name" content="Astera Online" /><meta property="og:title" content={meta.title} /><meta property="og:description" content={meta.description} /><meta property="og:url" content={url} /><meta property="og:locale" content={page.language === 'en' ? 'en_US' : 'tr_TR'} /><meta property="og:locale:alternate" content={page.language === 'en' ? 'tr_TR' : 'en_US'} /><meta property="og:image" content={absolute('/assets/images/general/og-image.png')} /><meta property="og:image:alt" content="Astera Online" /><meta name="twitter:card" content="summary_large_image" />
    <link rel="icon" type="image/png" href="/icons/favicon-32.png?v=20261209" /><link rel="stylesheet" href="/wiki/tokens.css" /><link rel="stylesheet" href="/wiki/style.css" />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData(page) }} />
  </head><body className="wiki-public"><div className="wiki">
    <a className="wiki-skip" href="#content">{page.language === 'en' ? 'Skip to content' : 'İçeriğe geç'}</a>
    <header className="wiki-topbar"><a href="/" className="wiki-brand"><img src="/assets/images/logos/53c4b783a434/logo-mark.png" width={36} height={36} alt="" /><span>ASTERA<span>ONLINE / WIKI</span></span></a><nav aria-label={words.edition} className="wiki-editions">{(['en', 'tr'] as const).map((language) => <a href={sitePath(language, page.slug)} lang={language} hrefLang={language} aria-current={page.language === language ? 'page' : undefined} key={language}>{language === 'en' ? 'English' : 'Türkçe'}</a>)}</nav><a href="/" className="wiki-play">{words.game}<span aria-hidden="true">↗</span></a></header>
    <div className="wiki-layout"><aside className="wiki-sidebar"><div className="wiki-desktop-navigation"><Pages page={page} /></div><details className="wiki-menu wiki-mobile-menu"><summary><span><span className="wiki-menu-label">{words.site.pages}</span><span className="wiki-menu-current">{article?.title ?? words.home}</span></span><span className="wiki-menu-chevron" aria-hidden="true">›</span></summary><Pages page={page} /></details></aside><main id="content" className="wiki-main">{article ? <Article page={page} article={article} /> : <Front language={page.language} />}<footer className="wiki-footer"><span>ASTERA ONLINE</span><span>{words.external}</span></footer></main></div>
  </div></body></html>);
}

export function renderWiki404(language: WikiLanguage): string {
  const words = wikiLabels[language];
  return '<!doctype html>' + renderToStaticMarkup(<html lang={language}><head><meta charSet="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="robots" content="noindex,follow" /><title>404 | Astera Online Wiki</title><link rel="stylesheet" href="/wiki/tokens.css" /><link rel="stylesheet" href="/wiki/style.css" /></head><body className="wiki-public"><main className="wiki wiki-error"><p className="wiki-eyebrow">ASTERA ONLINE / WIKI / 404</p><h1>{words.notFound}</h1><p>{words.notFoundText}</p><a className="wiki-start" href={siteRoot(language)}>{words.home} →</a></main></body></html>);
}
export function wikiSitemap(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['/', ...LANGUAGES.map(language => `/${language}/`), ...publisherPaths(), ...sitePages.map(p => p.path)].map(path => `  <url><loc>${absolute(path)}</loc></url>`).join('\n')}\n</urlset>\n`;
}
export function wikiAssets(): Map<string, string> {
  return new Map([['sitemap.xml', wikiSitemap()], ['wiki/404.html', renderWiki404('en')], ...sitePages.map(page => [page.fileName, renderWikiPage(page)] as const)]);
}
