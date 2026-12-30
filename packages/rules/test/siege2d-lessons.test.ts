import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { SHIPS, armyCapacity, cargoHold, clanHangarCapacity, starterBase, takeCapsules, validateLayout } from '../src/base2d/index.js';
import {
  BASE_SIDES, BATTLE_ENGINE, LESSON, LESSON_IDS, formationPlaces, isLesson, lessonReward, lessonSetup, lessonStates, validateBattle, type LessonId,
} from '../src/siege2d/index.js';
import { FIRST_SIDE, HANDS, LEARNER, THOUGHTLESS, begin, nudged, played } from './lessonPlays.js';

/**
 * THE TEACHING BATTLES (v2 growth phase 11). Six bases, each asking for one thing: played without a thought it is lost,
 * played with that one thing right it is won. `tools/lesson-difficulty.ts` prints the same figures with what beat the player.
 */
const setups = LESSON_IDS.map(lessonSetup);

describe('a lesson\'s battle', () => {
  it('stands on a lawful layout with its home fleet in hangars that hold it', () => {
    for (const { id, km, layout, held } of setups) {
      expect(validateLayout(layout, km), id).toEqual({ ok: true });
      for (const { buildingId, ships } of held) {
        const at = layout.flatMap((i) => (i.kind === 'BUILDING' && i.id === buildingId ? [i] : []));
        expect(ships.reduce((n, s) => n + SHIPS[s.ship].housing, 0), `${id} ${buildingId}`).toBeLessThanOrEqual(armyCapacity(at) + clanHangarCapacity(at));
      }
    }
  });

  it('lends ships and capsules a raid may bring, all of them placed by the standard line-up', () => {
    for (const { id, fleet, held, capsules } of setups) {
      for (const s of [...fleet, ...held.flatMap((h) => h.ships)]) expect(s.level >= 1 && s.level <= SHIPS[s.ship].maxLevel && s.hpLost === 0, `${id} ${s.ship}`).toBe(true);
      expect(takeCapsules({ ...starterBase(0), capsules }, capsules), id).toMatchObject({ ok: true });
      expect(validateBattle([{ tick: 0, side: FIRST_SIDE, places: formationPlaces(fleet, 'STANDARD', 'ATTACK') }], fleet, capsules, held), id).toEqual({ ok: true });
    }
  });

  it('is the same battle every time it is asked for and fought', () => {
    for (const id of LESSON_IDS) {
      expect(lessonSetup(id)).toBe(lessonSetup(id));
      expect(played(id, LEARNER[id], 3), id).toEqual(played(id, LEARNER[id], 3));
    }
  });

  /** The server fights a result again on its own setup: a setup changed under a page still open would refuse what that page won. */
  it('is the battle that was measured', () => {
    const print = (o: unknown): string => createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, 12);
    expect(Object.fromEntries(setups.map((s) => [s.id, print(s)]))).toEqual({
      TWO_BATTERIES: '16bcdccbe396',
      HAIL: '04afb2085bb2',
      MENDERS: '89eed00536df',
      LONE_TOWER: '9d995ea3600d',
      // Set anew for engine v5.1 (2026-12-29): one gun a level lower, the lent Bulwarks a level higher.
      CAULDRON: '3e9a72d6605e',
      STRONGHOLD: '56d95d5c4def',
    });
  });
});

describe('the order and the pay', () => {
  it('opens one after another, and a passed one stays open', () => {
    expect(lessonStates(new Map())).toEqual(['open', 'locked', 'locked', 'locked', 'locked', 'locked']);
    expect(lessonStates(new Map<LessonId, boolean>([['TWO_BATTERIES', false], ['HAIL', true]]))).toEqual(['passed', 'claimed', 'open', 'locked', 'locked', 'locked']);
    expect(lessonStates(new Map(LESSON_IDS.map((id) => [id, true])))).toEqual(LESSON_IDS.map(() => 'claimed'));
  });

  it('pays 15 % of the rocket\'s hold in the two metals, and 2, 2, 3, 3, 5, 5 gems', () => {
    expect(LESSON_IDS.map((id) => LESSON.gems[id])).toEqual([2, 2, 3, 3, 5, 5]);
    const { econ } = starterBase(0);
    const at = (level: number) => lessonReward('HAIL', { ...econ, buildings: [{ id: 'pad', type: 'LAUNCH_PAD', level, x: 3, y: 3, kind: 'BUILDING' }] } as never);
    for (const level of [1, 4, 8]) {
      const hold = cargoHold(level);
      expect(at(level), `rocket ${String(level)}`).toEqual({ alloy: Math.floor(hold.ALLOY * 0.15), crystal: Math.floor(hold.CRYSTAL * 0.15), gems: 2 });
    }
    // A base without a rocket yet, or with its first still going up, is paid as with the smallest.
    expect(lessonReward('HAIL', { ...econ, buildings: [] })).toEqual(at(1));
    expect(at(0)).toEqual(at(1));
  });

  it('knows its own ids', () => {
    expect(LESSON_IDS.every(isLesson)).toBe(true);
    expect(isLesson('OPEN_GATE')).toBe(false);
    expect(isLesson('toString')).toBe(false);
  });
});

