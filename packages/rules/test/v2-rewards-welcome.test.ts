import { describe, expect, it } from 'vitest';
import {
  ALL_REWARD_CHAIN_IDS,
  V2_REWARD_CHAINS,
  V2_REWARD_CHAIN_IDS,
  V2_WELCOME_WEEK,
  baseProspectorHold,
  findV2RewardTier,
  v2WelcomeBox,
} from '../src/index.js';
import { COMMAND_CENTER_LEVELS } from '../src/base2d/asteraBuildings.js';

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
      reward: { alloy: 150, crystal: 150, deuterium: 0 },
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

/**
 * A REWARD IS A NUDGE, NOT A REFUND (owner 2026-12-22): both resources together pay at most 30 % of what the task cost
 * or earned. Upgrading KM 4 used to pay back 120 % of its price, and a first probe 95 times its own.
 */
describe('v2 milestone rewards stay below what the task cost or earned', () => {
  const tiers = (id: string) => V2_REWARD_CHAINS.find((c) => c.id === id)!.tiers;
  const paid = (reward: { alloy: number; crystal: number }) => reward.alloy + reward.crystal;
  const MOST = 0.3;

  it('pays at most 30 % of the Command Center level it rewards', () => {
    for (const { goal, reward } of tiers('CORE')) {
      const cost = COMMAND_CENTER_LEVELS.find((l) => l.level === goal)!.cost;
      expect(paid(reward), `KM ${String(goal)}`).toBeLessThanOrEqual(cost * MOST);
      expect(paid(reward), `KM ${String(goal)}`).toBeGreaterThan(0);
    }
    expect(tiers('CORE').map((t) => t.reward.alloy)).toEqual([150, 3_500, 75_000, 250_000, 500_000]);
    expect(tiers('CORE').every((t) => t.reward.alloy === t.reward.crystal)).toBe(true);
  });

  it('pays gems alone for probes: a probe costs too little for a resource reward', () => {
    expect(tiers('PROBE')).toEqual([
      { goal: 1, reward: { alloy: 0, crystal: 0, deuterium: 0 }, gems: 5 },
      { goal: 5, reward: { alloy: 0, crystal: 0, deuterium: 0 }, gems: 8 },
      { goal: 20, reward: { alloy: 0, crystal: 0, deuterium: 0 }, gems: 12 },
    ]);
  });

  it('pays at most 30 % of the full holds its mining runs bring home', () => {
    // The Mining Dock a commander has by then: level 1 for the first five runs, level 2 from twenty on.
    for (const [goal, dock] of [[1, 1], [5, 1], [20, 2], [50, 2]] as const) {
      const { reward } = tiers('MINE').find((t) => t.goal === goal)!;
      expect(paid(reward), `${String(goal)} runs`).toBeLessThanOrEqual(goal * baseProspectorHold(dock) * MOST);
    }
    expect(tiers('MINE').map((t) => [t.reward.alloy, t.reward.crystal])).toEqual([[100, 100], [500, 500], [10_000, 10_000], [25_000, 25_000]]);
  });

  it('leaves raid and trophy rewards as they were', () => {
    expect(tiers('RAID').map((t) => t.reward.alloy)).toEqual([1_500, 8_000, 35_000, 100_000]);
    expect(tiers('TROPHIES').map((t) => t.reward.alloy)).toEqual([10_000, 40_000, 120_000]);
  });
});
