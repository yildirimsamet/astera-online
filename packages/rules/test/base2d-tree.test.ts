import { describe, expect, it } from 'vitest';
import {
  SHIPS, TREE_NODES, TREE_NODE_IDS, applyCommand, applyWideHold, battleBoosts, buildSeconds, capsuleCapacity,
  collectorPerHour, earlyWarningMinutes, isTreeNodeId, levelsOf, lootTable, makeCapsule, nodeCost, nodeEffect, nodeLevel,
  probeSpeedMult, raidFuelCost, raidSpeedMult, settleDoc, shipMaxHp, siegeBoosts, starterBase, stockOf,
  storageCapacity, trainSeconds, treeNodeSpec, type BaseBuilding, type BaseDoc, type TreeNodeId,
} from '../src/base2d/index.js';
import { fleetAfterBattle, type FleetShip, type SiegeResult } from '../src/siege2d/index.js';
import { withStarterCollectors } from './fixtures/starterCollectors.js';

/** The branching research tree (docs/arastirma-agaci-plani-2026-12-06.md, Faz 1). One test per rule of the spec. */
const T0 = 1_000_000_000_000;
const H = 3_600_000;
type Levels = Partial<Record<TreeNodeId, number>>;

function base(tree?: Levels, lab = 8, extra: BaseBuilding[] = [], km = 8): BaseDoc {
  const start = withStarterCollectors(starterBase(T0));
  return {
    ...start,
    ...(tree ? { tree } : {}),
    econ: {
      ...start.econ,
      buildings: [
        ...start.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b)),
        ...(lab > 0 ? [{ id: 'lab', type: 'RESEARCH_LAB' as const, level: lab }] : []),
        { id: 'sy', type: 'SHIPYARD', level: 3 },
        { id: 'fh', type: 'FLEET_HANGAR', level: 3 },
        ...extra,
      ],
      resources: { ALLOY: 50_000_000, CRYSTAL: 50_000_000, DEUTERIUM: 50_000 },
      gems: 5_000,
    },
  };
}

function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (r.ok) return r as Extract<T, { ok: true }>;
  throw new Error(JSON.stringify(r));
}
const start = (doc: BaseDoc, node: TreeNodeId) => applyCommand(doc, { kind: 'RESEARCH_NODE', node }, T0);

const FULL_TRUNK: Levels = { ORE_YIELD: 4 };
const FOUR_TRUNK: Levels = { ORE_YIELD: 2, WIDE_STORES: 2 };

