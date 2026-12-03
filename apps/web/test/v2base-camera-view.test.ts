import { describe, expect, it } from 'vitest';
import { AWAY_AT, groundAt, panned, pinched, type View, pullAway } from '../src/v2base/cameraView.js';

/** The base's camera as numbers: the ground under a finger stays under that finger through pans and pinches. */
const SIZE = { width: 350, height: 740 };
const view: View = { x: 0, z: 0, zoom: 20 };
const RANGE = { min: 10, max: 40 };
const near = (a: { wx: number; wz: number }, b: { wx: number; wz: number }) => { expect(a.wx).toBeCloseTo(b.wx, 6); expect(a.wz).toBeCloseTo(b.wz, 6); };

describe('v2 base view', () => {
  it('the middle of the screen looks at the view’s own place', () => {
    near(groundAt({ ...view, x: 3, z: -2 }, SIZE, 175, 370), { wx: 3, wz: -2 });
  });

  it('right on the screen is the field’s right corner, down is nearer the eye', () => {
    const right = groundAt(view, SIZE, 275, 370);
    expect(right.wx).toBeGreaterThan(0);
    expect(right.wz).toBeCloseTo(-right.wx, 6);
    const down = groundAt(view, SIZE, 175, 470);
    expect(down.wx).toBeGreaterThan(0);
    expect(down.wz).toBeCloseTo(down.wx, 6);
  });

  it('a pan carries the ground with the finger', () => {
    const under = groundAt(view, SIZE, 100, 200);
    near(groundAt(panned(view, 40, -25), SIZE, 140, 175), under);
  });

  it('a pinch keeps what was between the fingers between them, however far the fingers also travelled', () => {
    const under = groundAt(view, SIZE, 90, 600);
    const next = pinched(view, SIZE, RANGE, { factor: 1.4, x: 90, y: 600, dx: 12, dy: -30 });
    expect(next.zoom).toBeCloseTo(28);
    near(groundAt(next, SIZE, 102, 570), under);
  });

  it('a pinch past the nearest or farthest stops there and still holds the ground', () => {
    const under = groundAt(view, SIZE, 90, 600);
    const next = pinched(view, SIZE, RANGE, { factor: 9, x: 90, y: 600, dx: 0, dy: 0 });
    expect(next.zoom).toBe(40);
    near(groundAt(next, SIZE, 90, 600), under);
  });
});

/** Owner 2026-12-03, item 5: the galaxy lies past the base's furthest view. */
describe('pulling out past the furthest view', () => {
  it('counts only a pinch out that the zoom can no longer answer, and starts over when it can', () => {
    let pull = pullAway(1, false, 0.5);
    expect(pull).toBe(1);
    pull = pullAway(pull, true, 0.9);
    pull = pullAway(pull, true, 0.9);
    expect(pull).toBeCloseTo(0.81);
    expect(pull > AWAY_AT).toBe(true);
    expect(pullAway(pull, true, 0.8) <= AWAY_AT).toBe(true);
    expect(pullAway(pull, false, 1.1)).toBe(1);
    expect(pullAway(pull, true, 1.05)).toBe(1);
  });
});
