import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REVENGE_MS, starterBase } from '@astera/rules/base2d';
import { keys } from '../src/api/keys.js';
import type { GalaxyPlanet, IntelView } from '../src/api/schemas.js';
import { raidLogSchema, type RaidLogEntry } from '../src/api/v2Schemas.js';
import { PlanetFocus } from '../src/galaxy/FocusPanel.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { countdown } from '../src/lib/time.js';
import { AutoRaidEnd } from '../src/v2base/AutoRaidEnd.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import { newsOfRaid } from '../src/v2base/battleLog.js';
import { avengerOf, revenges } from '../src/v2base/raidModel.js';
import { RaidLogRow } from '../src/v2base/RaidLogRow.js';
import { planetView } from './fixtures.js';

/**
 * THE REAL REVENGE ON SCREEN (owner 2026-12-26). The row of a raid says that its raider is open and for how long; their world's
 * card, the launch sheet and the raider's own result say the same fact. Facts only: never whether to attack.
 */
const mockApi = vi.hoisted(() => ({ v2Base: vi.fn(), v2Raids: vi.fn(() => Promise.resolve([])), v2RaidLog: vi.fn(() => Promise.resolve([])), comebackQuote: vi.fn(() => Promise.resolve(null)), traffic: vi.fn() }));
vi.mock('../src/api/context.js', () => ({ useApi: () => new Proxy(mockApi, { get: (known, name): unknown => Reflect.get(known, name) ?? (() => new Promise(() => undefined)) }) }));
vi.mock('../src/ui/Toast.js', async (actual) => ({ ...await actual<Record<string, unknown>>(), useToast: () => () => undefined }));
const { BaseLaunchSheet } = await import('../src/v2base/BaseLaunchSheet.js');

const H = 3_600_000;
const NOW = Date.now();
const iso = (ms: number) => new Date(ms).toISOString();
const LEFT = 9 * H + 40 * 60_000;
const none = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
const defence = (lootLost: typeof none) => ({ wrecks: {}, rebuild: { cost: none, seconds: 0 }, lootLost, lootCap: { ALLOY: 50_000, CRYSTAL: 50_000, DEUTERIUM: 0 } });
const entry = (over: Partial<RaidLogEntry> = {}): RaidLogEntry => ({
  id: 'r', missionId: 'm', role: 'DEFENDER', status: 'RESOLVED', planetId: 'mine', opponent: 'Kerem', opponentPlanetId: 'p2', arrivesAt: iso(NOW - 3 * H), orbitExpiresAt: iso(NOW - 2.5 * H), busy: false, aborted: null,
  result: { stars: 1, percent: 60, defenderTrophies: -10, loot: { ALLOY: 9_000, CRYSTAL: 3_500, DEUTERIUM: 0 }, defence: defence({ ALLOY: 9_000, CRYSTAL: 3_400, DEUTERIUM: 0 }) },
  resolvedAt: iso(NOW - 2 * H), revengeUntil: iso(NOW + LEFT), ...over,
});
const t = i18n.getFixedT('tr');
const client = (log: RaidLogEntry[]) => {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  queries.setQueryData(keys.v2RaidLog, log);
  queries.setQueryData(keys.v2Base, { km: 9, trophies: 0, shieldUntil: null, guardUntil: null, empUntil: null, planetId: 'p1', version: 1, serverNow: NOW, doc: starterBase(NOW) });
  return queries;
};
const show = (node: ReactNode, log: RaidLogEntry[] = []) => render(<QueryClientProvider client={client(log)}>{node}</QueryClientProvider>);

beforeEach(async () => { await i18n.changeLanguage('tr'); });
afterEach(async () => { cleanup(); await i18n.changeLanguage('en'); });

