import { describe, expect, it } from 'vitest';
import { GRID } from '@astera/rules/base2d';
import { rocketSpot } from '../src/v2base/rocket.js';
import { FLAG, clothFacing, clothLook, flagFor, flagSpot, hoistAt, waveAt } from '../src/v2base/flagLook.js';

/** THE CLAN FLAG BESIDE THE LOOT CAPSULE (owner 2026-12-07): a waving flag in the clan's colours, only with a clan. */
describe('who gets a flag', () => {
  it('a commander with a clan: the clan; without one: no flag at all', () => {
    expect(flagFor({ tag: 'ABC', tier: 'GOLD' })).toEqual({ tag: 'ABC', tier: 'GOLD' });
    expect(flagFor({ tag: 'ABC' })).toEqual({ tag: 'ABC', tier: null });
    expect(flagFor(null)).toBeNull();
    expect(flagFor(undefined)).toBeNull();
  });
  it('a clan with an empty tag has nothing to write on a flag', () => {
    expect(flagFor({ tag: '  ' })).toBeNull();
  });
});

describe('where the flag stands', () => {
  const edges = [{ x: 1.5, y: 20 }, { x: GRID.size - 1.5, y: 12 }, { x: 30, y: 1.5 }, { x: 9, y: GRID.size - 1.5 }, { x: 1.5, y: 4 }, { x: 1.5, y: 38 }];
  for (const rocket of edges) {
    it(`beside the rocket at (${String(rocket.x)}, ${String(rocket.y)}): ${String(FLAG.beside)} tiles along the edge, inside the grid, the cloth running away from it`, () => {
      const f = flagSpot(rocket);
      expect(Math.hypot(f.pole.x - rocket.x, f.pole.y - rocket.y)).toBeCloseTo(FLAG.beside, 6);
      // On the rocket's own edge strip: the coordinate across the edge is the rocket's.
      const onX = rocket.x === 1.5 || rocket.x === GRID.size - 1.5;
      expect(onX ? f.pole.x : f.pole.y).toBe(onX ? rocket.x : rocket.y);
      // Inside the grid, cloth tip too.
      const tip = { x: f.pole.x + f.along.x * FLAG.clothW, y: f.pole.y + f.along.y * FLAG.clothW };
      for (const p of [f.pole, tip]) { expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(GRID.size); expect(p.y).toBeGreaterThan(0); expect(p.y).toBeLessThan(GRID.size); }
      expect(Math.hypot(f.along.x, f.along.y)).toBeCloseTo(1, 6);
      // The cloth runs away from the rocket, never over it.
      expect((f.pole.x - rocket.x) * f.along.x + (f.pole.y - rocket.y) * f.along.y).toBeGreaterThan(0);
    });
  }
  it('is off the loot path: the chunks come from the side of the grid, the flag keeps to the edge strip', () => {
    const rocket = rocketSpot({ x: 0, y: 21 });
    const f = flagSpot(rocket);
    expect(f.pole.x).toBe(rocket.x);
  });
});

describe('the wave', () => {
  it('does not move at the pole and grows toward the free edge', () => {
    for (const t of [0, 0.1, 0.37, 1.9]) expect(waveAt(0, t)).toBeCloseTo(0, 9);
    let peak0 = 0, peak1 = 0;
    for (let t = 0; t < 1; t += 0.01) { peak0 = Math.max(peak0, Math.abs(waveAt(0.4, t))); peak1 = Math.max(peak1, Math.abs(waveAt(1, t))); }
    expect(peak1).toBeGreaterThan(peak0);
    expect(peak1).toBeCloseTo(FLAG.amp, 2);
  });
  it('stays within the amplitude, for every point and time', () => {
    for (let u = 0; u <= 1; u += 0.05) for (let t = 0; t < 3; t += 0.07) expect(Math.abs(waveAt(u, t))).toBeLessThanOrEqual(FLAG.amp * u + 1e-9);
  });
  it('repeats at the flag frequency', () => {
    expect(FLAG.hz).toBeCloseTo(1.3, 6);
    expect(waveAt(0.8, 0.2 + 1 / FLAG.hz)).toBeCloseTo(waveAt(0.8, 0.2), 6);
  });
});

describe('the cloth', () => {
  it('is 2.6 x 1.6 tiles on a 4.5 tile pole, 1.3 Hz (owner 2026-12-07: bigger, at 350 px it read too small)', () => {
    expect([FLAG.clothW, FLAG.clothH, FLAG.poleH, FLAG.hz]).toEqual([2.6, 1.6, 4.5, 1.3]);
    // The cloth hangs from the top of the pole, never above it.
    expect(FLAG.clothH).toBeLessThan(FLAG.poleH);
  });
  it('reads left to right on the screen: the back of the cloth is mirrored back', () => {
    // Camera right is (1, -1) in the ground's (x, y): a cloth running that way shows its front.
    expect(clothFacing({ x: 1, y: 0 }).mirrored).toBe(false);
    expect(clothFacing({ x: 0, y: -1 }).mirrored).toBe(false);
    expect(clothFacing({ x: -1, y: 0 }).mirrored).toBe(true);
    expect(clothFacing({ x: 0, y: 1 }).mirrored).toBe(true);
  });
  it('turns the cloth along the edge', () => {
    // rotation about up: local +x lands on `along` (x, y = world x, z)
    for (const along of [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]) {
      const yaw = clothFacing(along).yaw;
      expect(Math.cos(yaw)).toBeCloseTo(along.x, 6);
      expect(-Math.sin(yaw)).toBeCloseTo(along.y, 6);
    }
  });
  it('wears the clan metal when it has one, dark navy with a cold blue edge when not', () => {
    expect(clothLook('GOLD').cloth).not.toBe(clothLook(null).cloth);
    expect(new Set(['BRONZE', 'SILVER', 'GOLD'].map((t) => clothLook(t as 'GOLD').cloth)).size).toBe(3);
    expect(clothLook(null)).toMatchObject({ cloth: '#0f1b30', stripe: '#4fb4ff' });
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
