import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DESTINATION, Signals } from '../src/shell/Signals.js';
import { describeNotification } from '../src/lib/notifications.js';
import type { NotificationView } from '../src/api/schemas.js';
import { keepsPlanetGroup, nextPanelStop, rivalMenuRows } from '../src/shell/panelRoute.js';
import { subscribeUnknownSignal } from '../src/lib/unknownSignal.js';

/**
 * A NOTIFICATION IS A DOOR, AND EVERY ONE OF THEM HAS TO OPEN. D121.
 *
 * Two failures, and the second is the reason this file exists at all.
 *
 * A PANEL WAS NOT A COMPLETE ANSWER. The Intel centre holds two lists, and every
 * reading-shaped notification pointed at the centre and dropped the reader on the
 * PROBE list — so "you were raided" opened the right room and then showed
 * somebody else's scouting. The battle report is the most accurate intel in the
 * game and the news that it exists could not reach it.
 *
 * AND A MISSING ENTRY IS SILENT. Five kinds had no destination at all — a Death
 * Star resolving, a colony taken, a colony lost, a settlement landing, a
 * settlement lost, which is most of what D97 added — because the map predates
 * them and nothing fails when a key is absent: the row renders, it simply has no
 * way in. That is why the exhaustiveness case below is not decoration.
 */

/**
 * EVERY KIND THE SERVER CAN SEND.
 *
 * Kept in step with `notificationKind` in `apps/server/src/db/schema.ts` by
 * `notifications.test.ts`, which asserts that enum equals exactly this list.
 * Adding a kind fails there first, and its message names this file.
 */
const EVERY_KIND = [
  'arena_ship_ready',
  'arena_sortie_end',
  'arena_team_share',
  'battle_share',
  'clan_alarm',
  'clan_support_departed',
  'clan_support_inbound',
  'clan_support_lifted',
  'clan_support_result',
  'colony_captured',
  'colony_fault',
  'colony_loyalty_warning',
  'colony_lost',
  'convoy_result',
  'death_star_result',
  'fleet_returned',
  'galaxy_event_ended',
  'galaxy_event_started',
  'incoming_fleet',
  'monument_inbound',
  'monument_probe_lost',
  'monument_returning',
  'moon_gate_ready',
  'probe_report',
  'radiation_lost',
  'radiation_bomb_result',
  'raid_result',
  'raided',
  'scan_detected',
  'settlement_lost',
  'settlement_success',
  'strategic_incoming',
  'strategic_intercepted',
  'synthesis_ready',
  'target_gone',
  'unlock',
  'unknown_signal_result',
  'defence_posture_reset',
  'newcomer_hour_ending',
  'newcomer_hour_summary',
] as const;

/**
 * A colony ship's notifications have their own table and their own kinds: every `kind` the
 * starter services insert into `vessel_notifications`. A new one has to be added here.
 */
const SHIP_KINDS = [
  'BATTLE_REPORT', 'FLEET_HOME', 'FLEET_TURNED_BACK', 'PROBE_DETECTED', 'PROBE_REPORT',
  'RADAR_WARNING', 'REPAIR_DONE', 'SEASON_OPEN', 'SHIELD_WARNING', 'YARD_DONE', 'RESEARCH_DONE', 'DOCK_DONE', 'CRATE_OPENED',
] as const;

