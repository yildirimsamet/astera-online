import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { LANGUAGES } from '../src/i18n/languages.js';
import { PublicLanding } from '../src/landing/public/PublicLanding.js';
import { LANDING_COPY } from '../src/landing/public/content.js';
import { existsSync } from 'node:fs';
import { sitePages } from '../src/wiki/site.js';
import { wikiSitemap } from '../src/wiki/publication.js';
import { renderLandingDocument } from '../landingPublication.js';

const template = readFileSync(resolve(import.meta.dirname, '../index.html'), 'utf8');
it.each(LANGUAGES)('publishes readable %s content, language SEO and only real internal destinations', language => {
  const html = renderLandingDocument(template, language, `/${language}/`);
  const doc = new DOMParser().parseFromString(html, 'text/html');
  expect(doc.documentElement.lang).toBe(language);
  expect(doc.title).toBe(LANDING_COPY[language].title);
  expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`https://asteraonline.space/${language}/`);
  expect(doc.querySelectorAll('link[rel="alternate"][hreflang]')).toHaveLength(7);
  expect(doc.querySelectorAll('h1')).toHaveLength(1);
  expect(doc.querySelectorAll('h2').length).toBeGreaterThanOrEqual(5);
  expect(doc.querySelector('script[type="module"]')).not.toBeNull();
  expect(doc.querySelector('[data-loading-screen]')).toBeNull();
  expect(doc.querySelector('meta[property="og:description"]')?.getAttribute('content')).toBe(LANDING_COPY[language].description);
  expect(doc.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(1);
  for (const link of doc.querySelectorAll<HTMLAnchorElement>('a[href^="/wiki"]')) expect(sitePages.some(page => page.path === link.getAttribute('href')!.split('#')[0])).toBe(true);
  expect(wikiSitemap()).toContain(`<loc>https://asteraonline.space/${language}/</loc>`);
  // Text belongs to the actual shared presentation, rather than a crawler-only substitute.
  const component = new DOMParser().parseFromString(renderToStaticMarkup(<PublicLanding language={language} />), 'text/html');
  expect(doc.querySelector('[data-public-landing]')?.textContent).toBe(component.querySelector('main')?.textContent);
});
it('keeps root as the English x-default without duplicating canonical or old social metadata', () => {
  const doc = new DOMParser().parseFromString(renderLandingDocument(template, 'en', '/'), 'text/html');
  expect(doc.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
  expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://asteraonline.space/');
  expect(doc.querySelectorAll('meta[property="og:title"]')).toHaveLength(1);
  expect(doc.querySelector('noscript main')).toBeNull();
});
it('can localize a compiled entry while retaining Vite nonce metadata and eliminating stale language declarations', () => {
  const built = renderLandingDocument(template, 'en', '/').replace('</head>', '<meta property="csp-nonce" nonce="__CSP_NONCE__"><script type="module" nonce="__CSP_NONCE__" src="/assets/index-hash.js"></script></head>');
  const doc = new DOMParser().parseFromString(renderLandingDocument(built, 'tr', '/tr/'), 'text/html');
  expect(doc.querySelectorAll('h1')).toHaveLength(1);
  expect(doc.querySelectorAll('link[rel="alternate"]')).toHaveLength(7);
  expect(doc.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(1);
  expect(doc.querySelector('meta[property="csp-nonce"]')?.getAttribute('nonce')).toBe('__CSP_NONCE__');
  expect(doc.querySelector('script[src="/assets/index-hash.js"]')).not.toBeNull();
  expect(doc.querySelectorAll('link[href="/landing/style.css"]')).toHaveLength(1);
});
it.each(LANGUAGES)('sends %s readers from “Know before you launch” to the first pages to read', language => {
  const doc = new DOMParser().parseFromString(renderToStaticMarkup(<PublicLanding language={language} />), 'text/html');
  const root = language === 'tr' ? '/wiki/tr' : '/wiki';
  const links = [...doc.querySelectorAll<HTMLAnchorElement>('.landing-reading nav a')].map(link => link.getAttribute('href'));
  expect(links).toEqual(['first-day', 'attack', 'ships'].map(slug => `${root}/${slug}`));
});
/** Owner 2026-12-22, D1-2: the front page still sold colonies, joint attacks, a telescope and a season. */
const SEASON_GAME = /coloni|coloni[ea]s|kolon|植民地|saison|temporada|sezonlar nasıl|シーズンはどう|telescop|teleskop|télescope|望遠鏡|praetorian|argosy|\bdart\b|capital(?:e)?\b|hauptstadt|başkent|ana gezegen|harita/i;
it.each(LANGUAGES)('tells %s readers about today\'s game: one permanent base and its own ships', async language => {
  const doc = new DOMParser().parseFromString(renderLandingDocument(template, language, `/${language}/`), 'text/html');
  const { base2 } = await import(`../src/i18n/locales/${language}/base2.ts`) as { base2: { ships: Record<string, string> } };
  expect(doc.body.textContent).not.toMatch(SEASON_GAME);
  expect(doc.querySelector('meta[name="description"]')?.getAttribute('content')).not.toMatch(SEASON_GAME);
  const hulls = [...doc.querySelectorAll('.landing-hulls article')];
  expect(hulls.map(hull => hull.querySelector('h3')?.textContent)).toEqual(['SWARM', 'SNIPER', 'SHIELD'].map(ship => base2.ships[ship]));
  for (const hull of hulls) expect(existsSync(resolve(import.meta.dirname, `../public${hull.querySelector('img')!.getAttribute('src')!}`))).toBe(true);
});
