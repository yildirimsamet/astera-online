import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODULES, MODULE_IDS, SHIPS, SHIP_TYPES } from '@astera/rules/base2d';
import { CHALLENGE, FRIENDLY } from '@astera/rules/siege2d';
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
const GONE = /koloni|\bcolon(?:y|ies)|teleskop|telescope|aegis|dominion|hâkimiyet|komuta çekirdeği|command core|praetorian|argosy|\bdart\b|\bbots?\b|\bbotlar|yapay|harita|\{\{|\[\[|undefined|\bsur\b/i;

describe('the public Wiki', () => {
  it('has ten to fifteen short pages, the same ones in both languages', () => {
    expect(siteArticles.en.length).toBeGreaterThanOrEqual(10);
    expect(siteArticles.en.length).toBeLessThanOrEqual(15);
    expect(siteArticles.tr.map((a) => a.slug)).toEqual(siteArticles.en.map((a) => a.slug));
    for (const [i, a] of siteArticles.tr.entries()) expect(a.sections.map((s) => s.id), a.slug).toEqual(siteArticles.en[i]!.sections.map((s) => s.id));
  });

  it('says what ships are paid in: alloy and crystal, deuterium too past the first three (owner 2026-12-27)', () => {
    const lines = (l: 'tr' | 'en') => JSON.stringify(siteArticles[l].find((a) => a.slug === 'resources')!.sections.find((x) => x.id === 'three'));
    expect(lines('tr')).toMatch(/Alaşım: gemiler/);
    expect(lines('en')).toMatch(/Alloy pays for ships/);
    for (const [l, words] of [['tr', tr], ['en', en]] as const) for (const ship of ['SWARM', 'BULWARK', 'SNIPER'] as const) expect(lines(l), ship).toContain(words.ships[ship]);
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

  /** Owner 2026-12-26: a KM 1 base joined the others, with a shorter rest and a door, and the first raids fly fast. */
  it('lists the four abandoned bases with their stores, their rest and who may attack, and tells of the quick first raids', () => {
    for (const language of ['en', 'tr'] as const) {
      const page = siteArticles[language].find((a) => a.slug === 'abandoned-bases')!;
      const table = page.sections.flatMap((s) => s.blocks).find((b) => b.kind === 'table');
      expect(table?.rows.map((row) => row.slice(0, 2))).toEqual([['1', '2,500'], ['2', '40,000'], ['5', '100,000'], ['7', '180,000']].map(([km, n]) => [km, language === 'tr' ? n!.replace(',', '.') : n]));
      expect(table?.rows.map((row) => row[2])).toEqual(['40', '200', '300', '500']);
      expect(table?.rows.map((row) => row[3])).toEqual(language === 'tr' ? ['2 saat', '12 saat', '12 saat', '12 saat'] : ['2 hours', '12 hours', '12 hours', '12 hours']);
      // Four columns are what a phone shows without a scroll; who may attack is a rule to read, so it is a sentence.
      expect(table?.columns).toHaveLength(4);
      expect(JSON.stringify(page.sections.find((s) => s.id === 'strength'))).toContain(language === 'tr' ? 'KM 1 üslerine yalnız KM 1 ve KM 2 olanlar saldırabilir.' : 'Only CC 1 and CC 2 commanders can attack a CC 1 base.');
      const quick = JSON.stringify(page.sections.find((s) => s.id === 'quick'));
      expect(quick).toMatch(language === 'tr' ? /İlk 3 .*1 dakika/ : /fought 3 .*1 minute/);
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

  it('says who may look at a base without a probe: a clan mate, and whoever raided it (owner 2026-12-26)', () => {
    for (const [language, words] of [['en', en], ['tr', tr]] as const) {
      const text = (slug: string) => documentFor(renderWikiPage(sitePages.find((p) => p.slug === slug && p.language === language)!)).querySelector('main')!.textContent;
      expect(text('attack')).toContain(words.scout.open);
      // What happens to a fleet nobody commands, and what that costs (owner 2026-12-26).
      for (const said of [words.auto.title, words.auto.join, language === 'tr' ? 'filon kendisi saldırır' : 'your fleet attacks on its own', language === 'tr' ? 'kapsüller kullanılmadan eve döner' : 'capsules come home unused']) expect(text('attack')).toContain(said);
      expect(text('trophies-and-clans')).toContain(words.scout.open);
      expect(text('trophies-and-clans')).toMatch(language === 'tr' ? /ayrılınca 12 saat/ : /12 hours after/);
    }
  });

  it('the first day and the start guides tell of the shield a new base opens under, with the rule\'s hours', () => {
    const { newHours } = rulesFacts();
    for (const [language, guide, says] of [['tr', 'hizli-baslangic-rehberi.html', `ilk ${newHours} saat kalkan`], ['en', 'quick-start-guide.html', `first ${newHours} hours`]] as const) {
      expect(documentFor(renderWikiPage(sitePages.find((p) => p.slug === 'first-day' && p.language === language)!)).querySelector('main')!.textContent).toContain(says);
      expect(documentFor(readFileSync(resolve(import.meta.dirname, '../public', guide), 'utf8')).body.textContent).toContain(says);
    }
  });

  it('tells of the weekly challenge and the friendly battle in both languages, with the figures the game runs on', () => {
    const turn = new Date(CHALLENGE.epochMs), clock = (hour: number) => `${String(hour).padStart(2, '0')}:00`;
    const utc = clock(turn.getUTCHours()), turkish = clock(turn.getUTCHours() + 3);
    const [first, second, third] = CHALLENGE.topGems;
    const perHour = String(FRIENDLY.perHour), blocked = String(FRIENDLY.blockHours);
    const said = {
      en: [`every ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][turn.getUTCDay()]!} at ${utc} UTC`, `${String(CHALLENGE.attacks)} attacks a week`, `${String(CHALLENGE.room)} hangar room`,
        `${String(CHALLENGE.gems)} gems`, `${String(first)}, ${String(second)} and ${String(third)}`, `${perHour} friendly battles an hour`, `${blocked} hours`, `for ${String(CHALLENGE.rewardWeeks)} weeks`],
      tr: [`her ${['pazar', 'pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi'][turn.getUTCDay()]!}`, `Türkiye saatiyle ${turkish}, UTC ile ${utc}`, `Haftada ${String(CHALLENGE.attacks)} saldırı`, `${String(CHALLENGE.room)} hangar yeri`,
        `${String(CHALLENGE.gems)} elmas`, `${String(first)}, ${String(second)} ve ${String(third)}`, `Saatte en çok ${perHour} dost savaşı`, `${blocked} saat`, `${String(CHALLENGE.rewardWeeks)} hafta bekler`],
    };
    for (const language of ['en', 'tr'] as const) {
      const text = (slug: string) => documentFor(renderWikiPage(sitePages.find((p) => p.slug === slug && p.language === language)!)).querySelector('main')!.textContent;
      const page = siteArticles[language].find((a) => a.slug === 'challenge-and-friendly-battle');
      expect(page?.title).toBe({ en: 'Weekly Challenge and Friendly Battle', tr: 'Haftalık Meydan Okuma ve Dost Savaşı' }[language]);
      for (const line of said[language]) expect(text('challenge-and-friendly-battle')).toContain(line);
      // Named where a reader would look for it.
      for (const slug of ['attack', 'trophies-and-clans']) expect(text(slug), slug).toContain(page!.title);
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