describe('tree catalogue', () => {
  it('has the trunk and two branches with the spec effect tables', () => {
    const table = (id: TreeNodeId) => TREE_NODES.find((n) => n.id === id)!.effect;
    expect(table('ORE_YIELD')).toEqual([6, 10, 13, 15]);
    expect(table('WIDE_STORES')).toEqual([8, 14, 18, 20]);
    expect(table('BUILD_DRONES')).toEqual([6, 10, 13, 15]);
    expect(table('THRUSTERS')).toEqual([8, 14, 18, 20]);
    expect(table('FUEL_CYCLE')).toEqual([8, 14, 18, 20]);
    expect(table('FAST_PROBE')).toEqual([15, 25, 35]);
    expect(table('SHIP_GUNS')).toEqual([4, 7, 9, 10]);
    expect(table('HULL_PLATE')).toEqual([4, 7, 9, 10]);
    expect(table('WIDE_HOLD')).toEqual([5, 8, 10]);
    expect(table('FIELD_REPAIR')).toEqual([3, 4, 5]);
    expect(table('SIEGE_MASTER')).toEqual([1]);
    expect(table('HARD_BUILDINGS')).toEqual([4, 7, 9, 10]);
    expect(table('BARRIER_POWER')).toEqual([8, 14, 18, 20]);
    expect(table('TURRET_FIRE')).toEqual([4, 7, 9, 10]);
    expect(table('TRAP_CHARGE')).toEqual([8, 14, 18, 20]);
    expect(table('EARLY_WARNING')).toEqual([1, 2, 3]);
    expect(table('BURIED_VAULTS')).toEqual([5, 10, 15]);
    expect(table('FORTRESS_SHIELD')).toEqual([20]);
  });

  // SCRAMBLE is gone (owner 2026-12-16): it only sped the siege garrison, which left the siege on 2026-12-13.
  it('totals 12 trunk, 25 attack and 22 defence levels plus two single-level tips; SCRAMBLE is gone', () => {
    expect(TREE_NODE_IDS).toHaveLength(18);
    expect(isTreeNodeId('SCRAMBLE')).toBe(false);
    const total = (branch: string, tip: boolean) =>
      TREE_NODES.filter((n) => n.branch === branch && n.tip === tip).reduce((n, s) => n + s.effect.length, 0);
    expect(total('TRUNK', false)).toBe(12);
    expect(total('ATTACK', false)).toBe(25);
    expect(total('DEFENCE', false)).toBe(22);
    expect(TREE_NODES.filter((n) => n.tip).map((n) => [n.id, n.branch, n.effect.length])).toEqual([['SIEGE_MASTER', 'ATTACK', 1], ['FORTRESS_SHIELD', 'DEFENCE', 1]]);
  });

  it('keeps the chain order of the spec', () => {
    const prereq = (id: TreeNodeId) => treeNodeSpec(id).prereq;
    expect([prereq('THRUSTERS'), prereq('FUEL_CYCLE'), prereq('FAST_PROBE')]).toEqual([null, 'THRUSTERS', 'FUEL_CYCLE']);
    expect([prereq('SHIP_GUNS'), prereq('HULL_PLATE')]).toEqual([null, 'SHIP_GUNS']);
    expect([prereq('WIDE_HOLD'), prereq('FIELD_REPAIR')]).toEqual([null, 'WIDE_HOLD']);
    expect([prereq('HARD_BUILDINGS'), prereq('BARRIER_POWER')]).toEqual([null, 'HARD_BUILDINGS']);
    expect([prereq('TURRET_FIRE'), prereq('TRAP_CHARGE')]).toEqual([null, 'TURRET_FIRE']);
    expect([prereq('EARLY_WARNING'), prereq('BURIED_VAULTS')]).toEqual([null, 'EARLY_WARNING']);
    for (const id of ['ORE_YIELD', 'WIDE_STORES', 'BUILD_DRONES', 'SIEGE_MASTER', 'FORTRESS_SHIELD'] as const) expect(prereq(id)).toBeNull();
  });

  it('reads levels and effects from one place; level 0 does nothing and the cap holds', () => {
    expect(nodeLevel(base(), 'THRUSTERS')).toBe(0);
    expect(nodeLevel(base({ THRUSTERS: 3 }), 'THRUSTERS')).toBe(3);
    expect(nodeEffect('THRUSTERS', 0)).toBe(0);
    expect([1, 2, 3, 4].map((l) => nodeEffect('THRUSTERS', l))).toEqual([8, 14, 18, 20]);
    expect(nodeEffect('THRUSTERS', 9)).toBe(20);
    expect(nodeEffect('FAST_PROBE', 4)).toBe(35);
  });
});

