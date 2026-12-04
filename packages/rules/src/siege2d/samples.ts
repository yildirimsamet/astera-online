import type { CocTrapId } from '../base2d/cocData.generated.js';
import type { BaseBuildingType } from '../base2d/grid.js';
import type { ShipType } from '../base2d/ships.js';
import type { FleetShip } from './drops.js';
import type { SiegeLayoutItem } from './types.js';

/**
 * A lawful sample KM 5 base (walled core, the five defense kinds, traps, a home fleet and a
 * Clan Hangar with ships in): the golden sieges and the `?raid2d=1` lab fight it.
 */
const B = (id: string, type: BaseBuildingType, level: number, x: number, y: number): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level, x, y });
const T = (id: string, type: CocTrapId, level: number, x: number, y: number): SiegeLayoutItem => ({ id, kind: 'TRAP', type, level, x, y });

export function sampleKm5Base(): SiegeLayoutItem[] {
  const out: SiegeLayoutItem[] = [
    B('cc', 'COMMAND_CENTER', 5, 19, 19),
    B('as1', 'ALLOY_STORAGE', 6, 16, 16), B('as2', 'ALLOY_STORAGE', 6, 23, 16),
    B('cs1', 'CRYSTAL_STORAGE', 6, 16, 23), B('cs2', 'CRYSTAL_STORAGE', 6, 23, 23),
    B('mo', 'MORTAR', 2, 19, 16), B('th', 'THORN', 2, 19, 23),
    B('b1', 'BASTION', 5, 10, 10), B('b2', 'BASTION', 5, 30, 10), B('b3', 'BASTION', 5, 20, 30),
    B('h1', 'HARPOON', 3, 10, 30), B('h2', 'HARPOON', 3, 30, 30), B('h3', 'HARPOON', 3, 31, 20),
    B('r1', 'ALLOY_REFINERY', 6, 4, 4), B('r2', 'ALLOY_REFINERY', 6, 4, 14), B('r3', 'ALLOY_REFINERY', 6, 4, 24),
    B('r4', 'ALLOY_REFINERY', 6, 35, 4), B('r5', 'ALLOY_REFINERY', 6, 35, 14),
    B('e1', 'CRYSTAL_EXTRACTOR', 6, 4, 34), B('e2', 'CRYSTAL_EXTRACTOR', 6, 14, 4), B('e3', 'CRYSTAL_EXTRACTOR', 6, 24, 4),
    B('e4', 'CRYSTAL_EXTRACTOR', 6, 35, 34), B('e5', 'CRYSTAL_EXTRACTOR', 6, 14, 35),
    B('sy', 'SHIPYARD', 5, 25, 35), B('lab', 'RESEARCH_LAB', 3, 35, 25),
    B('fh1', 'FLEET_HANGAR', 3, 9, 19), B('fh2', 'FLEET_HANGAR', 3, 29, 3),
    B('ry', 'REPAIR_YARD', 3, 14, 10), B('ch', 'CLAN_HANGAR', 2, 26, 10),
    B('d1', 'BUILDER_DOCK', 1, 3, 9), B('d2', 'BUILDER_DOCK', 1, 37, 9),
    T('m1', 'PLASMA_MINE', 2, 13, 20), T('m2', 'PLASMA_MINE', 2, 28, 21), T('m3', 'PLASMA_MINE', 2, 20, 13), T('m4', 'PLASMA_MINE', 2, 21, 28),
    T('s1', 'PULSE_SPRING', 1, 12, 13), T('s2', 'PULSE_SPRING', 1, 28, 27),
  ];
  for (let i = 15; i <= 26; i++) {
    out.push(
      { id: `wt${String(i)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 4, x: i, y: 15, ...(i === 22 ? { gate: true as const } : {}) },
      { id: `wb${String(i)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 4, x: i, y: 26, ...(i === 22 ? { gate: true as const } : {}) },
    );
    if (i > 15 && i < 26) {
      out.push(
        { id: `wl${String(i)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 4, x: 15, y: i, ...(i === 20 ? { gate: true as const } : {}) },
        { id: `wr${String(i)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 4, x: 26, y: i, ...(i === 20 ? { gate: true as const } : {}) },
      );
    }
  }
  return out;
}


export const sampleShips = (ship: ShipType, level: number, n: number, hpLost = 0): FleetShip[] => Array.from({ length: n }, () => ({ ship, level, hpLost }));

/** The sample base's held ships. */
export function sampleKm5Garrisons(): { buildingId: string; ships: FleetShip[] }[] {
  return [
    { buildingId: 'fh1', ships: [...sampleShips('SHIELD', 1, 1), ...sampleShips('SNIPER', 1, 3)] },
    { buildingId: 'ch', ships: sampleShips('BOMBER', 1, 2) },
  ];
}
