import { formationPlaces, sampleKm5Base, sampleKm5Garrisons, sampleShips, type FleetShip } from '../../src/siege2d/index.js';
import type { BattleInput } from '../../src/siege2d/battle.js';

/** Golden two-phase battles (R2 D1): the field, then the siege, every phase the live game runs. */
const mixed = (): FleetShip[] => [
  ...sampleShips('SHIELD', 3, 3), ...sampleShips('SNIPER', 3, 8), ...sampleShips('SWARM', 3, 3), ...sampleShips('BOMBER', 3, 3),
  ...sampleShips('HUNTER', 3, 2), ...sampleShips('LANCER', 3, 2), ...sampleShips('ASSASSIN', 3, 2), ...sampleShips('REPAIR', 3, 1),
];
/** The mid and end game ships and one of each of their parts (v5.0). */
const late = (): FleetShip[] => [
  ...sampleShips('SHIELD', 3, 2).map((s) => ({ ...s, modules: [{ id: 'TETHER' as const, level: 2 }] })),
  ...sampleShips('BULWARK', 3, 2).map((s) => ({ ...s, modules: [{ id: 'REACTIVE_PLATES' as const, level: 2 }] })),
  ...sampleShips('SNIPER', 3, 4).map((s) => ({ ...s, modules: [{ id: 'RICOCHET' as const, level: 2 }] })),
  ...sampleShips('HUNTER', 3, 2).map((s) => ({ ...s, modules: [{ id: 'RUN_UP' as const, level: 2 }] })),
  ...sampleShips('BOMBER', 3, 2).map((s) => ({ ...s, modules: [{ id: 'EVADE' as const, level: 2 }] })),
  ...sampleShips('HOOK', 2, 2).map((s) => ({ ...s, modules: [{ id: 'AVENGER' as const, level: 2 }] })),
  ...sampleShips('MIRROR', 2, 2), ...sampleShips('COLOSSUS', 2, 1), ...sampleShips('VORTEX', 2, 1), ...sampleShips('EMP', 2, 1), ...sampleShips('LANCER', 2, 2), ...sampleShips('REPAIR', 3, 1),
];
const home = (): FleetShip[] => [...sampleShips('SHIELD', 2, 2), ...sampleShips('SNIPER', 2, 5), ...sampleShips('BOMBER', 2, 2), ...sampleShips('VORTEX', 2, 1)];

export const BATTLE_SCENARIOS: Record<string, () => BattleInput> = {
  fieldAndSiege: () => {
    const fleet = mixed();
    return { layout: sampleKm5Base(), seed: 7, fleet, plan: { side: 'S', places: formationPlaces(fleet, 'STANDARD', 'ATTACK') }, held: sampleKm5Garrisons(), formation: 'FORTRESS' };
  },
  emptySky: () => {
    const fleet = mixed();
    return { layout: sampleKm5Base(), seed: 11, fleet, plan: { side: 'E', places: formationPlaces(fleet, 'HOOK', 'ATTACK') }, held: [], formation: 'STANDARD' };
  },
  homeHolds: () => {
    const fleet = home();
    return { layout: sampleKm5Base(), seed: 3, fleet, plan: { side: 'N', places: formationPlaces(fleet, 'PINCER', 'ATTACK') }, held: [{ buildingId: sampleKm5Garrisons()[0]!.buildingId, ships: mixed() }], formation: 'STANDARD' };
  },
  lateGame: () => {
    const fleet = late();
    return { layout: sampleKm5Base(), seed: 5, fleet, plan: { side: 'W', places: formationPlaces(fleet, 'STANDARD', 'ATTACK') }, held: [{ buildingId: sampleKm5Garrisons()[0]!.buildingId, ships: late().slice(4) }], formation: 'FORTRESS' };
  },
};
