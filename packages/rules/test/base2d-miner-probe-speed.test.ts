import { describe, expect, it } from 'vitest';
import {
  BASE_RULESET_VERSION,
  SATELLITES,
  probeSpeed,
  prospectorReturnSpeed,
  prospectorSpeed,
  travelExact,
} from '../src/index.js';
import { nodeEffect, probeSpeedMult } from '../src/base2d/tech.js';

/**
 * G8 — Faster miners and probes (owner 2026-12-04).
 *
 * Prospectors fly 3× faster and return laden at full outbound speed
 * (`returnSpeedFactor === 1`). Probes do not: the owner took G8's 2× off them the same night and slowed them 10 %
 * more ("bilgi bir tık değerli olmalı"; research still speeds them), with `FAST_PROBE` (+50%) stacking on top.
 * G8 is the base season's (owner 2026-12-11); the live galaxy's pace is pinned in `g8-speeds-ruleset.test.ts`.
 */
const BASE = BASE_RULESET_VERSION;
describe('G8 miner round trip and probe flight time', () => {
  const FIXED_DISTANCE = 1_200;

  it('flies a miner round trip at 3× speed with matching outbound and laden return times', () => {
    expect(prospectorSpeed([], BASE)).toBe(990 * 0.90 * 3);

    for (const orbit of [[], ['DERRICK'] as const] as const) {
      const outbound = travelExact(FIXED_DISTANCE, prospectorSpeed(orbit, BASE));
      const ladenReturn = travelExact(FIXED_DISTANCE, prospectorReturnSpeed(orbit, true, BASE));
      const emptyReturn = travelExact(FIXED_DISTANCE, prospectorReturnSpeed(orbit, false, BASE));

      expect(ladenReturn).toBe(outbound);
      expect(emptyReturn).toBe(outbound);
      expect(outbound + ladenReturn).toBeCloseTo(2 * travelExact(FIXED_DISTANCE, prospectorSpeed(orbit, BASE)), 12);
    }

    expect(travelExact(FIXED_DISTANCE, prospectorSpeed(['DERRICK'], BASE)))
      .toBeCloseTo(travelExact(FIXED_DISTANCE, prospectorSpeed([], BASE)) / SATELLITES.DERRICK.speed, 12);
  });

  it('flies a probe 10 % slower than before G8 (no 2×) and stacks FAST_PROBE (level 3) on top', () => {
    expect(probeSpeed(BASE)).toBe(2632.5 * 0.90 * 0.90);

    const plain = travelExact(FIXED_DISTANCE, probeSpeed(BASE) * probeSpeedMult());
    const fast = travelExact(FIXED_DISTANCE, probeSpeed(BASE) * probeSpeedMult({ FAST_PROBE: 3 }));
    const fastFactor = 1 + nodeEffect('FAST_PROBE', 3) / 100;

    expect(plain).toBe(travelExact(FIXED_DISTANCE, probeSpeed(BASE)));
    expect(fast).toBeCloseTo(plain / fastFactor, 12);
  });
});
