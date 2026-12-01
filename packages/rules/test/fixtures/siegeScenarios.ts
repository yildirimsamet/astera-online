import type { BaseBuildingType } from '../../src/base2d/grid.js';
import type { CocTrapId } from '../../src/base2d/cocData.generated.js';
import type { ShipType } from '../../src/base2d/ships.js';
import type { DropCommand, FleetShip, SiegeLayoutItem } from '../../src/siege2d/index.js';

/**
 * Fixed sieges for the golden hashes (siege2d-golden.test.ts) and the cross-engine tool
 * (tools/combat2d-cross-engine). A lawful KM 5 base: walled core, five defense kinds outside,
 * traps, a garrison and a clan hangar with ships in.
 */
const B = (id: string, type: BaseBuildingType, level: number, x: number, y: number): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level, x, y });
const T = (id: string, type: CocTrapId, level: number, x: number, y: number): SiegeLayoutItem => ({ id, kind: 'TRAP', type, level, x, y });

function km5Base(): SiegeLayoutItem[] {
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
    B('gb', 'GARRISON_BAY', 3, 14, 10), B('ch', 'CLAN_HANGAR', 2, 26, 10),
    B('d1', 'BUILDER_DOCK', 1, 3, 9), B('d2', 'BUILDER_DOCK', 1, 37, 9),
    T('m1', 'PLASMA_MINE', 2, 13, 20), T('m2', 'PLASMA_MINE', 2, 28, 21), T('m3', 'PLASMA_MINE', 2, 20, 13), T('m4', 'PLASMA_MINE', 2, 21, 28),
    T('s1', 'PULSE_SPRING', 1, 12, 13), T('s2', 'PULSE_SPRING', 1, 28, 27),
  ];
  for (let i = 15; i <= 26; i++) {
    out.push({ id: `wt${String(i)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 4, x: i, y: 15 }, { id: `wb${String(i)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 4, x: i, y: 26 });
    if (i > 15 && i < 26) out.push({ id: `wl${String(i)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 4, x: 15, y: i }, { id: `wr${String(i)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 4, x: 26, y: i });
  }
  return out;
}

export interface SiegeScenario {
  layout: SiegeLayoutItem[];
  garrisons: { buildingId: string; ships: FleetShip[] }[];
  fleet: FleetShip[];
  drops: DropCommand[];
}

const ships = (ship: ShipType, level: number, n: number, hpLost = 0): FleetShip[] => Array.from({ length: n }, () => ({ ship, level, hpLost }));
const line = (ship: ShipType, n: number, tick: number, x: (i: number) => number, y: (i: number) => number): DropCommand[] =>
  Array.from({ length: n }, (_, i) => ({ tick: tick + i * 3, ship, x: x(i), y: y(i) }));

const garrisons = [
  { buildingId: 'gb', ships: [...ships('SHIELD', 1, 1), ...ships('SNIPER', 1, 3)] },
  { buildingId: 'ch', ships: ships('BOMBER', 1, 2) },
];

export const SIEGE_SCENARIOS: Record<string, () => SiegeScenario> = {
  km5Mixed: () => ({
    layout: km5Base(), garrisons,
    fleet: [...ships('SHIELD', 2, 4, 30), ...ships('SWARM', 2, 6), ...ships('SNIPER', 2, 8), ...ships('BOMBER', 2, 3), ...ships('REPAIR', 1, 1)],
    drops: [
      ...line('SHIELD', 4, 0, () => 1, (i) => 17 + i * 2),
      ...line('REPAIR', 1, 60, () => 0.5, () => 20),
      ...line('SNIPER', 8, 90, (i) => 12 + i * 2, () => 40.5),
      ...line('BOMBER', 3, 150, () => 40.5, (i) => 18 + i * 2),
      ...line('SWARM', 6, 240, (i) => 10 + i * 4, () => 0.8),
    ],
  }),
  specialsRaid: () => ({
    layout: km5Base(), garrisons,
    fleet: [...ships('ASSASSIN', 1, 4), ...ships('VORTEX', 1, 2), ...ships('EMP', 1, 2), ...ships('BOMBER', 1, 2), ...ships('SWARM', 1, 4)],
    drops: [
      ...line('EMP', 2, 0, (i) => 19 + i * 3, () => 40.5),
      ...line('VORTEX', 2, 30, (i) => 17 + i * 7, () => 40.5),
      ...line('BOMBER', 2, 45, (i) => 20 + i, () => 41),
      ...line('ASSASSIN', 4, 120, () => 1, (i) => 14 + i * 4),
      ...line('SWARM', 4, 200, () => 40.8, (i) => 12 + i * 5),
    ],
  }),
};
