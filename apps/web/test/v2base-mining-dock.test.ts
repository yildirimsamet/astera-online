import { describe, expect, it } from 'vitest';
import { miningDockCraft, miningDockHold } from '@astera/rules/base2d';
import i18n from '../src/i18n/index.js';
import { headlineOf, infoOf } from '../src/v2base/infoModel.js';
import { KIT_MODELS } from '../src/v2base/kitModels.js';
import { SHOP_TABS } from '../src/v2base/shopModel.js';

/**
 * v2 G7a (owner 2026-12-03, rebalanced 2026-12-13): the Mining Dock unlocks at KM 1 with one
 * upgradable Prospector per planet; its card highlights hold capacity (700 -> 25,000) and notes
 * the Derrick ×1.5 speed boost from level 3.
 */
describe('the mining dock on the base', () => {
  it('is sold with the resource buildings, with a model and a name of its own', () => {
    expect(SHOP_TABS.RESOURCES).toContain('MINING_DOCK');
    expect(KIT_MODELS.MINING_DOCK[0]?.node).toBe('MINING_DOCK');
    expect(i18n.t('base2.items.MINING_DOCK')).not.toContain('base2.');
  });

  it('its card highlights Prospector hold capacity across 5 levels, shows 1 miner, and notes the Derrick speed boost at level 3', () => {
    const one = infoOf('MINING_DOCK', 1);
    expect(one.stats.find((s) => s.id === 'holds')).toMatchObject({ now: miningDockHold(1), next: miningDockHold(2), max: miningDockHold(5) });
    expect(one.stats.find((s) => s.id === 'miners')).toMatchObject({ now: miningDockCraft(1), next: null, max: miningDockCraft(5) });
    expect(one.notes).toContainEqual({ key: 'dockDerrick', level: 3 });
    expect(infoOf('MINING_DOCK', 3).notes).toContainEqual({ key: 'dockDerrick' });
    expect(headlineOf('MINING_DOCK', 1)?.id).toBe('holds');
    expect(headlineOf('MINING_DOCK', 4)?.id).toBe('holds');
    expect(headlineOf('MINING_DOCK', 5)).toBeNull();
  });
});
