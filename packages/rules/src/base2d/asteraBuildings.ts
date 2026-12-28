import { ANTI_STRATEGIC, PROBE_DEFENCE } from '../constants.js';
import { baseProspectorHold } from '../baseRuleset.js';
import { COC_BUILDINGS, type CocLevel } from './cocData.generated.js';

/**
 * THE REPAIR YARD (owner 2026-12-04, the brief: "ayrı Tamirhane"). The wounded are mended and the wrecks of the home
 * fleet rebuilt here; a level a Command Center level, from the first. Each level works faster (`repairSpeed`), twice
 * as fast at the top. Numbers to be calibrated in play.
 */
export const REPAIR_YARD_LEVELS: readonly CocLevel[] = [
  [300, 60], [2_000, 600], [8_000, 3_600], [40_000, 14_400], [120_000, 28_800], [350_000, 57_600], [800_000, 86_400], [1_500_000, 129_600],
].map(([cost, seconds], i) => ({ level: i + 1, km: i + 1, cost: cost!, resource: 'ALLOY', seconds: seconds!, hp: 400 + 100 * i }));
export const repairSpeed = (level: number): number => 1 + Math.max(0, Math.min(level, REPAIR_YARD_LEVELS.length) - 1) / (REPAIR_YARD_LEVELS.length - 1);

/**
 * DEUTERIUM EARLY (owner 2026-12-03). CoC keeps dark elixir for its seventh level; here it is what every raid flies
 * on, so the Command Center holds some from the first level and the drill stands from KM 2, three levels before
 * CoC's seven. Numbers to be calibrated in play.
 */
const CC_DEUTERIUM = [100, 200, 300, 450, 700, 1200] as const;
export const COMMAND_CENTER_LEVELS: readonly CocLevel[] = COC_BUILDINGS.COMMAND_CENTER.levels.map((l, i) => {
  const storage = i === 0
    ? { ALLOY: 1500, CRYSTAL: 2500, DEUTERIUM: CC_DEUTERIUM[0] }
    : i < CC_DEUTERIUM.length
      ? { ...l.storage, DEUTERIUM: CC_DEUTERIUM[i]! }
      : l.storage;
  return storage === l.storage ? l : { ...l, storage };
});
export const DEUTERIUM_DRILL_FROM_KM = 2;
/** The second drill, two levels before CoC's: a KM 6 fleet took more than a day and a half of one drill (owner 2026-12-22). */
export const SECOND_DRILL_FROM_KM = 6;
const EARLY_DRILL: readonly CocLevel[] = [
  { level: 1, km: 2, cost: 1500, resource: 'CRYSTAL', seconds: 600, hp: 400, perHour: 12, collectorMax: 100 },
  { level: 2, km: 4, cost: 20_000, resource: 'CRYSTAL', seconds: 3600, hp: 550, perHour: 15, collectorMax: 125 },
  { level: 3, km: 5, cost: 90_000, resource: 'CRYSTAL', seconds: 10_800, hp: 700, perHour: 18, collectorMax: 150 },
];
export const DEUTERIUM_DRILL_LEVELS: readonly CocLevel[] = [
  ...EARLY_DRILL, ...COC_BUILDINGS.DEUTERIUM_DRILL.levels.map((l) => ({ ...l, level: l.level + EARLY_DRILL.length })),
];

/**
 * THE DEUTERIUM STORAGE FROM KM 4 (owner 2026-12-09). KM 4 holds 3 000, KM 5 6 000, KM 6 10 000 (CoC's first level, a
 * KM earlier); from KM 7 CoC's ladder carries on from its second level. Early prices follow the other storages' KM 4–5
 * steps. Numbers to be calibrated in play.
 */
export const DEUTERIUM_STORAGE_FROM_KM = 4;
const EARLY_DEUTERIUM_STORAGE: readonly CocLevel[] = [
  { level: 1, km: 4, cost: 25_000, resource: 'CRYSTAL', seconds: 7_200, hp: 1250, storage: { DEUTERIUM: 3_000 } },
  { level: 2, km: 5, cost: 100_000, resource: 'CRYSTAL', seconds: 14_400, hp: 1600, storage: { DEUTERIUM: 6_000 } },
  { ...COC_BUILDINGS.DEUTERIUM_STORAGE.levels[0]!, level: 3, km: 6 },
];
export const DEUTERIUM_STORAGE_LEVELS: readonly CocLevel[] = [
  ...EARLY_DEUTERIUM_STORAGE,
  ...COC_BUILDINGS.DEUTERIUM_STORAGE.levels.slice(1).map((l) => ({ ...l, level: l.level + EARLY_DEUTERIUM_STORAGE.length - 1 })),
];

