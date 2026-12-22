import { describe, expect, it } from 'vitest';
import { applyLootLoss, capTaken, kmPenaltyPercent, lootLost, lootTable, lootTaken, spreadLootPool } from '../src/base2d/loot.js';
import { settleBaseAt, stockOf, type BaseBuilding, type BaseState } from '../src/base2d/settle.js';

/**
 * v2 STEP 1.6 (plan §3.6; CoC 18.350.7 `townhall_levels.csv`). What an attacker can take:
 * a share of the stored pool (Command Center + storages, by the defender's KM, capped), half of
 * a refinery or extractor's stock and three quarters of a drill's (uncapped), all cut when the
 * attacker's Command Center is higher. Whole units only; the defender loses exactly what the
 * attacker gains.
 */
const H = 3_600_000;
const T0 = 1_000_000_000_000;
const base = (cc: number, buildings: BaseBuilding[], resources: BaseState['resources']): BaseState => ({
  buildings: [{ id: 'cc', type: 'COMMAND_CENTER', level: cc }, ...buildings], resources, gems: 0, boostUntil: 0, settledAt: T0,
});

describe('base2d loot', () => {
  it('cuts loot when the attacker’s Command Center is higher: 100 / 80 / 50 / 25 / 5 %', () => {
    expect([[5, 5], [5, 7], [6, 5], [7, 5], [8, 5], [9, 5], [10, 1]].map(([a, d]) => kmPenaltyPercent(a!, d!)))
      .toEqual([100, 100, 80, 50, 25, 5, 5]);
  });

  it('splits the stored pool over the Command Center and storages by capacity and offers the KM share of each', () => {
    const t = lootTable(base(1, [{ id: 'gs', type: 'ALLOY_STORAGE', level: 1 }], { ALLOY: 1000, CRYSTAL: 500, DEUTERIUM: 0 }), 1);
    expect(t.perBuilding.cc).toEqual({ ALLOY: 100, CRYSTAL: 100 });   // 500 of 1000 alloy (CC 1 and the storage hold 1 500 each), all 500 crystal; 20 %
    expect(t.perBuilding.gs).toEqual({ ALLOY: 100 });
    expect(t.total).toEqual({ ALLOY: 200, CRYSTAL: 100, DEUTERIUM: 0 });
  });

  it('caps the stored share at the KM cap, and leaves collector stock uncapped', () => {
    const storages: BaseBuilding[] = [1, 2, 3, 4].map((i) => ({ id: `gs${String(i)}`, type: 'ALLOY_STORAGE', level: 11 }));
    const t = lootTable(base(10, storages, { ALLOY: 8_000_000, CRYSTAL: 0, DEUTERIUM: 0 }), 10);
    expect(t.total.ALLOY).toBe(t.cap.ALLOY);
  });

  it('offers 50 % of a refinery’s stock and 75 % of a drill’s', () => {
    const s = settleBaseAt(base(7, [{ id: 'm', type: 'ALLOY_REFINERY', level: 1 }, { id: 'd', type: 'DEUTERIUM_DRILL', level: 4 }],
      { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }), T0 + 3 * H);
    expect(stockOf(s.buildings[1]!)).toBe(600);
    expect(stockOf(s.buildings[2]!)).toBe(60);
    const t = lootTable(s, 7);
    expect(t.perBuilding.m).toEqual({ ALLOY: 300 });
    expect(t.perBuilding.d).toEqual({ DEUTERIUM: 45 });
  });

  it('applies the KM penalty to every share', () => {
    const s = base(1, [{ id: 'gs', type: 'ALLOY_STORAGE', level: 1 }], { ALLOY: 1000, CRYSTAL: 0, DEUTERIUM: 0 });
    expect(lootTable(s, 3).total.ALLOY).toBe(100);                    // +2 KM → 50 %
  });

  /** D2-4 (owner 2026-12-22): 25 000 split over five containers paid 24 999. No unit is lost in a split. */
  it('loses no unit however many containers share a pool, a cap or the rocket’s hold', () => {
    const three: BaseBuilding[] = [1, 2, 3].map((i) => ({ id: `gs${String(i)}`, type: 'ALLOY_STORAGE', level: i }));
    const cc: BaseBuilding = { id: 'cc', type: 'COMMAND_CENTER', level: 2 };
    for (const pool of [25_000, 40_000, 99_999, 7]) {
      expect(spreadLootPool([cc, ...three], 2, { ALLOY: pool, CRYSTAL: 0, DEUTERIUM: 0 }, 2).total.ALLOY).toBe(pool);
      expect(spreadLootPool([cc, ...three], 2, { ALLOY: pool, CRYSTAL: 0, DEUTERIUM: 0 }, 4).total.ALLOY).toBe(Math.floor(pool / 2));
    }
    const s = base(2, three, { ALLOY: 7001, CRYSTAL: 0, DEUTERIUM: 0 });
    const t = lootTable(s, 2);
    expect(t.total.ALLOY).toBe(1400);                                 // 20 % of 7 001
    const all = lootTaken(t, { cc: 1, gs1: 1, gs2: 1, gs3: 1 });
    for (const hold of [1399, 1000, 13, 1]) {
      const carried = capTaken(all, { ALLOY: hold, CRYSTAL: 0, DEUTERIUM: 0 });
      expect(carried.total.ALLOY).toBe(hold);
      for (const [id, n] of Object.entries(carried.perBuilding)) expect(n.ALLOY).toBeLessThanOrEqual(all.perBuilding[id]!.ALLOY!);
      expect(s.resources.ALLOY - applyLootLoss(s, carried).resources.ALLOY).toBe(hold);
    }
  });

  it('takes loot in proportion to the damage done, and the defender loses exactly that', () => {
    const s = settleBaseAt(base(2, [{ id: 'gs', type: 'ALLOY_STORAGE', level: 1 }, { id: 'm', type: 'ALLOY_REFINERY', level: 1 }],
      { ALLOY: 3000, CRYSTAL: 0, DEUTERIUM: 0 }), T0 + H);
    const t = lootTable(s, 2);
    const taken = lootTaken(t, { gs: 1, m: 0.5, cc: 0 });
    expect(taken.perBuilding.gs?.ALLOY).toBe(t.perBuilding.gs?.ALLOY);
    expect(taken.perBuilding.m?.ALLOY).toBe(50);
    expect(taken.perBuilding.cc).toBeUndefined();
    const after = applyLootLoss(s, taken);
    const before = s.resources.ALLOY + stockOf(s.buildings[2]!);
    const left = after.resources.ALLOY + stockOf(after.buildings[2]!);
    expect(before - left).toBe(taken.total.ALLOY);
    expect(lootTaken(t, { gs: 7, m: -1 }).perBuilding.gs).toEqual(t.perBuilding.gs);   // fractions clamp to 0..1
    expect(lootTaken(t, { gs: 7, m: -1 }).perBuilding.m).toBeUndefined();
  });

  /** B-03 (review 2026-12-11): the raider is paid what the defender really lost, never loot from emptied stores. */
  it('measures what the defender really lost, pool and collectors alike, never more than was there', () => {
    const s = settleBaseAt(base(2, [{ id: 'gs', type: 'ALLOY_STORAGE', level: 1 }, { id: 'm', type: 'ALLOY_REFINERY', level: 1 }],
      { ALLOY: 3000, CRYSTAL: 0, DEUTERIUM: 0 }), T0 + H);
    const taken = lootTaken(lootTable(s, 2), { gs: 1, m: 1, cc: 0 });
    expect(lootLost(s, applyLootLoss(s, taken))).toEqual(taken.total);
    const emptied = { ...s, resources: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } };
    const lost = lootLost(emptied, applyLootLoss(emptied, taken));
    expect(lost.ALLOY).toBe(taken.perBuilding.m?.ALLOY);
    expect(lost.CRYSTAL).toBe(0);
    expect(lootLost(s, s)).toEqual({ ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 });
  });
});
