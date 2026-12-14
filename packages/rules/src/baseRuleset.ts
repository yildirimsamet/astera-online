import { PROBE } from './constants.js';

/**
 * THE BASE SEASON (owner 2026-12-03). Every capital of it carries a base: the world's resources and ships are the
 * base's, an attack is fought on it by hand from orbit, and its eight warships are the only ones. A galaxy dealt
 * before it plays on as it was.
 */
export const BASE_RULESET_VERSION = 23;

export const baseApplies = (rulesetVersion: number): boolean => rulesetVersion >= BASE_RULESET_VERSION;

/**
 * G8, THE BASE SEASON'S PACE (owner 2026-12-04; base season only, owner 2026-12-11). Its Prospector flies 3× faster
 * and comes home laden at full speed; its probe flies 10 % slower. A galaxy dealt before it keeps the constants.
 */
export const BASE_PACE = { prospectorSpeed: 3, prospectorReturnSpeedFactor: 1, probeSpeed: 0.9 } as const;

/**
 * v2 probe cost indexed by Command Center level (KM 1..10, owner 2026-12-13). Scales gently with
 * production so probes stay affordable without becoming negligible at high KM; v1 keeps `PROBE`.
 */
export const BASE_PROBE_COST_BY_KM: readonly { readonly alloy: number; readonly crystal: number }[] = [
  { alloy: 65, crystal: 40 },       // KM 1
  { alloy: 150, crystal: 100 },     // KM 2
  { alloy: 300, crystal: 200 },     // KM 3
  { alloy: 600, crystal: 400 },     // KM 4
  { alloy: 1_000, crystal: 700 },   // KM 5
  { alloy: 1_500, crystal: 1_000 }, // KM 6
  { alloy: 2_000, crystal: 1_400 }, // KM 7
  { alloy: 2_500, crystal: 1_800 }, // KM 8
  { alloy: 3_200, crystal: 2_200 }, // KM 9
  { alloy: 4_000, crystal: 2_800 }, // KM 10
];

export function probeCostFor(
  rulesetVersion: number,
  km = 1,
): { alloy: number; crystal: number; deuterium: 0 } {
  if (!baseApplies(rulesetVersion)) {
    return { alloy: PROBE.alloy, crystal: PROBE.crystal, deuterium: 0 };
  }
  const idx = Math.max(0, Math.min(BASE_PROBE_COST_BY_KM.length - 1, Math.floor(km) - 1));
  const row = BASE_PROBE_COST_BY_KM[idx]!;
  return { alloy: row.alloy, crystal: row.crystal, deuterium: 0 };
}

/**
 * v2 asteroid economy & single-Prospector balance (owner 2026-12-13).
 *
 * Each asteroid level 1..5 belongs to a 2-KM band (KM 1-2 -> Lv1, ..., KM 9-10 -> Lv5).
 * Its ore equals the average max hourly Alloy+Crystal output of its two KM levels:
 *   Lv1 (KM 1-2): avg(400, 3200)     =  1,800
 *   Lv2 (KM 3-4): avg(7800, 15200)   = 11,500
 *   Lv3 (KM 5-6): avg(28000, 33600)  = 30,800
 *   Lv4 (KM 7-8): avg(42000, 50400)  = 46,200
 *   Lv5 (KM 9-10): avg(58800, 68600) = 63,700
 */
export const BASE_ASTEROID_ORE_BY_LEVEL: readonly number[] = [0, 1_800, 11_500, 30_800, 46_200, 63_700];

/** v2 production is 50/50 Alloy/Crystal, so asteroid seams center on 50%. */
export const BASE_ASTEROID_CRYSTAL_SHARE = { min: 0.40, max: 0.60 } as const;

/**
 * Modest Deuterium bonus on v2 isotope asteroids: 0.4%-0.8% of total ore from minute 0
 * (Lv1: 7-14, Lv2: 46-92, Lv3: 123-246, Lv4: 185-370, Lv5: 255-510 Deut across a full rock).
 */
export const BASE_ASTEROID_ISOTOPE = {
  frontierStartsAtMinutes: 0,
  isotopeCadence: 5,
  isotopeBonusCadence: 10,
  isotopeShareMin: 0.004,
  isotopeShareMax: 0.008,
  rotateByHour: true,
} as const;

/**
 * Single upgradable Prospector per planet in v2: hold scales across Mining Dock levels 1..5
 * (~39% of each band's rock so a commander takes 2-3 trips rather than stripping it in one shot).
 */
export const BASE_PROSPECTOR_HOLD_BY_DOCK: readonly number[] = [0, 700, 4_500, 12_000, 18_000, 25_000];

/** Which asteroid level (1..5) a commander at Command Center level `km` sees and mines in v2. */
export const asteroidBandForKm = (km: number): number =>
  Math.max(1, Math.min(5, Math.ceil(Math.max(1, Math.floor(km)) / 2)));

/** Hold of the single v2 Prospector for a Mining Dock at `dockLevel` (0..5). */
export const baseProspectorHold = (dockLevel: number): number =>
  BASE_PROSPECTOR_HOLD_BY_DOCK[Math.max(0, Math.min(Math.floor(dockLevel), BASE_PROSPECTOR_HOLD_BY_DOCK.length - 1))] ?? 0;

/**
 * Fair hourly asteroid level weights for v2 given player counts per KM band (`bandCounts[1..5]`).
 *
 * Empty bands receive 0 weight (no wasted invisible rocks on Day 1); every populated band gets
 * 50% equal share (protecting small low/high-KM cohorts) + 50% proportional share.
 * Falls back to uniform `[0, 0.2, 0.2, 0.2, 0.2, 0.2]` when the galaxy has no bases yet.
 */
export function baseAsteroidLevelWeights(bandCounts: readonly number[]): number[] {
  const counts = [0, 1, 2, 3, 4, 5].map((lvl) => (lvl === 0 ? 0 : Math.max(0, Math.floor(bandCounts[lvl] ?? 0))));
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (total <= 0) return [0, 0.2, 0.2, 0.2, 0.2, 0.2];
  const populated = counts.filter((n) => n > 0).length;
  return counts.map((n, lvl) => {
    if (lvl === 0 || n <= 0) return 0;
    return 0.5 / populated + 0.5 * (n / total);
  });
}