describe('cost, time and lab gate', () => {
  // Row multipliers 1 / 1 / 1.4 / 1.8 on 25 / 90 / 260 / 650 thousand and 2 / 6 / 14 / 30 hours.
  const rows: [TreeNodeId, number, number, number][] = [
    ['ORE_YIELD', 0, 1, 1], ['THRUSTERS', 1, 1, 3], ['FUEL_CYCLE', 2, 1.4, 5], ['FAST_PROBE', 3, 1.8, 7], ['SHIP_GUNS', 1, 1, 3],
    ['HULL_PLATE', 2, 1.4, 5], ['TURRET_FIRE', 1, 1, 3], ['TRAP_CHARGE', 2, 1.4, 5],
  ];
  it('prices every level by the row multiplier', () => {
    for (const [id, row, mult] of rows) {
      expect(treeNodeSpec(id).row).toBe(row);
      [25_000, 90_000, 260_000, 650_000].forEach((c, i) => {
        if (i + 1 > treeNodeSpec(id).effect.length) return;
        expect(nodeCost(id, i + 1).cost).toBe(Math.round(c * mult));
        expect(nodeCost(id, i + 1).seconds).toBe(Math.round([2, 6, 14, 30][i]! * 3600 * mult));
      });
    }
  });

  it('opens each level at lab >= row gate + level - 1 (gates 1 / 3 / 5 / 7)', () => {
    for (const [id, , , gate] of rows) {
      for (let level = 1; level <= treeNodeSpec(id).effect.length; level++) expect(nodeCost(id, level).lab).toBe(gate + level - 1);
    }
  });

  it('pays alloy for trunk and defence, crystal for attack; tips cost 1 500 000, 72 h, lab 8 in the branch resource', () => {
    expect(nodeCost('ORE_YIELD', 1).resource).toBe('ALLOY');
    expect(nodeCost('HARD_BUILDINGS', 1).resource).toBe('ALLOY');
    expect(nodeCost('THRUSTERS', 1).resource).toBe('CRYSTAL');
    expect(nodeCost('SIEGE_MASTER', 1)).toEqual({ cost: 1_500_000, resource: 'CRYSTAL', seconds: 72 * 3600, lab: 8 });
    expect(nodeCost('FORTRESS_SHIELD', 1)).toEqual({ cost: 1_500_000, resource: 'ALLOY', seconds: 72 * 3600, lab: 8 });
  });

  it('sums to the planned lab hours: trunk 156 h, one branch 342 h', () => {
    const hours = (ids: TreeNodeId[]) => ids.reduce((n, id) => n + [...Array(treeNodeSpec(id).effect.length).keys()].reduce((m, i) => m + nodeCost(id, i + 1).seconds / 3600, 0), 0);
    expect(hours(['ORE_YIELD', 'WIDE_STORES', 'BUILD_DRONES'])).toBe(156);
    expect(hours(['THRUSTERS', 'FUEL_CYCLE', 'FAST_PROBE', 'SHIP_GUNS', 'HULL_PLATE', 'WIDE_HOLD', 'FIELD_REPAIR'])).toBeCloseTo(342, 6);
  });
});

