import { describe, expect, it } from 'vitest';
import {
  TROPHY_RANKS,
  TROPHY_ROAD_STOPS,
  isTrophyRankId,
  nextTrophyRank,
  nextTrophyStop,
  trophyRankFor,
  trophyRoadStop,
} from '../src/base2d/trophyRoad.js';
import { cosmeticById, isRetiredCosmetic, playSkuForStoreItem, skinGemPrice } from '../src/index.js';

describe('Trophy Road ranks and 10 permanent peak-trophy stops (2.2a)', () => {
  it('defines 6 ranks with the locked daily Victory Chest gem + ad bonus ladder', () => {
    expect(TROPHY_RANKS.map((r) => [r.id, r.minTrophies, r.dailyGems, r.adGems])).toEqual([
      ['UNRANKED', 0, 3, 3],
      ['SCOUT', 150, 5, 3],
      ['RAIDER', 500, 7, 5],
      ['FLEET_COMMANDER', 1_000, 10, 5],
      ['STAR_ADMIRAL', 1_800, 12, 8],
      ['GALAXY_LEGEND', 3_000, 15, 8],
    ]);
    expect(isTrophyRankId('STAR_ADMIRAL')).toBe(true);
    expect(isTrophyRankId('FAKE')).toBe(false);
  });

  it('maps any trophy count to its exact rank and next rank', () => {
    expect(trophyRankFor(0).id).toBe('UNRANKED');
    expect(trophyRankFor(149).id).toBe('UNRANKED');
    expect(trophyRankFor(150).id).toBe('SCOUT');
    expect(trophyRankFor(499).id).toBe('SCOUT');
    expect(trophyRankFor(500).id).toBe('RAIDER');
    expect(trophyRankFor(1_000).id).toBe('FLEET_COMMANDER');
    expect(trophyRankFor(1_800).id).toBe('STAR_ADMIRAL');
    expect(trophyRankFor(3_000).id).toBe('GALAXY_LEGEND');
    expect(trophyRankFor(9_999).id).toBe('GALAXY_LEGEND');

    expect(nextTrophyRank(0)?.id).toBe('SCOUT');
    expect(nextTrophyRank(499)?.id).toBe('RAIDER');
    expect(nextTrophyRank(3_000)).toBeNull();
  });

  it('defines 10 strictly escalating peak-trophy stops totaling exactly 425 one-time gems', () => {
    expect(TROPHY_ROAD_STOPS).toHaveLength(10);
    expect(TROPHY_ROAD_STOPS.map((s) => s.trophies)).toEqual([50, 150, 300, 500, 750, 1_000, 1_400, 1_800, 2_400, 3_000]);
    const totalGems = TROPHY_ROAD_STOPS.reduce((sum, s) => sum + s.gems, 0);
    expect(totalGems).toBe(425);
    expect(trophyRoadStop(300)?.capsules).toEqual({ RAGE: 1, MEND: 1 });
    expect(trophyRoadStop(999)).toBeNull();
    expect(nextTrophyStop(0)?.trophies).toBe(50);
    expect(nextTrophyStop(150)?.trophies).toBe(300);
    expect(nextTrophyStop(3_000)).toBeNull();
  });

  it('awards 4 unique, non-purchasable prestige cosmetics at stops 500, 1000, 1800 and 3000', () => {
    const cosmetics = TROPHY_ROAD_STOPS.filter((s) => s.cosmeticId !== undefined).map((s) => [s.trophies, s.cosmeticId]);
    expect(cosmetics).toEqual([
      [500, 'flag-apex'],
      [1_000, 'engine-nova'],
      [1_800, 'ring-admiral'],
      [3_000, 'planet-zenith'],
    ]);
    for (const [, id] of cosmetics) {
      expect(cosmeticById(id as string)).not.toBeNull();
      expect(isRetiredCosmetic(id as string)).toBe(true);
      expect(skinGemPrice(id as 'flag-apex')).toBeNull();
      expect(playSkuForStoreItem(id as 'flag-apex')).toBeNull();
    }
  });
});
