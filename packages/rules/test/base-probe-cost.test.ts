import { describe, expect, it } from 'vitest';
import { BASE_PROBE_COST_BY_KM, BASE_RULESET_VERSION, PROBE, probeCostFor } from '../src/index.js';

describe('v2 Command Center–scaled probe cost', () => {
  it('keeps the v1 probe cost fixed regardless of Core level', () => {
    for (const km of [1, 2, 5, 10, 15]) {
      expect(probeCostFor(BASE_RULESET_VERSION - 1, km)).toEqual({
        alloy: PROBE.alloy,
        crystal: PROBE.crystal,
        deuterium: 0,
      });
    }
  });

  it('scales probe cost smoothly from KM 1 to KM 10 in v2', () => {
    const expected: readonly [number, number][] = [
      [65, 40],
      [150, 100],
      [300, 200],
      [600, 400],
      [1_000, 700],
      [1_500, 1_000],
      [2_000, 1_400],
      [2_500, 1_800],
      [3_200, 2_200],
      [4_000, 2_800],
    ];
    expect(BASE_PROBE_COST_BY_KM).toHaveLength(10);
    expected.forEach(([alloy, crystal], i) => {
      const km = i + 1;
      expect(probeCostFor(BASE_RULESET_VERSION, km)).toEqual({ alloy, crystal, deuterium: 0 });
    });
  });

  it('clamps out-of-range KM levels to 1..10 in v2', () => {
    expect(probeCostFor(BASE_RULESET_VERSION, 0)).toEqual({ alloy: 65, crystal: 40, deuterium: 0 });
    expect(probeCostFor(BASE_RULESET_VERSION, -3)).toEqual({ alloy: 65, crystal: 40, deuterium: 0 });
    expect(probeCostFor(BASE_RULESET_VERSION, 12)).toEqual({ alloy: 4_000, crystal: 2_800, deuterium: 0 });
  });
});
