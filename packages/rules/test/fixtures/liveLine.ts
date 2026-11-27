import { ALL_HULLS, MOBILE_HULLS, MULTI_WORLD, hullOfferedInRuleset, type HullId, type MobileHullId } from '../../src/index.js';

/**
 * THE HULLS TODAY'S SEASONS FIELD. The physical line (ruleset 22, step 2.1 of
 * docs/muharebe-temel-plani-2026-11-27.md) has its own catalogue rules in
 * `combat2d-catalog.test.ts` and never meets the legacy resolver, so the tests that state
 * the legacy line's price, tier, tempo and combat properties sample this line only.
 */
const live = (id: HullId): boolean => hullOfferedInRuleset(id, MULTI_WORLD.rulesetVersion);

export const LIVE_HULLS: readonly HullId[] = ALL_HULLS.filter(live);
export const LIVE_MOBILE_HULLS: readonly MobileHullId[] = MOBILE_HULLS.filter(live);
