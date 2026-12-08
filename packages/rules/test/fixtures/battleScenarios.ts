import { formationPlaces, sampleKm5Base, sampleKm5Garrisons, sampleShips, type FleetShip } from '../../src/siege2d/index.js';
import type { BattleInput } from '../../src/siege2d/battle.js';

/** Golden two-phase battles (R2 D1): the field, then the siege, every phase the live game runs. */
const mixed = (): FleetShip[] => [
  ...sampleShips('SHIELD', 3, 3), ...sampleShips('SNIPER', 3, 8), ...sampleShips('SWARM', 3, 3), ...sampleShips('BOMBER', 3, 3),
  ...sampleShips('HUNTER', 3, 2), ...sampleShips('LANCER', 3, 2), ...sampleShips('ASSASSIN', 3, 2), ...sampleShips('REPAIR', 3, 1),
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
};
