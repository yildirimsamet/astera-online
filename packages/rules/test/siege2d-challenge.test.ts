import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  MODULE_MAX_LEVEL, SHIPS, SHIP_TYPES, armyCapacity, clanHangarCapacity, starterBase, takeCapsules, validateLayout, wornModules, type ShipType, type WornModule,
} from '../src/base2d/index.js';
import {
  CHALLENGE, CHALLENGE_IDS, battleResult, challengeFleet, challengeGems, challengeOf, challengeSetup, challengeWeek, challengeWindow, compareChallenge, createBattle,
  stepBattle, type BaseSide, type ChallengeId, type ChallengePick, type ChallengeScore, type ChallengeSetup,
} from '../src/siege2d/index.js';
import { homeLine } from './homeLine.js';

/**
 * THE WEEKLY CHALLENGE (C1). Every commander fights the same base with a loaned fleet; these are the pure rules: when a
 * week turns, what it holds, which fleet a pick makes, who ranks above whom and what the rank pays.
 */
const HOUR = 3_600_000;

describe('the challenge week', () => {
  it('turns at its own millisecond, on Monday 06:00 UTC', () => {
    const turn = CHALLENGE.epochMs + CHALLENGE.weekMs;
    expect(challengeWeek(CHALLENGE.epochMs)).toBe(1);
    expect(challengeWeek(turn - 1)).toBe(1);
    expect(challengeWeek(turn)).toBe(2);
    expect(challengeWeek(challengeWindow(60).startsAt - 1)).toBe(59);
    expect(challengeWeek(challengeWindow(60).startsAt)).toBe(60);
    for (const week of [1, 2, 60]) {
      const start = new Date(challengeWindow(week).startsAt);
      expect([start.getUTCDay(), start.getTime() % (24 * HOUR)], `week ${String(week)}`).toEqual([1, 6 * HOUR]);
    }
  });

  it('is week 1 before the first one starts', () => {
    expect(challengeWeek(CHALLENGE.epochMs - 1)).toBe(1);
    expect(challengeWeek(CHALLENGE.epochMs - 10 * CHALLENGE.weekMs)).toBe(1);
    expect(challengeWeek(0)).toBe(1);
  });

  it('leaves no gap between two weeks', () => {
    expect(challengeWindow(1).startsAt).toBe(CHALLENGE.epochMs);
    for (let week = 1; week <= 60; week++) expect(challengeWindow(week).endsAt).toBe(challengeWindow(week + 1).startsAt);
  });
});