/**
 * FLEET HANGAR CAPACITY LADDER (A1, 2026-12-14; owner 2026-12-22): KM 1 = 30 (1×30), KM 2 = 40 (1×40), KM 3 = 90
 * (2×45). The fourth step gives 10, as KM 4 opens no new hangar; from there each gives one more than the last. The last
 * stops at 84, not 85: a fleet of nothing but Swarms at KM 10 (4 hangars) must still fit the field's line-up strip.
 */
const FLEET_HANGAR_HOUSING = [30, 40, 45, 55, 61, 68, 76, 84] as const;
export const FLEET_HANGAR_LEVELS: readonly CocLevel[] = COC_BUILDINGS.FLEET_HANGAR.levels.map((l, i) =>
  (i < FLEET_HANGAR_HOUSING.length ? { ...l, housing: FLEET_HANGAR_HOUSING[i]! } : l));

/**
 * THE SHIPYARD (owner 2026-12-22): CoC's Barracks without the levels that open no ship here (its 3 and 4), numbered
 * without a gap. Migration 0286 moved the bases built on the old numbers. Its 11 and 12 came back as levels 9 and 10 with
 * the Mirror and the Colossus (2026-12-24); the numbers below them did not move.
 */
const SHIPLESS_YARD_LEVELS: ReadonlySet<number> = new Set([3, 4]);
export const SHIPYARD_LEVELS: readonly CocLevel[] = COC_BUILDINGS.SHIPYARD.levels
  .filter((l) => !SHIPLESS_YARD_LEVELS.has(l.level)).map((l, i) => ({ ...l, level: i + 1 }));

/** A refinery or extractor holds twelve hours of its own output at every level (owner 2026-12-09). */
export const COLLECTOR_HOLD_HOURS = 12;
const holdingHours = (levels: readonly CocLevel[]): readonly CocLevel[] =>
  levels.map((l) => ({ ...l, collectorMax: l.perHour! * COLLECTOR_HOLD_HOURS }));
export const ALLOY_REFINERY_LEVELS = holdingHours(COC_BUILDINGS.ALLOY_REFINERY.levels);
export const CRYSTAL_EXTRACTOR_LEVELS = holdingHours(COC_BUILDINGS.CRYSTAL_EXTRACTOR.levels);

/**
 * THE RADAR STATION (owner 2026-12-03: the old game's parts become base buildings, levelled there). Its level is the
 * world's radar: how early an incoming fleet is warned of, its size at 4, where it came from and what it is at 5
 * (`INTEL.radarRange`). One level a Command Center level, from KM 2. Numbers to be calibrated in play.
 */
export const RADAR_STATION_LEVELS: readonly CocLevel[] = [
  [1_000, 300], [10_000, 3_600], [40_000, 10_800], [120_000, 21_600], [350_000, 43_200], [700_000, 64_800], [1_200_000, 86_400], [2_000_000, 129_600],
].map(([cost, seconds], i) => ({ level: i + 1, km: i + 2, cost: cost!, resource: 'CRYSTAL', seconds: seconds!, hp: 500 + 100 * i }));

/**
 * THE PROBE BATTERY (owner 2026-12-03: a defence building of its own). The old battery's four levels
 * (`PROBE_DEFENCE.levels`: charges and refill); each stands at the Command Center level where the Radar Station can
 * already reach the radar it asks for.
 */
export const PROBE_BATTERY_LEVELS: readonly CocLevel[] = [
  [25_000, 7_200], [100_000, 21_600], [300_000, 43_200], [700_000, 86_400],
].map(([cost, seconds], i) => ({ level: i + 1, km: i + 4, cost: cost!, resource: 'ALLOY', seconds: seconds!, hp: 600 + 100 * i }));