describe('RESEARCH_NODE', () => {
  it('starts the next level, pays, and uses the one lab slot shared with ship research', () => {
    const r = ok(start(base(), 'ORE_YIELD'));
    expect(r.doc.econ.resources.ALLOY).toBe(50_000_000 - 25_000);
    expect(r.doc.researching).toEqual({ node: 'ORE_YIELD', toLevel: 1, endsAt: T0 + 2 * H });
    expect(start(r.doc, 'WIDE_STORES')).toEqual({ ok: false, code: 'BUSY' });
    expect(applyCommand(r.doc, { kind: 'RESEARCH', ship: 'SWARM' }, T0)).toEqual({ ok: false, code: 'BUSY' });
    const ship = ok(applyCommand(base(), { kind: 'RESEARCH', ship: 'SWARM' }, T0));
    expect(start(ship.doc, 'ORE_YIELD')).toEqual({ ok: false, code: 'BUSY' });
  });

  it('a busy Lab does not hide what the node itself waits for: the lock is answered first (owner 2027-01-01)', () => {
    const job = { ship: 'SWARM' as const, toLevel: 2, endsAt: T0 + H };
    const busy = (...args: Parameters<typeof base>) => ({ ...base(...args), researching: job });
    expect(start(busy({ ORE_YIELD: 1 }, 1), 'ORE_YIELD')).toEqual({ ok: false, code: 'LAB_TOO_LOW', params: { level: 2 } });
    expect(start(busy({ ORE_YIELD: 1 }), 'THRUSTERS')).toEqual({ ok: false, code: 'BRANCH_LOCKED' });
    expect(start(busy({ ORE_YIELD: 4 }), 'ORE_YIELD')).toEqual({ ok: false, code: 'MAX_LEVEL' });
    expect(start(busy(), 'ORE_YIELD')).toEqual({ ok: false, code: 'BUSY' });
  });

  it('lands the level when the clock passes endsAt and then asks for the next level', () => {
    const r = ok(start(base(), 'ORE_YIELD'));
    const after = settleDoc(r.doc, T0 + 2 * H);
    expect(nodeLevel(after, 'ORE_YIELD')).toBe(1);
    expect(after.researching).toBeNull();
    const second = ok(applyCommand(after, { kind: 'RESEARCH_NODE', node: 'ORE_YIELD' }, T0 + 2 * H));
    expect(second.doc.researching).toEqual({ node: 'ORE_YIELD', toLevel: 2, endsAt: T0 + 2 * H + 6 * H });
  });

  it('refuses without a lab, without resources, when the lab is too low, and at the last level', () => {
    expect(start(base(undefined, 0), 'ORE_YIELD')).toEqual({ ok: false, code: 'NO_LAB' });
    const poor = { ...base(), econ: { ...base().econ, resources: { ALLOY: 100, CRYSTAL: 100, DEUTERIUM: 0 } } };
    expect(start(poor, 'ORE_YIELD')).toEqual({ ok: false, code: 'NOT_ENOUGH' });
    expect(start(base({ ORE_YIELD: 1 }, 1), 'ORE_YIELD')).toEqual({ ok: false, code: 'LAB_TOO_LOW', params: { level: 2 } });
    expect(start(base({ ORE_YIELD: 4 }), 'ORE_YIELD')).toEqual({ ok: false, code: 'MAX_LEVEL' });
    expect(start(base({ FIELD_REPAIR: 3, WIDE_HOLD: 3, ...FULL_TRUNK }), 'FIELD_REPAIR')).toEqual({ ok: false, code: 'MAX_LEVEL' });
  });

  it('keeps both branches shut until the trunk holds 4 levels in total', () => {
    expect(start(base({ ORE_YIELD: 2, WIDE_STORES: 1 }), 'THRUSTERS')).toEqual({ ok: false, code: 'BRANCH_LOCKED' });
    expect(start(base({ ORE_YIELD: 3, WIDE_STORES: 1 }), 'THRUSTERS').ok).toBe(true);
    expect(start(base(FOUR_TRUNK), 'HARD_BUILDINGS').ok).toBe(true);
    expect(start(base({ ORE_YIELD: 2, WIDE_STORES: 1 }), 'HARD_BUILDINGS')).toEqual({ ok: false, code: 'BRANCH_LOCKED' });
    expect(start(base({ ORE_YIELD: 1 }), 'ORE_YIELD').ok).toBe(true);
  });

  it('opens the next node of a chain only when the one before it is at level 2', () => {
    expect(start(base({ ...FOUR_TRUNK, THRUSTERS: 1 }), 'FUEL_CYCLE')).toEqual({ ok: false, code: 'CHAIN_LOCKED' });
    expect(start(base({ ...FOUR_TRUNK, THRUSTERS: 2 }), 'FUEL_CYCLE').ok).toBe(true);
    expect(start(base(FOUR_TRUNK), 'FUEL_CYCLE')).toEqual({ ok: false, code: 'CHAIN_LOCKED' });
    expect(start(base({ ...FOUR_TRUNK, TURRET_FIRE: 1 }), 'TRAP_CHARGE')).toEqual({ ok: false, code: 'CHAIN_LOCKED' });
  });

  it('opens a tip only with 15 levels in its own branch', () => {
    const fourteen: Levels = { ...FOUR_TRUNK, THRUSTERS: 4, FUEL_CYCLE: 4, FAST_PROBE: 3, SHIP_GUNS: 3 };
    expect(start(base(fourteen), 'SIEGE_MASTER')).toEqual({ ok: false, code: 'TIP_LOCKED' });
    const fifteen: Levels = { ...fourteen, SHIP_GUNS: 4 };
    const tip = ok(start(base(fifteen), 'SIEGE_MASTER'));
    expect(tip.doc.researching).toEqual({ node: 'SIEGE_MASTER', toLevel: 1, endsAt: T0 + 72 * H });
    expect(tip.doc.econ.resources.CRYSTAL).toBe(50_000_000 - 1_500_000);
    expect(start(base({ ...fifteen, SIEGE_MASTER: 1 }), 'SIEGE_MASTER')).toEqual({ ok: false, code: 'MAX_LEVEL' });
    expect(start(base({ ...fifteen, HARD_BUILDINGS: 1 }, 7), 'SIEGE_MASTER')).toEqual({ ok: false, code: 'LAB_TOO_LOW', params: { level: 8 } });
    // The other branch's levels do not count.
    expect(start(base({ ...FOUR_TRUNK, HARD_BUILDINGS: 4, BARRIER_POWER: 4, TURRET_FIRE: 4, TRAP_CHARGE: 4 }), 'SIEGE_MASTER')).toEqual({ ok: false, code: 'TIP_LOCKED' });
  });

  it('checks the lab gate of the level being researched', () => {
    expect(start(base({ ...FOUR_TRUNK, THRUSTERS: 1 }, 3), 'THRUSTERS')).toEqual({ ok: false, code: 'LAB_TOO_LOW', params: { level: 4 } });
    expect(start(base({ ...FOUR_TRUNK, THRUSTERS: 1 }, 4), 'THRUSTERS').ok).toBe(true);
    expect(start(base({ ...FOUR_TRUNK, TURRET_FIRE: 2 }, 4), 'TRAP_CHARGE')).toEqual({ ok: false, code: 'LAB_TOO_LOW', params: { level: 5 } });
    expect(start(base({ ...FOUR_TRUNK, TURRET_FIRE: 2 }, 5), 'TRAP_CHARGE').ok).toBe(true);
  });

  it('the formula puts level 3 of the last-row node FAST_PROBE at Lab 9, past the Lab\'s last level 8', () => {
    expect(nodeCost('FAST_PROBE', 3).lab).toBe(9);
    expect(start(base({ ...FOUR_TRUNK, THRUSTERS: 2, FUEL_CYCLE: 2, FAST_PROBE: 2 }, 8), 'FAST_PROBE')).toEqual({ ok: false, code: 'LAB_TOO_LOW', params: { level: 9 } });
  });

  it('can be finished with gems like any lab job', () => {
    const r = ok(start(base(), 'ORE_YIELD'));
    const done = ok(applyCommand(r.doc, { kind: 'FINISH_RESEARCH' }, T0 + H));
    expect(nodeLevel(done.doc, 'ORE_YIELD')).toBe(1);
    expect(done.doc.researching).toBeNull();
  });

  it('ignores the old techs list on a stored document', () => {
    const legacy = { ...base(), techs: ['RICH_HEARTHS', 'MASTER_DRONES'] };
    expect(collectorPerHour('ALLOY_REFINERY', 1, settleDoc(legacy, T0).tree)).toBe(200);
    expect(nodeLevel(legacy, 'ORE_YIELD')).toBe(0);
    expect(siegeBoosts(legacy)).toBeUndefined();
  });

  it('splits collector production at endsAt when a mining level lands mid-settle', () => {
    const r = ok(start(base(), 'ORE_YIELD'));
    // 2 h at 200/h + 2 h at 212/h (+6 %).
    const ref = settleDoc(r.doc, T0 + 4 * H).econ.buildings.find((b) => b.id === 'ref1')!;
    expect(stockOf(ref)).toBe(400 + 424);
  });
});

