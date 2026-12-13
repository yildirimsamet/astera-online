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
