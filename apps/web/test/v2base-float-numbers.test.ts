import { describe, expect, it } from 'vitest';
import { FLOAT_MOST, FLOAT_RISE, FLOAT_S, addFloat, floatAt, type Float } from '../src/v2base/floatNumbers.js';

/** REPAIR NUMBERS (owner 2026-12-06): a "+N" rises 0.8 tile over 0.9 s over the healed ship and fades; six at most. */
const f = (n: number, born = 0): Float => ({ x: n, y: n, text: `+${String(n)}`, born });

describe('floating numbers', () => {
  it('rises 0.8 tile over 0.9 s and fades out', () => {
    expect(FLOAT_S).toBe(0.9);
    expect(FLOAT_RISE).toBe(0.8);
    expect(floatAt(f(1), 0)).toEqual({ rise: 0, alpha: 1 });
    const mid = floatAt(f(1), 0.45)!;
    expect(mid.rise).toBeGreaterThan(0.3);
    expect(mid.rise).toBeLessThan(0.5);
    expect(mid.alpha).toBe(1);
    const late = floatAt(f(1), 0.675)!;
    expect(late.alpha).toBeCloseTo(0.5, 9);
    const end = floatAt(f(1), 0.899)!;
    expect(end.rise).toBeCloseTo(0.8, 1);
    expect(end.alpha).toBeLessThan(0.05);
  });

  it('is gone after 0.9 s, and not yet there before it was born', () => {
    expect(floatAt(f(1), 0.9)).toBeNull();
    expect(floatAt(f(1), 5)).toBeNull();
    expect(floatAt(f(1, 2), 1)).toBeNull();
  });

  it('keeps at most six, dropping the oldest', () => {
    expect(FLOAT_MOST).toBe(6);
    let list: Float[] = [];
    for (let i = 1; i <= 9; i++) list = addFloat(list, f(i, i));
    expect(list.map((x) => x.text)).toEqual(['+4', '+5', '+6', '+7', '+8', '+9']);
  });

  it('does not change the list it is given', () => {
    const before: Float[] = [f(1)];
    addFloat(before, f(2));
    expect(before).toHaveLength(1);
  });
});
