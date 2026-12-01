import { describe, expect, it } from 'vitest';
import { BUILDER_DOCK_PRICES, STARTING_GEMS, freeBuilders, nextDockPrice, resourceGems, speedUpGems } from '../src/base2d/gems.js';

/**
 * v2 STEP 1.4 (plan §3.4, owner 2026-12-02: CoC monetization). Gem prices are CoC's: the
 * speed-up and resource breakpoints come from `globals.csv` 18.350.7; between breakpoints the
 * price runs on a straight line and drops the fraction (CoC's interpolation, as the community
 * server code reproduces it — an assumption until checked against the live game).
 */
describe('base2d gems', () => {
  it('speed-up costs hit CoC breakpoints exactly', () => {
    expect(speedUpGems(0)).toBe(0);
    expect(speedUpGems(-5)).toBe(0);
    expect(speedUpGems(1)).toBe(1);
    expect(speedUpGems(60)).toBe(1);
    expect(speedUpGems(3600)).toBe(20);
    expect(speedUpGems(86_400)).toBe(260);
    expect(speedUpGems(604_800)).toBe(1000);
  });

  it('speed-up runs straight between breakpoints, drops fractions, never falls, and keeps the last slope past a week', () => {
    expect(speedUpGems(7200)).toBe(30);           // 20 + 240·3600/82800 = 30.43
    expect(speedUpGems(1830)).toBe(10);           // 1 + 19·1770/3540 = 10.5
    let last = 0;
    for (let s = 0; s <= 700_000; s += 997) { const g = speedUpGems(s); expect(g).toBeGreaterThanOrEqual(last); last = g; }
    expect(speedUpGems(1_209_600)).toBe(1863);    // two weeks: 1000 + 740·604800/518400 = 1863.3
  });

  it('resource top-up costs hit CoC breakpoints and are 0 for nothing', () => {
    expect(resourceGems(0)).toBe(0);
    expect(resourceGems(1)).toBe(1);
    expect(resourceGems(100)).toBe(1);
    expect(resourceGems(1000)).toBe(5);
    expect(resourceGems(10_000)).toBe(20);
    expect(resourceGems(100_000)).toBe(100);
    expect(resourceGems(1_000_000)).toBe(250);
    expect(resourceGems(10_000_000)).toBe(2000);
  });

  it('builder docks: one free, then 250 / 500 / 1000 / 2000, none past five; a new commander starts with 500', () => {
    expect(STARTING_GEMS).toBe(500);
    expect(BUILDER_DOCK_PRICES).toEqual([0, 250, 500, 1000, 2000]);
    expect([1, 2, 3, 4].map(nextDockPrice)).toEqual([250, 500, 1000, 2000]);
    expect(nextDockPrice(5)).toBeNull();
  });

  it('a builder is busy from the start of a job until it ends', () => {
    const jobs = [{ endsAt: 1000 }, { endsAt: 2000 }];
    expect(freeBuilders(3, jobs, 999)).toBe(1);
    expect(freeBuilders(3, jobs, 1000)).toBe(2);
    expect(freeBuilders(3, jobs, 2000)).toBe(3);
    expect(freeBuilders(1, jobs, 0)).toBe(0);
  });
});
