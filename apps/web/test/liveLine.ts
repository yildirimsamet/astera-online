import { ALL_HULLS, MOBILE_HULLS, MULTI_WORLD, hullOfferedInRuleset, type HullId, type MobileHullId } from '@astera/rules';

/**
 * THE HULLS TODAY'S SEASONS FIELD. The physical line (ruleset 22, step 2.1 of
 * docs/muharebe-temel-plani-2026-11-27.md) borrows legacy art and has no shipyard band or
 * rank until Faz 4 builds them, so the catalogue-wide art, pose and shipyard tests cover the
 * line a season can actually deal. Faz 4 widens them back to the whole catalogue.
 */
const live = (id: HullId): boolean => hullOfferedInRuleset(id, MULTI_WORLD.rulesetVersion);

export const LIVE_MOBILE_HULLS: readonly MobileHullId[] = MOBILE_HULLS.filter(live);
export const LIVE_HULL_IDS: readonly HullId[] = ALL_HULLS.filter(live);