describe('what a week holds', () => {
  const setups = CHALLENGE_IDS.map(challengeSetup);
  /** The parts as the workshop would let the ship wear them: the same list back when every one is lawful. */
  const lawful = (ship: ShipType, worn: readonly WornModule[]): WornModule[] =>
    wornModules(ship, worn.map((m) => m.id), (id) => worn.find((m) => m.id === id)?.level ?? 0, MODULE_MAX_LEVEL);

  it('takes the bases in turn, sixteen weeks without a repeat', () => {
    expect(new Set(CHALLENGE_IDS).size).toBe(16);
    expect(Array.from({ length: 16 }, (_, k) => challengeOf(k + 1).id)).toEqual([...CHALLENGE_IDS]);
    expect([17, 32, 33].map((week) => challengeOf(week).id)).toEqual([CHALLENGE_IDS[0], CHALLENGE_IDS[15], CHALLENGE_IDS[0]]);
    expect(challengeOf(19)).toBe(challengeOf(3));
  });

  it('keeps the first eight weeks as they were announced', () => {
    expect(CHALLENGE_IDS.slice(0, 8)).toEqual(['OPEN_GATE', 'GUN_LINE', 'SWARM_NEST', 'IRON_WALL', 'BUNKER', 'MINEFIELD', 'WIDE_CITY', 'LAST_STAND']);
  });

  it('lends no two weeks the same types', () => {
    const types = setups.map((s) => s.ships.map((o) => o.ship).sort().join());
    expect(new Set(types).size).toBe(16);
  });

  it('stands on a lawful layout, KM 4 to 8', () => {
    for (const { id, km, layout } of setups) {
      expect(validateLayout(layout, km), id).toEqual({ ok: true });
      expect(km, id).toBeGreaterThanOrEqual(4);
      expect(km, id).toBeLessThanOrEqual(8);
    }
  });

  it('keeps its home fleet in hangars with room for it', () => {
    for (const { id, layout, held } of setups) {
      expect(new Set(held.map((h) => h.buildingId)).size, id).toBe(held.length);
      for (const { buildingId, ships } of held) {
        const at = layout.flatMap((i) => (i.kind === 'BUILDING' && i.id === buildingId ? [i] : []));
        const housing = ships.reduce((n, s) => n + SHIPS[s.ship].housing, 0);
        expect(housing, `${id} ${buildingId}`).toBeLessThanOrEqual(armyCapacity(at) + clanHangarCapacity(at));
      }
    }
  });

  it('lends five or six types at levels and with parts a ship can have', () => {
    for (const { id, ships, held, room } of setups) {
      expect([5, 6], id).toContain(new Set(ships.map((s) => s.ship)).size);
      expect(new Set(ships.map((s) => s.ship)).size, id).toBe(ships.length);
      expect(room, id).toBe(CHALLENGE.room);
      for (const s of [...ships, ...held.flatMap((h) => h.ships)]) {
        expect(Number.isInteger(s.level) && s.level >= 1 && s.level <= SHIPS[s.ship].maxLevel, `${id} ${s.ship} level ${String(s.level)}`).toBe(true);
        expect(lawful(s.ship, s.modules ?? []), `${id} ${s.ship}`).toEqual(s.modules ?? []);
      }
    }
  });

  it('gives capsules a raid may take', () => {
    for (const { id, capsules } of setups) expect(takeCapsules({ ...starterBase(0), capsules }, capsules), id).toMatchObject({ ok: true, taken: capsules });
  });

  it('lends every ship type in two weeks at least of each eight', () => {
    for (const round of [setups.slice(0, 8), setups.slice(8)])
      for (const ship of SHIP_TYPES) expect(round.filter((s) => s.ships.some((o) => o.ship === ship)).length, ship).toBeGreaterThanOrEqual(2);
  });

  /**
   * A change to a setup or to `templateBase` during a live week mixes two battles in one ranking: these pins say so.
   * Move one only for a base whose week is not running.
   * 2026-12-26 (engine v4.5): nine bases tuned again. OPEN_GATE's week runs until 2026-12-28 06:00 UTC: v4.5 is released after it.
   * 2026-12-26 (engine v5.0): twelve bases lend a Hook, a Mirror or a Colossus, and those that missed a rule were tuned again.
   * 2026-12-30 (engine v5.3): seven bases tuned again, none of them GUN_LINE, whose week runs until 2027-01-04 06:00 UTC. SWARM_NEST,
   * the next, is one of them: v5.3 is released as its week opens.
   * 2027-01-02 (engine v5.4): hidden BREAKER replaced with PLASMA in four future weeks (BUNKER, LAST_STAND, HIDDEN_FIRE, STORM_EYE).
   */
  it('is the same battle as when it was measured', () => {
    const print = (setup: ChallengeSetup): string => createHash('sha256').update(JSON.stringify(setup)).digest('hex').slice(0, 16);
    expect(Object.fromEntries(setups.map((s) => [s.id, print(s)]))).toEqual({
      OPEN_GATE: '0403e55eea04075e', GUN_LINE: '0e08cb0770be463a', SWARM_NEST: 'a4f2d5f163cc9ca2', IRON_WALL: 'c6e83d8c4e641ab2',
      BUNKER: '1c6448f3602a7a0b', MINEFIELD: 'f2b3858cd58adeac', WIDE_CITY: 'c721d5d4ff49af40', LAST_STAND: 'e5a10fe7fc5dff08',
      BACK_DOOR: 'f5036f91c6a116e4', SHELL_STORM: 'dbfab2c86514ffc4', LIGHT_FLEET: 'f9bf8d1574338754', UNDER_DOMES: '843327b822771eb4',
      HIDDEN_FIRE: 'f8a689ebf71e06bb', TWIN_FORTS: 'fedd4c92112c984e', NIGHT_WATCH: 'c0b56c16ce7e9ca4', STORM_EYE: '22cb4fb0bf6b17d7',
    });
  });
});

