import { COC_BUILDINGS, type CocLevel } from './cocData.generated.js';

/**
 * Astera's own building beside the CoC ones: the Garrison Bay (Savunma Hangarı), which holds the
 * defender's own garrison fleet. No CoC counterpart; plan §3.3: 3×3, one per base, 7 levels at
 * KM 2–8. Hit points come with the battle work (Faz 3).
 */
export const GARRISON_BAY_FOOTPRINT = 3;
export const GARRISON_BAY_LEVELS: readonly CocLevel[] = [
  [500, 60], [8000, 3600], [45_000, 14_400], [150_000, 28_800], [450_000, 57_600], [900_000, 86_400], [1_500_000, 129_600],
].map(([cost, seconds], i) => ({ level: i + 1, km: i + 2, cost: cost!, resource: 'ALLOY', seconds: seconds!, housing: 5 * (i + 1) }));

/**
 * DEUTERIUM EARLY (owner 2026-12-03). CoC keeps dark elixir for its seventh level; here it is what every raid flies
 * on, so the Command Center holds some from the first level and the drill stands from KM 2, three levels before
 * CoC's seven. Numbers to be calibrated in play.
 */
const CC_DEUTERIUM = [100, 200, 300, 450, 700, 1200] as const;
export const COMMAND_CENTER_LEVELS: readonly CocLevel[] = COC_BUILDINGS.COMMAND_CENTER.levels.map((l, i) =>
  (i < CC_DEUTERIUM.length ? { ...l, storage: { ...l.storage, DEUTERIUM: CC_DEUTERIUM[i]! } } : l));
export const DEUTERIUM_DRILL_FROM_KM = 2;
const EARLY_DRILL: readonly CocLevel[] = [
  { level: 1, km: 2, cost: 1500, resource: 'CRYSTAL', seconds: 600, hp: 400, perHour: 12, collectorMax: 100 },
  { level: 2, km: 4, cost: 20_000, resource: 'CRYSTAL', seconds: 3600, hp: 550, perHour: 15, collectorMax: 125 },
  { level: 3, km: 5, cost: 90_000, resource: 'CRYSTAL', seconds: 10_800, hp: 700, perHour: 18, collectorMax: 150 },
];
export const DEUTERIUM_DRILL_LEVELS: readonly CocLevel[] = [
  ...EARLY_DRILL, ...COC_BUILDINGS.DEUTERIUM_DRILL.levels.map((l) => ({ ...l, level: l.level + EARLY_DRILL.length })),
];
