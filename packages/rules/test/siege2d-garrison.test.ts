import { describe, expect, it } from 'vitest';
import type { BaseBuildingType } from '../src/base2d/grid.js';
import { createSiege, deployShip, siegeResult, stepSiege, type SiegeLayoutItem, type SiegeState } from '../src/siege2d/index.js';

/**
 * v2 STEP 2.9 (plan §3.3, §4.3 rules 2 and 7). A building of the defender's (a Fleet Hangar, the Clan Hangar) holds
 * ships that come out when an attacker gets within 10 tiles of them (or they fall). Out, they hunt
 * the nearest attacker; an attacker with one within 7 tiles (CoC `CHAR_VS_CHAR_RADIUS_FOR_ATTACKER`)
 * turns on it. Their fate is reported apart from the attacker's ships.
 */
const B = (id: string, type: BaseBuildingType, x: number, y: number, level = 1): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level, x, y });
const run = (s: SiegeState, n: number): void => { for (let i = 0; i < n && !s.finished; i++) stepSiege(s); };
const layout = [B('bay', 'REPAIR_YARD', 20, 20), B('st', 'ALLOY_STORAGE', 4, 4)];
const garrisons = [{ buildingId: 'bay', ships: [{ ship: 'SHIELD' as const, level: 1, hpLost: 0 }, { ship: 'SWARM' as const, level: 1, hpLost: 0 }] }];

describe('siege2d home fleet and clan hangar', () => {
  it('keeps its ships in until an attacker comes within 10 tiles, then lets them all out', () => {
    const s = createSiege({ layout, garrisons, seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 33.5 });             // 12 tiles from the bay's centre
    stepSiege(s);
    expect(s.units.filter((u) => u.team === 'DEFENSE')).toHaveLength(0);
    run(s, 2 * 30);
    const out = s.units.filter((u) => u.team === 'DEFENSE');
    expect(out.map((u) => u.ship)).toEqual(['SHIELD', 'SWARM', 'SWARM', 'SWARM', 'SWARM', 'SWARM']);
  });

  it('lets them out if the bay falls first', () => {
    const s = createSiege({ layout, garrisons, seed: 1 });
    s.buildings[0]!.alive = false;
    deployShip(s, { ship: 'SHIELD', level: 1, x: 4, y: 40 });
    stepSiege(s);
    expect(s.units.filter((u) => u.team === 'DEFENSE')).toHaveLength(6);
  });

  it('they hunt the nearest attacker, and attackers near them fight back', () => {
    const s = createSiege({ layout, garrisons, seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });
    run(s, 10 * 30);
    const attacker = s.units[0]!;
    expect(attacker.hp).toBeLessThan(400);
    expect(attacker.target?.kind === 'UNIT' || !attacker.alive || s.units.filter((u) => u.team === 'DEFENSE').every((u) => !u.alive)).toBe(true);
    expect(s.units.filter((u) => u.team === 'DEFENSE').some((u) => u.hp < u.maxHp)).toBe(true);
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