describe('the fleet a pick makes', () => {
  const setup: ChallengeSetup = {
    id: 'OPEN_GATE', km: 4, seed: 1, layout: [], held: [], formation: 'STANDARD', room: 20, capsules: {},
    ships: [{ ship: 'BULWARK', level: 3 }, { ship: 'SNIPER', level: 2, modules: [{ id: 'POWER_CORE', level: 2 }] }, { ship: 'SWARM', level: 1 }],
  };

  it('comes out of the setup, in its order, unhurt', () => {
    expect(challengeFleet(setup, { SWARM: 1, SNIPER: 2, BULWARK: 1 })).toEqual({ ok: true, fleet: [
      { ship: 'BULWARK', level: 3, hpLost: 0 },
      { ship: 'SNIPER', level: 2, hpLost: 0, modules: [{ id: 'POWER_CORE', level: 2 }] },
      { ship: 'SNIPER', level: 2, hpLost: 0, modules: [{ id: 'POWER_CORE', level: 2 }] },
      { ship: 'SWARM', level: 1, hpLost: 0 },
    ] });
  });

  it('refuses an empty pick and a ship that is not on loan; none of a type is as if absent', () => {
    expect(challengeFleet(setup, {})).toEqual({ ok: false, code: 'EMPTY' });
    expect(challengeFleet(setup, { BULWARK: 0, LANCER: 0 })).toEqual({ ok: false, code: 'EMPTY' });
    expect(challengeFleet(setup, { BULWARK: 1, LANCER: 1 })).toEqual({ ok: false, code: 'NOT_OFFERED' });
    expect(challengeFleet(setup, { BULWARK: 1, LANCER: 0 })).toMatchObject({ ok: true });
  });

  it('takes an exact fit and not one ship more', () => {
    expect(challengeFleet(setup, { BULWARK: 1, SNIPER: 5 })).toMatchObject({ ok: true });
    expect(challengeFleet(setup, { BULWARK: 1, SNIPER: 6 })).toEqual({ ok: false, code: 'NO_ROOM' });
    expect(challengeFleet(setup, { BULWARK: 4 })).toMatchObject({ ok: true });
    expect(challengeFleet(setup, { BULWARK: 5 })).toEqual({ ok: false, code: 'NO_ROOM' });
  });

  it('refuses a count that is no count, a huge one at once', () => {
    for (const n of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 1e9, Number.MAX_SAFE_INTEGER, 1e300]) {
      expect(challengeFleet(setup, { BULWARK: n }), String(n)).toEqual({ ok: false, code: 'BAD_COUNT' });
      expect(challengeFleet(setup, { SNIPER: 1, LANCER: n }), `${String(n)} not on loan`).toEqual({ ok: false, code: 'BAD_COUNT' });
    }
  });
});

describe('ranking and reward', () => {
  const score = (stars: number, percent: number, ticks: number): ChallengeScore => ({ stars, percent, ticks });

  it('ranks by stars, then destruction, then the clock', () => {
    expect(compareChallenge(score(2, 60, 5000), score(1, 99, 100))).toBeLessThan(0);
    expect(compareChallenge(score(1, 99, 100), score(2, 60, 5000))).toBeGreaterThan(0);
    expect(compareChallenge(score(2, 70, 5000), score(2, 60, 100))).toBeLessThan(0);
    expect(compareChallenge(score(2, 60, 100), score(2, 70, 5000))).toBeGreaterThan(0);
    expect(compareChallenge(score(2, 70, 100), score(2, 70, 101))).toBeLessThan(0);
    expect(compareChallenge(score(2, 70, 101), score(2, 70, 100))).toBeGreaterThan(0);
    expect(compareChallenge(score(2, 70, 100), score(2, 70, 100))).toBe(0);
  });

  it('pays from one star, the first three ranks more', () => {
    expect([1, 2, 3, 4, null].map((rank) => challengeGems(rank, 1))).toEqual([60, 40, 30, 10, 10]);
    expect(challengeGems(1, 3)).toBe(60);
    expect(challengeGems(1, 0)).toBe(0);
    expect(challengeGems(null, 0)).toBe(0);
  });
});

/**
 * Fleets `tools/challenge-difficulty.ts` found: two plans that take a base whole, and the best single type, which does not.
 * Found anew for ten bases on engine v5.1 (2026-12-29), whose guns are a little stronger.
 */