describe('what the log tells', () => {
  it('reads until when, and whether a battle was a revenge; an older server says neither', () => {
    expect(raidLogSchema.parse([entry({ revenge: true })])[0]).toMatchObject({ revenge: true, revengeUntil: iso(NOW + LEFT) });
    const { revengeUntil: _until, ...old } = entry();
    expect(raidLogSchema.parse([old])[0]).not.toHaveProperty('revengeUntil');
  });
  it('gives each base its right, the one that ends first of two, and none that is over', () => {
    const open = revenges([entry(), entry({ id: 'b', revengeUntil: iso(NOW + H) }), entry({ id: 'c', opponentPlanetId: 'p3', revengeUntil: iso(NOW + 2 * H) }), entry({ id: 'd', opponentPlanetId: 'p4', revengeUntil: iso(NOW) }),
      entry({ id: 'e', opponentPlanetId: null }), entry({ id: 'f', opponentPlanetId: 'p5', revengeUntil: undefined })], NOW);
    expect([...open]).toEqual([['p2', NOW + H], ['p3', NOW + 2 * H]]);
  });
  it('is news while it is unseen and open, the newest raid first', () => {
    const rows = [entry({ id: 'new', resolvedAt: iso(NOW - H) }), entry({ id: 'old' })];
    expect(newsOfRaid(rows, null, NOW)?.id).toBe('new');
    expect(newsOfRaid([...rows].reverse(), NOW - 1.5 * H, NOW)?.id).toBe('new');
    expect(newsOfRaid(rows, NOW - H, NOW), 'read').toBeNull();
    expect(newsOfRaid(rows, null, NOW + LEFT), 'over').toBeNull();
    expect(newsOfRaid([entry({ revengeUntil: undefined })], null, NOW), 'nothing to avenge').toBeNull();
  });
  it('the raider can be avenged on for a raid that harmed a player, and for no other', () => {
    const mine = (over: Partial<RaidLogEntry> = {}) => entry({ role: 'ATTACKER', opponent: 'Ada', revengeUntil: undefined, ...over });
    const harmless = { ...entry().result, stars: 0, loot: none };
    expect(avengerOf(mine(), mine().result)).toBe('Ada');
    expect(avengerOf(mine(), { ...harmless, loot: { ...none, ALLOY: 1 } })).toBe('Ada');
    expect(avengerOf(mine(), harmless)).toBeUndefined();
    expect(avengerOf(mine(), { ...entry().result, stars: 0, quit: true })).toBeUndefined();
    expect(avengerOf(mine({ neutral: true }), mine().result)).toBeUndefined();
    expect(avengerOf(mine({ revenge: true }), mine().result)).toBeUndefined();
  });
});

describe('the row in the log', () => {
  const onShowBase = vi.fn();
  const row = (over: Partial<RaidLogEntry> = {}) => render(<RaidLogRow entry={entry(over)} now={NOW} onWatch={vi.fn()} onShowBase={onShowBase} />);
  it('leads to the revenge while the right stands, with the time left beside it', () => {
    row();
    const key = screen.getByRole('button', { name: t('base2.revenge.takeSpoken', { name: 'Kerem', time: countdown(LEFT) }) });
    expect(key).toHaveTextContent('Rövanş al');
    expect(key).toHaveClass('gk-btn--action');
    expect(document.querySelector('.gk-news__press')).toHaveTextContent(countdown(LEFT));
    expect(screen.queryByText(t('base2.log.toBase'))).toBeNull();
    fireEvent.click(key);
    expect(onShowBase).toHaveBeenCalledWith('p2');
  });
  it('leads to the base as before once it is over, and nowhere when the raider is gone', () => {
    row({ revengeUntil: iso(NOW) });
    expect(screen.getByText(t('base2.log.toBase'))).toBeInTheDocument();
    expect(screen.queryByText('Rövanş al')).toBeNull();
    cleanup();
    row({ opponentPlanetId: null, revengeUntil: undefined });
    expect(document.querySelector('.gk-news__press')).toBeNull();
  });
  it('says so on a battle that was a revenge, on both sides', () => {
    for (const role of ['ATTACKER', 'DEFENDER'] as const) {
      row({ role, revenge: true, revengeUntil: undefined });
      expect(screen.getByText(new RegExp(`· ${t('base2.revenge.mark')}$`))).toBeInTheDocument();
      cleanup();
    }
    row();
    expect(screen.queryByText(new RegExp(`· ${t('base2.revenge.mark')}`))).toBeNull();
  });
});