/** The bounds hold for one engine: a new one is measured again (`node tools/heavy.mjs node_modules/.bin/tsx tools/lesson-difficulty.ts`), a lesson that fails is built anew. v5.2 fights a lesson as v5.1 did: no Commander Ship flies in one. */
const MEASURED_ON = 'v5.2';
const RUNS = 100;
/** The first three end within this for the learner. */
const SHORT: readonly LessonId[] = LESSON_IDS.slice(0, 3);
const SHORT_S = 90;

describe(`measured on ${MEASURED_ON}, ${String(RUNS)} battles with the ships a little shifted`, () => {
  it('is the engine in play', () => { expect(BATTLE_ENGINE).toBe(MEASURED_ON); });

  it('shifts ships, never out of a lawful line-up', () => {
    for (const { fleet, held, capsules } of setups) {
      const std = formationPlaces(fleet, 'STANDARD', 'ATTACK');
      expect(nudged(fleet, std, 0)).toEqual(std);
      expect(nudged(fleet, std, 1)).not.toEqual(std);
      for (let run = 1; run <= 20; run++) expect(validateBattle([{ tick: 0, side: 'E', places: nudged(fleet, std, run) }], fleet, capsules, held)).toEqual({ ok: true });
    }
  });

  for (const id of LESSON_IDS) {
    it(`${id}: without a thought at most 30 pass, with the one thing right at least 85`, { timeout: 180_000 }, () => {
      const run = (play: typeof THOUGHTLESS) => Array.from({ length: RUNS }, (_, k) => played(id, play, k));
      const plain = run(THOUGHTLESS), learnt = run(LEARNER[id]);
      expect(plain.filter((r) => r.stars > 0).length, 'thoughtless').toBeLessThanOrEqual(30);
      expect(learnt.filter((r) => r.stars > 0).length, 'learner').toBeGreaterThanOrEqual(85);
      if (SHORT.includes(id)) expect(learnt.map((r) => r.ticks).sort((a, b) => a - b)[RUNS / 2]! / 30, 'median seconds').toBeLessThanOrEqual(SHORT_S);
    });
  }

  /** The phone has no standard line-up: every ship is set down by hand, so a careless hand may not pass either. */
  it('is not won by a careless hand', { timeout: 180_000 }, () => {
    for (const id of LESSON_IDS) for (const [hand, play] of Object.entries(HANDS)) {
      expect(Array.from({ length: 30 }, (_, run) => played(id, play, run)).filter((r) => r.stars > 0).length, `${id} ${hand}`).toBeLessThanOrEqual(9);
      const { places, ...one } = LEARNER[id];
      if (!places) expect(Array.from({ length: 10 }, (_, run) => played(id, { ...one, ...play }, run)).filter((r) => r.stars > 0).length, `${id} ${hand}, the one thing right`).toBeGreaterThanOrEqual(8);
    }
  });

  it('is no walk-over from another side where the side is not the thing', { timeout: 60_000 }, () => {
    for (const id of LESSON_IDS) {
      if (id === 'TWO_BATTERIES') continue;
      for (const side of BASE_SIDES) expect(Array.from({ length: 10 }, (_, run) => played(id, { side }, run)).filter((r) => r.stars > 0).length, `${id} from ${side}`).toBeLessThanOrEqual(5);
    }
  });

  it('starts from what it is given', () => { expect(begin('HAIL', THOUGHTLESS, 0).battle.side).toBe(FIRST_SIDE); });
});
