import { describe, expect, it } from 'vitest';
import { ENGINE_MODES, ENGINE_FEATURE_FLAGS } from '../src/index.js';

/** v2 plan §5.1 (step 0.4): one switch decides which of the live game's systems run. */
const PLAN_FLAGS = ['AEGIS_ENABLED', 'MULTI_PLANET_ENABLED', 'MOON_ENABLED', 'RADIATION_ENABLED', 'FAULTS_ENABLED',
  'POWER_RANGE_ENABLED', 'HONOR_ENABLED', 'SYNTHESIS_ENABLED', 'SEASON_WIPE_ENABLED'];

describe('engine mode feature flags', () => {
  it('names exactly the plan flags, in both modes', () => {
    expect(ENGINE_MODES).toEqual(['v1', 'v2']);
    for (const mode of ENGINE_MODES) expect(Object.keys(ENGINE_FEATURE_FLAGS[mode]).sort()).toEqual([...PLAN_FLAGS].sort());
  });

  it('v1 keeps every live system; v2 turns every one of them off', () => {
    expect(Object.values(ENGINE_FEATURE_FLAGS.v1).every((on) => on)).toBe(true);
    expect(Object.values(ENGINE_FEATURE_FLAGS.v2).some((on) => on)).toBe(false);
  });
});
