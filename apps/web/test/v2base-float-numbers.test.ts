import { describe, expect, it } from 'vitest';
import { BIG_SHARE, FLOAT_CAP, FLOAT_RISE, FLOAT_S, HEAL_SHOWN, HEAVY_SHARE, TALLY_S, floatAt, floatShown, floatText, tally, type Float, type Tallied } from '../src/v2base/floatNumbers.js';

/**
 * THE BATTLE'S NUMBERS (owner 2026-12-06 repair numbers; savaş okunabilirliği 2026-12-17 R4, owner: "an'larda çıksın").
 * A number rises over 0.9 s and fades. A big moment's hits by one shooter add up into one number where it struck; a
 * ship's mends add up over a second and show only when they mended enough. Four damage numbers and three mends at most.
 */
const hit = (key: string, amount: number, over: Partial<Tallied> = {}): Tallied => ({ key, tone: 'HIT', x: 1, y: 2, amount, weight: 0.6, ...over });
const heal = (key: string, amount: number, weight: number): Tallied => ({ key, tone: 'HEAL', x: 1, y: 2, amount, weight });
const one = (list: readonly Float[]) => { expect(list).toHaveLength(1); return list[0]!; };

describe('a number\'s life', () => {
  it('rises 0.8 tile over 0.9 s and fades out; it lands a quarter big and settles in 0.08 s', () => {
    expect(FLOAT_S).toBe(0.9);
    expect(FLOAT_RISE).toBe(0.8);
    const f = one(tally([], hit('a', 10), 0));
    expect(floatAt(f, 0)).toEqual({ rise: 0, alpha: 1, pop: 1.25 });
    expect(floatAt(f, 0.04)!.pop).toBeCloseTo(1.125, 9);
    expect(floatAt(f, 0.08)!.pop).toBe(1);
    const mid = floatAt(f, 0.45)!;
    expect(mid.rise).toBeGreaterThan(0.3);
    expect(mid.alpha).toBe(1);
    expect(floatAt(f, 0.675)!.alpha).toBeCloseTo(0.5, 9);
  });

  it('is gone after 0.9 s, and not yet there before it was born', () => {
    const f = one(tally([], hit('a', 10), 2));
    expect(floatAt(f, 2.91)).toBeNull();
    expect(floatAt(f, 1)).toBeNull();
  });
});

describe('a big moment adds up into one number (R4)', () => {
  it('one shooter\'s hits inside 0.6 s are one number that grows, where its first hit struck', () => {
    expect(TALLY_S).toEqual({ HIT: 0.6, HEAL: 1 });
    let list = tally([], hit('d3', 12, { x: 5, y: 6 }), 1);
    list = tally(list, hit('d3', 30, { x: 9, y: 9 }), 1.3);
    const f = one(list);
    expect(f.total).toBe(42);
    expect([f.x, f.y]).toEqual([5, 6]);
    expect(f.born).toBe(1);
    expect(floatText(f)).toBe('42');
    // Past the window the next hit is a number of its own.
    expect(tally(list, hit('d3', 5), 1.61)).toHaveLength(2);
    // Another shooter's hits are their own number.
    expect(tally(list, hit('d4', 5), 1.3)).toHaveLength(2);
  });

  it('a moment is told only once it took half a ship\'s worth of health, or for a first strike (playtest 2026-12-17: every pierce and burst drowned the fight)', () => {
    expect(BIG_SHARE).toBe(0.5);
    expect(floatShown(one(tally([], hit('a', 10, { weight: 0.3 }), 0)))).toBe(false);
    const two = tally(tally([], hit('a', 10, { weight: 0.3 }), 0), hit('a', 10, { weight: 0.3 }), 0.1);
    expect(floatShown(one(two))).toBe(true);
    expect(floatShown(one(tally([], hit('a', 73.5, { weight: 0.1, first: true }), 0)))).toBe(true);
  });

  it('a moment that took a whole ship\'s worth, or a first strike, is heavy; a first strike reads with "!"', () => {
    expect(HEAVY_SHARE).toBe(1);
    expect(one(tally([], hit('a', 10, { weight: 0.6 }), 0)).heavy).toBe(false);
    const two = tally(tally([], hit('a', 10, { weight: 0.6 }), 0), hit('a', 10, { weight: 0.6 }), 0.1);
    expect(one(two).heavy).toBe(true);
    const first = one(tally([], hit('a', 73.5, { weight: 0.1, first: true }), 0));
    expect(first.heavy).toBe(true);
    expect(floatText(first)).toBe('74!');
  });

  it('a ship\'s mends inside a second add up, and show only once they mended 5 % of it', () => {
    expect(HEAL_SHOWN).toBe(0.05);
    let list = tally([], heal('h7', 6, 0.03), 0);
    expect(floatShown(one(list))).toBe(false);
    list = tally(list, heal('h7', 6, 0.03), 0.5);
    expect(floatShown(one(list))).toBe(true);
    expect(floatText(one(list))).toBe('+12');
    expect(tally(list, heal('h7', 6, 0.03), 1.01)).toHaveLength(2);
  });

  it('keeps four damage numbers and three mends in view at most: the smallest goes first, then the oldest', () => {
    expect(FLOAT_CAP).toEqual({ HIT: 4, HEAL: 3 });
    let list: Float[] = [];
    for (const [k, n] of [['a', 50], ['b', 5], ['c', 40], ['d', 30], ['e', 20]] as const) list = tally(list, hit(k, n), 0);
    expect(list.filter((f) => f.tone === 'HIT').map((f) => f.key).sort()).toEqual(['a', 'c', 'd', 'e']);
    list = tally(list, hit('f', 20), 0.1);
    expect(list.filter((f) => f.tone === 'HIT').map((f) => f.key).sort(), 'of two as small, the older goes').toEqual(['a', 'c', 'd', 'f']);
    for (const k of ['h1', 'h2', 'h3', 'h4']) list = tally(list, heal(k, 30, 0.2), 0.2);
    expect(list.filter((f) => f.tone === 'HEAL' && floatShown(f))).toHaveLength(3);
  });

  it('does not change the list it is given', () => {
    const before = tally([], hit('a', 1), 0);
    tally(before, hit('a', 2), 0.1);
    expect(one(before).total).toBe(1);
  });
});
