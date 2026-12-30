import { describe, expect, it } from 'vitest';
import {
  MOTHER_SHIP, PIRATE_FILL, PIRATE_GAP_MS, PIRATE_REACH_MINUTES, PIRATE_STAY_MS, PIRATE_STRENGTHS, SHIPS, SHIP_TYPES, armyCapacity, cargoHold, isPirateName, kmPenaltyPercent, lootTaken,
  neutralFleet, neutralNumber, pirateFleet, pirateLoot, pirateName, piratePlace, pirateRoll, pirateStrengthFor, templateBase,
} from '../src/base2d/index.js';
import { UNAIDED, distance, fleetTravelExact } from '../src/index.js';

const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 13);
const KMS = [2, 3, 4, 5, 6, 7];

/** docs/v2-buyume/faz-10-korsan-filosu.md §2 "Güçler", "Ganimet", "Zamanlama". */
describe('the roaming pirate fleet', () => {
  it('small is KM 2–3, medium KM 4–5, large KM 6–7, both levels of each coming up', () => {
    const seen = (s: (typeof PIRATE_STRENGTHS)[number]) => [...new Set(SEEDS.map((seed) => pirateRoll(s, seed).km))].sort((a, b) => a - b);
    expect(PIRATE_STRENGTHS.map(seen)).toEqual([[2, 3], [4, 5], [6, 7]]);
    expect([1, 2, 3, 4, 5, 6, 7, 10].map(pirateStrengthFor)).toEqual(['SMALL', 'SMALL', 'SMALL', 'MEDIUM', 'MEDIUM', 'LARGE', 'LARGE', 'LARGE']);
  });

  it('stays two to four hours and leaves its place empty for one to three, whole minutes, the same for the same seed', () => {
    for (const s of PIRATE_STRENGTHS) for (const seed of SEEDS) {
      const roll = pirateRoll(s, seed);
      expect(roll.stayMs).toBeGreaterThanOrEqual(PIRATE_STAY_MS.min);
      expect(roll.stayMs).toBeLessThanOrEqual(PIRATE_STAY_MS.max);
      expect(roll.gapMs).toBeGreaterThanOrEqual(PIRATE_GAP_MS.min);
      expect(roll.gapMs).toBeLessThanOrEqual(PIRATE_GAP_MS.max);
      expect(roll.stayMs % 60_000).toBe(0);
      expect(pirateRoll(s, seed)).toEqual(roll);
    }
    expect(new Set(SEEDS.map((seed) => pirateRoll('SMALL', seed).stayMs)).size).toBeGreaterThan(20);
  });

  it('brings only ships a base of its level can build, within its share of that base\'s hangars', () => {
    for (const km of KMS) for (const seed of SEEDS.slice(0, 20)) {
      const fleet = pirateFleet(km, seed);
      const room = armyCapacity(templateBase(km, seed).flatMap((i) => (i.kind === 'BUILDING' ? [{ id: i.id, type: i.type, level: i.level }] : [])));
      const housed = fleet.reduce((sum, s) => sum + SHIPS[s.ship].housing, 0);
      expect(fleet.length).toBeGreaterThan(0);
      expect(fleet.every((s) => SHIPS[s.ship].unlockKm <= km && s.hpLost === 0)).toBe(true);
      expect(housed).toBeLessThanOrEqual(room * PIRATE_FILL[km]!);
      // What is left over is less than its largest ship: a small fleet comes in coarse steps.
      expect(housed).toBeGreaterThan(room * PIRATE_FILL[km]! - Math.max(...SHIP_TYPES.filter((s) => SHIPS[s].unlockKm <= km).map((s) => SHIPS[s].housing)));
    }
  });

  it('is the abandoned bases\' own mix: the same types at the same levels, half the largest with Hooks', () => {
    for (const km of [2, 5, 7]) for (const seed of SEEDS.slice(0, 12)) {
      const kinds = (ships: readonly { ship: string; level: number }[]) => new Set(ships.map((s) => `${s.ship}${String(s.level)}`));
      const base = kinds(neutralFleet(km, seed).flatMap((h) => h.ships));
      for (const k of base) expect(kinds(pirateFleet(km, seed)), `KM ${String(km)} ${k}`).toContain(k);
    }
    const hooks = SEEDS.map((seed) => pirateFleet(7, seed).some((s) => s.ship === 'HOOK'));
    expect(hooks).toContain(true);
    expect(hooks).toContain(false);
  });

  /** Owner 2026-12-29: "Üslerin tam dolu hali kadar kaynak vermesin." */
  it('its mother ship drops its own hold, no more than the rocket of a base its level carries, and gives a bigger commander less', () => {
    const hold = { 2: [2_000, 30], 3: [13_000, 50], 4: [30_000, 90], 5: [65_000, 150], 6: [85_000, 200], 7: [130_000, 300] } as const;
    for (const km of [2, 3, 4, 5, 6, 7] as const) {
      const [metal, deuterium] = hold[km], full = { ALLOY: metal, CRYSTAL: metal, DEUTERIUM: deuterium };
      expect(pirateLoot(km, km).total).toEqual(full);
      expect(pirateLoot(km, km - 1).total).toEqual(full);
      for (const r of ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const) expect(full[r], `KM ${String(km)} ${r}`).toBeLessThanOrEqual(cargoHold(km)[r]);
      expect(pirateLoot(km, km + 2).total.ALLOY).toBe(Math.floor((metal * kmPenaltyPercent(km + 2, km)) / 100));
    }
    const table = pirateLoot(4, 4);
    expect(lootTaken(table, { [MOTHER_SHIP]: 1 }).total).toEqual(table.total);
    expect(lootTaken(table, { [MOTHER_SHIP]: 0 }).total).toEqual({ ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 });
  });

  /** v1's rule, kept (owner 2026-12-29): the loot follows what the pirates' own ships cost, so it never runs away from the fight. */
  it('carries more than its own ships cost, up to five times its own ships cost', () => {
    for (const km of KMS) {
      const cost = SEEDS.map((seed) => pirateFleet(km, seed).reduce((sum, s) => { const c = SHIPS[s.ship].trainCost[s.level - 1]!; return sum + c.ALLOY + c.CRYSTAL; }, 0));
      const { ALLOY, CRYSTAL } = pirateLoot(km, km).total, times = (ALLOY + CRYSTAL) / (cost.reduce((a, b) => a + b, 0) / cost.length);
      expect(times, `KM ${String(km)}`).toBeGreaterThan(1.2);
      expect(times, `KM ${String(km)}`).toBeLessThan(5);
    }
  });

  it('stands within half an hour\'s flight of most of its own strength\'s commanders', () => {
    const at = (x: number) => ({ x, y: 0, z: 0 });
    const far = (() => { let d = 100; while (fleetTravelExact(d, { BULWARK: 1 }, UNAIDED) < 4 * PIRATE_REACH_MINUTES) d *= 1.2; return d; })();
    const free = [{ id: 'near', ...at(0) }, { id: 'far', ...at(far) }];
    // Three small commanders at one end, more large ones at the other: each strength is drawn to its own.
    const commanders = [...[0, 10, 20].map((x) => ({ at: at(x), km: 3 })), ...[0, 10, 20, 30].map((x) => ({ at: at(far + x), km: 7 }))];
    for (const seed of SEEDS.slice(0, 10)) {
      expect(piratePlace(free, commanders, 'SMALL', seed)?.id).toBe('near');
      expect(piratePlace(free, commanders, 'LARGE', seed)?.id).toBe('far');
    }
    const slot = piratePlace(free, commanders, 'SMALL', 1)!;
    expect(commanders.filter((c) => c.km === 3 && fleetTravelExact(distance(c.at, slot), { BULWARK: 1 }, UNAIDED) <= PIRATE_REACH_MINUTES).length).toBe(3);
  });

  it('finds a place with nobody of its strength, with nobody at all and on scattered worlds; none when no address is free', () => {
    const free = [{ x: 0, y: 0, z: 0 }, { x: 5_000_000, y: 0, z: 0 }];
    expect(piratePlace(free, [], 'LARGE', 5)).not.toBeNull();
    expect(piratePlace(free, [{ at: { x: 0, y: 0, z: 0 }, km: 2 }], 'LARGE', 5)).toBe(free[0]);
    expect(piratePlace(free, [{ at: { x: 2_000_000, y: 0, z: 0 }, km: 6 }], 'LARGE', 5)).not.toBeNull();
    expect(piratePlace([], [], 'SMALL', 5)).toBeNull();
  });

  it('is told apart by its stored name, never taken for an abandoned base', () => {
    expect(isPirateName(pirateName(12))).toBe(true);
    expect(isPirateName('Neutral T1-07')).toBe(false);
    expect(neutralNumber(pirateName(12))).toBeNull();
  });
});
