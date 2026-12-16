import { describe, expect, it } from 'vitest';
import type { BaseBuildingType } from '../src/base2d/grid.js';
import { TAKEOFF_TICKS, createSiege, deployShip, garrisonsAfter, siegeResult, stepSiege, type SiegeLayoutItem, type SiegeState } from '../src/siege2d/index.js';

/**
 * v2 STEP 2.9 + G1 §3 (plan §3.3, §4.3 rules 2 and 7). A building of the defender's (a Fleet Hangar, the Clan Hangar)
 * holds ships that leave ONE BY ONE every TAKEOFF_TICKS (30) once an attacker comes within 10 tiles, and keep
 * launching even if the attacker leaves — unless the building falls, in which case ships still inside stay inside
 * untouched. Their fate is reported apart from the attacker's ships.
 */
const B = (id: string, type: BaseBuildingType, x: number, y: number, level = 1): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level, x, y });
const run = (s: SiegeState, n: number): void => { for (let i = 0; i < n && !s.finished; i++) stepSiege(s); };
const layout = [B('bay', 'REPAIR_YARD', 20, 20), B('st', 'ALLOY_STORAGE', 4, 4)];
const garrisons = [{ buildingId: 'bay', ships: [{ ship: 'SHIELD' as const, level: 1, hpLost: 0 }, { ship: 'SWARM' as const, level: 1, hpLost: 0 }] }];

