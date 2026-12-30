import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import {
  AUTO_MEND, KM_REACH, NEW_BASE_SHIELD_MS, PAIR_RAIDS, PRODUCTION_STOP_MS, RAID_BOOST_PERCENT, REBUILD_SHARE, REVENGE_MS, SILENT_SPACE_AFTER_MS, protectionAfterDefence, shieldAfterOwnAttack, starsOf,
} from '@astera/rules/base2d';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import i18n from '../src/i18n/index.js';
import { base2 as de } from '../src/i18n/locales/de/base2.js';
import { base2 as en } from '../src/i18n/locales/en/base2.js';
import { base2 as es } from '../src/i18n/locales/es/base2.js';
import { base2 as fr } from '../src/i18n/locales/fr/base2.js';
import { base2 as ja } from '../src/i18n/locales/ja/base2.js';
import { base2 as tr } from '../src/i18n/locales/tr/base2.js';
import { MenuPanel } from '../src/shell/MenuPanel.js';
import { RULE_TOPICS, rulesFacts } from '../src/v2base/rulesFacts.js';

/**
 * "NASIL ÇALIŞIR?" (owner 2026-12-22, D12-1). Once the tutorial is over the game said nowhere how a shield comes, what a
 * raid can take or how trophies move. One page in the menu says it, six headings, and every number is read from the rules.
 */
const H = 3_600_000;
function menu(seasonless: boolean) {
  const api = new Api({ fetch: () => Promise.resolve(new Response('{}')) });
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={queries}><ApiProvider api={api}>
    <MenuPanel galaxy={null} shard={null} endsAt={null} seasonless={seasonless} onOpen={() => undefined} onSignOut={() => undefined} />
  </ApiProvider></QueryClientProvider>);
}
const name = () => i18n.t('menu.navigation.rules');

describe('the rules page', () => {
  it('the base game\'s menu opens it: six headings, each with its lines', () => {
    menu(true);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(name().replace('?', '\\?')) }));
    expect(screen.getByRole('heading', { name: name() })).toBeInTheDocument();
    for (const { id, lines } of RULE_TOPICS) {
      expect(screen.getByText(i18n.t(`base2.rules.${id}.title`))).toBeInTheDocument();
      expect(lines.length).toBeGreaterThanOrEqual(2);
      for (const line of lines) expect(screen.getByText(i18n.t(`base2.rules.${id}.${line}` as 'base2.rules.shield.small', rulesFacts()))).toBeInTheDocument();
    }
    expect(RULE_TOPICS.map((topic) => topic.id)).toEqual(['shield', 'loot', 'trophies', 'repair', 'offline', 'silent']);
  });

  it('the old game\'s menu keeps its own help', () => {
    menu(false);
    expect(screen.queryByText(name())).toBeNull();
  });

  it('every number is the rules\' own', () => {
    const f = rulesFacts();
    expect(protectionAfterDefence(0, f.smallPct - 1, false).shieldUntil).toBeUndefined();
    expect(protectionAfterDefence(0, f.smallPct, false).shieldUntil).toBe(f.smallHours * H);
    expect(protectionAfterDefence(0, f.bigPct - 1, false).shieldUntil).toBe(f.smallHours * H);
    expect(protectionAfterDefence(0, f.bigPct, false)).toEqual({ shieldUntil: f.bigHours * H, guardUntil: (f.bigHours + f.guardHours) * H, boostUntil: f.boostHours * H });
    expect(f.boostPct).toBe(RAID_BOOST_PERCENT);
    expect(en.rules.shield.big).toContain('{{boostPct}}');
    expect(shieldAfterOwnAttack(20 * H, 0)).toBe((20 - f.ownAttackHours) * H);
    expect(f.newHours * H).toBe(NEW_BASE_SHIELD_MS);
    expect(f.revengeHours * H).toBe(REVENGE_MS);
    expect(RULE_TOPICS[0].lines, 'the shield\'s one exception').toContain('revenge');
    expect(RULE_TOPICS[0].lines).toContain('fresh');
    expect(starsOf(f.starPct, false)).toBe(1);
    expect(starsOf(f.starPct - 1, false)).toBe(0);
    expect(f).toMatchObject({
      pairLimit: PAIR_RAIDS.limit, pairHours: PAIR_RAIDS.windowMs / H, reach: KM_REACH, mendPct: AUTO_MEND * 100, rebuildPct: REBUILD_SHARE * 100,
      stopHours: PRODUCTION_STOP_MS / H, silentDays: SILENT_SPACE_AFTER_MS / 24 / H,
    });
  });

  // `siege.commitRaid` cuts the shield for a PLAYER target only; a new commander must not fear abandoned bases.
  it('the shield is said to shorten by attacking a player, not by any battle', () => {
    const player: [typeof en, string][] = [[en, 'player'], [tr, 'oyuncu'], [de, 'Spieler'], [es, 'jugador'], [fr, 'joueur'], [ja, 'プレイヤー']];
    for (const [l, word] of player) expect(l.rules.shield.own).toContain(word);
  });

  it('all six languages say every line, with the same figures', () => {
    const figures = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
    const facts = Object.keys(rulesFacts());
    for (const { id, lines } of RULE_TOPICS) for (const line of lines) {
      const said = (l: typeof en) => (l.rules[id] as Record<string, string>)[line]!;
      for (const l of [en, tr, de, es, fr, ja] as (typeof en)[]) expect(figures(said(l)), `${id}.${line}`).toEqual(figures(said(en)));
      for (const f of figures(said(en))) expect(facts).toContain(f);
    }
  });
});
