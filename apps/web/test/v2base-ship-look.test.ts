import { describe, expect, it } from 'vitest';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { SHIP_BODY } from '../src/v2base/crowd.js';
import { AT_WALL, HIGH, LOOK_SCALE, LOW, MOST_OFF, alongHull, barShown, bobOf, crowdRoom, cruiseHeight, flashOf, layerOf, shipLook } from '../src/v2base/shipLook.js';

/**
 * A BATTLE YOU CAN READ (owner 2026-12-05). One place for how big a ship looks, how high it flies, where its nose
 * and tail are, and when it flashes or shows a health bar.
 */
describe('how a ship looks and flies', () => {
  it('draws every ship a quarter wider than twice its body', () => {
    expect(LOOK_SCALE).toBe(1.25);
    for (const ship of SHIP_TYPES) expect(shipLook(ship)).toBeCloseTo(SHIP_BODY[ship] * 2 * 1.25, 9);
  });

  it('keeps a smaller room between drawn ships than their width, so flying hulls overlap', () => {
    for (const ship of SHIP_TYPES) {
      expect(crowdRoom(ship)).toBeCloseTo(shipLook(ship) * 0.3, 9);
      expect(crowdRoom(ship)).toBeLessThan(shipLook(ship) / 2);
    }
    expect(MOST_OFF).toBe(1.6);
  });

  it('flies wall-jumpers high, wall-bound ships low, a wall-breaker at work lowest', () => {
    const at = (jumper: boolean, atWall: boolean) => cruiseHeight({ idx: 0, jumper, atWall }) - layerOf(0);
    expect(at(true, false)).toBeCloseTo(HIGH, 9);
    expect(at(false, false)).toBeCloseTo(LOW, 9);
    expect(at(false, true)).toBeCloseTo(AT_WALL, 9);
    expect(at(true, true)).toBeCloseTo(AT_WALL, 9);
    expect(HIGH).toBeGreaterThan(LOW);
    expect(LOW).toBeGreaterThan(AT_WALL);
  });

  it('gives each ship its own layer within 0.45, the same every time', () => {
    const layers = Array.from({ length: 200 }, (_, i) => layerOf(i));
    for (const l of layers) expect(Math.abs(l)).toBeLessThanOrEqual(0.45);
    expect(layerOf(7)).toBe(layerOf(7));
    expect(new Set(layers.map((l) => l.toFixed(4))).size).toBeGreaterThan(150);
    expect(cruiseHeight({ idx: 5, jumper: false, atWall: false })).toBeCloseTo(LOW + layerOf(5), 9);
  });

  it('bobs a little, the same for the same ship and time', () => {
    expect(bobOf(3, 1.5)).toBe(bobOf(3, 1.5));
    for (let t = 0; t < 20; t += 0.37) expect(Math.abs(bobOf(4, t))).toBeLessThanOrEqual(0.14 + 1e-9);
  });

  it('finds the nose and the tail along its yaw (0 points +y, a quarter turn +x)', () => {
    const nose = alongHull(10, 10, Math.PI / 2, 4, 0.42);
    expect(nose.x).toBeCloseTo(11.68, 6);
    expect(nose.y).toBeCloseTo(10, 6);
    const tail = alongHull(10, 10, 0, 4, -0.45);
    expect(tail.x).toBeCloseTo(10, 6);
    expect(tail.y).toBeCloseTo(8.2, 6);
  });

  it('flashes white-hot for 0.15 s after a hit, then not at all', () => {
    expect(flashOf(0)).toBe(1);
    expect(flashOf(0.075)).toBeCloseTo(0.5, 9);
    expect(flashOf(0.15)).toBe(0);
    expect(flashOf(3)).toBe(0);
  });

  it('shows a health bar only on a hurt ship', () => {
    expect(barShown(1)).toBe(false);
    expect(barShown(0.9995)).toBe(false);
    expect(barShown(0.99)).toBe(true);
    expect(barShown(0.2)).toBe(true);
  });
});
