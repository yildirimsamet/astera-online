import { describe, expect, it } from 'vitest';
import {
  ALL_REWARD_CHAIN_IDS,
  V2_REWARD_CHAINS,
  V2_REWARD_CHAIN_IDS,
  V2_WELCOME_WEEK,
  findV2RewardTier,
  v2WelcomeBox,
} from '../src/index.js';

describe('v2 welcome week table', () => {
  it('defines 7 escalating boxes with resources, 53 total gems and day-3/7 cosmetics', () => {
    expect(V2_WELCOME_WEEK.boxes).toBe(7);
    expect(V2_WELCOME_WEEK.gapHours).toBe(20);
    expect(V2_WELCOME_WEEK.rewards).toHaveLength(7);

    expect(v2WelcomeBox(1)).toEqual({ alloy: 1_000, crystal: 1_000, deuterium: 0, gems: 5 });
    expect(v2WelcomeBox(3)).toEqual({ alloy: 4_000, crystal: 4_000, deuterium: 0, gems: 5, cosmeticId: 'ring-helios' });
    expect(v2WelcomeBox(7)).toEqual({ alloy: 25_000, crystal: 25_000, deuterium: 750, gems: 15, cosmeticId: 'engine-titan' });
    expect(() => v2WelcomeBox(0)).toThrow();
    expect(() => v2WelcomeBox(8)).toThrow();

    const totals = V2_WELCOME_WEEK.rewards.reduce<{ alloy: number; crystal: number; deuterium: number; gems: number }>(
      (sum, box) => ({
        alloy: sum.alloy + box.alloy,
        crystal: sum.crystal + box.crystal,
        deuterium: sum.deuterium + box.deuterium,
        gems: sum.gems + (box.gems ?? 0),
      }),
      { alloy: 0, crystal: 0, deuterium: 0, gems: 0 },
    );
    expect(totals).toEqual({ alloy: 63_000, crystal: 63_000, deuterium: 1_550, gems: 53 });
  });
});

describe('v2 milestone reward chains', () => {
  it('defines the 6 approved v2 chains totaling 248 gems', () => {
    expect([...V2_REWARD_CHAIN_IDS]).toEqual(['SOCIAL', 'CORE', 'RAID', 'MINE', 'PROBE', 'TROPHIES']);
    expect(V2_REWARD_CHAINS.map((c) => c.id)).toEqual([...V2_REWARD_CHAIN_IDS]);
    expect(ALL_REWARD_CHAIN_IDS).toContain('TROPHIES');

    const totalGems = V2_REWARD_CHAINS.flatMap((c) => c.tiers).reduce((sum, t) => sum + (t.gems ?? 0), 0);
    expect(totalGems).toBe(248);

    expect(findV2RewardTier('CORE:2')?.tier).toEqual({
      goal: 2,
      reward: { alloy: 1_000, crystal: 1_000, deuterium: 0 },
      gems: 5,
    });
    expect(findV2RewardTier('TROPHIES:1200')?.tier).toEqual({
      goal: 1_200,
      reward: { alloy: 120_000, crystal: 120_000, deuterium: 1_500 },
      gems: 20,
    });
    // Rejects v1-only chains and non-canonical spellings
    expect(findV2RewardTier('PIRATE:1')).toBeNull();
    expect(findV2RewardTier('SALVAGE:1')).toBeNull();
    expect(findV2RewardTier('CORE:02')).toBeNull();
    expect(findV2RewardTier('CORE:2:extra')).toBeNull();
  });
});
