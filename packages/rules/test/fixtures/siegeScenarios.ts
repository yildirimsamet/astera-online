import type { CapsuleCounts } from '../../src/base2d/capsules.js';
import type { ShipType } from '../../src/base2d/ships.js';
import { sampleKm5Base, sampleKm5Garrisons, sampleShips, type CapsuleDrop, type DropCommand, type FleetShip, type SiegeLayoutItem } from '../../src/siege2d/index.js';

/**
 * Fixed sieges for the golden hashes (siege2d-golden.test.ts) and the cross-engine tool
 * (tools/combat2d-cross-engine), on the sample KM 5 base (`siege2d/samples.ts`).
 */
export interface SiegeScenario {
  layout: SiegeLayoutItem[];
  garrisons: { buildingId: string; ships: FleetShip[] }[];
  fleet: FleetShip[];
  drops: DropCommand[];
  capsules?: CapsuleCounts;
  capsuleDrops?: CapsuleDrop[];
}

const ships = sampleShips;
const line = (ship: ShipType, n: number, tick: number, x: (i: number) => number, y: (i: number) => number): DropCommand[] =>
  Array.from({ length: n }, (_, i) => ({ tick: tick + i * 3, ship, x: x(i), y: y(i) }));

export const SIEGE_SCENARIOS: Record<string, () => SiegeScenario> = {
  km5Mixed: () => ({
    layout: sampleKm5Base(), garrisons: sampleKm5Garrisons(),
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
    layout: sampleKm5Base(), garrisons: sampleKm5Garrisons(),
    fleet: [...ships('ASSASSIN', 1, 4), ...ships('VORTEX', 1, 2), ...ships('EMP', 1, 2), ...ships('BOMBER', 1, 2), ...ships('SWARM', 1, 4)],
    drops: [
      ...line('EMP', 2, 0, (i) => 19 + i * 3, () => 40.5),
      ...line('VORTEX', 2, 30, (i) => 17 + i * 7, () => 40.5),
      ...line('BOMBER', 2, 45, (i) => 20 + i, () => 41),
      ...line('ASSASSIN', 4, 120, () => 1, (i) => 14 + i * 4),
      ...line('SWARM', 4, 200, () => 40.8, (i) => 12 + i * 5),
    ],
  }),
  capsulesRaid: () => ({
    layout: sampleKm5Base(), garrisons: sampleKm5Garrisons(),
    fleet: [...ships('SHIELD', 2, 4), ...ships('SNIPER', 2, 8), ...ships('SWARM', 2, 4)],
    drops: [
      ...line('SHIELD', 4, 0, () => 1, (i) => 17 + i * 2),
      ...line('SNIPER', 8, 60, (i) => 12 + i * 2, () => 40.5),
      ...line('SWARM', 4, 180, (i) => 14 + i * 3, () => 0.8),
    ],
    capsules: { RAGE: 1, MEND: 1, PLASMA: 1, BLIGHT: 1, BREAKER: 1 },
    capsuleDrops: [
      { tick: 30, capsule: 'BREAKER', x: 15.5, y: 20.5 },
      { tick: 60, capsule: 'RAGE', x: 10, y: 20 },
      { tick: 120, capsule: 'PLASMA', x: 19.5, y: 17.5 },
      { tick: 150, capsule: 'BLIGHT', x: 11, y: 20 },
      { tick: 210, capsule: 'MEND', x: 16, y: 20 },
    ],
  }),
  g9SynergyRaid: () => ({
    layout: sampleKm5Base(),
    garrisons: [
      { buildingId: 'fh1', ships: [...ships('GUARDIAN', 2, 1), ...ships('HUNTER', 2, 2), ...ships('SNIPER', 2, 3)] },
      { buildingId: 'ch', ships: [...ships('SHIELD', 2, 1), ...ships('BOMBER', 2, 1)] },
    ],
    fleet: [...ships('GUARDIAN', 2, 3), ...ships('HUNTER', 2, 6), ...ships('LANCER', 2, 4), ...ships('SNIPER', 2, 6), ...ships('SWARM', 2, 4)],
    drops: [
      ...line('GUARDIAN', 3, 0, () => 1, (i) => 17 + i * 3),
      ...line('SNIPER', 6, 15, () => 0.8, (i) => 15 + i * 2),
      ...line('HUNTER', 6, 45, (i) => 14 + i * 2, () => 40.5),
      ...line('LANCER', 4, 90, () => 40.5, (i) => 15 + i * 3),
      ...line('SWARM', 4, 150, (i) => 15 + i * 3, () => 0.8),
    ],
  }),
};
