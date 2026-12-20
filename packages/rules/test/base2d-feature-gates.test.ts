import { describe, expect, it } from 'vitest';
import {
  BASE_RULESET_VERSION,
  baseApplies,
  clanDefenseApplies,
  hpRadiationApplies,
  moonsEnabled,
  synthesisEnabled,
} from '../src/index.js';
import { admiralApplies, admiralOpen } from '../src/arena/admiral.js';

/**
 * v2 worlds run on rulesetVersion >= BASE_RULESET_VERSION (23). Monotonic v1 threshold checks
 * (`rulesetVersion >= 19 / 20 / 21 / 22`) must not accidentally flip v1-only systems on in v2.
 */
describe('v2 ruleset feature gates', () => {
  const main = { role: 'MAIN' as const };
  const now = new Date('2026-12-20T00:00:00.000Z');

  it('keeps v1 ruleset 22 features enabled as before', () => {
    expect(baseApplies(22)).toBe(false);
    expect(moonsEnabled({ rulesetVersion: 22 }, main)).toBe(true);
    expect(synthesisEnabled({ rulesetVersion: 22 }, main)).toBe(true);
    expect(hpRadiationApplies(22)).toBe(true);
    expect(clanDefenseApplies(22)).toBe(true);
    expect(admiralApplies(22)).toBe(true);
    expect(admiralOpen({ rulesetVersion: 22, admiralStartsAt: null }, now)).toBe(true);
  });

  it('closes v1-only features for v2 rulesetVersion >= 23', () => {
    for (const v of [BASE_RULESET_VERSION, BASE_RULESET_VERSION + 1]) {
      expect(baseApplies(v)).toBe(true);
      expect(moonsEnabled({ rulesetVersion: v, moonsStartsAt: now }, main)).toBe(false);
      expect(synthesisEnabled({ rulesetVersion: v, synthesisStartsAt: now }, main)).toBe(false);
      expect(hpRadiationApplies(v)).toBe(false);
      expect(clanDefenseApplies(v)).toBe(false);
      expect(admiralApplies(v)).toBe(false);
      expect(admiralOpen({ rulesetVersion: v, admiralStartsAt: now }, now)).toBe(false);
    }
  });
});
