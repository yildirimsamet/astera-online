import { describe, expect, it } from 'vitest';
import { CANNOT_FIGHT, shipMaxHp } from '../src/base2d/army.js';
import type { BaseBuildingType } from '../src/base2d/grid.js';
import { SHIP_TYPES, type ShipType } from '../src/base2d/ships.js';
import { FIELD_ROLE, battleResult, createBattle, createSiege, deployShip, formationPlaces, queueDrops, siegeResult, stepBattle, stepSiege, surrender, type PlannedDrop, type SiegeLayoutItem, type SiegeState } from '../src/siege2d/index.js';

/**
 * v2 STEP 2.8 (plan §4.3). A siege ends at 180 s, at 100 %, when every ship is down with none
 * left to drop, or when the attacker calls it off. The result: destruction % (walls never
 * count), stars, how much of each building fell (loot, `lootTaken`), and every dropped ship's
 * fate — a Swarm lives while one drone does, its wound shared over its drones.
 */
const B = (id: string, type: BaseBuildingType, x: number, y: number, level = 1): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level, x, y });
const drop = (tick: number, ship: PlannedDrop['ship'], x: number, y: number, hpLost = 0): PlannedDrop => ({ tick, ship, x, y, level: 1, hpLost });
const until = (s: SiegeState, max = 6000): void => { for (let i = 0; i < max && !s.finished; i++) stepSiege(s); };

describe('siege2d end and result', () => {
  it('stops at 180 s and stays stopped', () => {
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 30, 30)], seed: 1, reserve: 1 });
    until(s);
    expect(s.tick).toBe(5400);
    expect(s.finished).toBe(true);
    stepSiege(s);
    expect(s.tick).toBe(5400);
  });

  it('stops the moment everything is down', () => {
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 5, 5), { id: 'w', kind: 'WALL', type: 'ENERGY_WALL', level: 1, x: 30, y: 30 }], seed: 1 });
    queueDrops(s, [drop(0, 'SHIELD', 1.5, 6.5)]);
    until(s);
    expect(s.finished).toBe(true);
    expect(s.tick).toBeLessThan(5400);
    expect(siegeResult(s)).toMatchObject({ percent: 100, stars: 2 });               // 100 % and 50 %; no Command Center here
  });

  it('stops when every dropped ship is down and none is left; not while one is still to come', () => {
    const layout = [B('c', 'BASTION', 20, 20, 4)];
    const s = createSiege({ layout, seed: 1, reserve: 1 });
    queueDrops(s, [drop(0, 'SNIPER', 21.5, 31.5)]);
    until(s);
    expect(s.finished).toBe(true);
    expect(s.tick).toBeLessThan(5400);
    const t = createSiege({ layout, seed: 1, reserve: 2 });
    queueDrops(t, [drop(0, 'SNIPER', 21.5, 31.5)]);
    for (let i = 0; i < 2000; i++) stepSiege(t);
    expect(t.units.every((u) => !u.alive)).toBe(true);
    expect(t.finished).toBe(false);
  });

  it('stops when the attacker calls it off', () => {
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 30, 30)], seed: 1, reserve: 3 });
    surrender(s);
    stepSiege(s);
    expect(s).toMatchObject({ finished: true, tick: 0 });
  });

  it('reports destruction, the Command Center star, how much of each building fell, and each ship', () => {
    const s = createSiege({ layout: [B('cc', 'COMMAND_CENTER', 30, 30), B('st', 'ALLOY_STORAGE', 5, 5), B('c2', 'CRYSTAL_STORAGE', 10, 5)], seed: 1 });
    s.buildings[0]!.alive = false; s.buildings[0]!.hp = 0;
    s.buildings[1]!.hp = 32;                                                          // 128 → 32: three quarters fell
    deployShip(s, { ship: 'SHIELD', level: 1, x: 1, y: 1, hpLost: 40 });
    deployShip(s, { ship: 'SWARM', level: 1, x: 1, y: 1 });
    s.units[0]!.hp = 300;
    for (const [i, hp] of [[1, 0], [2, 45], [3, 20]] as const) { s.units[i]!.hp = hp; s.units[i]!.alive = hp > 0; }
    const r = siegeResult(s);
    expect(r.percent).toBe(33);
    expect(r.commandCenterDestroyed).toBe(true);
    expect(r.ccDamagePct).toBe(100);
    expect(r.stars).toBe(1);
    expect(s.buildings[1]!.maxHp).toBe(128);                                          // CoC's 150 × 0.85
    expect(r.destroyed).toEqual({ cc: 1, st: 3 / 4, c2: 0 });
    expect(r.ships).toEqual([
      { drop: 0, ship: 'SHIELD', level: 1, alive: true, hpLost: FIELD_ROLE.SHIELD.hp - 300 },
      { drop: 1, ship: 'SWARM', level: 1, alive: true, hpLost: (3 * FIELD_ROLE.SWARM.hp - 65) / 3 },
    ]);
  });

  it('reports partial Command Center damage percent without claiming destruction when 1 HP survives', () => {
    const s = createSiege({ layout: [B('cc', 'COMMAND_CENTER', 30, 30)], seed: 1 });
    expect(siegeResult(s).ccDamagePct).toBe(0);
    s.buildings[0]!.hp = Math.floor(s.buildings[0]!.maxHp * 0.1);
    const partial = siegeResult(s);
    expect(partial.commandCenterDestroyed).toBe(false);
    expect(partial.ccDamagePct).toBeGreaterThanOrEqual(89);
    expect(partial.ccDamagePct).toBeLessThanOrEqual(99);
    s.buildings[0]!.hp = 1;
    expect(siegeResult(s).ccDamagePct).toBeLessThanOrEqual(99);
  });
});

