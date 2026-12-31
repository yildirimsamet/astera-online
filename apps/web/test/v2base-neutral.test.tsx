import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/v2base/BaseScene.js', () => ({ BaseScene: () => null }));
import { starterBase, type BaseBuilding } from '@astera/rules/base2d';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import { galaxySchema, type GalaxyPlanet } from '../src/api/schemas.js';
import { raidViewSchema, replaySchema, type RaidLogEntry, type RaidView, type ReplayView } from '../src/api/v2Schemas.js';
import { PlanetFocus } from '../src/galaxy/FocusPanel.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { base2 as deBase2 } from '../src/i18n/locales/de/base2.js';
import { base2 as enBase2 } from '../src/i18n/locales/en/base2.js';
import { base2 as esBase2 } from '../src/i18n/locales/es/base2.js';
import { base2 as frBase2 } from '../src/i18n/locales/fr/base2.js';
import { base2 as jaBase2 } from '../src/i18n/locales/ja/base2.js';
import { base2 as trBase2 } from '../src/i18n/locales/tr/base2.js';
import { countdown, duration } from '../src/lib/time.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import { BattleLogSheet } from '../src/v2base/BattleLogSheet.js';
import { OrbitCall } from '../src/v2base/OrbitCall.js';
import { outcomeOf } from '../src/v2base/outcome.js';
import { RaidEnd } from '../src/v2base/RaidEnd.js';
import { neutralBaseState, raidDisplayTitle, raidShowsTrophies } from '../src/v2base/raidModel.js';
import { RaidSheet } from '../src/v2base/RaidSheet.js';
import { ReplayScreen } from '../src/v2base/ReplayScreen.js';
import { planetView } from './fixtures.js';

const NOW = Date.UTC(2026, 11, 4, 12, 0, 0);
const iso = (ms: number) => new Date(ms).toISOString();

const baseGameValue = (raids: RaidView[] = []): BaseGame => ({
  raids,
  attack: vi.fn(),
  abort: vi.fn(),
  aborting: null,
  watch: vi.fn(),
  openBase: vi.fn(),
  toGalaxy: vi.fn(),
  onBase: false,
  openStore: vi.fn(), openShop: vi.fn(),
  handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn(),
});

