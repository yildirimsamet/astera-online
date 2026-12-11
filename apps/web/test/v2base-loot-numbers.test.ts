import { describe, expect, it } from 'vitest';
import { NUMBER_RISE, NUMBER_S, TALLY_S, Tally, numberAt, numberText } from '../src/v2base/lootNumbers.js';

/** THE "+1,2K" OVER THE ROCKET (owner 2026-12-07): what lands within 0.4 s is one number, in the ore's colour; it rises a tile and fades in 0.9 s. */
const at = { x: 20, z: 18 };

describe('summing the landings', () => {
  it('holds a landing for 0.4 s and then says the sum of that window as one number', () => {
    const tally = new Tally();
    tally.add('ALLOY', 300, at, 10);
    tally.add('ALLOY', 300, at, 10.1);
    tally.add('ALLOY', 400, at, 10.3);
    expect(TALLY_S).toBe(0.4);
    expect(tally.drain(10.39)).toEqual([]);
    expect(tally.drain(10.4)).toEqual([{ kind: 'ALLOY', amount: 1000, x: 20, z: 18, born: 10.4 }]);
    expect(tally.drain(10.5)).toEqual([]);
  });
  it('starts the next window at the next landing, not at the old one', () => {
    const tally = new Tally();
    tally.add('ALLOY', 5, at, 0);
    tally.drain(0.4);
    tally.add('ALLOY', 7, at, 5);
    expect(tally.drain(5.3)).toEqual([]);
    expect(tally.drain(5.4)).toMatchObject([{ amount: 7 }]);
  });
  it('keeps each ore apart: a number for each kind, never a sum of alloy and crystal', () => {
    const tally = new Tally();
    tally.add('ALLOY', 100, at, 0);
    tally.add('CRYSTAL', 50, at, 0.1);
    const out = tally.drain(0.6);
    expect(out.map((n) => [n.kind, n.amount]).sort()).toEqual([['ALLOY', 100], ['CRYSTAL', 50]]);
  });
  it('says nothing for landings of nothing', () => {
    const tally = new Tally();
    tally.add('ALLOY', 0, at, 0);
    tally.add('ALLOY', Number.NaN, at, 0.1);
    expect(tally.drain(1)).toEqual([]);
  });
  it('forgets everything on a clear', () => {
    const tally = new Tally();
    tally.add('ALLOY', 100, at, 0);
    tally.clear();
    expect(tally.drain(5)).toEqual([]);
  });
});

describe('the number in the air', () => {
  const n = { kind: 'ALLOY', amount: 1, x: 0, z: 0, born: 4 } as const;
  it('rises one tile in 0.9 s, clear for the first half, then fading out', () => {
    expect([NUMBER_S, NUMBER_RISE]).toEqual([0.9, 1]);
    expect(numberAt(n, 3.99)).toBeNull();
    expect(numberAt(n, 4)).toEqual({ rise: 0, alpha: 1 });
    expect(numberAt(n, 4 + 0.449)!.alpha).toBe(1);
    expect(numberAt(n, 4 + 0.675)!.alpha).toBeCloseTo(0.5, 9);
    expect(numberAt(n, 4 + 0.9 - 1e-9)!.rise).toBeCloseTo(1, 6);
    expect(numberAt(n, 4.9)).toBeNull();
  });
  it('climbs without ever going back', () => {
    let last = -1;
    for (let t = 4; t < 4.9; t += 0.02) { const r = numberAt(n, t)!.rise; expect(r).toBeGreaterThanOrEqual(last); last = r; }
  });
});

describe('what it says', () => {
  it('is a plus and the amount in short form', () => {
    expect(numberText(1200)).toMatch(/^\+1[.,]2\D*$/);
    expect(numberText(40)).toBe('+40');
  });
});
