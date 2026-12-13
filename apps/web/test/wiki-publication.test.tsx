import { LANGUAGES } from '../src/i18n/languages.js';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { ALL_HULLS, BUILDING_IDS, INSTRUMENT_IDS, MULTI_WORLD, RESEARCH_PROJECT_IDS, SATELLITE_IDS, HULLS, hullOfferedInRuleset, storageHours, PIRATE, PROSPECTOR, CLAN, TRAVEL } from '@astera/rules';
import { subjectReference } from '../src/wiki/facts.js';
import { wikiArticles, wikiCategories, wikiPages, wikiPath, getWikiArticle } from '../src/wiki/catalog.js';
import { renderWikiPage, wikiAssets, wikiSitemap } from '../src/wiki/publication.js';
import { PUBLISHER_ORIGIN, publisherPaths } from '../src/lib/publisherPages.js';
import { en } from '../src/i18n/locales/en/index.js';
import { tr } from '../src/i18n/locales/tr/index.js';

const documentFor = (html: string): Document => new DOMParser().parseFromString(html, 'text/html');

describe('the published Wiki contract', () => {
  it('provides a collapsed native mobile menu with the current category in its summary', () => {
    for (const language of ['en', 'tr'] as const) {
      const page = wikiPages.find(p => p.articleId === 'hull.DART' && p.language === language);
      if (!page) throw new Error('Missing Dart page');
      const doc = documentFor(renderWikiPage(page));
      const menu = doc.querySelector('details.wiki-mobile-menu');
      expect(menu).not.toBeNull();
      expect(menu?.hasAttribute('open')).toBe(false);
      expect(menu?.querySelector('summary')?.textContent).toContain(language === 'en' ? 'Fleet & flights' : 'Filo ve uçuşlar');
      expect(menu?.querySelectorAll('nav a')).toHaveLength(wikiCategories.length + 1);
      expect(doc.querySelector('main h1')).not.toBeNull();
    }
  });
  it('publishes the same Command Core explanation as the in-game item sheet', () => {
    for (const [language, locale] of [['en', en], ['tr', tr]] as const) {
      const page = wikiPages.find(p => p.articleId === 'building.CORE' && p.language === language);
      if (!page) throw new Error('Missing Core page');
      const doc = documentFor(renderWikiPage(page));
      expect(doc.querySelector('article')?.textContent).toContain(locale.vocabulary.building.CORE.detail);
    }
  });
  it('covers every current rule catalogue in both languages with useful content', () => {
    for (const [kind, ids] of [
      ['building', BUILDING_IDS], ['instrument', INSTRUMENT_IDS], ['satellite', SATELLITE_IDS],
      ['hull', ALL_HULLS.filter(id => hullOfferedInRuleset(id, MULTI_WORLD.rulesetVersion))], ['research', RESEARCH_PROJECT_IDS],
    ] as const) {
      expect(wikiArticles.filter(a => a.subject?.kind === kind).map(a => a.subject?.id).sort()).toEqual([...ids].sort());
    }
    expect(wikiCategories.length).toBeGreaterThanOrEqual(10);
    for (const article of wikiArticles) for (const language of ['en', 'tr'] as const) {
      const page = wikiPages.find(p => p.articleId === article.id && p.language === language);
      expect(page, article.id).toBeDefined();
      if (!page) throw new Error(article.id);
      const doc = documentFor(renderWikiPage(page));
      expect((doc.querySelector('article')?.textContent ?? '').length, article.id).toBeGreaterThan(450);
      expect(doc.querySelectorAll('article h2').length, article.id).toBeGreaterThanOrEqual(2);
      expect(doc.body.textContent, `${article.id} ${language}`).not.toMatch(/being written|yakında eklenecek|TODO|\bD\d{3}\b|packages\/rules|apps\/server|localhost|admin\/|\bbots?\b|server.played|yapay komutan/i);
      expect(doc.body.textContent).not.toMatch(/\[\[|\{\{/);
    }
  });

  it('has permanent unique lowercase paths and no phantom articles', () => {
    const paths = wikiPages.map(p => p.path);
    expect(new Set(paths).size).toBe(paths.length);
    for (const path of paths) expect(path).toMatch(/^\/wiki(?:\/[a-z0-9-]+)*$/);
    expect(getWikiArticle('no-such-article')).toBeUndefined();
    expect(wikiPath('hull.DART', 'en')).toBe('/wiki/fleet/dart');
    expect(wikiPath('hull.DART', 'tr')).toBe('/wiki/tr/fleet/dart');
  });

  it('renders complete metadata, semantic headings, breadcrumbs and static navigation for every page', () => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    const knownPaths = new Set([...wikiPages.map(p => p.path), '/', ...publisherPaths()]);
    for (const page of wikiPages) {
      const doc = documentFor(renderWikiPage(page));
      const canonical = `${PUBLISHER_ORIGIN}${page.path}`;
      expect(doc.documentElement.lang).toBe(page.language);
      expect(doc.querySelectorAll('h1')).toHaveLength(1);
      expect((doc.querySelector('main')?.textContent ?? '').length).toBeGreaterThan(200);
      expect(doc.querySelector('nav[aria-label]')).not.toBeNull();
      expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(canonical);
      const card = page.articleId !== undefined && getWikiArticle(page.articleId)?.subject !== undefined;
      expect(doc.querySelector('meta[name="robots"]')?.getAttribute('content'), page.path).toBe(card ? 'noindex,follow' : 'index,follow');
      expect(doc.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(canonical);
      expect(doc.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(doc.title);
      const description = doc.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';
      expect(description.length).toBeGreaterThan(50);
      expect(description.length).toBeLessThanOrEqual(200);
      expect(doc.querySelector('meta[property="og:description"]')?.getAttribute('content')).toBe(description);
      expect(titles.has(doc.title)).toBe(false);
      expect(descriptions.has(description)).toBe(false);
      titles.add(doc.title); descriptions.add(description);
      const raw: unknown = JSON.parse(doc.querySelector('script[type="application/ld+json"]')?.textContent ?? 'null');
      const data = z.object({ '@context': z.literal('https://schema.org'), '@graph': z.array(z.object({ '@type': z.string() })) }).parse(raw);
      expect(data['@graph'].some(node => node['@type'] === 'BreadcrumbList')).toBe(true);
      const translated = doc.querySelector(`link[rel="alternate"][hreflang="${page.language === 'en' ? 'tr' : 'en'}"]`)?.getAttribute('href');
      expect(wikiPages.some(p => `${PUBLISHER_ORIGIN}${p.path}` === translated && p.articleId === page.articleId && p.categoryId === page.categoryId)).toBe(true);
      const icon = doc.querySelector('link[rel="icon"]')?.getAttribute('href');
      expect(icon).toBeTruthy();
      expect(existsSync(resolve(process.cwd(), `public${new URL(icon ?? '', 'https://asteraonline.space').pathname}`))).toBe(true);
      for (const image of doc.querySelectorAll('img[src]')) expect(existsSync(resolve(process.cwd(), `public${image.getAttribute('src')?.split('?')[0] ?? ''}`))).toBe(true);
      expect(doc.querySelectorAll('script:not([type="application/ld+json"])')).toHaveLength(0);
      for (const link of doc.querySelectorAll('a[href]')) {
        const href = link.getAttribute('href') ?? '';
        if (href.startsWith('#')) { expect(doc.getElementById(href.slice(1))).not.toBeNull(); continue; }
        expect(knownPaths.has(href.split('#')[0] ?? ''), `${page.path} → ${href}`).toBe(true);
      }
    }
  });

  it('uses the current base hull values, rather than the September draft', () => {
    const page = wikiPages.find(p => p.articleId === 'hull.DART' && p.language === 'en');
    if (!page) throw new Error('Dart page missing');
    const doc = documentFor(renderWikiPage(page));
    expect(doc.querySelector('[data-stat="attack"]')?.textContent).toContain(String(HULLS.DART.atk));
    expect(doc.querySelector('[data-stat="hull"]')?.textContent).toContain(String(HULLS.DART.hp));
  });

  it('quotes Store capacity through the effective storage rule, including price headroom', () => {
    const reference = subjectReference({ kind: 'building', id: 'VAULT' }, 'en');
    const table = reference.blocks.find(block => block.kind === 'table');
    if (table?.kind !== 'table') throw new Error('Missing storage table');
    const column = table.columns.indexOf('Base storage hours');
    for (const [index, row] of table.rows.entries()) expect(row[column]).toBe(new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(storageHours(index + 1)));
  });

  // The five-minute rule (owner, 2026-11-20): the minutes column is the base clock; the note says when it is none.
  it.each([{ kind: 'building', id: 'VAULT' }, { kind: 'instrument', id: 'RADAR' }] as const)('says beside the $kind table that five minutes or less is instant', subject => {
    const notes = (language: 'en' | 'tr') => subjectReference(subject, language).blocks
      .flatMap(block => block.kind === 'note' ? [block.text] : []).join(' ');
    expect(notes('en')).toContain('5 minutes or less finishes instantly');
    expect(notes('tr')).toContain('5 dakika veya daha kısa');
  });

  it('uses the game’s Turkish class names in the counter comparison', () => {
    const article = getWikiArticle('combat.counters');
    if (!article) throw new Error('Missing counter guide');
    const table = article.sections.tr.flatMap(s => s.blocks).find(b => b.kind === 'table');
    if (table?.kind !== 'table') throw new Error('Missing counter table');
    expect(table.rows.map(row => row[0])).toEqual(['Akıncı', 'Sur', 'Mızrak']);
    const text = JSON.stringify([article.description.tr, article.sections.tr]);
    expect(text).toContain('Akıncı');
    expect(text).toContain('Sur');
    expect(text).not.toMatch(/Avcı|Siper/);
  });

  it('publishes the quoted mining, pirate and clan-aid limits rather than referring to absent numbers', () => {
    const values = (id: string): string => {
      const article = getWikiArticle(id);
      if (!article) throw new Error(`Missing ${id}`);
      return article.sections.en.flatMap(s => s.blocks.flatMap(b => b.kind === 'table' ? b.rows.flat() : [])).join(' ');
    };
    expect(values('galaxy.mining')).toContain(String(PROSPECTOR.max));
    expect(values('galaxy.mining')).toContain(String(PROSPECTOR.thirdCraftRung));
    expect(values('galaxy.pirates')).toContain(`${PIRATE.captureChance[4] * 100}%`);
    expect(values('clan.aid')).toContain(`${CLAN.raidLootShare * 100}%`);
    expect(values('clan.aid')).toContain(`${CLAN.aidSpeedMultiplier}×`);
  });

  it('generates the entire sitemap and physical static HTML from the same page manifest', () => {
    const doc = new DOMParser().parseFromString(wikiSitemap(), 'application/xml');
    expect(doc.querySelector('parsererror')).toBeNull();
    const urls = [...doc.querySelectorAll('loc')].map(n => n.textContent);
    // Catalogue cards (one ship, building, research project…) stay published for
    // players but are not offered for indexing: hundreds of near-identical reference
    // cards are the thin, templated profile an AdSense site review rejects.
    const indexed = wikiPages.filter(p => p.articleId === undefined || getWikiArticle(p.articleId)?.subject === undefined);
    const expected = ['/', ...LANGUAGES.map(language => `/${language}/`), ...publisherPaths(), ...indexed.map(p => p.path)].map(p => `${PUBLISHER_ORIGIN}${p}`);
    expect(urls).toEqual(expected);
    const assets = wikiAssets();
    expect(assets.get('sitemap.xml')).toBe(wikiSitemap());
    for (const page of wikiPages) expect(assets.get(page.fileName)).toContain('<main');
    expect(readFileSync(resolve(process.cwd(), 'public/robots.txt'), 'utf8')).not.toMatch(/Disallow: \/wiki/);
  });

  it('explains personal-flight fuel savings and the prepaid clan exception', () => {
    const article = getWikiArticle('fleet.flights');
    if (!article) throw new Error('Missing flight guide');
    const prose = (language: 'en' | 'tr') => article.sections[language]
      .flatMap(section => section.blocks.flatMap(block => block.kind === 'text' ? [block.text] : [])).join(' ');
    expect(prose('en')).toMatch(/personal raids and transfers.*less fuel/i);
    expect(prose('en')).toMatch(/50%.*25%/i);
    expect(prose('en')).toMatch(/joint clan strikes.*unchanged/i);
    expect(prose('en')).not.toContain('it does not reduce fuel cost');
    expect(prose('tr')).toMatch(/kişisel akın.*transfer.*az yakıt/i);
    expect(prose('tr')).toMatch(/%50.*%25/i);
    expect(prose('tr')).toMatch(/ortak klan saldırılarının.*değişmez/i);
    expect(prose('tr')).not.toContain('yakıt bedelini azaltmaz');
  });

  it('explains the slower-pace ceiling without capping a full-speed crossing', () => {
    const article = getWikiArticle('fleet.flights');
    if (!article) throw new Error('Missing flight guide');
    const tables = article.sections.en.flatMap(section => section.blocks.flatMap(block => block.kind === 'table' ? block.rows.flat() : []));
    expect(tables).toContain(`${TRAVEL.pacedFlightCapMinutes / 60} h`);
    const prose = article.sections.en.flatMap(section => section.blocks.flatMap(block => block.kind === 'text' ? [block.text] : [])).join(' ');
    expect(prose).toMatch(/full speed.*longer/i);
    expect(prose).not.toContain('Each leg has a maximum flight duration');
  });

  it('ships clean production routing without an SPA fallback for missing Wiki pages', () => {
    const nginx = readFileSync(resolve(process.cwd(), '../../deploy/nginx/astera.conf'), 'utf8');
    expect(nginx).toContain('location = /wiki {');
    expect(nginx).toContain('location /wiki/ {');
    expect(nginx).toContain('try_files $uri.html $uri/index.html $uri =404;');
    expect(nginx).toContain('error_page 404 /wiki/404.html;');
    expect(nginx).toContain('return 308 $wiki_slash$is_args$args;');
  });

  it('makes the Wiki discoverable in the original home HTML and existing publisher pages', () => {
    expect(readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')).toContain('href="/wiki"');
    expect(readFileSync(resolve(process.cwd(), 'public/about.html'), 'utf8')).toContain('href="/wiki"');
    expect(readFileSync(resolve(process.cwd(), 'public/hakkinda.html'), 'utf8')).toContain('href="/wiki/tr"');
    expect(readFileSync(resolve(process.cwd(), 'public/quick-start-guide.html'), 'utf8')).toContain('href="/wiki/basics/quick-start"');
    expect(readFileSync(resolve(process.cwd(), 'public/hizli-baslangic-rehberi.html'), 'utf8')).toContain('href="/wiki/tr/basics/quick-start"');
  });
});


it('publishes tier-specific storage, Works and recovery values in both languages', () => {
  for (const language of ['en', 'tr'] as const) {
    for (const id of ['combat.loot', 'combat.eligibility']) {
      const page = wikiPages.find(p => p.articleId === id && p.language === language);
      if (!page) throw new Error(`Missing ${id}`);
      const text = documentFor(renderWikiPage(page)).querySelector('article')?.textContent ?? '';
      expect(text).toMatch(/1[–-]3/);
      expect(text).toMatch(/4[–-]5/);
      expect(text).toMatch(/6\+/);
      if (id === 'combat.loot') {
        expect(text).toContain(language === 'en' ? '25%' : '%25');
        expect(text).toContain(language === 'en' ? '12.5%' : '%12,5');
      } else {
        expect(text).toContain(language === 'en' ? '12 h' : '12 sa');
        expect(text).toContain(language === 'en' ? '2 h' : '2 sa');
        const rows = [...documentFor(renderWikiPage(page)).querySelectorAll('article tr')];
        const mid = rows.find(row => row.textContent.includes(language === 'en' ? 'Tier 4–5' : 'Kademe 4–5'));
        expect(mid?.lastElementChild?.textContent).toBe(language === 'en' ? '12 h' : '12 sa');
        const standard = rows.find(row => row.textContent.includes(language === 'en' ? 'Tier 6+' : 'Kademe 6+'));
        expect(standard?.lastElementChild?.textContent).toBe(language === 'en' ? '12 h' : '12 sa');
      }
    }
  }
});

describe('strategy guides', () => {
  const guides = wikiArticles.filter(article => article.category === 'guides');
  const words = (text: string): number => text.split(/\s+/).filter(Boolean).length;

  it('lead the Wiki as its own first category', () => {
    expect(wikiCategories[0]?.id).toBe('guides');
    expect(guides.length).toBeGreaterThanOrEqual(1);
  });

  it.each(guides.map(guide => [guide.id, guide] as const))('%s is a long, dated, indexable article in both languages', (_id, guide) => {
    expect(guide.subject).toBeUndefined();
    expect(guide.updated).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const [language, minimum] of [['en', 1200], ['tr', 1000]] as const) {
      const page = wikiPages.find(p => p.articleId === guide.id && p.language === language);
      if (!page) throw new Error(`${guide.id} ${language}`);
      const doc = documentFor(renderWikiPage(page));
      expect(words(doc.querySelector('article')?.textContent ?? ''), `${guide.id} ${language}`).toBeGreaterThanOrEqual(minimum);
      expect(doc.querySelectorAll('article h2').length).toBeGreaterThanOrEqual(4);
      expect(doc.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('index,follow');
      expect(doc.querySelector('article time')?.getAttribute('datetime')).toBe(guide.updated);
      const raw: unknown = JSON.parse(doc.querySelector('script[type="application/ld+json"]')?.textContent ?? 'null');
      const data = z.object({ '@graph': z.array(z.object({ '@type': z.string(), dateModified: z.string().optional() })) }).parse(raw);
      expect(data['@graph'].find(node => node['@type'] === 'Article')?.dateModified).toBe(guide.updated);
    }
  });
});

describe('development updates', () => {
  const posts = wikiArticles.filter(article => article.category === 'updates');
  const words = (text: string): number => text.split(/\s+/).filter(Boolean).length;

  it('follow the guides as the second category, newest first', () => {
    expect(wikiCategories[1]?.id).toBe('updates');
    expect(posts.length).toBeGreaterThanOrEqual(3);
    const dates = posts.map(post => post.updated ?? '');
    expect(dates).toEqual([...dates].sort().reverse());
    for (const post of posts) expect(post.slug.startsWith(post.updated ?? '-')).toBe(true);
  });

  it('dates every row of the updates list', () => {
    for (const language of ['en', 'tr'] as const) {
      const page = wikiPages.find(p => p.categoryId === 'updates' && p.articleId === undefined && p.language === language);
      if (!page) throw new Error(`updates ${language}`);
      const doc = documentFor(renderWikiPage(page));
      expect([...doc.querySelectorAll('.wiki-article-row time')].map(time => time.getAttribute('datetime'))).toEqual(posts.map(post => post.updated));
    }
  });

  it.each(posts.map(post => [post.id, post] as const))('%s is a dated, readable post in both languages', (_id, post) => {
    for (const [language, minimum] of [['en', 350], ['tr', 300]] as const) {
      const page = wikiPages.find(p => p.articleId === post.id && p.language === language);
      if (!page) throw new Error(`${post.id} ${language}`);
      const doc = documentFor(renderWikiPage(page));
      expect(words(doc.querySelector('article')?.textContent ?? ''), `${post.id} ${language}`).toBeGreaterThanOrEqual(minimum);
      expect(doc.querySelectorAll('article h2').length).toBeGreaterThanOrEqual(3);
      expect(doc.querySelector('article time')?.getAttribute('datetime')).toBe(post.updated);
      expect(doc.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('index,follow');
    }
  });
});

// Konvoy gidiş 2× (owner, 2026-11-04; re-applied 2026-11-20 from d6b7f46d).
it.each(['en', 'tr'] as const)('publishes the convoy-only speed and correct radiation scope in %s', language => {
  const page = wikiPages.find(p => p.articleId === 'galaxy.convoys' && p.language === language);
  if (!page) throw new Error('Missing convoy article');
  const doc = documentFor(renderWikiPage(page));
  expect(doc.body.textContent).toContain('2×');
  expect(doc.body.textContent).not.toMatch(/route radiation can|rota radyasyonu|review radiation losses|radyasyon kayıplarını/i);
});