/**
 * THE MINING DOCK (owner 2026-12-03, rebalanced 2026-12-13): one upgradable Prospector per planet,
 * unlocked from KM 1 across 5 levels (KM 1, 3, 5, 7, 9) matching the 5 asteroid bands. Each level
 * raises the Prospector's hold (`miningDockHold`); from level 3 the Derrick also grants ×1.5 speed.
 */
export const MINING_DOCK_LEVELS: readonly CocLevel[] = [
  [300, 60, 1],
  [10_000, 1_800, 3],
  [60_000, 10_800, 5],
  [250_000, 28_800, 7],
  [600_000, 57_600, 9],
].map(([cost, seconds, km], i) => ({ level: i + 1, km: km!, cost: cost!, resource: 'ALLOY', seconds: seconds!, hp: 600 + 100 * i }));
export const miningDockCraft = (level: number): number => (level >= 1 ? 1 : 0);
export const miningDockHold = baseProspectorHold;
export const miningDockDerrick = (level: number): boolean => level >= 3;

/**
 * THE WEAPONS WORKSHOP (owner 2026-12-03, G7b): the Death Star and the radiation bombs are made here; its level is
 * what it can make (`weaponsOf`). Numbers to be calibrated in play.
 */
export const WEAPONS_WORKSHOP_LEVELS: readonly CocLevel[] = [
  [900_000, 43_200], [1_600_000, 86_400], [2_600_000, 129_600], [4_000_000, 172_800],
].map(([cost, seconds], i) => ({ level: i + 1, km: i + 6, cost: cost!, resource: 'ALLOY', seconds: seconds!, hp: 900 + 150 * i }));

/**
 * THE INTERCEPTION RAMP (owner 2026-12-03, G7c: a defence building of its own). Its level is how many interceptor
 * charges the base may hold (`rampCharges`), each one shot at a Death Star or a bomb the radar sees come; a level
 * stands over the radar that can fire that far. Numbers to be calibrated in play.
 */
export const INTERCEPT_RAMP_LEVELS: readonly CocLevel[] = [
  [350_000, 28_800], [800_000, 57_600], [1_500_000, 86_400], [2_400_000, 129_600],
].map(([cost, seconds], i) => ({ level: i + 1, km: i + 5, cost: cost!, resource: 'ALLOY', seconds: seconds!, hp: 800 + 150 * i }));
export const rampCharges = (level: number): number => Math.max(0, Math.min(level, INTERCEPT_RAMP_LEVELS.length));

/**
 * THE CAPSULE LAB (owner 2026-12-04, G7): makes battle capsules carried with raid fleets. Levels 1–5 at KM 3–7 (Faz 5,
 * owner 2026-12-16: "Kapsül lab km3'te açılsın"), holding 2/3/4/4/5 slots (1 slot per capsule).
 */
export const CAPSULE_LAB_LEVELS: readonly CocLevel[] = [
  [15_000, 3_600], [60_000, 21_600], [200_000, 43_200], [500_000, 86_400], [1_200_000, 172_800],
].map(([cost, seconds], i) => ({ level: i + 1, km: i + 3, cost: cost!, resource: 'CRYSTAL', seconds: seconds!, hp: 450 + 50 * i }));
/**
 * THE MODULE WORKSHOP (docs/filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md §4.1, K7): levels ship parts one at a time
 * and gives one part slot per level (modules.ts). Lv 2 (KM 5) and Lv 3 (KM 7) open the mid and end
 * game parts (docs/orta-son-oyun-savas-plani-2026-12-24.md §5).
 */
export const MODULE_WORKSHOP_LEVELS: readonly CocLevel[] = [
  { level: 1, km: 3, cost: 6_000, resource: 'ALLOY', seconds: 600, hp: 500 },
  { level: 2, km: 5, cost: 200_000, resource: 'ALLOY', seconds: 21_600, hp: 700 },
  { level: 3, km: 7, cost: 900_000, resource: 'ALLOY', seconds: 86_400, hp: 900 },
];
const CAPSULE_SLOTS = [0, 2, 3, 4, 4, 5] as const;
export const capsuleSlots = (level: number): number => CAPSULE_SLOTS[Math.max(0, Math.min(level, CAPSULE_SLOTS.length - 1))] ?? 0;