function wrap(ui: ReactNode, opts: { game?: BaseGame | null; queries?: QueryClient; api?: Api } = {}) {
  const api = opts.api ?? new Api({ fetch: vi.fn(() => Promise.resolve(new Response('{}'))) });
  const queries = opts.queries ?? new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const game = opts.game === undefined ? baseGameValue() : opts.game;
  return render(
    <QueryClientProvider client={queries}>
      <ApiProvider api={api}>
        <ToastProvider>
          <BaseGameContext.Provider value={game}>{ui}</BaseGameContext.Provider>
        </ToastProvider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

const neutralTarget = (over: Partial<GalaxyPlanet> = {}): GalaxyPlanet => ({
  id: 'n1',
  name: 'Kestrel-4',
  owner: 'Neutral T2',
  kind: 'NEUTRAL',
  position: { x: 400, y: 0, z: 0 },
  coreTier: 1,
  coreLevel: 0,
  satellites: [],
  shielded: false,
  isSelf: false,
  intel: 'RESOLVED',
  state: { kind: 'NORMAL' },
  neutralBase: { km: 5, restUntil: null },
  ...over,
});

const neutralRaid = (over: Partial<RaidView> = {}): RaidView => ({
  id: 'r1',
  missionId: 'm1',
  role: 'ATTACKER',
  status: 'ORBIT_READY',
  planetId: 'n1',
  opponent: 'Kestrel-4',
  neutral: true,
  arrivesAt: iso(NOW),
  orbitExpiresAt: iso(NOW + 300_000),
  busy: false,
  aborted: null,
  result: null,
  fleet: [{ ship: 'SWARM', level: 2, hpLost: 0 }],
  ...over,
});

describe('neutral ready base schemas and model helpers', () => {
  it('parses galaxy neutralBase, neutral raid views, and neutral replay views', () => {
    const restIso = iso(NOW + 3_600_000);
    const parsedGalaxy = galaxySchema.parse({
      you: { planetId: 'p1', playerId: 'u1' },
      planets: [
        { id: 'n1', name: 'Kestrel-4', owner: 'Neutral T2', kind: 'NEUTRAL', position: { x: 1, y: 0, z: 0 }, isSelf: false, neutralBase: { km: 5, restUntil: restIso } },
        { id: 'n2', name: 'Vega-2', owner: 'Neutral T1', kind: 'NEUTRAL', position: { x: 2, y: 0, z: 0 }, isSelf: false, neutralBase: { km: 3, restUntil: null } },
      ],
    });
    expect(parsedGalaxy.planets[0]?.neutralBase?.km).toBe(5);
    expect(parsedGalaxy.planets[0]?.neutralBase?.restUntil?.toISOString()).toBe(restIso);
    expect(parsedGalaxy.planets[1]?.neutralBase).toEqual({ km: 3, restUntil: null });

    const parsedRaid = raidViewSchema.parse({ ...neutralRaid(), aborted: 'RESTING' });
    expect(parsedRaid.neutral).toBe(true);
    expect(parsedRaid.aborted).toBe('RESTING');

    const parsedReplay = replaySchema.parse({ engineVersion: 'v2.2', replayable: false, status: 'RESOLVED', result: null, targetName: 'Kestrel-4', neutral: true });
    expect(parsedReplay.targetName).toBe('Kestrel-4');
    expect(parsedReplay.neutral).toBe(true);
  });

  it('computes neutralBaseState, raidDisplayTitle, and raidShowsTrophies across all branches', () => {
    expect(neutralBaseState(undefined, NOW)).toBeNull();
    expect(neutralBaseState({ km: 3, restUntil: null }, NOW)).toEqual({ km: 3, resting: false, restMs: 0 });
    expect(neutralBaseState({ km: 5, restUntil: new Date(NOW - 1000) }, NOW)).toEqual({ km: 5, resting: false, restMs: 0 });
    expect(neutralBaseState({ km: 7, restUntil: new Date(NOW + 90_000) }, NOW)).toEqual({ km: 7, resting: true, restMs: 90_000 });

    const nr = neutralRaid();
    const pr = neutralRaid({ opponent: 'Sable', neutral: false });
    expect(raidDisplayTitle(nr, 'Kestrel-4')).toBe('Kestrel-4');
    expect(raidDisplayTitle(pr, 'Orrery-8')).toBe('Orrery-8 · Sable');
    expect(raidDisplayTitle(pr)).toBe('Sable');

    expect(raidShowsTrophies(nr)).toBe(false);
    expect(raidShowsTrophies(pr)).toBe(true);
  });
});

describe('neutral ready base UI surfaces', () => {
  it('says on the world\'s own file the minute a quick first raid takes, as the launch sheet does', () => {
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    queries.setQueryData(keys.v2Base, { quickRaids: 2 });
    wrap(
      <PlanetFocus target={neutralTarget({ position: { x: 2_500, y: 0, z: 0 } })} planet={planetView({ fleet: { SWARM: 3 } })} intel={undefined} reports={[]} rivalSlot={null} now={NOW}
        open onToggle={vi.fn()} onClose={vi.fn()} onAttack={vi.fn()} onLaunched={vi.fn()} onInstallTelescope={vi.fn()} />,
      { queries },
    );
    expect(screen.getByText(i18n.t('dossier.page.flight', { time: duration(1) }))).toBeInTheDocument();
  });

  /** Owner 2026-12-31: a new commander met the probe before its own goal. */
  it('keeps the probe shut, saying when it opens, and offers no look at the base, until the probe\'s goal', () => {
    const sheet = (km: number, sites: BaseBuilding[], sent: number, open: boolean) => {
      const queries = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
      const doc = starterBase(NOW);
      queries.setQueryData(keys.v2Base, { quickRaids: 0, doc: { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b)), ...sites] } } });
      queries.setQueryData(keys.rewards, { claimable: 0, chains: [{ id: 'PROBE', metric: 'PROBE', progress: sent, tiers: [] }] });
      const game: BaseGame = { raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn(), scout: vi.fn() };
      wrap(<PlanetFocus target={neutralTarget()} planet={planetView()} intel={undefined} reports={[]} rivalSlot={null} now={NOW}
        open={open} onToggle={vi.fn()} onClose={vi.fn()} onAttack={vi.fn()} onLaunched={vi.fn()} onInstallTelescope={vi.fn()} />, { queries, game });
      const probe = document.querySelector<HTMLButtonElement>('button.gk-focus__half')!;
      const look = screen.queryByRole('button', { name: new RegExp(i18n.t('base2.scout.open')) });
      const state = { shut: probe.disabled, says: probe.textContent, look: look !== null };
      cleanup();
      return state;
    };
    const radar = [{ id: 'radar', type: 'RADAR_STATION' as const, level: 1 }];
    for (const open of [false, true]) {
      const early = sheet(1, [], 0, open);
      expect(early).toMatchObject({ shut: true, look: false });
      expect(early.says).toContain(i18n.t('focus.planet.probeLater'));
      expect(sheet(2, radar, 0, open)).toMatchObject({ shut: false, look: true });
      expect(sheet(1, [], 1, open)).toMatchObject({ shut: false, look: true });
      expect(sheet(3, [], 0, open)).toMatchObject({ shut: false, look: true });
    }
  });

  it('shows KM summary and unlocked Probe + Attack on a ready neutral planet card, and locks Attack with countdown while resting', () => {
    const ready = neutralTarget();
    const { rerender } = wrap(
      <PlanetFocus
        target={ready}
        planet={planetView()}
        intel={undefined}
        reports={[]}
        rivalSlot={null}
        now={NOW}
        open={false}
        onToggle={vi.fn()}
        onClose={vi.fn()}
        onAttack={vi.fn()}
        onLaunched={vi.fn()}
        onInstallTelescope={vi.fn()}
      />,
    );
    expect(screen.getByText(i18n.t('base2.neutral.summary', { km: 5 }))).toBeInTheDocument();
    // Its own name leads, not "Neutral T2" (owner 2026-12-22, D11-1).
    expect(document.querySelector('.gk-focus__title')?.textContent).toBe('Kestrel-4');
    expect(screen.queryByText(/Neutral T/)).toBeNull();
    const attackBtn = document.querySelector<HTMLButtonElement>('[data-attack]');
    expect(attackBtn).not.toBeNull();
    expect(attackBtn?.disabled).toBe(false);

    const restMs = 2 * 3_600_000;
    const resting = neutralTarget({ neutralBase: { km: 5, restUntil: new Date(NOW + restMs) } });
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const api = new Api({ fetch: vi.fn(() => Promise.resolve(new Response('{}'))) });
    rerender(
      <QueryClientProvider client={queries}>
        <ApiProvider api={api}>
          <ToastProvider>
            <BaseGameContext.Provider value={baseGameValue()}>
              <PlanetFocus
                target={resting}
                planet={planetView()}
                intel={undefined}
                reports={[]}
                rivalSlot={null}
                now={NOW}
                open={false}
                onToggle={vi.fn()}
                onClose={vi.fn()}
                onAttack={vi.fn()}
                onLaunched={vi.fn()}
                onInstallTelescope={vi.fn()}
              />
            </BaseGameContext.Provider>
          </ToastProvider>
        </ApiProvider>
      </QueryClientProvider>,
    );
    const lockedBtn = document.querySelector<HTMLButtonElement>('[data-attack]');
    expect(lockedBtn?.disabled).toBe(true);
    // G-05 (visual audit 2026-12-22): three lines of a sentence did not fit the key; it wears the clock, the sentence stands above.
    expect(lockedBtn?.textContent).toBe(countdown(restMs));
    expect(lockedBtn).toHaveAccessibleName(i18n.t('base2.neutral.resting', { time: countdown(restMs) }));
    expect(screen.getByText(i18n.t('base2.neutral.resting', { time: countdown(restMs) }))).toHaveAttribute('data-resting');
  });

  /** G-05: "nobody has looked" was said five times on one card, and once as "No information at all". */
  it('an open card says once that no probe has been there', () => {
    wrap(
      <PlanetFocus target={neutralTarget()} planet={planetView()} intel={undefined} reports={[]} rivalSlot={null} now={NOW} open
        onToggle={vi.fn()} onClose={vi.fn()} onAttack={vi.fn()} onLaunched={vi.fn()} onInstallTelescope={vi.fn()} />,
    );
    expect(screen.getAllByText(i18n.t('dossier.page.lookNone'))).toHaveLength(1);
    expect(screen.queryByText(i18n.t('focus.planet.headlineNone'))).toBeNull();
    expect(screen.queryByText(i18n.t('dossier.probeGapMissing'))).toBeNull();
  });

  it('greys the attack key on a base whose Command Center is out of reach, with the reason, as the server refuses it', () => {
    const focus = (coreLevel: number) => (
      <PlanetFocus target={neutralTarget({ id: 'b1', kind: 'CAPITAL', owner: 'Vex', neutralBase: undefined, coreLevel })}
        planet={planetView({ buildings: { ...planetView().buildings, CORE: 5 } })} intel={undefined} reports={[]} rivalSlot={null}
        now={NOW} open={false} onToggle={vi.fn()} onClose={vi.fn()} onAttack={vi.fn()} onLaunched={vi.fn()} onInstallTelescope={vi.fn()} />
    );
    const low = wrap(focus(2));
    const locked = document.querySelector<HTMLButtonElement>('[data-attack]');
    expect(locked?.disabled).toBe(true);
    expect(locked?.textContent).toContain(i18n.t('base2.galaxy.block.LOW'));
    expect(locked).toHaveAccessibleName(i18n.t('base2.refuse.TARGET_LOW'));
    expect(locked?.textContent).not.toContain(i18n.t('focus.planet.attackShort'));
    low.unmount();
    wrap(focus(3));
    expect(document.querySelector<HTMLButtonElement>('[data-attack]')?.disabled).toBe(false);
  });

  /** Owner 2026-12-26: a KM 1 abandoned base is for KM 1 and KM 2 commanders; the others stay open to everyone. */
  it('greys the attack key over a KM 1 abandoned base from KM 3 on, with the reason', () => {
    const attack = (km: number, own: number) => {
      const view = wrap(<PlanetFocus target={neutralTarget({ neutralBase: { km, restUntil: null } })}
        planet={planetView({ buildings: { ...planetView().buildings, CORE: own } })} intel={undefined} reports={[]} rivalSlot={null}
        now={NOW} open={false} onToggle={vi.fn()} onClose={vi.fn()} onAttack={vi.fn()} onLaunched={vi.fn()} onInstallTelescope={vi.fn()} />);
      const key = document.querySelector<HTMLButtonElement>('[data-attack]');
      const seen = { shut: key?.disabled, says: key?.textContent, spoken: key?.getAttribute('aria-label') };
      view.unmount();
      return seen;
    };
    expect(attack(1, 3)).toEqual({ shut: true, says: i18n.t('base2.galaxy.block.LOW'), spoken: i18n.t('base2.refuse.TARGET_LOW') });
    expect(attack(1, 2).shut).toBe(false);
    expect(attack(1, 1).shut).toBe(false);
    expect(attack(2, 9).shut).toBe(false);
  });

  /** At 350 px the key holds two lines of about twelve letters; the whole sentence took four (2026-12-26). */
  it('says it short on the key in every language, and the whole sentence to a screen reader', async () => {
    for (const language of LANGUAGES) {
      await i18n.changeLanguage(language);
      const view = wrap(<PlanetFocus target={neutralTarget({ neutralBase: { km: 1, restUntil: null } })}
        planet={planetView({ buildings: { ...planetView().buildings, CORE: 3 } })} intel={undefined} reports={[]} rivalSlot={null}
        now={NOW} open={false} onToggle={vi.fn()} onClose={vi.fn()} onAttack={vi.fn()} onLaunched={vi.fn()} onInstallTelescope={vi.fn()} />);
      const key = document.querySelector<HTMLButtonElement>('[data-attack]');
      expect(key?.textContent.length, language).toBeLessThanOrEqual(24);
      expect(key, language).toHaveAccessibleName(i18n.t('base2.refuse.TARGET_LOW'));
      view.unmount();
    }
    await i18n.changeLanguage('en');
  });

  /** Owner 2026-12-22: three fights with one player in a day; the key says so and when it opens again. */
  it('shuts the attack key on a player fought three times today, with the time it opens', () => {
    const H = 3_600_000;
    const log: RaidLogEntry[] = [1, 2, 20].map((h) => ({ id: String(h), missionId: 'm', role: 'ATTACKER', status: 'RESOLVED', planetId: 'b1', opponent: 'Vex',
      arrivesAt: iso(NOW - h * H), orbitExpiresAt: iso(NOW - h * H), busy: false, aborted: null, result: { stars: 0, percent: 10 }, resolvedAt: iso(NOW - h * H) }));
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    queries.setQueryData(keys.v2RaidLog, log);
    wrap(<PlanetFocus target={neutralTarget({ id: 'b1', kind: 'CAPITAL', owner: 'Vex', neutralBase: undefined, coreLevel: 5 })}
      planet={planetView({ buildings: { ...planetView().buildings, CORE: 5 } })} intel={undefined} reports={[]} rivalSlot={null}
      now={NOW} open={false} onToggle={vi.fn()} onClose={vi.fn()} onAttack={vi.fn()} onLaunched={vi.fn()} onInstallTelescope={vi.fn()} />, { queries });
    const key = document.querySelector<HTMLButtonElement>('[data-attack]');
    expect(key?.disabled).toBe(true);
    expect(key?.textContent).toContain(i18n.t('focus.planet.attackRaidLimit', { count: 3, duration: countdown(4 * H) }));
  });

  /** Owner 2026-12-22: clan mates do not raid each other. The card names the bond and offers no attack. */
  it('offers no attack on a clan mate and says who they are', () => {
    wrap(<PlanetFocus target={neutralTarget({ id: 'b1', kind: 'CAPITAL', owner: 'Vex', neutralBase: undefined, coreLevel: 5, clanmate: true })}
      planet={planetView()} intel={undefined} reports={[]} rivalSlot={null}
      now={NOW} open={false} onToggle={vi.fn()} onClose={vi.fn()} onAttack={vi.fn()} onLaunched={vi.fn()} onInstallTelescope={vi.fn()} />);
    expect(document.querySelector('[data-attack]')).toBeNull();
    expect(document.body.textContent).toContain(i18n.t('galaxy.clanmate'));
  });

  /** Owner 2026-12-16: the focus sheet opens the base as the newest probe saw it, and says why not before one has. */
  it('opens the base as the newest probe saw it from the focus sheet, and stays shut before any probe', () => {
    const scout = vi.fn();
    const base = { km: 5, loot: { ALLOY: 1, CRYSTAL: 1, DEUTERIUM: 0 }, guns: [], fleet: { SWARM: { low: 2, high: 5 } }, scouted: true };
    const probe = (missionId: string, minutesAgo: number) => ({ missionId, targetPlanetId: 'b1', targetName: 'Kestrel-4', targetUsername: 'Vex', at: new Date(NOW - minutesAgo * 60_000),
      accuracy: 0.6, detected: false, stock: { low: 1, high: 2 }, deuteriumStock: null, defence: { low: 1, high: 2 }, fleetSize: { low: 1, high: 2 }, fleetHome: true, base });
    const intel = { watching: [], radarLog: [], probeCooldowns: [], probeCost: { alloy: 1, crystal: 1, deuterium: 0 }, probeReports: [probe('m-old', 90), probe('m-new', 5)] };
    const focus = (withIntel: boolean) => (
      <PlanetFocus target={neutralTarget({ id: 'b1', name: 'Kestrel-4', kind: 'CAPITAL', owner: 'Vex', neutralBase: undefined, coreLevel: 5 })}
        planet={planetView({ buildings: { ...planetView().buildings, CORE: 5 } })} intel={withIntel ? intel : undefined} reports={[]} rivalSlot={null}
        now={NOW} open={false} onToggle={vi.fn()} onClose={vi.fn()} onAttack={vi.fn()} onLaunched={vi.fn()} onInstallTelescope={vi.fn()} />
    );
    const seen = wrap(focus(true), { game: { ...baseGameValue(), scout } });
    fireEvent.click(screen.getByRole('button', { name: new RegExp(i18n.t('base2.scout.open')) }));
    expect(scout).toHaveBeenCalledWith({ planetId: 'b1', missionId: 'm-new', title: 'Vex · Kestrel-4' });
    seen.unmount();
    wrap(focus(false), { game: { ...baseGameValue(), scout } });
    expect(screen.getByRole('button', { name: new RegExp(i18n.t('base2.scout.needProbe')) })).toBeDisabled();
  });

  it('greys the attack key on a base someone else is already attacking (owner 2026-12-08: one attacker at a time)', () => {
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queries.setQueryData(keys.traffic, { contacts: [], underAttack: ['b1'] });
    wrap(
      <PlanetFocus target={neutralTarget({ id: 'b1', kind: 'CAPITAL', owner: 'Vex', neutralBase: undefined, coreLevel: 5 })}
        planet={planetView({ buildings: { ...planetView().buildings, CORE: 5 } })} intel={undefined} reports={[]} rivalSlot={null}
        now={NOW} open={false} onToggle={vi.fn()} onClose={vi.fn()} onAttack={vi.fn()} onLaunched={vi.fn()} onInstallTelescope={vi.fn()} />,
      { queries },
    );
    const locked = document.querySelector<HTMLButtonElement>('[data-attack]');
    expect(locked?.disabled).toBe(true);
    expect(locked?.textContent).toContain(i18n.t('base2.refuse.TARGET_UNDER_ATTACK'));
  });

  it('shows the world name (not a commander) on RaidSheet and OrbitCall', () => {
    wrap(<RaidSheet raid={neutralRaid()} now={NOW} onRefused={vi.fn()} onAttack={vi.fn()} onClose={vi.fn()} />);
    // Its name is in the reader's language already: marked English, Turkish capitals would lose their dots.
    expect(document.querySelector('.gk-sheet__title')).not.toHaveAttribute('lang');
    expect(screen.getByText('Kestrel-4')).toBeInTheDocument();
    expect(screen.getByText(i18n.t('base2.raid.title'))).toBeInTheDocument();

    wrap(<OrbitCall auto raid={neutralRaid()} world="Kestrel-4" now={NOW} onAttack={vi.fn()} onLook={vi.fn()} />);
    expect(screen.queryByText('Kestrel-4 · Kestrel-4')).toBeNull();
  });

  it('shows loot only (no trophies) on RaidEnd for neutral raids', () => {
    wrap(
      <RaidEnd
        outcome={outcomeOf({ stars: 2, percent: 68, loot: { ALLOY: 12_000, CRYSTAL: 9_000, DEUTERIUM: 400 }, trophies: 0 })}
        trophies={false}
        fleet={[{ ship: 'SWARM', used: 4, lost: 1 }]}
        onDone={vi.fn()}
      />,
    );
    // Each haul chip is named by its resource (the label is spoken, the chip shows its picture and figure).
    const named = (label: string) => screen.queryAllByRole('listitem').filter((li) => li.getAttribute('aria-label')?.startsWith(`${label} `));
    expect(named(i18n.t('base2.live.trophyRow'))).toHaveLength(0);
    expect(named(i18n.t('statusBar.alloyLabel'))).toHaveLength(1);
  });

  it('shows world name without trophies in BattleLogSheet for neutral raids and keeps trophies for player raids', () => {
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const entries: RaidLogEntry[] = [
      {
        id: 'r-neutral',
        missionId: 'm-n',
        role: 'ATTACKER',
        status: 'RESOLVED',
        planetId: 'n1',
        opponent: 'Kestrel-4',
        neutral: true,
        arrivesAt: iso(NOW - 600_000),
        orbitExpiresAt: iso(NOW - 300_000),
        busy: false,
        aborted: null,
        result: { stars: 2, percent: 75, trophies: 0, defenderTrophies: 0 },
        resolvedAt: iso(NOW - 60_000),
      },
      {
        id: 'r-player',
        missionId: 'm-p',
        role: 'ATTACKER',
        status: 'RESOLVED',
        planetId: 'p2',
        opponent: 'Sable',
        arrivesAt: iso(NOW - 900_000),
        orbitExpiresAt: iso(NOW - 600_000),
        busy: false,
        aborted: null,
        result: { stars: 3, percent: 100, trophies: 25, defenderTrophies: -25 },
        resolvedAt: iso(NOW - 120_000),
      },
    ];
    queries.setQueryData(keys.v2RaidLog, entries);
    wrap(<BattleLogSheet now={NOW} onWatch={vi.fn()} onClose={vi.fn()} />, { queries });

    expect(screen.getByText(i18n.t('base2.log.attacked', { name: 'Kestrel-4' }))).toBeInTheDocument();
    expect(screen.getByText(i18n.t('base2.log.outcomeNeutral', { stars: 2, percent: 75 }))).toBeInTheDocument();
    expect(screen.getByText(i18n.t('base2.log.outcome', { stars: 3, percent: 100, trophies: '+25' }))).toBeInTheDocument();
  });

  it('shows the world name in ReplayScreen summary for a neutral raid', () => {
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const replay: ReplayView = {
      formation: 'STANDARD', engineVersion: 'v2.0',
      replayable: false,
      status: 'RESOLVED',
      targetName: 'Kestrel-4',
      neutral: true,
      silenced: false,
      result: { stars: 2, percent: 70, trophies: 0 },
    };
    queries.setQueryData(['v2', 'replay', 'r-neutral'], replay);
    wrap(<ReplayScreen raidId="r-neutral" onClose={vi.fn()} />, { queries });
    expect(screen.getByText(`Kestrel-4 · ${i18n.t('base2.live.destroyed', { percent: 70 })}`)).toBeInTheDocument();
  });
});

