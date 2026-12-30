import { baseProspectorHold } from '../baseRuleset.js';
import type { BaseItemType } from './grid.js';
import { cargoHold } from './asteraBuildings.js';
import { collectorPerHour, type BaseState } from './settle.js';

/**
 * THREE SMALL JOBS A DAY (owner 2026-12-26): one raid, two mining flights, one probe. A small reward for the act itself:
 * no streak, no Honor, and a day missed costs nothing.
 */
export const DAILY_JOBS = [{ id: 'RAID', goal: 1 }, { id: 'MINE', goal: 2 }, { id: 'PROBE', goal: 1 }] as const;
export type DailyJobId = (typeof DAILY_JOBS)[number]['id'];
export const isDailyJob = (id: string): id is DailyJobId => DAILY_JOBS.some((job) => job.id === id);

/** A reward never passes this share of what the act itself can bring home (owner 2026-12-22). */
const ACT_PERCENT = 30;
const share = (hold: number): number => Math.floor((hold * ACT_PERCENT) / 100);

/** The levels a reward counts of a type: a building under upgrade at the level it has, one that is missing or still going up for the first time as level 1. */
export const standingLevels = (econ: Pick<BaseState, 'buildings'>, type: BaseItemType): number[] => {
  const levels = econ.buildings.filter((b) => b.type === type && b.level >= 1).map((b) => b.level);
  return levels.length ? levels : [1];
};

/**
 * What a finished job pays, from the base as it stands (`standingLevels`), so that no base is ever paid nothing.
 */
export function dailyReward(id: DailyJobId, econ: BaseState): { alloy: number; crystal: number; deuterium: number } {
  const standing = (type: BaseItemType): number[] => standingLevels(econ, type);
  if (id === 'MINE') {
    // Two full holds' share, split over the two metals.
    const each = share(baseProspectorHold(Math.max(...standing('MINING_DOCK'))));
    return { alloy: each, crystal: each, deuterium: 0 };
  }
  const hold = cargoHold(Math.max(...standing('LAUNCH_PAD')));
  if (id === 'PROBE') return { alloy: 0, crystal: 0, deuterium: share(hold.DEUTERIUM) };
  const hour = (type: BaseItemType): number => Math.floor(standing(type).reduce((sum, level) => sum + collectorPerHour(type, level, econ.tech), 0));
  return { alloy: Math.min(hour('ALLOY_REFINERY'), share(hold.ALLOY)), crystal: Math.min(hour('CRYSTAL_EXTRACTOR'), share(hold.CRYSTAL)), deuterium: 0 };
}