/**
 * THE LAUNCH PAD AND ITS CARGO ROCKET (owner 2026-12-04, L10; notebook §11.x K1–K7). Loot rides home in the rocket:
 * it lands in the raided base, fills as the fleet hits what pays, and comes home with the fleet (or alone, if none is
 * left). What it holds is what comes home; the rest stays with the defender. One pad, a level a Command Center level.
 * Each level's hold is about what a full base of the same level can give (`$SP/scripts/lootceil.ts`). Prices to be
 * calibrated in play.
 */
export const LAUNCH_PAD_LEVELS: readonly CocLevel[] = [
  [500, 60], [3_000, 600], [15_000, 3_600], [60_000, 10_800], [150_000, 21_600],
  [350_000, 43_200], [700_000, 64_800], [1_200_000, 86_400], [2_000_000, 129_600], [3_000_000, 172_800],
].map(([cost, seconds], i) => ({ level: i + 1, km: i + 1, cost: cost!, resource: 'ALLOY', seconds: seconds!, hp: 500 + 100 * i }));

/**
 * THE COMMAND RUNWAY ("Komuta Pisti", owner 2026-12-28): 6×3 rotatable runway pad unlocking the Commander Ship at KM 4.
 * One level only (35 000 Alloy, 15 min, 900 HP); the Commander Ship itself progresses via combat XP + instant promotion.
 */
export const COMMAND_PAD_LEVELS: readonly CocLevel[] = [
  { level: 1, km: 4, cost: 35_000, resource: 'ALLOY', seconds: 900, hp: 900 },
];
const HOLD: readonly (readonly [number, number])[] = [
  [0, 0], [1_000, 20], [2_500, 30], [25_000, 50], [100_000, 100], [200_000, 150],
  [250_000, 300], [400_000, 1_500], [500_000, 3_000], [600_000, 5_000], [650_000, 6_000],
];
/** What a rocket from a pad at `level` holds of each resource (alloy and crystal alike, deuterium its own). */
export function cargoHold(level: number): { ALLOY: number; CRYSTAL: number; DEUTERIUM: number } {
  const [main, deuterium] = HOLD[Math.max(0, Math.min(level, HOLD.length - 1))]!;
  return { ALLOY: main, CRYSTAL: main, DEUTERIUM: deuterium };
}

/** Astera's own buildings beside the CoC ones: one of each per base, from the Command Center level of its first level. */
export interface AsteraBuilding { footprint: number; levels: readonly CocLevel[] }
export const ASTERA_BUILDINGS = {
  REPAIR_YARD: { footprint: 3, levels: REPAIR_YARD_LEVELS },
  RADAR_STATION: { footprint: 3, levels: RADAR_STATION_LEVELS },
  PROBE_BATTERY: { footprint: 2, levels: PROBE_BATTERY_LEVELS },
  MINING_DOCK: { footprint: 3, levels: MINING_DOCK_LEVELS },
  WEAPONS_WORKSHOP: { footprint: 3, levels: WEAPONS_WORKSHOP_LEVELS },
  INTERCEPT_RAMP: { footprint: 3, levels: INTERCEPT_RAMP_LEVELS },
  CAPSULE_LAB: { footprint: 3, levels: CAPSULE_LAB_LEVELS },
  MODULE_WORKSHOP: { footprint: 3, levels: MODULE_WORKSHOP_LEVELS },
  LAUNCH_PAD: { footprint: 3, levels: LAUNCH_PAD_LEVELS },
  COMMAND_PAD: { footprint: 3, levels: COMMAND_PAD_LEVELS },
} as const satisfies Record<string, AsteraBuilding>;
export type AsteraBuildingId = keyof typeof ASTERA_BUILDINGS;
export const isAsteraBuilding = (type: string): type is AsteraBuildingId => Object.hasOwn(ASTERA_BUILDINGS, type);

/** Another building a level stands over: the Radar Station level the old battery needed, and the one whose ring a ramp's level fires along. */
export function needsFor(type: string, level: number): { type: AsteraBuildingId; level: number } | null {
  const radar = type === 'PROBE_BATTERY' ? PROBE_DEFENCE.levels[level - 1]?.requiredRadar
    : type === 'INTERCEPT_RAMP' && level >= 1 && level <= INTERCEPT_RAMP_LEVELS.length ? ANTI_STRATEGIC.requiredRadar + level - 1 : undefined;
  return radar === undefined ? null : { type: 'RADAR_STATION', level: radar };
}
