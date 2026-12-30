import { describe, expect, it } from 'vitest';
import { PROBE_DEFENCE, radarRange } from '@astera/rules';
import { V2_WALLS_ENABLED } from '@astera/rules/base2d';
import i18n from '../src/i18n/index.js';
import { infoOf } from '../src/v2base/infoModel.js';
import { KIT_MODELS } from '../src/v2base/kitModels.js';
import { refusalKey } from '../src/v2base/names.js';
import { SHOP_TABS } from '../src/v2base/shopModel.js';

/**
 * v2 G6 (owner 2026-12-03): the Radar Station and the Probe Battery stand on the base, bought from the defence shop
 * and levelled there; their card says what each level does.
 */
describe('the sensor buildings on the base', () => {
  it('are sold with the defences, each with a model of its own', () => {
    for (const type of ['RADAR_STATION', 'PROBE_BATTERY'] as const) {
      expect(SHOP_TABS.DEFENSE).toContain(type);
      expect(KIT_MODELS[type][0]?.node).toBe(type);
      expect(i18n.t(`base2.items.${type}`)).not.toContain('base2.');
    }
  });

  it('the Radar Station’s card gives its reach, and the level that tells a fleet’s size and origin, and a signal’s kind and amount', () => {
    const three = infoOf('RADAR_STATION', 3);
    expect(three.stats.find((s) => s.id === 'radarRange')).toMatchObject({ now: radarRange(3), next: radarRange(4) });
    expect(three.notes.map((n) => n.key)).toEqual(['radarWarns', 'radarSize', 'radarOrigin', 'signalFound', 'signalKind', 'signalAmount']);
    expect(three.notes.find((n) => n.key === 'radarSize')?.level).toBe(4);
    expect(infoOf('RADAR_STATION', 5).notes.every((n) => n.level === undefined)).toBe(true);
  });

  it('the Probe Battery’s card gives its charges, its refill, and the radar it asks for', () => {
    const one = infoOf('PROBE_BATTERY', 1);
    expect(one.stats.find((s) => s.id === 'charges')).toMatchObject({ now: PROBE_DEFENCE.levels[0].capacity, next: PROBE_DEFENCE.levels[1].capacity });
    expect(one.stats.find((s) => s.id === 'refill')).toMatchObject({ now: PROBE_DEFENCE.levels[0].refillMinutes, next: PROBE_DEFENCE.levels[1].refillMinutes });
    expect(one.notes).toContainEqual({ key: 'batteryNeeds', params: { level: PROBE_DEFENCE.levels[1].requiredRadar, for: 2 } });
  });

  it('the Interception Ramp is hidden from the defence shop and CC unlock preview while off, keeping Probe Battery open and its card intact (walls: `v2base-walls-hidden.test.tsx`)', () => {
    expect(SHOP_TABS.DEFENSE).not.toContain('INTERCEPT_RAMP');
    expect(SHOP_TABS.DEFENSE).toContain('PROBE_BATTERY');
    const defence: readonly string[] = SHOP_TABS.DEFENSE;
    expect(defence.includes('ENERGY_WALL')).toBe(V2_WALLS_ENABLED);
    expect(infoOf('COMMAND_CENTER', 4).unlocks.some((u) => u.kind === 'BUILDING' && u.type === 'INTERCEPT_RAMP')).toBe(false);
    expect(KIT_MODELS.INTERCEPT_RAMP[0]?.node).toBe('INTERCEPT_RAMP');
    expect(i18n.t('base2.items.INTERCEPT_RAMP')).not.toContain('base2.');
    const two = infoOf('INTERCEPT_RAMP', 2);
    expect(two.stats.find((s) => s.id === 'charges')).toMatchObject({ now: 2, next: 3 });
    expect(two.notes).toEqual([{ key: 'rampShoots' }, { key: 'batteryNeeds', params: { level: 5, for: 3 } }]);
    expect(infoOf('INTERCEPT_RAMP', 4).notes).toEqual([{ key: 'rampShoots' }]);
  });

  it('a level that needs the radar first says so', () => {
    expect(refusalKey('NEEDS_BUILDING')).toBe('NEEDS_BUILDING');
    expect(i18n.t('base2.refuse.NEEDS_BUILDING')).not.toContain('base2.');
  });
});
