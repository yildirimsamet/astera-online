import type { CommanderHull } from '../../src/base2d/index.js';
import { sampleKm5Base, sampleKm5Garrisons, sampleShips, type FleetShip } from '../../src/siege2d/index.js';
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

/**
 * The places as a raid stores them, laid before the attacker's front rank stood by hp (2026-12-26: tough ships ahead).
 * Written out, so a new way to line a fleet up never moves a pin: a stored battle keeps the places it was fought from.
 */
const stored = (at: readonly (readonly [number, number])[]) => at.map(([x, y]) => ({ x, y }));
const FIELD_AND_SIEGE = stored([
  [18.689999999999994, 44.595], [31.95999999999999, 44.595], [16.039999999999996, 44.595], [26.3, 49.865], [19.5, 49.865], [28.5, 49.865],
  [17.3, 49.865], [30.7, 49.865], [15.1, 49.865], [32.9, 49.865], [24, 52.115], [25.324999999999992, 44.595],
  [21.784999999999993, 44.595], [28.86499999999999, 44.595], [25.175000000000004, 47.54], [22.825000000000003, 47.54], [27.525000000000006, 47.54], [36.559999999999995, 44.595],
  [11.439999999999994, 44.595], [24.049999999999997, 49.865], [21.749999999999996, 49.865], [34.38499999999999, 44.595], [13.614999999999995, 44.595], [20.475, 47.54],
]);
const EMPTY_SKY = stored([
  [33.905, 44.595], [20.564999999999998, 44.595], [40.095, 44.595], [18.400000000000002, 52.065], [11.6, 52.065], [20.6, 52.065],
  [9.4, 52.065], [16.1, 54.315], [13.9, 54.315], [18.3, 54.315], [11.700000000000001, 54.315], [17.47, 44.595],
  [37, 44.595], [13.93, 44.595], [18.175, 49.739999999999995], [15.825000000000001, 49.739999999999995], [20.525000000000002, 49.739999999999995], [22.964999999999996, 44.595],
  [35.900000000000006, 47.464999999999996], [16.15, 52.065], [13.85, 52.065], [11.06, 44.595], [38.075, 47.464999999999996], [13.475000000000001, 49.739999999999995],
]);
const HOME_HOLDS = stored([
  [11, 44.15], [37, 44.15], [24, 48.974999999999994], [21.8, 48.974999999999994], [26.2, 48.974999999999994], [19.6, 48.974999999999994],
  [28.4, 48.974999999999994], [21.625, 46.675], [26.375, 46.675], [24, 46.675],
]);
const LATE_GAME = stored([
  [25.325, 44.15], [22.675, 44.15], [27.95, 44.15], [20.05, 44.15], [27.400000000000002, 49.255], [20.6, 49.255],
  [29.6, 49.255], [18.400000000000002, 49.255], [32.875, 44.15], [15.125, 44.15], [17.835, 46.79], [32.51499999999999, 46.79],
  [22.635, 46.79], [27.715, 46.79], [30.525, 44.15], [17.474999999999998, 44.15], [25.175, 46.79], [30.139999999999997, 46.79],
  [20.21, 46.79], [25.15, 49.255], [22.849999999999998, 49.255], [15.485000000000001, 46.79],
]);

export const BATTLE_SCENARIOS: Record<string, () => BattleInput> = {
  fieldAndSiege: () => {
    const fleet = mixed();
    return { layout: sampleKm5Base(), seed: 7, fleet, plan: { side: 'S', places: FIELD_AND_SIEGE }, held: sampleKm5Garrisons(), formation: 'FORTRESS' };
  },
  emptySky: () => {
    const fleet = mixed();
    return { layout: sampleKm5Base(), seed: 11, fleet, plan: { side: 'E', places: EMPTY_SKY }, held: [], formation: 'STANDARD' };
  },
  homeHolds: () => {
    const fleet = home();
    return { layout: sampleKm5Base(), seed: 3, fleet, plan: { side: 'N', places: HOME_HOLDS }, held: [{ buildingId: sampleKm5Garrisons()[0]!.buildingId, ships: mixed() }], formation: 'STANDARD' };
  },
  lateGame: () => {
    const fleet = late();
    return { layout: sampleKm5Base(), seed: 5, fleet, plan: { side: 'W', places: LATE_GAME }, held: [{ buildingId: sampleKm5Garrisons()[0]!.buildingId, ships: late().slice(4) }], formation: 'FORTRESS' };
  },
};

/** `fieldAndSiege` with a Commander Ship on one side or on both, the raider's using its ability by itself (phase 14). */
const withShips = (attacker: CommanderHull | null, defender: CommanderHull | null) => (): BattleInput => ({
  ...BATTLE_SCENARIOS['fieldAndSiege']!(), autoCommanderFrom: 0,
  ...(attacker ? { attackerCommander: { hull: attacker, level: 5 } } : {}), ...(defender ? { defenderCommander: { hull: defender, level: 5 } } : {}),
});
export const ONE_SHIP_SCENARIOS: Record<string, () => BattleInput> = {
  'AKINCI v -': withShips('AKINCI', null), 'HISAR v -': withShips('HISAR', null), 'KILAVUZ v -': withShips('KILAVUZ', null),
  '- v AKINCI': withShips(null, 'AKINCI'), '- v HISAR': withShips(null, 'HISAR'), '- v KILAVUZ': withShips(null, 'KILAVUZ'),
};
export const TWO_SHIP_SCENARIOS: Record<string, () => BattleInput> = {
  'HISAR v AKINCI': withShips('HISAR', 'AKINCI'), 'AKINCI v KILAVUZ': withShips('AKINCI', 'KILAVUZ'), 'KILAVUZ v HISAR': withShips('KILAVUZ', 'HISAR'),
  'AKINCI v HISAR': withShips('AKINCI', 'HISAR'), 'KILAVUZ v AKINCI': withShips('KILAVUZ', 'AKINCI'), 'HISAR v KILAVUZ': withShips('HISAR', 'KILAVUZ'),
};
