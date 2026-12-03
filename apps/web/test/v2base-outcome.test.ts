import { describe, expect, it } from 'vitest';
import { outcomeOf } from '../src/v2base/outcome.js';

/** The end of a raid as its screen shows it (comparison: the reward moment, UI-07/UI-08). */
describe('v2 raid outcome', () => {
  it('a starred raid is a win: its stars, destruction, the loot it took (none of nothing) and its trophies', () => {
    expect(outcomeOf({ stars: 2, percent: 66, loot: { ALLOY: 1200, CRYSTAL: 0, DEUTERIUM: 40 }, trophies: 14 })).toEqual({
      win: true, stars: 2, percent: 66, loot: [{ resource: 'ALLOY', amount: 1200 }, { resource: 'DEUTERIUM', amount: 40 }], trophies: 14,
    });
  });

  it('no star is a loss; missing figures read as nothing', () => {
    expect(outcomeOf({ stars: 0, trophies: -9 })).toEqual({ win: false, stars: 0, percent: 0, loot: [], trophies: -9 });
    expect(outcomeOf(null)).toEqual({ win: false, stars: 0, percent: 0, loot: [], trophies: 0 });
  });
});