/** A payload each kind's parser will actually accept, so a row really renders. */
const PAYLOAD: Record<(typeof EVERY_KIND)[number], Record<string, unknown>> = {
  arena_ship_ready: { reason: 'service' },
  arena_sortie_end: { outcome: 'towed', lost: { alloy: 50, crystal: 0, deuterium: 0 }, reason: 'service', readyAt: '2026-08-26T12:20:00.000Z', xp: 4 },
  arena_team_share: { teamId: '00000000-0000-4000-8000-000000000004', share: { alloy: 150, crystal: 60, deuterium: 0 } },
  battle_share: { paid: true, gems: 50 },
  unknown_signal_result: { signalId: '00000000-0000-4000-8000-000000000003', outcome: { kind: 'ENERGY', hours: 2 } },
  convoy_result: { trip: 'intergalactic_convoy', runId: '00000000-0000-4000-8000-000000000002', resourceReward: { alloy: 10, crystal: 0, deuterium: 0 }, awardedFleet: {}, inTransit: true },
  monument_returning: { targetKind: 'MONUMENT', monumentId: '00000000-0000-4000-8000-000000000001', monumentOrdinal: 1, reason: 'CAPACITY', craft: 2, arriveAt: '2026-08-26T12:40:00.000Z' },
  monument_inbound: { monumentId: '00000000-0000-4000-8000-000000000001', monumentOrdinal: 1, arriveAt: '2026-08-26T12:20:00.000Z' },
  monument_probe_lost: { monumentId: '00000000-0000-4000-8000-000000000001', monumentOrdinal: 1 },
  moon_gate_ready: { planetId: 'p9', planetName: 'Vantage' },
  clan_support_inbound: {
    waveId: 'w', senderPlayerId: 's', senderName: 'Ali', hostPlanetId: 'p9', hostPlanetName: 'Vantage',
    fleet: { DART: 4 }, arriveAt: '2026-08-26T12:20:00.000Z',
  },
  clan_support_departed: {
    waveId: 'w', reason: 'EXPIRED', senderPlayerId: 's', senderName: 'Ali', hostPlayerId: 'h', hostName: 'Zeynep',
    hostPlanetId: 'p9', hostPlanetName: 'Vantage', returnAt: '2026-08-26T12:40:00.000Z', role: 'HOST',
  },
  clan_support_lifted: { hostPlanetId: 'p9', hostPlanetName: 'Vantage', ships: 12 },
  clan_alarm: {
    arriveAt: '2026-08-26T12:20:00.000Z', etaMinutes: 20, targetPlanetName: 'Vantage',
    alarmId: '00000000-0000-4000-8000-0000000000a1', hostPlayerId: 'h', hostPlanetId: 'p9', hostName: 'Zeynep',
  },
  clan_support_result: {
    reportId: 'r', grade: 'PARTIAL', hostPlanetId: 'p9', hostPlanetName: 'Vantage', lost: 2, survived: 3,
  },
  defence_posture_reset: { planetIds: ['p9'], planetNames: ['Vantage'] },
  colony_captured: { targetPlanetId: 'p9' },
  colony_fault: {
    planetId: 'p9', planetName: 'Vantage', fault: 'SHIPYARD_REVOLT',
    group: 'reach', itemId: 'SHIPYARD',
  },
  colony_loyalty_warning: {
    planetId: 'p9', planetName: 'Vantage', loyalty: 25, faults: 5, minutesLeft: 240,
  },
  colony_lost: { targetPlanetId: 'p9' },
  death_star_result: { outcome: 'FIRST_STRIKE', targetPlanetId: 'p9' },
  fleet_returned: { trip: 'raid', ships: 4, lootAlloy: 10, lootCrystal: 0 },
  radiation_bomb_result: { level: 2, outcome: 'HIT', targetKind: 'PLANET', targetId: 'p9', targetName: 'Asterion' },
  radiation_lost: { lost: 3, left: 0, toPlanetId: 'p9', toPlanetName: 'Vantage' },
  galaxy_event_ended: {
    eventKind: 'ASTEROID_SHOWER',
    startsAt: '2026-08-26T11:00:00.000Z',
    endsAt: '2026-08-26T12:00:00.000Z',
    asteroidSpawnMultiplier: 5,
  },
  galaxy_event_started: {
    eventKind: 'ASTEROID_SHOWER',
    startsAt: '2026-08-26T12:00:00.000Z',
    endsAt: '2026-08-26T13:00:00.000Z',
    asteroidSpawnMultiplier: 5,
  },
  incoming_fleet: { etaMinutes: 6 },
  probe_report: { targetPlanetName: 'Kestrel-12', detected: false },
  raid_result: { grade: 'PARTIAL', lootAlloy: 5, lootCrystal: 0, unitsLost: 1, shipsHome: 3 },
  raided: { grade: 'DECISIVE', lootAlloy: 900, lootCrystal: 0, unitsLost: 3 },
  scan_detected: {},
  settlement_lost: { targetPlanetId: 'p9' },
  settlement_success: { targetPlanetId: 'p9' },
  strategic_incoming: { etaMinutes: 9 },
  strategic_intercepted: { defended: true, range: 1300 },
  synthesis_ready: { capsuleId: 'OPTIC_VEIL', quantity: 3 },
  target_gone: { targetKind: 'PIRATE', callsign: 'BLACKJAW', level: 3, ships: 40 },
  unlock: { unlock: 'RADAR', title: 'Radar unlocked', body: 'Catches anyone looking.' },
  newcomer_hour_ending: { until: '2026-08-26T12:10:00.000Z' },
  newcomer_hour_summary: { alloy: 840, crystal: 310, builds: 4 },
};

