import { describe, expect, it } from 'vitest';
import {
  REBUILD_SHARE, SHIPS, SHIP_TYPES, cancelTraining, landFleet, rebuildCost, repairQuote, researchStep, settleDoc, shipCanFight, shipMaxHp, shipPrice, startRepair,
  startResearch, starterBase, trainShips, type BaseDoc, type BaseBuilding,
} from '../src/base2d/index.js';

/**
 * v2 STEP 3.5 (plan §3.5, §4.3-7; owner 2026-12-02: wounds persist, the repair stays; 2026-12-04: in a building of its own). The
 * army lives in the base document: the Shipyard trains one ship after another into the Fleet
 * Hangars' room, the Lab raises a ship type's level, ships home from a raid land wounded, light
 * wounds mend on landing (v1's 20 %), heavier ones go to the Repair Yard for a share of their price.
 */
const T0 = 1_000_000;
function base(extra: BaseBuilding[] = [], km = 1): BaseDoc {
  const doc = starterBase(T0);
  return {
    ...doc,
    econ: {
      ...doc.econ,
      buildings: [...doc.econ.buildings.map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b),
        { id: 'sy', type: 'SHIPYARD', level: 1 }, { id: 'fh', type: 'FLEET_HANGAR', level: 1 }, ...extra],
      resources: { ALLOY: 1e6, CRYSTAL: 1e6, DEUTERIUM: 1e6 },
    },
  };
}
const isOk = <T extends { ok: boolean }>(r: T): r is Extract<T, { ok: true }> => r.ok;
function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (isOk(r)) return r;
  throw new Error(JSON.stringify(r));
}

