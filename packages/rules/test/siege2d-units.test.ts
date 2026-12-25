import { describe, expect, it } from 'vitest';
import type { BaseBuildingType } from '../src/base2d/grid.js';
import { FIELD_ROLE, SIEGE, SIEGE_PACE, SIEGE_REACH, createSiege, deployShip, stepSiege, wallAt, type SiegeLayoutItem, type SiegeState } from '../src/siege2d/index.js';

/**
 * v2 STEP 2.4 (plan §10.5; Faz 5: the field's numbers, roles.ts). A dropped ship takes its field
 * hit points and blow at its level, the field's reach and pace shrunk by one factor, picks the nearest
 * building (tanks, armour-pickers and the Assassin: the nearest defense), walks the shared path, hits on its reload, and breaks a wall
 * that bars the cheapest way. No defense fires yet (2.5).
 */
const run = (s: SiegeState, ticks: number): void => { for (let i = 0; i < ticks; i++) stepSiege(s); };
const B = (id: string, type: BaseBuildingType, x: number, y: number, level = 1): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level, x, y });

describe('siege2d ships', () => {
  it('a dropped ship takes its field numbers at its level; a Swarm is three drones', () => {
    const s = createSiege({ layout: [], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 1.5, y: 1.5 });
    deployShip(s, { ship: 'SHIELD', level: 2, x: 1.5, y: 2.5 });
    deployShip(s, { ship: 'SWARM', level: 1, x: 1.5, y: 3.5 });
    const shield = FIELD_ROLE.SHIELD;
    expect(s.units.map((u) => [u.ship, u.hp])).toEqual([['SHIELD', shield.hp], ['SHIELD', shield.hp * 1.08], ...Array.from({ length: 3 }, () => ['SWARM', FIELD_ROLE.SWARM.hp])]);
    expect(s.units[0]).toMatchObject({
      team: 'ATTACK', speed: shield.speed * SIEGE_PACE, range: shield.range * SIEGE_REACH, attackTicks: Math.round(shield.every * 30), hitDamage: shield.blow, x: 1.5, y: 1.5,
    });
  });

  it('a wounded ship comes in short of the hit points it lost', () => {
    const s = createSiege({ layout: [], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 1.5, y: 1.5, hpLost: 150 });
    expect(s.units[0]).toMatchObject({ hp: FIELD_ROLE.SHIELD.hp - 150, maxHp: FIELD_ROLE.SHIELD.hp });
  });

  it('goes for the nearest building; Shield goes for the nearest defense first', () => {
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 4, 4), B('can', 'BASTION', 20, 4)], seed: 1 });
    deployShip(s, { ship: 'SWARM', level: 1, x: 1.5, y: 5.5 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 1.5, y: 6.5 });
    stepSiege(s);
    expect(s.units[0]!.target).toEqual({ kind: 'BUILDING', idx: 0 });
    expect(s.units[3]!.target).toEqual({ kind: 'BUILDING', idx: 1 });
  });

  it('walks to its target and brings it down on its reload', () => {
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 10, 10)], seed: 1 });   // 150 hp
    deployShip(s, { ship: 'SHIELD', level: 1, x: 2.5, y: 11.5 });                       // 24 a blow, 7 blows
    run(s, 30 * 30);
    expect(s.buildings[0]!.alive).toBe(false);
    expect(s.units[0]!.x).toBeGreaterThan(8);
    const t = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 10, 10)], seed: 1 });
    deployShip(t, { ship: 'SHIELD', level: 1, x: 2.5, y: 11.5 });
    run(t, 6 * 60);                                                                      // six reloads after it got there at most
    expect(t.buildings[0]!.alive).toBe(true);
  });

  it('breaks a wall that bars the way; a wall-jumper walks over it', () => {
    const ring: SiegeLayoutItem[] = [B('st', 'ALLOY_STORAGE', 20, 20)];
    for (let i = 19; i <= 23; i++) ring.push({ id: `a${String(i)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 1, x: i, y: 19 }, { id: `b${String(i)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 1, x: i, y: 23 });
    for (let i = 20; i <= 22; i++) ring.push({ id: `c${String(i)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 1, x: 19, y: i }, { id: `d${String(i)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 1, x: 23, y: i });
    const s = createSiege({ layout: ring, seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 30.5 });
    run(s, 150);                                                                         // 5.5 tiles at 1.5/s, then at the wall
    expect(s.units[0]!.target?.kind).toBe('WALL');
    run(s, 120 * 30);
    expect(wallAt(s, 21, 23)).toBe(0);
    expect(s.buildings[0]!.alive).toBe(false);
    const j = createSiege({ layout: ring, seed: 1 });
    deployShip(j, { ship: 'ASSASSIN', level: 1, x: 21.5, y: 30.5 });
    run(j, 40 * 30);
    expect(j.buildings[0]!.alive).toBe(false);
    expect(j.walls.every((hp, i) => hp === j.wallMaxHp[i])).toBe(true);
  });

  it('moves on to the next nearest building after a kill, and runs the same way twice', () => {
    const layout = [B('a', 'ALLOY_STORAGE', 6, 6), B('b', 'CRYSTAL_STORAGE', 6, 14), B('c', 'SHIPYARD', 30, 30)];
    const go = (): SiegeState => {
      const s = createSiege({ layout, seed: 1 });
      deployShip(s, { ship: 'SWARM', level: 1, x: 1.5, y: 7.5 });
      run(s, 60 * 30);
      return s;
    };
    const s = go();
    expect(s.buildings.slice(0, 2).every((b) => !b.alive)).toBe(true);
    expect(JSON.stringify(go().units)).toBe(JSON.stringify(s.units));
    expect(s.finished).toBe(true);                                                 // 100 %: the battle stops (2.8)
    expect(s.tick).toBeLessThan(60 * 30);
    expect(SIEGE.maxTicks).toBe(5400);
  });
});