describe('the world card', () => {
  const game: BaseGame = { raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
  const intel: IntelView = { watching: [], probeReports: [], probeCooldowns: [], radarLog: [], probeCost: { alloy: 25, crystal: 25, deuterium: 0 } };
  const shielded: Partial<GalaxyPlanet> = { state: { kind: 'PROTECTED', until: new Date(NOW + 5 * H) }, attackProtectedUntil: new Date(NOW + 5 * H) };
  const onAttack = vi.fn();
  const card = (log: RaidLogEntry[], over: Partial<GalaxyPlanet> = {}, km = 4, underAttack: string[] = []) => {
    const target: GalaxyPlanet = { id: 'p2', name: 'Grimhold', owner: 'Kerem', position: { x: 200, y: 0, z: 0 }, coreTier: 2, coreLevel: 4, intel: 'RESOLVED', state: { kind: 'NORMAL' }, satellites: [], shielded: false, isSelf: false, ...over };
    const queries = client(log);
    queries.setQueryData(keys.traffic, { missions: [], underAttack });
    render(<QueryClientProvider client={queries}><BaseGameContext.Provider value={game}>
      <PlanetFocus target={target} planet={planetView({ buildings: { CORE: km, SHIPYARD: 1 }, fleet: { SHIELD: 4 } }, { alloy: 4000, crystal: 2000 })} intel={intel} reports={[]} now={NOW}
        onClose={vi.fn()} onAttack={onAttack} onInstallTelescope={vi.fn()} onLaunched={vi.fn()} open={false} onToggle={vi.fn()} />
    </BaseGameContext.Provider></QueryClientProvider>);
    return { key: document.querySelector<HTMLButtonElement>('[data-attack]')!, note: document.querySelector('[data-revenge]')?.textContent ?? null };
  };
  const shut = (key: HTMLElement) => key.matches(':disabled, [aria-disabled="true"]');
  const attack = t('focus.planet.attackShort');
  const fought = (n: number) => Array.from({ length: n }, (_, i) => entry({ id: `a${String(i)}`, role: 'ATTACKER', planetId: 'p2', resolvedAt: iso(NOW - (i + 1) * 60_000), revengeUntil: undefined }));

  it.each([
    ['a shield without a right', [], shielded, 4, [], (): string => t('focus.planet.attackProtectedShort', { duration: countdown(5 * H) }), true, false],
    ['a level too low without a right', [], { coreLevel: 1 }, 9, [], (): string => t('base2.galaxy.block.LOW'), true, false],
    ['no shield, no right', [], {}, 4, [], (): string => attack, false, false],
    ['a shield with a right', [entry()], shielded, 4, [], (): string => 'Rövanş al', false, true],
    ['a level too low with a right', [entry()], { coreLevel: 1 }, 9, [], (): string => 'Rövanş al', false, true],
    ['no shield, with a right', [entry()], {}, 4, [], (): string => 'Rövanş al', false, true],
    ['a right that is over', [entry({ revengeUntil: iso(NOW) })], shielded, 4, [], (): string => t('focus.planet.attackProtectedShort', { duration: countdown(5 * H) }), true, false],
    ['a right on another world', [entry({ opponentPlanetId: 'p9' })], shielded, 4, [], (): string => t('focus.planet.attackProtectedShort', { duration: countdown(5 * H) }), true, false],
    ['somebody attacking there', [entry()], shielded, 4, ['p2'], (): string => t('base2.refuse.TARGET_UNDER_ATTACK'), true, true],
    ['three fights today', [entry(), ...fought(3)], shielded, 4, [], (): string => t('focus.planet.attackRaidLimit', { count: 3, duration: countdown(24 * H - 3 * 60_000) }), true, true],
    ['an upset fleet', [entry(), entry({ id: 'q', role: 'ATTACKER', planetId: 'x', resolvedAt: iso(NOW - 60_000), result: { quit: true }, revengeUntil: undefined })], shielded, 4, [], (): string => t('focus.planet.attackUpset', { duration: countdown(H - 60_000) }), true, true],
  ] as const)('%s', (_name, log, over, km, busy, says, closed, noted) => {
    const { key, note } = card([...log], over, km, [...busy]);
    expect(key).toHaveTextContent(says());
    expect(shut(key)).toBe(closed);
    expect(note).toBe(noted ? `Rövanş hakkın ${countdown(LEFT)}: kalkanı seni durdurmaz.` : null);
  });
  it('a press goes on to the fleet', () => {
    const { key } = card([entry()], shielded);
    fireEvent.click(key);
    expect(onAttack).toHaveBeenCalled();
  });
});

describe('the launch sheet', () => {
  const sheet = (log: RaidLogEntry[] | undefined, neutral = false) => {
    show(<BaseLaunchSheet planet={planetView({ fleet: { SWARM: 3 }, fleetCombatReady: { SWARM: 3 } }, { deuterium: 500 })} neutral={neutral}
      target={{ id: 'p2', position: { x: 100, y: 0, z: 0 } }} title="Target" onLaunched={() => undefined} onClose={() => undefined} />, log);
    return [...document.querySelectorAll('[data-revenge]')].map((n) => n.textContent);
  };
  it('says that this raid is the revenge, or what the target may do after a raid; one of them, never both', () => {
    expect(sheet([entry()])).toEqual(['Bu baskın rövanşın sayılır.']);
    cleanup();
    expect(sheet([entry({ opponentPlanetId: 'p9' })])).toEqual(['Zarar verirsen 12 saat içinde rövanş alabilir, kalkanın onu durdurmaz.']);
    cleanup();
    expect(sheet([], true), 'nobody takes revenge for an abandoned base').toEqual([]);
  });
});

describe('the end of a raid', () => {
  const end = (over: Partial<RaidLogEntry>) => {
    show(<AutoRaidEnd entry={entry({ role: 'ATTACKER', opponent: 'Ada', auto: true, revengeUntil: undefined, ...over })} onWatch={vi.fn()} onWatchMoment={vi.fn()} onDone={vi.fn()} />);
    return within(screen.getByRole('dialog')).queryByRole('button', { name: /rövanş alabilir/ })?.getAttribute('aria-label') ?? null;
  };
  it('says that the one it harmed may take revenge; after a revenge, nobody may', () => {
    expect(end({})).toContain('Ada 12 saat içinde rövanş alabilir.');
    cleanup();
    expect(end({ revenge: true })).toBeNull();
    cleanup();
    expect(end({ neutral: true })).toBeNull();
  });
});

describe('the words', () => {
  it('are there in every language, with no placeholder left, no advice and no word for a map', async () => {
    const said = new Map<string, string>();
    for (const language of LANGUAGES) {
      await i18n.changeLanguage(language);
      const words = [
        i18n.t('base2.revenge.tag'), i18n.t('base2.revenge.took', { name: 'Kerem', amount: '12.400' }), i18n.t('base2.revenge.hit', { name: 'Kerem' }), i18n.t('base2.revenge.left', { time: '9h' }),
        i18n.t('base2.revenge.take'), i18n.t('base2.revenge.takeSpoken', { name: 'Kerem', time: '9h' }), i18n.t('base2.revenge.mark'), i18n.t('base2.revenge.note', { time: '9h' }),
        i18n.t('base2.revenge.mine'), i18n.t('base2.revenge.theirs', { hours: REVENGE_MS / H }), i18n.t('base2.revenge.end', { name: 'Kerem', hours: REVENGE_MS / H }),
      ];
      for (const w of words) expect(w, language).not.toMatch(/base2\.|\{\{|harita|\bmap\b|(?<!\p{L})akın/iu);
      expect(i18n.t('base2.revenge.take').length, `${language}: the key at 350 px`).toBeLessThanOrEqual(14);
      said.set(language, words.join('|'));
    }
    expect(new Set(said.values()).size).toBe(LANGUAGES.length);
  });
});