describe('siege2d home fleet and clan hangar', () => {
  it('keeps its ships in until an attacker comes within 10 tiles, then launches them one by one', () => {
    const s = createSiege({ layout, garrisons, seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 33.5 });             // 12 tiles from the bay's centre
    stepSiege(s);
    expect(s.units.filter((u) => u.team === 'DEFENSE')).toHaveLength(0);
    run(s, 3 * 30);
    const out = s.units.filter((u) => u.team === 'DEFENSE');
    expect(out.map((u) => u.ship)).toEqual(['SHIELD', 'SWARM', 'SWARM', 'SWARM', 'SWARM', 'SWARM']);
    // Swarm's 5 bodies still share one defender drop index.
    const swarmDrops = new Set(out.filter((u) => u.ship === 'SWARM').map((u) => u.drop));
    expect(swarmDrops.size).toBe(1);
  });

  it('launches 3 ships at ticks t, t+30, t+60 even if the attacker moves away or dies', () => {
    expect(TAKEOFF_TICKS).toBe(30);
    const s = createSiege({
      layout,
      garrisons: [{ buildingId: 'bay', ships: [
        { ship: 'SNIPER', level: 1, hpLost: 0 },
        { ship: 'SHIELD', level: 1, hpLost: 0 },
        { ship: 'SWARM', level: 1, hpLost: 0 },
      ] }],
      seed: 1,
    });
    deployShip(s, { ship: 'SNIPER', level: 1, x: 21.5, y: 29.5 }); // within 10 tiles at tick 0
    const launchTicks: number[] = [];
    let seenDrops = 0;
    for (let t = 0; t < 100; t++) {
      // Kill the attacker right after tick 0 so no attacker is near for ticks 1..99.
      if (t === 1) { s.units[0]!.alive = false; s.units[0]!.hp = 0; }
      stepSiege(s);
      const defs = s.units.filter((u) => u.team === 'DEFENSE');
      const drops = new Set(defs.map((u) => u.drop)).size;
      if (drops > seenDrops) { launchTicks.push(t); seenDrops = drops; }
    }
    expect(launchTicks).toEqual([0, TAKEOFF_TICKS, 2 * TAKEOFF_TICKS]);
  });

  it('keeps ships inside untouched if the hangar falls before alarm or after the first ship leaves', () => {
    // Falls before any alarm: none ever leave.
    const before = createSiege({ layout, garrisons, seed: 1 });
    before.buildings[0]!.alive = false;
    deployShip(before, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });
    run(before, 90);
    expect(before.units.filter((u) => u.team === 'DEFENSE')).toHaveLength(0);
    expect(garrisonsAfter(before, siegeResult(before))[0]!.ships).toEqual(garrisons[0]!.ships);

    // Falls after the first of 3 ships leaves: the other two never launch and keep their hpLost untouched.
    const ships = [
      { ship: 'SNIPER' as const, level: 1, hpLost: 0 },
      { ship: 'SHIELD' as const, level: 1, hpLost: 50 },
      { ship: 'BOMBER' as const, level: 1, hpLost: 10 },
    ];
    const s = createSiege({ layout, garrisons: [{ buildingId: 'bay', ships }], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });
    stepSiege(s); // tick 0: first ship launches
    expect(s.units.filter((u) => u.team === 'DEFENSE')).toHaveLength(1);
    // Destroy the bay before tick 30 and let the launched SNIPER die.
    s.buildings[0]!.alive = false;
    s.buildings[0]!.hp = 0;
    run(s, 100);
    expect(s.units.filter((u) => u.team === 'DEFENSE')).toHaveLength(1);
    const res = siegeResult(s);
    const firstAlive = res.defenders[0]!.alive;
    const after = garrisonsAfter(s, res)[0]!.ships;
    const untouched = after.slice(firstAlive ? 1 : 0);
    expect(untouched).toEqual([
      { ship: 'SHIELD', level: 1, hpLost: 50 },
      { ship: 'BOMBER', level: 1, hpLost: 10 },
    ]);
  });

  it('maps interleaved launches from two hangars to the right ship in garrisonsAfter', () => {
    const twoBays = [B('bayA', 'FLEET_HANGAR', 6, 20), B('bayB', 'FLEET_HANGAR', 30, 20), B('st', 'ALLOY_STORAGE', 20, 4)];
    const s = createSiege({
      layout: twoBays,
      garrisons: [
        { buildingId: 'bayA', ships: [{ ship: 'SHIELD', level: 1, hpLost: 0 }, { ship: 'SNIPER', level: 1, hpLost: 0 }] },
        { buildingId: 'bayB', ships: [{ ship: 'BOMBER', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 0 }] },
      ],
      seed: 1,
    });
    // Alarm bayA at tick 0 -> A0 gets drop 0.
    deployShip(s, { ship: 'SHIELD', level: 1, x: 8, y: 29 });
    run(s, 10);
    // Alarm bayB at tick 10 -> B0 gets drop 1.
    deployShip(s, { ship: 'SHIELD', level: 1, x: 32, y: 29 });
    // Run past tick 40 so A1 launches at tick 30 (drop 2) and B1 launches at tick 40 (drop 3).
    run(s, 45);
    const defs = s.units.filter((u) => u.team === 'DEFENSE');
    const byDrop = (d: number) => defs.filter((u) => u.drop === d);
    // Damage/kill specifically: A0 (drop 0) hurt by 100, B0 (drop 1) killed, A1 (drop 2) alive unhurt, B1 (drop 3, SWARM) alive with 1 drone dead.
    byDrop(0)[0]!.hp = byDrop(0)[0]!.maxHp - 100;
    byDrop(1)[0]!.hp = 0; byDrop(1)[0]!.alive = false;
    byDrop(2)[0]!.hp = byDrop(2)[0]!.maxHp;
    byDrop(3)[0]!.hp = 0; byDrop(3)[0]!.alive = false;
    const after = garrisonsAfter(s, siegeResult(s));
    expect(after[0]!.buildingId).toBe('bayA');
    expect(after[0]!.ships).toEqual([
      { ship: 'SHIELD', level: 1, hpLost: 100 },
      { ship: 'SNIPER', level: 1, hpLost: 0 },
    ]);
    expect(after[1]!.buildingId).toBe('bayB');
    expect(after[1]!.ships).toHaveLength(1);
    expect(after[1]!.ships[0]!.ship).toBe('SWARM');
    expect(after[1]!.ships[0]!.hpLost).toBeGreaterThan(0);
  });

  it('they hunt the nearest attacker, and attackers near them fight back', () => {
    const s = createSiege({ layout, garrisons, seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });
    run(s, 10 * 30);
    const attacker = s.units[0]!;
    expect(attacker.hp).toBeLessThan(attacker.maxHp);
    expect(attacker.target?.kind === 'UNIT' || !attacker.alive || s.units.filter((u) => u.team === 'DEFENSE').every((u) => !u.alive)).toBe(true);
    // Its blows land on a hull or on a defending Shield's barrier.
    expect(s.units.filter((u) => u.team === 'DEFENSE').some((u) => u.hp < u.maxHp || u.barrier < u.barrierMax)).toBe(true);
  });

  it('reports the defenders apart and leaves the attacker’s drop numbers alone', () => {
    const s = createSiege({ layout, garrisons, seed: 1 });
    deployShip(s, { ship: 'SNIPER', level: 1, x: 21.5, y: 29.5 });
    run(s, 4 * 30);
    deployShip(s, { ship: 'SNIPER', level: 1, x: 1, y: 1 });
    const r = siegeResult(s);
    expect(r.ships.map((x) => x.drop)).toEqual([0, 1]);
    expect(r.defenders.map((x) => [x.drop, x.ship])).toEqual([[0, 'SHIELD'], [1, 'SWARM']]);
  });

  it('the Clan Hangar works the same way', () => {
    const s = createSiege({ layout: [B('ch', 'CLAN_HANGAR', 20, 20), B('st', 'ALLOY_STORAGE', 4, 4)], garrisons: [{ buildingId: 'ch', ships: [{ ship: 'SNIPER', level: 1, hpLost: 0 }] }], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });
    stepSiege(s);
    expect(s.units.filter((u) => u.team === 'DEFENSE').map((u) => u.ship)).toEqual(['SNIPER']);
  });
});