describe('a ship that lives on the hit points of its Reinforced Hull (prod 2026-12-22: the raid could never settle)', () => {
  it('comes out badly hurt, never having lost more than the ship itself has', () => {
    const s = createSiege({ layout: [], seed: 1 });
    deployShip(s, { ship: 'BULWARK', level: 1, x: 5, y: 5, modules: [{ id: 'REINFORCED_HULL', level: 1 }] });
    const own = shipMaxHp('BULWARK', 1);
    const u = s.units[0]!;
    expect(u.maxHp).toBeGreaterThan(own);
    u.hp = 1;
    const out = siegeResult(s).ships[0]!;
    expect(out).toMatchObject({ alive: true, hpLost: own * CANNOT_FIGHT });
    // The wound is the share the raised hull lost, on the ship's own hit points (as the field counts it), 2026-12-24.
    u.hp = u.maxHp * 0.9;
    expect(siegeResult(s).ships[0]!.hpLost).toBeCloseTo(own * 0.1, 9);
  });
});

describe('a wound never grows by itself (audit 2026-12-24, B1)', () => {
  const layout = [B('cc', 'COMMAND_CENTER', 18, 18, 2), B('st', 'ALLOY_STORAGE', 24, 18, 2)];
  const raid = (ship: ShipType, hpLost: number, raised: boolean): number => {
    const fleet = [{ ship, level: 3, hpLost, ...(raised ? { modules: [{ id: 'REINFORCED_HULL' as const, level: 3 }] } : {}) }];
    const b = createBattle({ layout, seed: 1, fleet, held: [], formation: 'STANDARD', plan: { side: 'S', places: formationPlaces(fleet, 'STANDARD', 'ATTACK') }, ...(raised ? { boosts: { shipHp: 10 } } : {}) });
    while (!b.finished && b.phase === 'FIELD') stepBattle(b);
    expect(b.phase).toBe('SIEGE');
    stepBattle(b);
    return battleResult(b).ships[0]!.hpLost;
  };
  // A Repair ship alone never reaches the base; every other ship stands there unhurt.
  it.each(SHIP_TYPES.filter((s) => s !== 'REPAIR'))('%s: a saved wound comes home as it left, with Hull Plate and a Reinforced Hull as without', (ship) => {
    const wound = shipMaxHp(ship, 3) * 0.3;
    expect(raid(ship, wound, false)).toBeCloseTo(wound, 6);
    expect(raid(ship, wound, true)).toBeCloseTo(wound, 6);
    expect(raid(ship, 0, true)).toBeCloseTo(0, 6);
  });
});
