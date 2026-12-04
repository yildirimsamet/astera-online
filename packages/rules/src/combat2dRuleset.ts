import { baseApplies } from './baseRuleset.js';
import { HULLS } from './hulls.js';
import type { HullId, ResearchProjectId } from './types.js';

/**
 * THE PHYSICAL COMBAT SEASON. Owner plan 2026-11-27 (`docs/muharebe-temel-plani-2026-11-27.md`),
 * decision O4: it opens with a new season only; a season dealt before it finishes on the
 * legacy engine. The number is assigned again at merge time if master has taken it.
 */
export const COMBAT2D_RULESET_VERSION = 22;

export const combat2dApplies = (rulesetVersion: number): boolean =>
  rulesetVersion >= COMBAT2D_RULESET_VERSION;

/**
 * Whether a season may build or receive this hull. A season fields either the eight physical
 * warships or the legacy warships, never both; G9 base-only warships (`family: 'BASE'`) belong
 * to base seasons; transports, the collector, the Prospector and the three ground guns belong
 * to every season.
 */
export function hullOfferedInRuleset(id: HullId, rulesetVersion: number): boolean {
  const hull = HULLS[id];
  if (hull.family === 'BASE') return baseApplies(rulesetVersion);
  if (hull.family === 'PHYSICAL') return combat2dApplies(rulesetVersion);
  const legacyWarship = !hull.ground && (hull.cls === 'SKIRMISHER' || hull.cls === 'LANCE' || hull.cls === 'BULWARK');
  return !legacyWarship || !combat2dApplies(rulesetVersion);
}

/**
 * Combat research is off in Sürüm 1 (owner, 2026-11-27: "temel yapı otursun"). These buy
 * nothing in a physical season — four multiply legacy stats, and Starship Engineering only
 * unlocks legacy hulls — so they are not sold there at all.
 */
const LEGACY_COMBAT_RESEARCH: ReadonlySet<ResearchProjectId> = new Set([
  'STARSHIP_ENGINEERING', 'SHIP_POWER', 'SHIP_ARMOR', 'SHIP_SHIELDS', 'EMPLACEMENT_DOCTRINE',
]);

export const researchOfferedInRuleset = (id: ResearchProjectId, rulesetVersion: number): boolean =>
  !combat2dApplies(rulesetVersion) || !LEGACY_COMBAT_RESEARCH.has(id);
