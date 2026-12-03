import { describe, expect, it } from 'vitest';
import { miningDockCraft } from '@astera/rules/base2d';
import i18n from '../src/i18n/index.js';
import { headlineOf, infoOf } from '../src/v2base/infoModel.js';
import { KIT_MODELS } from '../src/v2base/kitModels.js';
import { SHOP_TABS } from '../src/v2base/shopModel.js';

/**
 * v2 G7a (owner 2026-12-03): the Mining Dock stands on the base, bought with the resource buildings and levelled
 * there; its card says how many miners each level holds and when the Derrick comes.
 */
describe('the mining dock on the base', () => {
  it('is sold with the resource buildings, with a model and a name of its own', () => {
    expect(SHOP_TABS.RESOURCES).toContain('MINING_DOCK');
    expect(KIT_MODELS.MINING_DOCK[0]?.node).toBe('MINING_DOCK');
    expect(i18n.t('base2.items.MINING_DOCK')).not.toContain('base2.');
  });

  it('its card gives the miners it holds, and the level that brings the Derrick', () => {
    const one = infoOf('MINING_DOCK', 1);
    expect(one.stats.find((s) => s.id === 'miners')).toMatchObject({ now: miningDockCraft(1), next: miningDockCraft(2), max: miningDockCraft(4) });
    expect(one.notes).toContainEqual({ key: 'dockDerrick', level: 3 });
    expect(infoOf('MINING_DOCK', 3).notes).toContainEqual({ key: 'dockDerrick' });
    // Level 2 to 3 brings no miner, so the number shows no change.
    expect(infoOf('MINING_DOCK', 2).stats.find((s) => s.id === 'miners')?.next).toBeNull();
    expect(headlineOf('MINING_DOCK', 1)?.id).toBe('miners');
  });
});
