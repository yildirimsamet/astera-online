import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODULES, MODULE_IDS, SHIPS, SHIP_TYPES } from '@astera/rules/base2d';
import { LANGUAGES } from '../src/i18n/languages.js';
import { base2 as en } from '../src/i18n/locales/en/base2.js';
import { base2 as tr } from '../src/i18n/locales/tr/base2.js';
import { PUBLISHER_ORIGIN, publisherPaths } from '../src/lib/publisherPages.js';
import { rulesFacts } from '../src/v2base/rulesFacts.js';
import { renderWikiPage, wikiAssets, wikiSitemap } from '../src/wiki/publication.js';
import { oldWikiHome, siteArticles, sitePages } from '../src/wiki/site.js';
import { wikiPages } from '../src/wiki/catalog.js';

/**
 * THE PUBLIC WIKI TELLS TODAY'S GAME (owner 2026-12-22, D1-2: "Eskiyi kaldır, kısa v2 yaz"). 124 articles taught seasons,
 * colonies and ships that no longer exist. Ten to fifteen short pages took their place, in both languages.
 */
const documentFor = (html: string): Document => new DOMParser().parseFromString(html, 'text/html');
/** Words of the season game, and what no player text may ever say. */
const GONE = /koloni|\bcolon(?:y|ies)|teleskop|telescope|aegis|dominion|hâkimiyet|komuta çekirdeği|command core|praetorian|argosy|\bdart\b|korsan|pirate|\bbots?\b|\bbotlar|yapay|harita|\{\{|\[\[|undefined|\bsur\b/i;

describe('the public Wiki', () => {
  it('has ten to fifteen short pages, the same ones in both languages', () => {
    expect(siteArticles.en.length).toBeGreaterThanOrEqual(10);
    expect(siteArticles.en.length).toBeLessThanOrEqual(15);
    expect(siteArticles.tr.map((a) => a.slug)).toEqual(siteArticles.en.map((a) => a.slug));
    for (const [i, a] of siteArticles.tr.entries()) expect(a.sections.map((s) => s.id), a.slug).toEqual(siteArticles.en[i]!.sections.map((s) => s.id));
  });

  it('every page is whole: one heading, its own title and description, links and pictures that exist, nothing of the season game', () => {
    const paths = new Set([...sitePages.map((p) => p.path), '/', ...publisherPaths()]);
    const seen = new Set<string>();
    for (const page of sitePages) {
      const doc = documentFor(renderWikiPage(page));
      expect(doc.documentElement.lang).toBe(page.language);
      expect(doc.querySelectorAll('h1'), page.path).toHaveLength(1);
      expect((doc.querySelector('main')?.textContent ?? '').length, page.path).toBeGreaterThan(450);
      expect(doc.body.textContent, page.path).not.toMatch(GONE);
      const description = doc.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';
      expect(description.length, page.path).toBeGreaterThan(50);
      expect(description.length, page.path).toBeLessThanOrEqual(200);
      for (const said of [doc.title, description]) { expect(seen.has(said), said).toBe(false); seen.add(said); }
      expect(doc.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('index,follow');
      expect(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${PUBLISHER_ORIGIN}${page.path}`);
      const other = doc.querySelector(`link[rel="alternate"][hreflang="${page.language === 'en' ? 'tr' : 'en'}"]`)?.getAttribute('href');
      expect(sitePages.some((p) => `${PUBLISHER_ORIGIN}${p.path}` === other && p.slug === page.slug), page.path).toBe(true);
      expect(doc.querySelectorAll('script:not([type="application/ld+json"])')).toHaveLength(0);
      for (const image of doc.querySelectorAll('img[src]')) expect(existsSync(resolve(process.cwd(), `public${image.getAttribute('src')!.split('?')[0]!}`)), `${page.path} ${image.getAttribute('src')!}`).toBe(true);
      for (const link of doc.querySelectorAll('a[href]')) {
        const href = link.getAttribute('href')!;
        if (href.startsWith('#')) expect(doc.getElementById(href.slice(1)), `${page.path} ${href}`).not.toBeNull();
        else expect(paths.has(href.split('#')[0]!), `${page.path} → ${href}`).toBe(true);
      }
    }
  });

  it('says the rules with the rules\' own figures and the game\'s own words', () => {
    const facts = rulesFacts();
    for (const [language, words] of [['en', en], ['tr', tr]] as const) {
      const text = (slug: string) => documentFor(renderWikiPage(sitePages.find((p) => p.slug === slug && p.language === language)!)).querySelector('main')!.textContent;
      expect(text('shield')).toContain(String(facts.bigHours));
      expect(text('loot')).toContain(String(facts.storageMax));
      for (const ship of SHIP_TYPES) {
        expect(text('ships')).toContain(words.ships[ship]);
        expect(SHIPS[ship].shipyardLevel).toBeGreaterThan(0);
      }
      // Every part, the workshop level that sells it and what it does at its three levels, off the rules.
      const main = documentFor(renderWikiPage(sitePages.find((x) => x.slug === 'research-and-parts' && x.language === language)!)).querySelector('main')!;
      const rows = [...main.querySelectorAll('table tbody tr')].map((r) => [...r.children].map((c) => c.textContent));
      expect(rows.map((r) => r[0])).toEqual(MODULE_IDS.map((id) => words.modules.items[id].name));
      expect(rows.map((r) => r[1])).toEqual(MODULE_IDS.map((id) => String(MODULES[id].workshopLevel)));
      expect(rows[MODULE_IDS.indexOf('RICOCHET')]![2]).toContain('25 / 32 / 40');
      expect(text('battle')).toContain(words.ships.COLOSSUS);
      expect(siteArticles[language].find((a) => a.slug === 'ships')!.description).toContain(String(SHIP_TYPES.length));
      expect(text('base-buildings')).toContain(words.items.LAUNCH_PAD);
      expect(text('defences')).not.toContain(words.items.ENERGY_WALL);
    }
  });

  it('the first day and the start guides tell of the shield a new base opens under, with the rule\'s hours', () => {
    const { newHours } = rulesFacts();
    for (const [language, guide, says] of [['tr', 'hizli-baslangic-rehberi.html', `ilk ${newHours} saat kalkan`], ['en', 'quick-start-guide.html', `first ${newHours} hours`]] as const) {
      expect(documentFor(renderWikiPage(sitePages.find((p) => p.slug === 'first-day' && p.language === language)!)).querySelector('main')!.textContent).toContain(says);
      expect(documentFor(readFileSync(resolve(import.meta.dirname, '../public', guide), 'utf8')).body.textContent).toContain(says);
    }
  });

  it('the sitemap and the published files are exactly these pages', () => {
    const urls = [...new DOMParser().parseFromString(wikiSitemap(), 'application/xml').querySelectorAll('loc')].map((n) => n.textContent);
    expect(urls).toEqual(['/', ...LANGUAGES.map((l) => `/${l}/`), ...publisherPaths(), ...sitePages.map((p) => p.path)].map((p) => `${PUBLISHER_ORIGIN}${p}`));
    expect([...wikiAssets().keys()].sort()).toEqual(['sitemap.xml', 'wiki/404.html', ...sitePages.map((p) => p.fileName)].sort());
  });

  it('every address of the season game\'s Wiki leads to the new front page in its language, and no new page does', () => {
    const now = new Set(sitePages.map((p) => p.path));
    for (const page of wikiPages) {
      if (now.has(page.path)) continue;
      expect(oldWikiHome(page.path), page.path).toBe(page.language === 'tr' ? '/wiki/tr' : '/wiki');
    }
    for (const page of sitePages) expect(oldWikiHome(page.path), page.path).toBeNull();
    expect(oldWikiHome('/wiki/no-such-page')).toBeNull();
    const nginx = readFileSync(resolve(process.cwd(), '../../deploy/nginx/astera.conf'), 'utf8');
    const rule = /location ~ (\^\(\?<old_wiki>\S+\$) \{ return 301 \$old_wiki; \}/.exec(nginx)?.[1];
    expect(rule).toBeDefined();
    const served = new RegExp(rule!);
    for (const page of wikiPages) if (!now.has(page.path)) expect(served.exec(page.path)?.groups?.old_wiki, page.path).toBe(oldWikiHome(page.path));
    for (const page of sitePages) expect(served.test(page.path), page.path).toBe(false);
  });
});
