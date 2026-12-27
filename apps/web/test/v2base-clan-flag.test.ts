import { describe, expect, it } from 'vitest';
import { GRID } from '@astera/rules/base2d';
import { BASE_SIDES } from '@astera/rules/siege2d';
import { LAND } from '../src/v2base/moonLand.js';
import { rocketSpotOf } from '../src/v2base/rocket.js';
import { FLAG, faceYaw, flagSpot, hoistAt } from '../src/v2base/flagLook.js';

/** THE CLAN FLAG BESIDE THE LOOT CAPSULE (owner 2026-12-07; 2026-12-27: the clan's own standard, not a painted tag). */
describe('where the flag stands', () => {
  for (const side of BASE_SIDES) {
    it(`from ${side}: on the rocket's strip, on the side away from the bridge, inside the grid, and its cloth clear of the rocket`, () => {
      const rocket = rocketSpotOf(side), pole = flagSpot(rocket);
      const along = side === 'N' || side === 'S' ? 'x' : 'y', across = along === 'x' ? 'y' : 'x';
      expect(pole[across]).toBe(rocket[across]);
      expect(pole[along]).toBeGreaterThan(0);
      expect(pole[along]).toBeLessThan(GRID.size);
      const out = (p: { x: number; y: number }) => Math.abs(p[along] - GRID.size / 2);
      expect(out(pole)).toBeGreaterThanOrEqual(out(rocket) + FLAG.beside - 1e-9);
      expect(out(pole)).toBeGreaterThan(LAND.bridge + 1);
      // Across the screen (the base's own view: right is (1, -1)), the cloth runs right from the pole; the rocket is outside it.
      const right = (p: { x: number; y: number }) => (p.x - p.y) / Math.SQRT2;
      const gap = right(rocket) - right(pole);
      expect(gap < 0 ? -gap : gap - FLAG.clothW).toBeGreaterThan(0.6);
    });
  }
  /** Owner 2026-12-27: it is the clan's standard, so it is read: its face is turned to the camera, however the base is turned. */
  it('shows its face: the cloth runs along the camera\'s right, so the picture is never seen edge-on or mirrored', () => {
    for (const a of [0, Math.PI / 4, 2, -2.5]) {
      const yaw = faceYaw({ x: Math.cos(a), z: Math.sin(a) });
      // Rotation about up lays local +x on (cos, -sin) of the ground's (x, z).
      expect(Math.cos(yaw)).toBeCloseTo(Math.cos(a), 9);
      expect(-Math.sin(yaw)).toBeCloseTo(Math.sin(a), 9);
    }
  });
});

describe('the cloth', () => {
  it('hangs from the top of the pole, bigger than the galaxy\'s so it reads at 350 px (owner 2026-12-07)', () => {
    expect([FLAG.clothW, FLAG.poleH]).toEqual([2.6, 4.5]);
  });
});

describe('planting', () => {
  it('rises from nothing to full in half a second after the touchdown and stays', () => {
    expect(hoistAt(-1)).toBe(0);
    expect(hoistAt(0)).toBe(0);
    expect(hoistAt(0.25)).toBeGreaterThan(0.3);
    expect(hoistAt(0.25)).toBeLessThan(0.7);
    expect(hoistAt(0.5)).toBe(1);
    expect(hoistAt(60)).toBe(1);
  });
});