describe('every base has two answers, and no single type is one', () => {
  type Plan = readonly [side: BaseSide, pick: ChallengePick];
  const FOUGHT: Readonly<Record<ChallengeId, { wins: Readonly<Record<string, Plan>>; alone: Plan }>> = {
    OPEN_GATE: { wins: { hunters: ['S', { SHIELD: 3, HUNTER: 15 }], shells: ['N', { SHIELD: 3, SNIPER: 5, BOMBER: 10 }] }, alone: ['E', { HUNTER: 20 }] },
    GUN_LINE: { wins: { rush: ['E', { GUARDIAN: 8, HUNTER: 6 }], duel: ['S', { SHIELD: 3, SNIPER: 15 }] }, alone: ['E', { GUARDIAN: 12 }] },
    SWARM_NEST: { wins: { shells: ['S', { BOMBER: 8, SHIELD: 4, VORTEX: 2 }], wall: ['W', { SHIELD: 6, BOMBER: 10 }] }, alone: ['W', { BULWARK: 12 }] },
    IRON_WALL: { wins: { snipers: ['E', { BULWARK: 3, SNIPER: 15 }], wall: ['S', { BULWARK: 6, SNIPER: 10 }] }, alone: ['E', { SNIPER: 20 }] },
    BUNKER: { wins: { wall: ['E', { SHIELD: 3, BOMBER: 8, EMP: 2, REPAIR: 2 }], shells: ['E', { BOMBER: 10, LANCER: 2, EMP: 2, REPAIR: 2 }] }, alone: ['S', { EMP: 12 }] },
    MINEFIELD: { wins: { snipers: ['S', { SNIPER: 16, BULWARK: 2 }], drones: ['W', { SWARM: 10, BULWARK: 2, REPAIR: 2 }] }, alone: ['W', { SWARM: 15 }] },
    WIDE_CITY: { wins: { hunters: ['E', { HUNTER: 16, GUARDIAN: 2 }], mirrors: ['N', { MIRROR: 7, SWARM: 4 }] }, alone: ['W', { SWARM: 15 }] },
    LAST_STAND: { wins: { snipers: ['S', { SNIPER: 13, BULWARK: 2, EMP: 2 }], wall: ['S', { BULWARK: 6, SNIPER: 10 }] }, alone: ['W', { EMP: 12 }] },
    BACK_DOOR: { wins: { snipers: ['S', { MIRROR: 3, SNIPER: 14 }], drones: ['S', { SWARM: 7, MIRROR: 5 }] }, alone: ['E', { SWARM: 15 }] },
    SHELL_STORM: { wins: { hunters: ['N', { GUARDIAN: 3, HUNTER: 15 }], shields: ['N', { SHIELD: 2, HUNTER: 16 }] }, alone: ['N', { GUARDIAN: 12 }] },
    LIGHT_FLEET: { wins: { hunters: ['W', { HUNTER: 15, REPAIR: 3 }], shells: ['W', { BOMBER: 15, REPAIR: 3 }] }, alone: ['W', { BOMBER: 20 }] },
    UNDER_DOMES: { wins: { drones: ['E', { SWARM: 10, BULWARK: 2, REPAIR: 2 }], hunters: ['S', { HUNTER: 11, SWARM: 4, REPAIR: 2 }] }, alone: ['S', { HUNTER: 20 }] },
    HIDDEN_FIRE: { wins: { snipers: ['E', { SHIELD: 4, SNIPER: 12 }], shells: ['S', { SHIELD: 3, SNIPER: 8, BOMBER: 7 }] }, alone: ['W', { SNIPER: 20 }] },
    TWIN_FORTS: { wins: { hunters: ['W', { HUNTER: 15, SHIELD: 3 }], wall: ['E', { SHIELD: 6, BOMBER: 10 }] }, alone: ['S', { HUNTER: 20 }] },
    NIGHT_WATCH: { wins: { domes: ['S', { GUARDIAN: 4, HUNTER: 12 }], hunters: ['S', { HUNTER: 16, SWARM: 3 }] }, alone: ['S', { SWARM: 15 }] },
    STORM_EYE: { wins: { shells: ['N', { BOMBER: 9, SHIELD: 4, EMP: 2 }], wall: ['N', { SHIELD: 5, BOMBER: 8, EMP: 2 }] }, alone: ['E', { BOMBER: 20 }] },
  };
  const starsOf = (id: ChallengeId, [side, pick]: Plan): number => {
    const setup = challengeSetup(id), made = challengeFleet(setup, pick);
    if (!made.ok) throw new Error(`${id}: ${made.code}`);
    const b = createBattle({ ...setup, fleet: made.fleet, plan: { side, places: homeLine(made.fleet) } });
    while (!b.finished) stepBattle(b);
    return battleResult(b).stars;
  };

  for (const id of CHALLENGE_IDS) {
    it(id, () => {
      const { wins, alone } = FOUGHT[id];
      expect(Object.keys(wins).length).toBe(2);
      for (const [name, plan] of Object.entries(wins)) expect(starsOf(id, plan), name).toBe(3);
      expect(starsOf(id, alone), 'alone').toBeLessThan(3);
    });
  }
});
