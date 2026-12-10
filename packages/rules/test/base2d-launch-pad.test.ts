import { describe, expect, it } from 'vitest';
import {
  ASTERA_BUILDINGS, LAUNCH_PAD_LEVELS, capTaken, cargoHold, isAsteraBuilding, limitAt, spanOf, templateBase,
} from '../src/base2d/index.js';

/**
 * THE CARGO ROCKET AND ITS LAUNCH PAD (owner 2026-12-04, L10; notebook §11.x K1–K7). Loot rides home in the rocket:
 * what it holds is what comes home, the rest stays with the defender. One pad a base, a level a Command Center level.
 */
describe('the launch pad', () => {
  it('is one of Astera’s own buildings, 3×3, ten levels, each at its own Command Center level', () => {
    expect(isAsteraBuilding('LAUNCH_PAD')).toBe(true);
    expect(spanOf('LAUNCH_PAD')).toEqual({ w: 3, h: 3 });
    expect(LAUNCH_PAD_LEVELS.map((l) => l.km)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(LAUNCH_PAD_LEVELS.every((l) => l.resource === 'ALLOY' && l.cost > 0 && l.seconds > 0)).toBe(true);
    expect(ASTERA_BUILDINGS.LAUNCH_PAD.levels).toBe(LAUNCH_PAD_LEVELS);
    expect(limitAt('LAUNCH_PAD', 1)).toBe(1);
  });

  it('stands in every ready base from the first level', () => {
    for (let km = 1; km <= 10; km++) expect(templateBase(km, 7).filter((i) => i.type === 'LAUNCH_PAD')).toHaveLength(1);
  });
});

describe('what the rocket holds', () => {
  it('holds each resource up to its level’s figure (K1)', () => {
    expect(cargoHold(0)).toEqual({ ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 });
    expect(cargoHold(1)).toEqual({ ALLOY: 1_000, CRYSTAL: 1_000, DEUTERIUM: 20 });
    expect(cargoHold(4)).toEqual({ ALLOY: 100_000, CRYSTAL: 100_000, DEUTERIUM: 100 });
    expect(cargoHold(10)).toEqual({ ALLOY: 650_000, CRYSTAL: 650_000, DEUTERIUM: 6_000 });
    expect(cargoHold(11)).toEqual(cargoHold(10));
  });

  it('leaves a haul that fits as it is', () => {
    const taken = { perBuilding: { a: { ALLOY: 300, CRYSTAL: 200 }, b: { DEUTERIUM: 5 } }, total: { ALLOY: 300, CRYSTAL: 200, DEUTERIUM: 5 } };
    expect(capTaken(taken, cargoHold(1))).toEqual(taken);
  });

  it('cuts a haul that does not fit to the hold, each building’s share alike, and the defender loses only that', () => {
    const taken = {
      perBuilding: { a: { ALLOY: 3_000, CRYSTAL: 500 }, b: { ALLOY: 1_000, DEUTERIUM: 50 }, c: { ALLOY: 1 } },
      total: { ALLOY: 4_001, CRYSTAL: 500, DEUTERIUM: 50 },
    };
    const cut = capTaken(taken, cargoHold(1));
    expect(cut.total.ALLOY).toBeLessThanOrEqual(1_000);
    expect(cut.total.ALLOY).toBeGreaterThan(990);
    expect(cut.total.CRYSTAL).toBe(500);
    expect(cut.total.DEUTERIUM).toBeLessThanOrEqual(20);
    for (const r of ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const) {
      expect(Object.values(cut.perBuilding).reduce((n, a) => n + (a[r] ?? 0), 0)).toBe(cut.total[r]);
    }
    expect(cut.perBuilding.a?.ALLOY).toBeGreaterThan(cut.perBuilding.b?.ALLOY ?? 0);
  });

  it('carries nothing with no pad', () => {
    const taken = { perBuilding: { a: { ALLOY: 10 } }, total: { ALLOY: 10, CRYSTAL: 0, DEUTERIUM: 0 } };
    expect(capTaken(taken, cargoHold(0)).total).toEqual({ ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 });
  });
});
