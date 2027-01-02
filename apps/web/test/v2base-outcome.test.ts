import { describe, expect, it } from 'vitest';
import { lootFit, outcomeOf } from '../src/v2base/outcome.js';

/** The end of a raid as its screen shows it (comparison: the reward moment, UI-07/UI-08). */
describe('v2 raid outcome', () => {
  it('a starred raid is a win: its stars, destruction, the loot it took (none of nothing) and its trophies', () => {
    expect(outcomeOf({ stars: 2, percent: 66, loot: { ALLOY: 1200, CRYSTAL: 0, DEUTERIUM: 40 }, trophies: 14 })).toEqual({
      win: true, stars: 2, percent: 66, commandCenterDestroyed: true, ccDamagePct: 100, loot: [{ resource: 'ALLOY', amount: 1200 }, { resource: 'DEUTERIUM', amount: 40 }], trophies: 14, quit: false, fieldOnly: false,
    });
  });

  it('an early quit is told apart (owner 2026-12-08)', () => {
    expect(outcomeOf({ stars: 0, quit: true }).quit).toBe(true);
    expect(outcomeOf({ stars: 0 }).quit).toBe(false);
  });

  it('no star is a loss; missing figures read as nothing', () => {
    expect(outcomeOf({ stars: 0, trophies: -9 })).toEqual({ win: false, stars: 0, percent: 0, commandCenterDestroyed: false, ccDamagePct: 0, loot: [], trophies: -9, quit: false, fieldOnly: false });
    expect(outcomeOf(null)).toEqual({ win: false, stars: 0, percent: 0, commandCenterDestroyed: false, ccDamagePct: 0, loot: [], trophies: 0, quit: false, fieldOnly: false });
  });

  /** Owner 2026-12-04 (K1): what a full store turns away was lost without a word. */
  it('says of each resource how much the stores have room for, only where some is lost', () => {
    const loot = [{ resource: 'ALLOY' as const, amount: 520 }, { resource: 'CRYSTAL' as const, amount: 472 }, { resource: 'DEUTERIUM' as const, amount: 4 }];
    expect(lootFit(loot, { ALLOY: 0, CRYSTAL: 100, DEUTERIUM: 50 })).toEqual({ ALLOY: 0, CRYSTAL: 100 });
    expect(lootFit(loot, { ALLOY: -5, CRYSTAL: 472, DEUTERIUM: 4 })).toEqual({ ALLOY: 0 });
  });
});
