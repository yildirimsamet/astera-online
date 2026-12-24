import {
  AUTO_MEND, COC_GLOBALS, COC_LOOT_PER_KM, FREE_CAPSULE, KM_REACH, NEUTRAL_HAULS, NEW_BASE_SHIELD_MS, PAIR_RAIDS, PRODUCTION_STOP_MS, REBUILD_SHARE, SILENT_SPACE_AFTER_MS,
  capsuleHeal, kmPenaltyPercent, protectionAfterDefence, shieldAfterOwnAttack, starsOf, treeNodeSpec,
} from '@astera/rules/base2d';
import type { GlyphId } from '../game-ui/index.js';

/** The rules page's headings and their lines (`base2.rules.<id>.<line>`), in reading order (owner 2026-12-22, D12-1). */
export const RULE_TOPICS = [
  { id: 'shield', glyph: 'shield', lines: ['fresh', 'small', 'big', 'hold', 'own'] },
  { id: 'loot', glyph: 'crate', lines: ['from', 'storage', 'collectors', 'km', 'rocket', 'neutral'] },
  { id: 'trophies', glyph: 'ranking', lines: ['stars', 'gain', 'none', 'neutral', 'pair', 'reach'] },
  { id: 'repair', glyph: 'repair', lines: ['light', 'heavy', 'lost', 'defence'] },
  { id: 'offline', glyph: 'clock', lines: ['makes', 'stop', 'queues'] },
  { id: 'silent', glyph: 'moon', lines: ['leave', 'back', 'wait'] },
] as const satisfies readonly { id: string; glyph: GlyphId; lines: readonly string[] }[];

const HOUR = 3_600_000;
const hours = (ms: number | undefined): number => (ms ?? 0) / HOUR;
/** The first destruction percent at which something holds. */
const firstPercent = (holds: (percent: number) => boolean): number => {
  let percent = 0;
  while (percent < 100 && !holds(percent)) percent++;
  return percent;
};

/** Every figure the rules page says, read from the rules themselves: a changed rule changes the page. */
export function rulesFacts() {
  const smallPct = firstPercent((p) => protectionAfterDefence(0, p, false).shieldUntil !== undefined);
  const bigPct = firstPercent((p) => protectionAfterDefence(0, p, false).guardUntil !== undefined);
  const big = protectionAfterDefence(0, bigPct, false);
  const perKm = Object.values(COC_LOOT_PER_KM);
  return {
    newHours: hours(NEW_BASE_SHIELD_MS),
    smallPct, smallHours: hours(protectionAfterDefence(0, smallPct, false).shieldUntil),
    bigPct, bigHours: hours(big.shieldUntil), guardHours: hours(big.guardUntil) - hours(big.shieldUntil), boostHours: hours(big.boostUntil),
    ownAttackHours: 100 - hours(shieldAfterOwnAttack(100 * HOUR, 0)),
    storageMax: Math.max(...perKm.map((r) => r.storagePercent)), deuteriumMax: Math.max(...perKm.map((r) => r.deuteriumPercent)),
    collectorPct: COC_GLOBALS.RESOURCE_PRODUCTION_LOOT_PERCENTAGE, drillPct: COC_GLOBALS.RESOURCE_PRODUCTION_LOOT_PERCENTAGE_DARK_ELIXIR,
    km1: kmPenaltyPercent(2, 1), km2: kmPenaltyPercent(3, 1),
    neutralFull: NEUTRAL_HAULS.full, neutral1: NEUTRAL_HAULS.laterPct[0], neutral2: NEUTRAL_HAULS.laterPct[1], neutral3: NEUTRAL_HAULS.laterPct[2],
    starPct: firstPercent((p) => starsOf(p, false) > 0),
    pairLimit: PAIR_RAIDS.limit, pairHours: hours(PAIR_RAIDS.windowMs), reach: KM_REACH,
    // The free capsule's rate, from none of its research to all of it.
    rate: `${String(capsuleHeal(FREE_CAPSULE))}–${String(Math.max(...treeNodeSpec('FIELD_REPAIR').effect))}`,
    mendPct: AUTO_MEND * 100, rebuildPct: REBUILD_SHARE * 100,
    stopHours: hours(PRODUCTION_STOP_MS), silentDays: hours(SILENT_SPACE_AFTER_MS) / 24,
  };
}
