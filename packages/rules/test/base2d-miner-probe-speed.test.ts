import { describe, expect, it } from 'vitest';
import {
  HULLS,
  PROBE,
  PROSPECTOR,
  SATELLITES,
  prospectorReturnSpeed,
  prospectorSpeed,
  travelExact,
} from '../src/index.js';
import { TECH_EFFECT, probeSpeedMult } from '../src/base2d/tech.js';

/**
 * G8 — Faster miners and probes (owner 2026-12-04).
 *
 * Prospectors fly 3× faster and return laden at full outbound speed
 * (`returnSpeedFactor === 1`). Probes do not: the owner took G8's 2× off them the same night and slowed them 10 %
 * more ("bilgi bir tık değerli olmalı"; research still speeds them), with `FAST_PROBE` (+50%) stacking on top.
 */
describe('G8 miner round trip and probe flight time', () => {
  const FIXED_DISTANCE = 1_200;

  it('flies a miner round trip at 3× speed with matching outbound and laden return times', () => {
    expect(PROSPECTOR.speed).toBe(990 * 0.90 * 3);
    expect(HULLS.PROSPECTOR.speed).toBe(PROSPECTOR.speed);
    expect(PROSPECTOR.returnSpeedFactor).toBe(1);

    for (const orbit of [[], ['DERRICK'] as const] as const) {
      const outbound = travelExact(FIXED_DISTANCE, prospectorSpeed(orbit));
      const ladenReturn = travelExact(FIXED_DISTANCE, prospectorReturnSpeed(orbit, true));
      const emptyReturn = travelExact(FIXED_DISTANCE, prospectorReturnSpeed(orbit, false));

      expect(ladenReturn).toBe(outbound);
      expect(emptyReturn).toBe(outbound);
      expect(outbound + ladenReturn).toBeCloseTo(2 * travelExact(FIXED_DISTANCE, prospectorSpeed(orbit)), 12);
    }

    expect(travelExact(FIXED_DISTANCE, prospectorSpeed(['DERRICK'])))
      .toBeCloseTo(travelExact(FIXED_DISTANCE, prospectorSpeed([])) / SATELLITES.DERRICK.speed, 12);
  });

  it('flies a probe 10 % slower than before G8 (no 2×) and stacks FAST_PROBE on top', () => {
    expect(PROBE.speed).toBe(2632.5 * 0.90 * 0.90);

    const plain = travelExact(FIXED_DISTANCE, PROBE.speed * probeSpeedMult());
    const fast = travelExact(FIXED_DISTANCE, PROBE.speed * probeSpeedMult(['FAST_PROBE']));
    const fastFactor = 1 + TECH_EFFECT.FAST_PROBE_PCT / 100;

    expect(plain).toBe(travelExact(FIXED_DISTANCE, PROBE.speed));
    expect(fast).toBeCloseTo(plain / fastFactor, 12);
  });
});