const notification = (kind: (typeof EVERY_KIND)[number]): NotificationView => ({
  id: `n-${kind}`,
  kind,
  refId: `mission-${kind}`,
  payload: PAYLOAD[kind],
  seen: false,
  at: new Date('2026-08-26T12:00:00.000Z'),
});

let rows: NotificationView[] = [];

vi.mock('../src/api/queries.js', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('../src/api/queries.js');
  return {
    ...actual,
    useNotifications: () => ({ data: { notifications: rows } }),
    usePlanet: () => ({ data: undefined, dataUpdatedAt: Date.now() }),
    useMarkSeen: () => ({ mutate: vi.fn() }),
  };
});

function mount(given: NotificationView[]) {
  rows = given;
  const onOpen = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Signals onOpen={onOpen} onFocusPlanet={vi.fn()} />
    </QueryClientProvider>,
  );
  return { onOpen };
}

const openSheet = async (): Promise<void> => {
  await userEvent.click(screen.getByRole('button', { name: /^Signals/ }));
};

describe('where a notification takes you', () => {
  it('opens the personal signal result named by its notification', async () => {
    const id = '00000000-0000-4000-8000-000000000003';
    const focused = vi.fn(); const stop = subscribeUnknownSignal(focused);
    try {
      const { onOpen } = mount([{ ...notification('unknown_signal_result'), refId: id }]);
      await openSheet();
      await userEvent.click(screen.getByRole('button', { name: 'Open related report' }));
      expect(onOpen).toHaveBeenCalledWith(null, undefined, undefined, undefined);
      expect(focused).toHaveBeenCalledWith(id);
    } finally { stop(); }
  });
  it('the base game’s signal is gone once its find is news: the row opens nothing', async () => {
    mount([{ ...notification('unknown_signal_result'), refId: 's-1', payload: { signalId: 's-1', find: { kind: 'EMPTY' }, returnAt: new Date().toISOString() } }]);
    await openSheet();
    expect(await screen.findByTestId('signal-event')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open related report' })).toBeNull();
  });
  it('does not replay an old report when Intel is later opened normally', () => {
    const deepLink = nextPanelStop(null, 'battles', 'mission-raided');
    expect(deepLink).toMatchObject({
      stop: 'battles',
      request: 1,
      reportMissionId: 'mission-raided',
    });
    expect(nextPanelStop(deepLink)).toBeNull();
  });

  /**
   * The guard the five orphaned kinds needed and did not have. A kind this build
   * can put into words but cannot route is a row a player taps and nothing
   * happens — the worst of the three possible states, because it teaches them the
   * list is inert.
   */
  it('gives every kind of news a way in', () => {
    for (const kind of [...EVERY_KIND, ...SHIP_KINDS]) {
      expect(DESTINATION[kind], `${kind} has nowhere to go`).toBeDefined();
    }
  });

  /** Aboard, a probe report opens where the main game's does: the probe shelf. */
  it('sends a ship\'s readings to the probe shelf and its own news to the ship', () => {
    expect(DESTINATION.PROBE_REPORT).toEqual({ panel: 'intel', stop: 'probes' });
    expect(DESTINATION.PROBE_DETECTED).toEqual({ panel: 'intel', stop: 'probes' });
    for (const kind of ['FLEET_HOME', 'FLEET_TURNED_BACK', 'RADAR_WARNING', 'SHIELD_WARNING', 'REPAIR_DONE', 'SEASON_OPEN', 'YARD_DONE', 'RESEARCH_DONE', 'DOCK_DONE', 'CRATE_OPENED']) {
      expect(DESTINATION[kind], kind).toEqual({ panel: 'planet' });
    }
  });

  /** And nothing routes a kind that cannot even be rendered. */
  it('routes nothing it cannot describe', () => {
    for (const kind of Object.keys(DESTINATION)) {
      expect([...EVERY_KIND, ...SHIP_KINDS] as readonly string[]).toContain(kind);
    }
  });

  /**
   * THE COMPLAINT, AS A TEST. "A battle report arrived" has to land on the battle
   * reports, not beside them.
   */
  it.each([
    ['raided', 'report', 'battles'],
    ['raid_result', 'report', 'battles'],
    ['death_star_result', 'report', 'battles'],
    ['radiation_bomb_result', 'report', 'battles'],
    ['strategic_intercepted', 'report', 'battles'],
  ] as const)('takes %s straight to the %s, with the %s list behind it', (kind, panel, stop) => {
    expect(DESTINATION[kind]).toEqual({ panel, stop });
  });

  /** A reading about somebody else's world still belongs with the probe reports. */
  it.each(['probe_report', 'scan_detected'] as const)(
    'leaves %s on the probe shelf',
    (kind) => {
      expect(DESTINATION[kind]).toEqual({ panel: 'intel', stop: 'probes' });
    },
  );

  /** Something is coming, or a world changed hands: that is dealt with on a planet. */
  it.each([
    'incoming_fleet',
    'strategic_incoming',
    'fleet_returned',
    'colony_captured',
    'colony_lost',
    'settlement_success',
    'settlement_lost',
  ] as const)('takes %s to the planet it is about', (kind) => {
    expect(DESTINATION[kind]?.panel).toBe('planet');
  });

  /**
   * THE SHELF IS ONLY EVER MEANINGFUL WHERE THERE ARE SHELVES — the Intel centre,
   * and the report door that falls back into it when the fight cannot be found. The
   * rewards have rooms since 2026-12-31, and one of them is the weekly share's.
   */
  it('never names a shelf on a panel that has none', () => {
    for (const [kind, where] of Object.entries(DESTINATION)) {
      if (where.panel !== 'intel' && where.panel !== 'report') {
        expect(where.stop, `${kind} names a shelf its panel does not have`).toBe(where.panel === 'rewards' ? 'share' : undefined);
      }
    }
  });

  /**
   * THE OWNER'S CORRECTION. A battle notification is about ONE fight, and the
   * reader tapped it to read that fight — so the door opens onto the report
   * itself, not onto the room the report is filed in. The Intel centre is where it
   * lands only if the report cannot be found (`GalaxyView`'s report panel), which
   * is why the battle kinds still name the battles shelf.
   */
  it('sends every battle kind to the report and nothing else there', () => {
    for (const [kind, where] of Object.entries(DESTINATION)) {
      if (where.panel !== 'report') continue;
      expect(
        ['raided', 'raid_result', 'death_star_result', 'strategic_intercepted', 'clan_support_result', 'radiation_bomb_result', 'BATTLE_REPORT'],
        `${kind} is not a fight`,
      ).toContain(kind);
      expect(where.stop, `${kind} has no list to fall back to`).toBe('battles');
    }
  });

  /* ── and the wiring that carries it ───────────────────────── */

  it('hands the panel, shelf and exact battle identity to whoever opens surfaces', async () => {
    const { onOpen } = mount([notification('raided')]);
    await openSheet();
    await userEvent.click(screen.getByRole('button', { name: 'Open related report' }));

    expect(onOpen).toHaveBeenCalledWith('report', 'battles', 'mission-raided', undefined);
  });

  /**
   * AND THE SHELF IS NOT THE WHOLE ANSWER EITHER. Owner report.
   *
   * A battle notification names one fight, and the reader tapped it to read THAT
   * report — landing them on a list with it somewhere in it is the same failure
   * one layer down from the one this file was written for. Two of the four kinds
   * carried their identity and two did not: a Death Star resolving and an
   * interception both dropped it, though `refId` is the mission id on all four and
   * `BattleReports` matches on exactly that.
   *
   * It is derived from the shelf rather than listed per kind, so a fifth battle
   * kind cannot arrive without it — a list of kinds in two places is how the first
   * two got left out.
   */
  it.each(['raided', 'raid_result', 'death_star_result', 'strategic_intercepted'] as const)(
    'opens the exact fight a %s notification is about',
    async (kind) => {
      const { onOpen } = mount([notification(kind)]);
      await openSheet();
      await userEvent.click(screen.getByRole('button', { name: 'Open related report' }));

      expect(onOpen).toHaveBeenCalledWith('report', 'battles', `mission-${kind}`, undefined);
    },
  );

  /** A probe report is a reading, not a fight: the battle list has nothing to open. */
  it('carries no fight identity off the probe shelf', async () => {
    const { onOpen } = mount([notification('probe_report')]);
    await openSheet();
    await userEvent.click(screen.getByRole('button', { name: 'Open related report' }));

    expect(onOpen).toHaveBeenCalledWith('intel', 'probes', undefined, undefined);
  });

  it('passes no shelf where the panel is the whole answer', async () => {
    const { onOpen } = mount([notification('incoming_fleet')]);
    await openSheet();
    await userEvent.click(screen.getByRole('button', { name: 'Open related report' }));

    expect(onOpen).toHaveBeenCalledWith('planet', undefined, undefined, undefined);
  });

  /**
   * The row has to be readable as well as routable. A destination on a kind this
   * build renders as nothing would be a door with no handle drawn on it.
   */
  it('renders a sentence for every kind it routes', () => {
    for (const kind of EVERY_KIND) {
      expect(
        describeNotification(notification(kind), Date.parse('2026-08-26T12:05:00.000Z')),
        `${kind} renders nothing`,
      ).not.toBeNull();
    }
  });

  /** A kind from a newer server has no door, and must not crash the list. */
  it('leaves a kind this build has never heard of alone', () => {
    const { onOpen } = mount([
      { id: 'x', kind: 'season_ended', payload: {}, seen: false, at: new Date() },
    ]);
    expect(DESTINATION.season_ended).toBeUndefined();
    expect(onOpen).not.toHaveBeenCalled();
  });
});


/**
 * WHICH TAB THE PLANET SHEET OPENS ON, AND WHY IT WAS NOT THE SAME ONE TWICE.
 * D183, owner report: *"Gezegenime tıklayınca açılan menü üretim tab'ı ile
 * açılsın. Şuanda kafasına göre takılıyor. Bir başka açılıyor bir başka."*
 *
 * D170 already made Production the default and let a CALLER name a tab instead —
 * a research requirement pointing at the Core, an Intel screen pointing at the
 * orbit. That request was cleared when the panel closed, and only then: a reader
 * who went from Intel's "install a Telescope" to the Signals shelf and then tapped
 * a world of their own never passed through `null`, so the orbit request was still
 * standing and the sheet opened on a tab nobody had asked for that time.
 *
 * A REQUEST BELONGS TO THE PANEL IT WAS MADE FOR. Anywhere else it is stale, and a
 * default that is only sometimes the default is not a default — it is the guessing
 * D170 removed, arriving through a different door.
 */
describe('a requested planet tab', () => {
  it('is kept only while the planet sheet is the panel it was made for', () => {
    expect(keepsPlanetGroup('planet')).toBe(true);
  });

  it('is dropped by every other shelf, and by closing', () => {
    for (const panel of ['intel', 'report', 'research', 'chronicle', 'clan', null] as const) {
      expect(keepsPlanetGroup(panel), String(panel)).toBe(false);
    }
  });
});

/**
 * THE MENU AND THE DISC MUST NAME THE SAME THING. D183 · D97.
 *
 * A mark is about a COMMANDER; the world in it is only where the press landed, so
 * `rivalSlotOf` draws the reticle on every world that commander controls and
 * follows them when a marked colony changes hands. The menu row was resolving the
 * mark by its anchor WORLD instead, which splits the two apart in exactly the case
 * D97 exists for: capture the anchor and the row names its new owner — somebody the
 * commander never marked — while the disc correctly marks the original commander's
 * remaining worlds.
 *
 * AND "LOST" IS ABOUT THE COMMANDER TOO. A mark is lost when none of that
 * commander's worlds are on the caller's disc, not when one particular world is
 * missing from it.
 */
describe('resolving a rival mark for the menu', () => {
  const world = (id: string, playerId: string | null, name: string) => ({
    id,
    name,
    owner: playerId === null ? 'Neutral' : `Commander ${playerId}`,
    ...(playerId === null
      ? { controller: { kind: 'NEUTRAL' as const, tier: 1 as const } }
      : { controller: { kind: 'PLAYER' as const, playerId, displayName: `Commander ${playerId}` } }),
  });

  it('names the marked commander, not whoever holds the anchor world now', () => {
    const rows = rivalMenuRows(
      [{ planetId: 'taken', playerId: 'sable', slot: 0 }],
      [world('taken', 'nova', 'Grimhold'), world('their-colony', 'sable', 'Orrery-8')],
    );
    expect(rows).toEqual([
      { planetId: 'their-colony', slot: 0, owner: 'Commander sable', name: 'Orrery-8', lost: false },
    ]);
  });

  it('prefers the world the mark was placed on while it is still theirs', () => {
    const rows = rivalMenuRows(
      [{ planetId: 'their-capital', playerId: 'sable', slot: 1 }],
      [world('their-colony', 'sable', 'Orrery-8'), world('their-capital', 'sable', 'Bastion')],
    );
    expect(rows[0]).toMatchObject({ planetId: 'their-capital', name: 'Bastion' });
  });

  it('is lost only when none of that commander’s worlds are on the disc', () => {
    const rows = rivalMenuRows(
      [{ planetId: 'gone', playerId: 'sable', slot: 2 }],
      [world('mine', 'me', 'Kestrel-12')],
    );
    expect(rows[0]).toMatchObject({ planetId: 'gone', slot: 2, lost: true });
  });

  /** A neutral world names no commander, so it can never satisfy a mark. */
  it('does not resolve a mark against a caretaker world', () => {
    const rows = rivalMenuRows(
      [{ planetId: 'gone', playerId: 'sable', slot: 0 }],
      [world('neutral', null, 'Waypoint')],
    );
    expect(rows[0]?.lost).toBe(true);
  });

  it('keeps the marks in slot order, so the legend never reshuffles', () => {
    const rows = rivalMenuRows(
      [
        { planetId: 'b', playerId: 'two', slot: 3 },
        { planetId: 'a', playerId: 'one', slot: 0 },
      ],
      [world('a', 'one', 'A'), world('b', 'two', 'B')],
    );
    expect(rows.map((row) => row.slot)).toEqual([0, 3]);
  });
});