describe('base2d army', () => {
  it('the repair says beforehand what it takes: the same crystal, deuterium and seconds (owner 2026-12-22, D12-3)', () => {
    const doc = { ...base([{ id: 'ry', type: 'REPAIR_YARD', level: 2 }]), army: [
      { ship: 'SWARM' as const, level: 1, hpLost: shipMaxHp('SWARM', 1) / 2 }, { ship: 'SNIPER' as const, level: 2, hpLost: 40 },
      { ship: 'EMP' as const, level: 1, hpLost: 90 }, { ship: 'BULWARK' as const, level: 1, hpLost: 0 },
    ] };
    const quote = repairQuote(doc);
    const r = ok(startRepair(doc, T0));
    for (const res of ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const) expect(quote.cost[res], res).toBe(doc.econ.resources[res] - r.doc.econ.resources[res]);
    expect(quote.cost.CRYSTAL).toBeGreaterThan(0);
    expect(quote.cost.DEUTERIUM).toBeGreaterThan(0);
    expect(quote.seconds * 1000).toBe(r.doc.repair!.endsAt - T0);
    expect(repairQuote({ ...doc, army: [] })).toEqual({ cost: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, seconds: 0 });
  });

  it('trains ships one after another into the hangar room, paid up front', () => {
    const r = ok(trainShips(base([], 2), 'SWARM', 2, T0));
    expect(r.doc.econ.resources).toEqual({ ALLOY: 1e6 - 240, CRYSTAL: 1e6 - 400, DEUTERIUM: 1e6 });
    expect(r.doc.training.map((q) => q.readyAt)).toEqual([T0 + 60_000, T0 + 120_000]);
    expect(trainShips(r.doc, 'SWARM', 6, T0)).toEqual({ ok: false, code: 'NO_ROOM' });   // 30 room (A1), 4 each
    expect(trainShips(base([], 2), 'REPAIR', 1, T0)).toEqual({ ok: false, code: 'LOCKED' });   // needs Shipyard 2
    expect(trainShips(starterBase(T0), 'SWARM', 1, T0)).toEqual({ ok: false, code: 'LOCKED' });
    expect(trainShips({ ...base(), econ: { ...base().econ, resources: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } } }, 'SWARM', 1, T0)).toEqual({ ok: false, code: 'NOT_ENOUGH' });
    expect(trainShips(base(), 'SWARM', 0, T0)).toEqual({ ok: false, code: 'BAD_COUNT' });
    // At KM 1 (onboarding), Swarm/Bulwark/Sniper all unlock at Shipyard 1 and train in 2s each (~10s for 3+1+1).
    const km1Swarm = ok(trainShips(base([], 1), 'SWARM', 3, T0));
    const km1Bulwark = ok(trainShips(km1Swarm.doc, 'BULWARK', 1, T0));
    const km1Sniper = ok(trainShips(km1Bulwark.doc, 'SNIPER', 1, T0));
    expect(km1Sniper.doc.training.map((q) => q.readyAt)).toEqual([T0 + 2_000, T0 + 4_000, T0 + 6_000, T0 + 8_000, T0 + 10_000]);
  });

  // Owner 2026-12-21: the 2 s pace and the early Sniper are the onboarding's army only (3 Swarm, 1 Bulwark, 1 Sniper at KM 1).
  it('trains only the onboarding army fast at KM 1, and opens the Sniper early for that one ship', () => {
    expect(SHIPS.SNIPER.unlockKm).toBe(2);
    const five = ok(trainShips(base([], 1), 'SWARM', 5, T0));
    expect(five.doc.training.map((q) => q.readyAt)).toEqual([T0 + 2_000, T0 + 4_000, T0 + 6_000,
      T0 + 6_000 + SHIPS.SWARM.trainSeconds * 1000, T0 + 6_000 + 2 * SHIPS.SWARM.trainSeconds * 1000]);
    const veteran: BaseDoc = { ...base([], 1), army: [{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 0 }] };
    expect(ok(trainShips(veteran, 'SWARM', 1, T0)).doc.training[0]!.readyAt).toBe(T0 + SHIPS.SWARM.trainSeconds * 1000);
    const lost: BaseDoc = { ...base([], 1), wrecks: { SWARM: 3 } };
    expect(ok(trainShips(lost, 'SWARM', 1, T0)).doc.training[0]!.readyAt).toBe(T0 + SHIPS.SWARM.trainSeconds * 1000);
    expect(trainShips(base([], 1), 'SNIPER', 2, T0)).toEqual({ ok: false, code: 'LOCKED' });
    const sniper = ok(trainShips(base([], 1), 'SNIPER', 1, T0));
    expect(trainShips(sniper.doc, 'SNIPER', 1, T0)).toEqual({ ok: false, code: 'LOCKED' });
    expect(ok(trainShips(base([], 2), 'SWARM', 1, T0)).doc.training[0]!.readyAt).toBe(T0 + SHIPS.SWARM.trainSeconds * 1000);
  });

  it('a trained ship joins the army when its time is up, at the type\'s research level', () => {
    const r = ok(trainShips(base([], 2), 'SWARM', 2, T0));
    const mid = settleDoc(r.doc, T0 + 65_000);
    expect(mid.army).toEqual([{ ship: 'SWARM', level: 1, hpLost: 0 }]);
    expect(mid.training).toHaveLength(1);
    expect(settleDoc(r.doc, T0 + 120_000).army).toHaveLength(2);
  });

  it('the onboarding\'s own ships ask no alloy: a new commander needs it for the Command Center (owner 2026-12-27)', () => {
    const poor = (alloy: number) => { const d = base([], 1); return { ...d, econ: { ...d.econ, resources: { ...d.econ.resources, ALLOY: alloy } } }; };
    const three = ok(trainShips(poor(0), 'SWARM', 3, T0));
    expect(three.doc.econ.resources).toMatchObject({ ALLOY: 0, CRYSTAL: 1e6 - 600 });
    expect(three.doc.training[0]?.paidAlloy).toBeUndefined();
    // The fourth is a ship like any other, in the same order too.
    expect(trainShips(three.doc, 'SWARM', 1, T0)).toEqual({ ok: false, code: 'NOT_ENOUGH' });
    expect(trainShips(poor(119), 'SWARM', 4, T0)).toEqual({ ok: false, code: 'NOT_ENOUGH' });
    const four = ok(trainShips(poor(120), 'SWARM', 4, T0));
    expect(four.doc.econ.resources.ALLOY).toBe(0);
    expect(four.doc.training.map((q) => q.paidAlloy)).toEqual([undefined, undefined, undefined, 120]);
    // What a card shows is what the next ship costs.
    expect(shipPrice(poor(0), 'SWARM').ALLOY).toBe(0);
    expect(shipPrice(three.doc, 'SWARM').ALLOY).toBe(120);
    expect(shipPrice(base([], 2), 'SWARM')).toEqual({ ALLOY: 120, CRYSTAL: 200, DEUTERIUM: 0 });
  });

  it('cancelling a queued ship refunds half its price and pulls the later ones forward', () => {
    const r = ok(trainShips(base([], 2), 'SWARM', 3, T0));
    const paid = SHIPS.SWARM.trainCost[0]!.CRYSTAL;
    const c = ok(cancelTraining(r.doc, 0, T0 + 5_000));
    expect(c.doc.econ.resources.CRYSTAL).toBe(1e6 - 3 * paid + Math.floor(paid / 2));
    expect(c.doc.training.map((q) => q.readyAt)).toEqual([T0 + 65_000, T0 + 125_000]);
    expect(cancelTraining(r.doc, 7, T0)).toEqual({ ok: false, code: 'NO_SUCH_ITEM' });
  });

  it('the refund is half of what was paid, rounded down, for the running ship and a waiting one (owner 2026-12-05)', () => {
    const doc = base();
    const odd = { ...doc, training: [
      { ship: 'SWARM' as const, paid: 101, seconds: 20, readyAt: T0 + 20_000 },
      { ship: 'SWARM' as const, paid: 77, seconds: 20, readyAt: T0 + 40_000 },
    ] };
    expect(ok(cancelTraining(odd, 0, T0 + 5_000)).doc.econ.resources.CRYSTAL).toBe(1e6 + 50);
    expect(ok(cancelTraining(odd, 1, T0 + 5_000)).doc.econ.resources.CRYSTAL).toBe(1e6 + 38);
  });

  it('research needs the Lab level, runs one at a time, and lifts the ships already trained', () => {
    const step = researchStep('SWARM', 1)!;
    const lab = (level: number) => base([{ id: 'lab', type: 'RESEARCH_LAB', level }], 3);
    expect(startResearch(base(), 'SWARM', T0)).toEqual({ ok: false, code: 'NO_LAB' });
    const withArmy = { ...lab(step.lab), army: [{ ship: 'SWARM' as const, level: 1, hpLost: 3 }] };
    const r = ok(startResearch(withArmy, 'SWARM', T0));
    expect(r.doc.econ.resources[step.resource === 'GEMS' ? 'CRYSTAL' : step.resource]).toBe(1e6 - step.cost);
    // A crystal step pays its hundredth in deuterium too (owner 2026-12-18).
    expect(step.deuterium).toBe(step.cost / 100);
    expect(r.doc.econ.resources.DEUTERIUM).toBe(1e6 - step.deuterium);
    const dry = { ...withArmy, econ: { ...withArmy.econ, resources: { ...withArmy.econ.resources, DEUTERIUM: step.deuterium - 1 } } };
    expect(startResearch(dry, 'SWARM', T0)).toEqual({ ok: false, code: 'NOT_ENOUGH' });
    expect(startResearch(r.doc, 'SNIPER', T0)).toEqual({ ok: false, code: 'BUSY' });
    const done = settleDoc(r.doc, T0 + step.seconds * 1000);
    expect(done.research.SWARM).toBe(2);
    expect(done.researching).toBeNull();
    expect(done.army).toEqual([{ ship: 'SWARM', level: 2, hpLost: 3 }]);
    const maxed = { ...lab(10), research: { SWARM: SHIPS.SWARM.maxLevel } };
    expect(startResearch(maxed, 'SWARM', T0)).toEqual({ ok: false, code: 'MAX_LEVEL' });
  });

  it('a busy Lab still says which ships wait for a higher Lab, and which are at their top (owner 2027-01-01)', () => {
    const gated = SHIP_TYPES.find((ship) => (researchStep(ship, 1)?.lab ?? 0) > 1)!;
    const busy = { ...base([{ id: 'lab', type: 'RESEARCH_LAB', level: 1 }], 3), research: { SWARM: SHIPS.SWARM.maxLevel }, researching: { ship: 'BULWARK' as const, toLevel: 2, endsAt: T0 + 60_000 } };
    expect(startResearch(busy, gated, T0)).toEqual({ ok: false, code: 'LAB_TOO_LOW' });
    expect(startResearch(busy, 'SWARM', T0)).toEqual({ ok: false, code: 'MAX_LEVEL' });
  });

  it('lands raid survivors: light wounds (≤ 20 %) mend, heavier ones stay', () => {
    const max = shipMaxHp('SHIELD', 1);
    const doc = landFleet(base(), [
      { ship: 'SHIELD', level: 1, hpLost: Math.floor(max * 0.2) },
      { ship: 'SHIELD', level: 1, hpLost: Math.floor(max * 0.5) },
    ]);
    expect(doc.army.map((s) => s.hpLost)).toEqual([0, Math.floor(max * 0.5)]);
  });

  it('the repair dock mends every wounded ship for half its share of the price and time (owner 2026-12-22, D5-2), out of the army meanwhile', () => {
    const max = shipMaxHp('SHIELD', 1);
    const doc = { ...base([{ id: 'ry', type: 'REPAIR_YARD', level: 1 }]), army: [{ ship: 'SHIELD' as const, level: 1, hpLost: max / 2 }, { ship: 'SWARM' as const, level: 1, hpLost: 0 }] };
    const r = ok(startRepair(doc, T0));
    expect(r.doc.econ.resources.CRYSTAL).toBe(1e6 - Math.ceil(SHIPS.SHIELD.trainCost[0]!.CRYSTAL / 4));
    expect(r.doc.army).toEqual([{ ship: 'SWARM', level: 1, hpLost: 0 }]);
    expect(r.doc.repair?.endsAt).toBe(T0 + Math.ceil(SHIPS.SHIELD.trainSeconds / 4) * 1000);
    expect(startRepair(r.doc, T0)).toEqual({ ok: false, code: 'BUSY' });
    const healed = settleDoc(r.doc, r.doc.repair!.endsAt);
    expect(healed.army).toEqual([{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SHIELD', level: 1, hpLost: 0 }]);
    expect(healed.repair).toBeNull();
    expect(startRepair(base([{ id: 'ry', type: 'REPAIR_YARD', level: 1 }]), T0)).toEqual({ ok: false, code: 'NOTHING_TO_REPAIR' });
    expect(startRepair({ ...base(), army: doc.army }, T0)).toEqual({ ok: false, code: 'NO_YARD' });
    const fast = ok(startRepair({ ...base([{ id: 'ry', type: 'REPAIR_YARD', level: 8 }]), army: doc.army }, T0));
    expect(fast.doc.repair?.endsAt).toBe(T0 + Math.ceil(SHIPS.SHIELD.trainSeconds / 8) * 1000);
  });

  it('mending a ship never costs more than building it again after it was shot down (owner 2026-12-22, D5-2)', () => {
    for (const ship of SHIP_TYPES) for (const level of SHIPS[ship].trainCost.map((_, i) => i + 1)) {
      const doc = { ...base([{ id: 'ry', type: 'REPAIR_YARD', level: 1 }]), research: { [ship]: level }, army: [{ ship, level, hpLost: shipMaxHp(ship, level) - 1 }] };
      const mend = repairQuote(doc);
      for (const r of ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const) expect(mend.cost[r], `${ship} ${String(level)} ${r}`).toBeLessThanOrEqual(rebuildCost(doc, ship)[r]);
      expect(mend.seconds, ship).toBeLessThanOrEqual(Math.ceil(SHIPS[ship].trainSeconds * REBUILD_SHARE));
    }
  });

  it('a ship at 5 % HP or less cannot fight (v1 rule kept)', () => {
    const max = shipMaxHp('SHIELD', 1);
    expect(shipCanFight({ ship: 'SHIELD', level: 1, hpLost: max * 0.94 })).toBe(true);
    expect(shipCanFight({ ship: 'SHIELD', level: 1, hpLost: max * 0.95 })).toBe(false);
  });
});
