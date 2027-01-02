import { describe, expect, it } from 'vitest';
import {
  VICTORY_CHEST,
  VICTORY_CHEST_ODDS,
  rollVictoryChest,
  victoryChestBaseReward,
  victoryChestGuaranteedGems,
  victoryChestAdGems,
} from '../src/base2d/victoryChest.js';
import { starterBase, type BaseDoc } from '../src/base2d/doc.js';

const docAt = (km: number, pad: number, lab: number, hasCommander: boolean): BaseDoc => {
  const base = starterBase(0);
  return {
    ...base,
    econ: {
      ...base.econ,
      buildings: [
        { id: 'cc', type: 'COMMAND_CENTER', level: km },
        { id: 'lp', type: 'LAUNCH_PAD', level: pad },
        ...(lab > 0 ? [{ id: 'cl', type: 'CAPSULE_LAB' as const, level: lab }] : []),
      ],
    },
    ...(hasCommander ? { commander: { hull: 'AKINCI' as const, level: 1, xp: 0 } } : {}),
  };
};

describe('Daily PvP Victory Chest rules (2.2b)', () => {
  it('requires 3 PvP stars, has 25-chest jackpot pity, and transparent odds summing to 100%', () => {
    expect(VICTORY_CHEST.starsGoal).toBe(3);
    expect(VICTORY_CHEST.jackpotPity).toBe(25);
    const totalPct = VICTORY_CHEST_ODDS.reduce((sum, row) => sum + row.percent, 0);
    expect(totalPct).toBe(100);
    expect(VICTORY_CHEST_ODDS.map((r) => [r.kind, r.percent])).toEqual([
      ['EXTRA_RESOURCES', 45],
      ['CAPSULES', 25],
      ['GEM_POUCH', 18],
      ['COMMANDER_XP', 9],
      ['JACKPOT', 3],
    ]);
  });

  it('scales guaranteed gems & ad bonus by current trophy rank (3+3 -> 15+8)', () => {
    expect([0, 150, 500, 1_000, 1_800, 3_000].map(victoryChestGuaranteedGems)).toEqual([3, 5, 7, 10, 12, 15]);
    expect([0, 150, 500, 1_000, 1_800, 3_000].map(victoryChestAdGems)).toEqual([3, 3, 5, 5, 8, 8]);
  });

  it('grants 25% of Launch Pad rocket capacity, with Deuterium only from KM 7+', () => {
    const low = victoryChestBaseReward(docAt(5, 2, 0, false), 200);
    expect(low.alloy).toBeGreaterThan(0);
    expect(low.crystal).toBeGreaterThan(0);
    expect(low.deuterium).toBe(0);
    expect(low.gems).toBe(5);

    const high = victoryChestBaseReward(docAt(7, 4, 2, true), 1_000);
    expect(high.deuterium).toBeGreaterThan(0);
    expect(high.gems).toBe(10);
  });

  it('guarantees JACKPOT on the 25th consecutive non-jackpot chest (pity = 24 -> reset to 0)', () => {
    const doc = docAt(7, 4, 3, true);
    const rolled = rollVictoryChest('any-seed', doc, 1_000, 24);
    expect(rolled.surprise.kind).toBe('JACKPOT');
    expect(rolled.nextPity).toBe(0);
    // Jackpot adds +2x guaranteed gems & +2x guaranteed resources (3x total guaranteed)
    expect(rolled.total.gems).toBe(rolled.base.gems * 3);
    expect(rolled.total.alloy).toBe(rolled.base.alloy * 3);
    expect(rolled.total.crystal).toBe(rolled.base.crystal * 3);
    expect(rolled.total.deuterium).toBe(rolled.base.deuterium * 3);
  });

  it('never drops hidden BREAKER capsules, and cleanly falls back when Lab or Commander is absent', () => {
    const earlyDoc = docAt(3, 1, 0, false);
    const lateDoc = docAt(8, 5, 4, true);
    const seenLate = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const rEarly = rollVictoryChest(`early:${String(i)}`, earlyDoc, 150, 0);
      expect(rEarly.surprise.kind).not.toBe('CAPSULES');
      expect(rEarly.surprise.kind).not.toBe('COMMANDER_XP');
      expect(rEarly.total.gems).toBeGreaterThanOrEqual(rEarly.base.gems);

      const rLate = rollVictoryChest(`late:${String(i)}`, lateDoc, 1_000, 0);
      seenLate.add(rLate.surprise.kind);
      if (rLate.surprise.kind === 'CAPSULES') {
        expect(Object.keys(rLate.surprise.capsules)).not.toContain('BREAKER');
        const count = Object.values(rLate.surprise.capsules).reduce((a, b) => a + b, 0);
        expect(count).toBeGreaterThanOrEqual(1);
        expect(count).toBeLessThanOrEqual(2);
      }
      if (rLate.surprise.kind === 'COMMANDER_XP') {
        expect(rLate.surprise.commanderXp).toBe(100);
      }
    }
    expect([...seenLate].sort()).toEqual(['CAPSULES', 'COMMANDER_XP', 'EXTRA_RESOURCES', 'GEM_POUCH', 'JACKPOT']);
  });

  it('falls back from COMMANDER_XP to GEM_POUCH when the Commander is already at max level or XP cap', () => {
    const baseDoc = docAt(4, 2, 0, true);
    const maxedDoc = { ...baseDoc, commander: { ...baseDoc.commander!, level: 3, xp: 0 } };
    const cappedDoc = { ...baseDoc, commander: { ...baseDoc.commander!, level: 1, xp: 9_999 } };
    for (let i = 0; i < 300; i++) {
      expect(rollVictoryChest(`max:${String(i)}`, maxedDoc, 500, 0).surprise.kind).not.toBe('COMMANDER_XP');
      expect(rollVictoryChest(`cap:${String(i)}`, cappedDoc, 500, 0).surprise.kind).not.toBe('COMMANDER_XP');
    }
  });
});
