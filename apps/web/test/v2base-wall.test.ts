import { describe, expect, it } from 'vitest';
import type { LayoutItem } from '@astera/rules/base2d';
import { sceneItems } from '../src/v2base/baseView.js';
import { wallLinks } from '../src/v2base/wallModel.js';

/**
 * THE ENERGY WALL (owner 2026-12-03: "elektromanyetik neonlu duvar"). Every wall tile is a post;
 * two posts side by side hold a field between them (a steel kerb and three beams), so a line of
 * walls reads as one fence and a gap reads as a gap.
 */
const wall = (id: string, x: number, y: number, level = 1): LayoutItem => ({ id, kind: 'WALL', type: 'ENERGY_WALL', level, x, y });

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

  it('joins walls of different levels too: a line is one fence', () => {
    expect(wallLinks(sceneItems([wall('a', 4, 4, 1), wall('b', 5, 4, 6)]))).toHaveLength(1);
  });
});