describe('neutral ready base locales in all six languages', () => {
  const LOCALES = { en: enBase2, tr: trBase2, de: deBase2, es: esBase2, fr: frBase2, ja: jaBase2 } as const;

  it('defines exact Turkish and English copy and complete natural copy in all 6 languages without mentioning bots', () => {
    expect(trBase2.neutral.name).toBe('Terk edilmiş üs {{n}}');
    expect(trBase2.neutral.summary).toBe('KM {{km}}');
    expect(trBase2.neutral.resting).toBe('Yağmalandı. {{time}} sonra toparlanır.');
    expect(enBase2.neutral.name).toBe('Abandoned base {{n}}');

    for (const [lang, dict] of Object.entries(LOCALES)) {
      const strings = [
        dict.neutral.name,
        dict.neutral.summary,
        dict.neutral.resting,
        dict.refuse.TARGET_RESTING,
        dict.raid.aborted.RESTING,
        dict.live.resting,
        dict.log.outcomeNeutral,
      ];
      for (const s of strings) {
        expect(s.length, `${lang} string empty`).toBeGreaterThan(0);
        expect(s, `${lang} must not mention bot/AI`).not.toMatch(/\b(bot|ai|yapay zeka)\b/i);
      }
      expect(dict.neutral.summary, `${lang} summary placeholder`).toContain('{{km}}');
      expect(dict.neutral.resting, `${lang} resting placeholder`).toContain('{{time}}');
      expect(dict.log.outcomeNeutral, `${lang} outcomeNeutral placeholders`).toContain('{{stars}}');
      expect(dict.log.outcomeNeutral, `${lang} outcomeNeutral placeholders`).toContain('{{percent}}');
    }
  });
});