describe('what the levels do', () => {
  it('ORE_YIELD: collectors produce more per hour', () => {
    expect([1, 2, 3, 4].map((l) => collectorPerHour('ALLOY_REFINERY', 1, { ORE_YIELD: l }))).toEqual([212, 220, 226, 230]);
    expect(collectorPerHour('ALLOY_REFINERY', 1)).toBe(200);
  });

  it('WIDE_STORES: storage grows by the level, floored', () => {
    const plain = storageCapacity(settleDoc(base(), T0).econ);
    const wide = storageCapacity(settleDoc(base({ WIDE_STORES: 2 }), T0).econ);
    expect(wide.ALLOY).toBe(Math.floor((plain.ALLOY * 114) / 100));
    expect(wide.CRYSTAL).toBe(Math.floor((plain.CRYSTAL * 114) / 100));
  });

  it('BUILD_DRONES: build time shrinks for work started after it', () => {
    const raw = levelsOf('ALLOY_REFINERY')[1]!.seconds;
    expect(buildSeconds('ALLOY_REFINERY', 2, { BUILD_DRONES: 3 })).toBe(Math.floor((raw * 87) / 100));
    const up = ok(applyCommand(settleDoc(base({ BUILD_DRONES: 1 }), T0), { kind: 'UPGRADE', id: 'ref1' }, T0));
    expect(up.doc.econ.buildings.find((x) => x.id === 'ref1')!.upgradeEndsAt).toBe(T0 + buildSeconds('ALLOY_REFINERY', 2, { BUILD_DRONES: 1 }) * 1000);
  });

  it('training time is not touched by any node (SERIAL_YARD left the tree)', () => {
    expect(trainSeconds('SWARM')).toBe(SHIPS.SWARM.trainSeconds);
  });

  it('THRUSTERS: raid flight time shrinks by the level', () => {
    expect(raidSpeedMult()).toBe(1);
    expect(1 / raidSpeedMult({ THRUSTERS: 1 })).toBeCloseTo(0.92, 10);
    expect(1 / raidSpeedMult({ THRUSTERS: 4 })).toBeCloseTo(0.8, 10);
  });

  it('FUEL_CYCLE: raid fuel shrinks by the level, rounded up', () => {
    expect(raidFuelCost(100)).toBe(100);
    expect([1, 2, 3, 4].map((l) => raidFuelCost(100, { FUEL_CYCLE: l }))).toEqual([92, 86, 82, 80]);
    expect(raidFuelCost(7, { FUEL_CYCLE: 1 })).toBe(7);
  });

  it('FAST_PROBE: probe speed rises by the level', () => {
    expect(probeSpeedMult()).toBe(1);
    expect([1, 2, 3].map((l) => probeSpeedMult({ FAST_PROBE: l }))).toEqual([1.15, 1.25, 1.35]);
  });

  it('WIDE_HOLD: raid loot grows by the level, floored', () => {
    const loot = { ALLOY: 123, CRYSTAL: 500, DEUTERIUM: 9 };
    expect(applyWideHold(loot)).toEqual(loot);
    expect(applyWideHold(loot, { WIDE_HOLD: 1 })).toEqual({ ALLOY: 129, CRYSTAL: 525, DEUTERIUM: 9 });
    expect(applyWideHold(loot, { WIDE_HOLD: 3 })).toEqual({ ALLOY: 135, CRYSTAL: 550, DEUTERIUM: 9 });
  });

  it('EARLY_WARNING: the radar warning comes this many minutes sooner', () => {
    expect(earlyWarningMinutes()).toBe(0);
    expect([1, 2, 3].map((l) => earlyWarningMinutes({ EARLY_WARNING: l }))).toEqual([1, 2, 3]);
  });

  it('BURIED_VAULTS: a share of what a raider can take stays hidden', () => {
    const doc = settleDoc(base(), T0);
    const plain = lootTable(doc.econ, 8).total.ALLOY;
    expect(plain).toBeGreaterThan(0);
    for (const [l, keep] of [[1, 95], [2, 90], [3, 85]] as const) {
      const buried = lootTable({ ...doc.econ, tech: { BURIED_VAULTS: l } }, 8);
      expect(buried.total.ALLOY).toBeLessThanOrEqual(Math.floor((plain * keep) / 100) + 2);
      expect(buried.total.ALLOY).toBeLessThan(plain);
    }
  });

  it('a ship lost in a raid stays lost, whatever the research (owner 2026-12-24)', () => {
    const fleet: FleetShip[] = Array.from({ length: 10 }, (_, i) => ({ ship: 'SNIPER', level: 1, hpLost: i }));
    const lost = (n: number): SiegeResult => ({
      percent: 0, commandCenterDestroyed: false, stars: 0, destroyed: {}, defenders: [], capsulesUsed: {}, ticks: 0,
      ships: fleet.map((f, drop) => ({ drop, ship: f.ship, level: f.level, alive: drop >= n, hpLost: 1 })),
    });
    expect(fleetAfterBattle(fleet, lost(4))).toEqual(fleet.slice(4).map((f) => ({ ...f, hpLost: 1 })));
  });

  it('FIELD_REPAIR: what the free capsule heals a second travels with the raiding fleet (owner 2026-12-24)', () => {
    expect([0, 1, 2, 3].map((l) => battleBoosts(base({ FIELD_REPAIR: l }), {})?.fieldMend)).toEqual([undefined, 3, 4, 5]);
    expect(battleBoosts({}, base({ FIELD_REPAIR: 3 }))).toBeUndefined();
  });

  it('SIEGE_MASTER: one more capsule slot in the Capsule Lab', () => {
    const lab: BaseBuilding[] = [{ id: 'cl', type: 'CAPSULE_LAB', level: 1 }];
    const doc = base(undefined, 8, lab);
    expect(capsuleCapacity(doc.econ.buildings)).toBe(2);
    expect(capsuleCapacity(doc.econ.buildings, { SIEGE_MASTER: 1 })).toBe(3);
    const two = { ...doc, capsules: { RAGE: 2 } };
    expect(makeCapsule(two, 'RAGE', T0)).toEqual({ ok: false, code: 'NO_ROOM' });
    expect(makeCapsule({ ...two, tree: { SIEGE_MASTER: 1 } }, 'RAGE', T0).ok).toBe(true);
    expect(capsuleCapacity([])).toBe(0);
    expect(capsuleCapacity([], { SIEGE_MASTER: 1 })).toBe(0);
  });
});

