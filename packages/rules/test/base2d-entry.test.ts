import { describe, expect, it } from 'vitest';
import * as base2d from '@astera/rules/base2d';

/** v2 Faz 1 close: the server and the client reach the base rules through one entry. */
describe('@astera/rules/base2d entry', () => {
  it('exports the grid, settlement, gems, loot, trophies and ships', () => {
    for (const name of ['GRID', 'validateLayout', 'deployMask', 'settleBaseAt', 'startUpgrade', 'finishNow', 'speedUpGems',
      'lootTable', 'lootTaken', 'applyLootLoss', 'trophyOffer', 'protectionAfterDefence', 'SHIPS', 'armyCapacity', 'COC_VERSION']) {
      expect(name in base2d, name).toBe(true);
    }
  });
});
