import { describe, expect, it } from 'vitest';
import type { LayoutItem } from '@astera/rules/base2d';
import { sceneItems } from '../src/v2base/baseView.js';
import { wallLinks, wallPosts } from '../src/v2base/wallModel.js';
import { lookOf } from '../src/v2base/spriteModel.js';

/**
 * THE ELECTROMAGNETIC BARRIER (owner 2026-12-03: "elektro manyetik bariyer… uzay oyunuyuz, sur ne alaka").
 * Every wall tile is a post; two posts side by side hold a field between them, so a line of posts reads as
 * one barrier and a gap reads as a gap.
 */
const wall = (id: string, x: number, y: number, level = 1, gate?: true): LayoutItem => ({
  id, kind: 'WALL', type: 'ENERGY_WALL', level, x, y, ...(gate ? { gate: true as const } : {}),
});

describe('v2 energy wall links', () => {
  it('a lone post holds no field', () => {
    expect(wallLinks(sceneItems([wall('a', 5, 5)]))).toEqual([]);
  });

  it('joins neighbours east–west and north–south, once each, halfway between their centres', () => {
    // a b c
    //     d
    //     e
    const items = sceneItems([wall('a', 4, 4), wall('b', 5, 4), wall('c', 6, 4), wall('d', 6, 5), wall('e', 6, 6)]);
    const links = wallLinks(items);
    expect(links.map((l) => `${l.a}-${l.b}:${l.along}`).sort()).toEqual(['a-b:x', 'b-c:x', 'c-d:z', 'd-e:z']);
    const at = (id: string) => items.find((i) => i.id === id)!;
    const ab = links.find((l) => l.a === 'a')!;
    expect(ab.wx).toBeCloseTo((at('a').wx + at('b').wx) / 2);
    expect(ab.wz).toBeCloseTo(at('a').wz);
    const cd = links.find((l) => l.a === 'c')!;
    expect(cd.wx).toBeCloseTo(at('c').wx);
    expect(cd.wz).toBeCloseTo((at('c').wz + at('d').wz) / 2);
  });

  it('never joins across a corner, a gap, or to a building', () => {
    const items = sceneItems([
      wall('a', 2, 2), wall('b', 3, 3), // diagonal
      wall('c', 8, 2), wall('d', 10, 2), // a gap between
      wall('e', 13, 2), { id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', level: 1, x: 14, y: 2 },
    ]);
    expect(wallLinks(items)).toEqual([]);
  });

  it('a fallen wall holds nothing', () => {
    const items = sceneItems([wall('a', 4, 4), wall('b', 5, 4)]).map((i) => (i.id === 'b' ? { ...i, ruin: true } : i));
    expect(wallLinks(items)).toEqual([]);
  });

  it('joins posts of different levels too, and its field is only as strong as the weaker one: the field’s colour says it', () => {
    const tier = (a: number, b: number) => wallLinks(sceneItems([wall('a', 4, 4, a), wall('b', 5, 4, b)]))[0]?.tier;
    expect(tier(1, 1)).toBe(1);
    expect(tier(1, 9)).toBe(1);
    expect(tier(9, 5)).toBe(2);
    expect(tier(9, 10)).toBe(3);
  });

  /** Owner 2026-12-03, 1.4: "yan yana uzayan surların ortalarında çubuk olmasın… bir başta bir sonda". */
  const posts = (...walls: LayoutItem[]) => [...wallPosts(sceneItems(walls))].sort();

  it('a straight line stands on two posts, one at each end', () => {
    expect(posts(wall('a', 4, 4), wall('b', 5, 4), wall('c', 6, 4), wall('d', 7, 4))).toEqual(['a', 'd']);
    expect(posts(wall('a', 4, 4), wall('b', 4, 5), wall('c', 4, 6))).toEqual(['a', 'c']);
  });

  it('a corner, a crossing and a lone piece have a post', () => {
    expect(posts(wall('a', 4, 4), wall('b', 5, 4), wall('c', 6, 4), wall('d', 6, 5), wall('e', 6, 6))).toEqual(['a', 'c', 'e']);
    expect(posts(wall('a', 4, 4), wall('b', 5, 4), wall('c', 6, 4), wall('t', 5, 5))).toEqual(['a', 'b', 'c', 't']);
    expect(posts(wall('x', 9, 9))).toEqual(['x']);
  });

  it('where a piece has fallen the line ends on posts again', () => {
    const items = sceneItems([wall('a', 4, 4), wall('b', 5, 4), wall('c', 6, 4), wall('d', 7, 4), wall('e', 8, 4)]).map((i) => (i.id === 'c' ? { ...i, ruin: true } : i));
    expect([...wallPosts(items)].sort()).toEqual(['a', 'b', 'd', 'e']);
  });

  it('each field knows on which side a post cuts into it', () => {
    const links = wallLinks(sceneItems([wall('a', 4, 4), wall('b', 5, 4), wall('c', 6, 4), wall('d', 7, 4)]));
    expect(links.map((l) => [l.a, l.postA, l.postB])).toEqual([['a', true, false], ['b', false, false], ['c', false, true]]);
  });

  it('a post is drawn taller than its tile, as an emitter mast', () => {
    expect(lookOf(sceneItems([wall('a', 4, 4)])[0]!)?.scale).toBeGreaterThan(1.1);
  });

  it('gives every gate tile a post and marks links touching a gate (G1)', () => {
    const items = sceneItems([wall('a', 4, 4), wall('b', 5, 4, 1, true), wall('c', 6, 4), wall('d', 7, 4)]);
    expect(items.find((i) => i.id === 'b')?.gate).toBe(true);
    expect(items.find((i) => i.id === 'a')?.gate).toBeUndefined();
    expect([...wallPosts(items)].sort()).toEqual(['a', 'b', 'd']);
    const links = wallLinks(items);
    expect(links.map((l) => [`${l.a}-${l.b}`, l.gate])).toEqual([['a-b', true], ['b-c', true], ['c-d', false]]);
  });
});
