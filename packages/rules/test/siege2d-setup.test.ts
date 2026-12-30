import { describe, expect, it } from 'vitest';
import { levelsOf } from '../src/base2d/index.js';
import { SIEGE, createSiege, wallAt, type SiegeLayoutItem } from '../src/siege2d/index.js';

/**
 * v2 STEP 2.2 (plan §10.5). A siege starts from the defender's layout: every built building with
 * its CoC hit points, walls as a tile grid, traps hidden and armed. 30 ticks a second, 180 s.
 */
const layout: SiegeLayoutItem[] = [
  { id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', level: 2, x: 19, y: 19 },
  { id: 'c1', kind: 'BUILDING', type: 'BASTION', level: 3, x: 10, y: 10 },
  { id: 'site', kind: 'BUILDING', type: 'MORTAR', level: 0, x: 30, y: 30 },
  { id: 'w1', kind: 'WALL', type: 'ENERGY_WALL', level: 2, x: 18, y: 18 },
  { id: 'w2', kind: 'WALL', type: 'ENERGY_WALL', level: 1, x: 18, y: 19 },
  { id: 't1', kind: 'TRAP', type: 'PLASMA_MINE', level: 1, x: 5, y: 5 },
  { id: 'o1', kind: 'OBSTACLE', type: 'DEBRIS', level: 0, x: 4, y: 30, size: 2 },
];

describe('siege2d setup', () => {
  it('runs 30 ticks a second for 180 s on the 42-tile field', () => {
    expect(SIEGE).toMatchObject({ tickRate: 30, maxTicks: 5400, size: 42 });
  });

  it('places every built building with its tuned hit points and centre; a level-0 site is not there', () => {
    const s = createSiege({ layout, seed: 1 });
    expect(s.buildings.map((b) => b.id)).toEqual(['cc', 'c1']);
    // CoC's 800 for a level-2 Command Center, × BUILDING_HP_TUNE 0.85 (owner 2026-12-16); a gun stands GUN_HP_TUNE (v5.1).
    expect(s.buildings[0]).toMatchObject({ type: 'COMMAND_CENTER', hp: 680, maxHp: 680, cx: 21, cy: 21, w: 4, h: 4, alive: true, isDefense: false });
    expect(s.buildings[1]).toMatchObject({ type: 'BASTION', hp: 393, cx: 11.5, cy: 11.5, w: 3, h: 3, isDefense: true });
  });

  // Owner 2026-12-11, "Dikdörtgen yerleşim … istiyorum": a rectangle stands on its own tiles, turned or not.
  it('stands a rectangle on its own sides, turned or not, centred between them', () => {
    const fh = (turned: boolean): SiegeLayoutItem => ({ id: 'fh', kind: 'BUILDING', type: 'FLEET_HANGAR', level: 1, x: 10, y: 20, ...(turned ? { turned: true as const } : {}) });
    expect(createSiege({ layout: [layout[0]!, fh(false)], seed: 1 }).buildings[1]).toMatchObject({ w: 4, h: 3, cx: 12, cy: 21.5 });
    expect(createSiege({ layout: [layout[0]!, fh(true)], seed: 1 }).buildings[1]).toMatchObject({ w: 3, h: 4, cx: 11.5, cy: 22 });
  });

  it('keeps walls as a tile grid with their level’s hit points', () => {
    const s = createSiege({ layout, seed: 1 });
    expect(wallAt(s, 18, 18)).toBe(levelsOf('ENERGY_WALL')[1]!.hp);
    expect(wallAt(s, 18, 19)).toBe(levelsOf('ENERGY_WALL')[0]!.hp);
    expect(wallAt(s, 17, 18)).toBe(0);
    expect(wallAt(s, -1, 0)).toBe(0);
  });

  it('arms traps hidden; obstacles take no part', () => {
    const s = createSiege({ layout, seed: 1 });
    expect(s.traps).toEqual([expect.objectContaining({ id: 't1', type: 'PLASMA_MINE', level: 1, cx: 5.5, cy: 5.5, armed: true })]);
  });

  it('counts only buildings toward destruction, and starts at tick 0, unfinished', () => {
    const s = createSiege({ layout, seed: 1 });
    expect(s.countedBuildings).toBe(2);
    expect(s).toMatchObject({ tick: 0, finished: false, units: [] });
  });
});
