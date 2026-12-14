import { describe, expect, it } from 'vitest';
import { WALL_HIGH, barrierFoot } from '../src/v2base/TauntRings.js';

/** Owner 2026-12-15: "Kalkan gemisinin shield'ı yere çiziliyor, gemi havada" — the wall stands where its ship flies. */
describe('a Shield\'s barrier front', () => {
  it.each([2.0, 3.1, 4.5])('spans the hull of a Shield flying at %f, not the deck under it', (h) => {
    const foot = barrierFoot(h);
    expect(foot).toBeLessThan(h);
    expect(foot + WALL_HIGH).toBeGreaterThan(h);
    expect(foot).toBeGreaterThan(0.5); // off the deck
  });
});
