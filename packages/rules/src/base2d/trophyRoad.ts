import type { CosmeticId } from '../cosmeticCatalog.js';
import type { CapsuleCounts } from './capsules.js';

/**
 * TROPHY ROAD (Kupa Yolu, owner 2027-01-02 — Phase 1 item 2.2a).
 *
 * 6 named prestige ranks (governing active leaderboard insignia and Daily PvP Victory Chest gem tier)
 * and 10 permanent peak-trophy milestones (totaling 425 one-time gems + 4 exclusive non-purchasable
 * prestige cosmetics). Unlocks read `peakTrophies`, so losing trophies in later battles never relocks
 * an earned milestone.
 */
export const TROPHY_RANK_IDS = [
  'UNRANKED',
  'SCOUT',
  'RAIDER',
  'FLEET_COMMANDER',
  'STAR_ADMIRAL',
  'GALAXY_LEGEND',
] as const;

export type TrophyRankId = (typeof TROPHY_RANK_IDS)[number];

export interface TrophyRank {
  readonly id: TrophyRankId;
  readonly minTrophies: number;
  /** Guaranteed daily gems in the Daily PvP Victory Chest at this rank. */
  readonly dailyGems: number;
  /** Optional rewarded-ad bonus gems on the Daily PvP Victory Chest (max 1/day). */
  readonly adGems: number;
}

export const TROPHY_RANKS: readonly TrophyRank[] = [
  { id: 'UNRANKED', minTrophies: 0, dailyGems: 3, adGems: 3 },
  { id: 'SCOUT', minTrophies: 150, dailyGems: 5, adGems: 3 },
  { id: 'RAIDER', minTrophies: 500, dailyGems: 7, adGems: 5 },
  { id: 'FLEET_COMMANDER', minTrophies: 1_000, dailyGems: 10, adGems: 5 },
  { id: 'STAR_ADMIRAL', minTrophies: 1_800, dailyGems: 12, adGems: 8 },
  { id: 'GALAXY_LEGEND', minTrophies: 3_000, dailyGems: 15, adGems: 8 },
];

export const isTrophyRankId = (value: string): value is TrophyRankId =>
  TROPHY_RANK_IDS.some((id) => id === value);

export function trophyRankFor(trophies: number): TrophyRank {
  const clamped = Math.max(0, Math.floor(trophies));
  let rank = TROPHY_RANKS[0]!;
  for (const r of TROPHY_RANKS) {
    if (clamped >= r.minTrophies) rank = r;
  }
  return rank;
}

export function nextTrophyRank(trophies: number): TrophyRank | null {
  const clamped = Math.max(0, Math.floor(trophies));
  return TROPHY_RANKS.find((r) => r.minTrophies > clamped) ?? null;
}

export type TrophyExclusiveCosmeticId = Extract<CosmeticId, 'flag-apex' | 'engine-nova' | 'ring-admiral' | 'planet-zenith'>;

export interface TrophyRoadStop {
  readonly trophies: number;
  readonly rank?: Exclude<TrophyRankId, 'UNRANKED'>;
  readonly alloy: number;
  readonly crystal: number;
  readonly deuterium: number;
  readonly gems: number;
  readonly capsules?: Readonly<CapsuleCounts>;
  readonly cosmeticId?: TrophyExclusiveCosmeticId;
}

export const TROPHY_ROAD_STOPS: readonly TrophyRoadStop[] = [
  { trophies: 50, alloy: 5_000, crystal: 5_000, deuterium: 0, gems: 15 },
  { trophies: 150, rank: 'SCOUT', alloy: 10_000, crystal: 10_000, deuterium: 0, gems: 20 },
  { trophies: 300, alloy: 20_000, crystal: 20_000, deuterium: 0, gems: 25, capsules: { RAGE: 1, MEND: 1 } },
  { trophies: 500, rank: 'RAIDER', alloy: 35_000, crystal: 35_000, deuterium: 300, gems: 30, cosmeticId: 'flag-apex' },
  { trophies: 750, alloy: 50_000, crystal: 50_000, deuterium: 500, gems: 35 },
  { trophies: 1_000, rank: 'FLEET_COMMANDER', alloy: 80_000, crystal: 80_000, deuterium: 900, gems: 45, cosmeticId: 'engine-nova' },
  { trophies: 1_400, alloy: 120_000, crystal: 120_000, deuterium: 1_500, gems: 50 },
  { trophies: 1_800, rank: 'STAR_ADMIRAL', alloy: 160_000, crystal: 160_000, deuterium: 2_200, gems: 60, cosmeticId: 'ring-admiral' },
  { trophies: 2_400, alloy: 220_000, crystal: 220_000, deuterium: 3_000, gems: 65 },
  { trophies: 3_000, rank: 'GALAXY_LEGEND', alloy: 300_000, crystal: 300_000, deuterium: 4_500, gems: 80, cosmeticId: 'planet-zenith' },
];

export const trophyRoadStop = (trophies: number): TrophyRoadStop | null =>
  TROPHY_ROAD_STOPS.find((stop) => stop.trophies === trophies) ?? null;

export const nextTrophyStop = (peakTrophies: number): TrophyRoadStop | null =>
  TROPHY_ROAD_STOPS.find((stop) => stop.trophies > peakTrophies) ?? null;