describe('battle boosts', () => {
  it('is undefined for a base with no levels', () => {
    expect(siegeBoosts(base())).toBeUndefined();
    expect(battleBoosts(base(), base())).toBeUndefined();
  });

  it('maps the defence nodes to whole percents', () => {
    expect(siegeBoosts(base({ HARD_BUILDINGS: 3 }))).toEqual({ buildingHp: 9 });
    expect(siegeBoosts(base({ BARRIER_POWER: 2 }))).toEqual({ wallHp: 14 });
    expect(siegeBoosts(base({ TURRET_FIRE: 4 }))).toEqual({ turretDmg: 10 });
    expect(siegeBoosts(base({ TRAP_CHARGE: 1 }))).toEqual({ trapDmg: 8 });
    expect(siegeBoosts(base({ FORTRESS_SHIELD: 1 }))).toEqual({ shieldPct: 20 });
  });

  it('maps the attack nodes to whole percents', () => {
    expect(siegeBoosts(base({ SHIP_GUNS: 2 }))).toEqual({ shipDmg: 7 });
    expect(siegeBoosts(base({ HULL_PLATE: 4 }))).toEqual({ shipHp: 10 });
  });

  it('takes the raiding fleet\'s boosts from the attacker, the base\'s and the home fleet\'s from the defender (owner 2026-12-24)', () => {
    const atk = base({ SHIP_GUNS: 1, HULL_PLATE: 2, HARD_BUILDINGS: 4 });
    const def = base({ HARD_BUILDINGS: 3, TURRET_FIRE: 1, SHIP_GUNS: 4 });
    expect(battleBoosts(atk, def)).toEqual({ shipDmg: 4, shipHp: 7, buildingHp: 9, turretDmg: 4, homeDmg: 10 });
    expect(battleBoosts(base(), base({ SHIP_GUNS: 2, HULL_PLATE: 4 }))).toEqual({ homeDmg: 7, homeHp: 10 });
    // a neutral base has no tree: nothing for its fleet
    expect(battleBoosts(atk, {})).toEqual({ shipDmg: 4, shipHp: 7 });
  });

  it('keeps the wound arithmetic of an unboosted ship unchanged', () => {
    expect(shipMaxHp('SHIELD', 1)).toBeGreaterThan(0);
  });
});
