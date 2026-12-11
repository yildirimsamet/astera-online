import { describe, expect, it, vi } from 'vitest';
import { GRID, limitAt, settleDoc, starterBase, type BaseDoc, type LayoutItem, type PlacedItem } from '@astera/rules/base2d';
import { base2 as deBase2 } from '../src/i18n/locales/de/base2.js';
import { base2 as enBase2 } from '../src/i18n/locales/en/base2.js';
import { base2 as esBase2 } from '../src/i18n/locales/es/base2.js';
import { base2 as frBase2 } from '../src/i18n/locales/fr/base2.js';
import { base2 as jaBase2 } from '../src/i18n/locales/ja/base2.js';
import { base2 as trBase2 } from '../src/i18n/locales/tr/base2.js';
import { sceneItems, tileCentre } from '../src/v2base/baseView.js';
import { refusalKey } from '../src/v2base/names.js';
import {
  pickWallArrow, placeWallLine, previewWallCount, wallArrows, wallGates, wallLineTiles, wallLinks, wallPostSpots, wallPosts,
  type WallPlaceCommand,
} from '../src/v2base/wallModel.js';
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

  it('a post is drawn at its tile size: the 2026-12-06 sheet paints the mast itself', () => {
    expect(lookOf(sceneItems([wall('a', 4, 4)])[0]!)?.scale).toBe(1);
  });

  it('places gate posts at the tile’s two edges (none in the middle) and runs the wall field up to them (U2)', () => {
    const items = sceneItems([wall('a', 4, 4), wall('b', 5, 4, 1, true), wall('c', 6, 4), wall('d', 7, 4)]);
    const at = (id: string) => items.find((i) => i.id === id)!;
    expect(at('b').gate).toBe(true);
    expect(at('a').gate).toBeUndefined();
    expect([...wallPosts(items)].sort()).toEqual(['a', 'd']);
    const gatePosts = wallPostSpots(items).filter((p) => p.gate).map((p) => [p.wx, p.wz]);
    expect(gatePosts).toEqual([[at('b').wx - 0.5, at('b').wz], [at('b').wx + 0.5, at('b').wz]]);
    const links = wallLinks(items);
    expect(links.map((l) => [`${l.a}-${l.b}`, l.span, l.postA, l.postB])).toEqual([
      ['a-b', 0.5, true, true],
      ['b-c', 0.5, true, false],
      ['c-d', 1, false, true],
    ]);
    expect(links[0]!.wx).toBeCloseTo(at('a').wx + 0.25);
    expect(links[1]!.wx).toBeCloseTo(at('c').wx - 0.25);
    expect(wallGates(items)).toEqual([{ id: 'b', wx: at('b').wx, wz: at('b').wz, along: 'x', tier: 1, dark: false }]);
  });

  it('shares one post between two gates side by side, along x or z (U2)', () => {
    const alongX = sceneItems([wall('a', 4, 4), wall('g1', 5, 4, 1, true), wall('g2', 6, 4, 1, true), wall('d', 7, 4)]);
    const gx1 = alongX.find((i) => i.id === 'g1')!;
    const gx2 = alongX.find((i) => i.id === 'g2')!;
    const xPosts = wallPostSpots(alongX).filter((p) => p.gate).map((p) => [p.wx, p.wz]);
    expect(xPosts).toEqual([[gx1.wx - 0.5, gx1.wz], [gx1.wx + 0.5, gx1.wz], [gx2.wx + 0.5, gx2.wz]]);
    expect(wallLinks(alongX).map((l) => `${l.a}-${l.b}`)).toEqual(['a-g1', 'g2-d']);

    const alongZ = sceneItems([wall('g1', 5, 4, 1, true), wall('g2', 5, 5, 1, true)]);
    const gz1 = alongZ.find((i) => i.id === 'g1')!;
    const gz2 = alongZ.find((i) => i.id === 'g2')!;
    const zPosts = wallPostSpots(alongZ).filter((p) => p.gate).map((p) => [p.wx, p.wz]);
    expect(zPosts).toEqual([[gz1.wx, gz1.wz - 0.5], [gz1.wx, gz1.wz + 0.5], [gz2.wx, gz2.wz + 0.5]]);
    expect(wallLinks(alongZ)).toEqual([]);
  });

  it('orients a gate at the end of a line, a corner, or alone (U2)', () => {
    // End of a z-line
    const zEnd = sceneItems([wall('a', 4, 4), wall('b', 4, 5), wall('g', 4, 6, 1, true)]);
    const zg = zEnd.find((i) => i.id === 'g')!;
    expect(wallGates(zEnd)[0]?.along).toBe('z');
    expect(wallPostSpots(zEnd).filter((p) => p.gate).map((p) => [p.wx, p.wz])).toEqual([
      [zg.wx, zg.wz - 0.5], [zg.wx, zg.wz + 0.5],
    ]);
    expect([...wallPosts(zEnd)].sort()).toEqual(['a']);
    expect(wallLinks(zEnd).map((l) => [`${l.a}-${l.b}`, l.span, l.along])).toEqual([
      ['a-b', 1, 'z'], ['b-g', 0.5, 'z'],
    ]);

    // Corner: gate has west and south neighbours -> runs along x, south wall ends cleanly with its own post
    const corner = sceneItems([wall('a', 4, 4), wall('g', 5, 4, 1, true), wall('c', 5, 5)]);
    const cg = corner.find((i) => i.id === 'g')!;
    expect(wallGates(corner)[0]?.along).toBe('x');
    expect(wallPostSpots(corner).filter((p) => p.gate).map((p) => [p.wx, p.wz])).toEqual([
      [cg.wx - 0.5, cg.wz], [cg.wx + 0.5, cg.wz],
    ]);
    expect([...wallPosts(corner)].sort()).toEqual(['a', 'c']);
    expect(wallLinks(corner).map((l) => `${l.a}-${l.b}`)).toEqual(['a-g']);

    // Lone gate runs along x
    const alone = sceneItems([wall('g', 5, 5, 1, true)]);
    const ag = alone[0]!;
    expect(wallGates(alone)[0]?.along).toBe('x');
    expect(wallPostSpots(alone).map((p) => [p.wx, p.wz])).toEqual([
      [ag.wx - 0.5, ag.wz], [ag.wx + 0.5, ag.wz],
    ]);
  });

  it('keeps dark gates for the strip while marking them dark, and removes a broken gate completely (U2)', () => {
    const emp = sceneItems([wall('a', 4, 4), wall('g', 5, 4, 1, true)]).map((i) => ({ ...i, dark: true }));
    expect(wallGates(emp)[0]?.dark).toBe(true);
    expect(wallPostSpots(emp).filter((p) => p.gate)).toHaveLength(2);

    const broken = sceneItems([wall('a', 4, 4), wall('b', 5, 4), wall('g', 6, 4, 1, true)]).map((i) => (i.id === 'g' ? { ...i, ruin: true } : i));
    expect(wallGates(broken)).toEqual([]);
    expect(wallPostSpots(broken).filter((p) => p.gate)).toEqual([]);
    expect([...wallPosts(broken)].sort()).toEqual(['a', 'b']);
    expect(wallLinks(broken).map((l) => `${l.a}-${l.b}`)).toEqual(['a-b']);
  });
});

describe('v2 quick wall lines: direction arrows (U4)', () => {
  const cc: PlacedItem = { id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', x: 19, y: 19 };
  const w = (id: string, x: number, y: number): PlacedItem => ({ id, kind: 'WALL', type: 'ENERGY_WALL', x, y });

  it('shows all four cardinal arrows with target tile and world centre when every side is free', () => {
    const arrows = wallArrows([cc, w('w1', 10, 10)], 2, 'w1');
    expect(arrows.map((a) => a.dir)).toEqual(['N', 'E', 'S', 'W']);
    expect(arrows).toEqual([
      { dir: 'N', dx: 0, dy: -1, x: 10, y: 9, ...tileCentre(10, 9, 1) },
      { dir: 'E', dx: 1, dy: 0, x: 11, y: 10, ...tileCentre(11, 10, 1) },
      { dir: 'S', dx: 0, dy: 1, x: 10, y: 11, ...tileCentre(10, 11, 1) },
      { dir: 'W', dx: -1, dy: 0, x: 9, y: 10, ...tileCentre(9, 10, 1) },
    ]);
  });

  it('omits sides outside the build area at edges and corners', () => {
    expect(wallArrows([cc, w('nw', GRID.buildMin, GRID.buildMin)], 2, 'nw').map((a) => a.dir)).toEqual(['E', 'S']);
    expect(wallArrows([cc, w('se', GRID.buildMax, GRID.buildMax)], 2, 'se').map((a) => a.dir)).toEqual(['N', 'W']);
    expect(wallArrows([cc, w('top', 10, GRID.buildMin)], 2, 'top').map((a) => a.dir)).toEqual(['E', 'S', 'W']);
    expect(wallArrows([cc, w('right', GRID.buildMax, 10)], 2, 'right').map((a) => a.dir)).toEqual(['N', 'S', 'W']);
  });

  it('omits sides occupied by neighbouring walls, buildings, traps, or obstacles', () => {
    const layout: PlacedItem[] = [
      cc,
      w('center', 10, 10),
      w('eastWall', 11, 10),
      { id: 'trap', kind: 'TRAP', type: 'PLASMA_MINE', x: 10, y: 11 },
      { id: 'obs', kind: 'OBSTACLE', type: 'DEBRIS', x: 8, y: 10, size: 2 }, // covers (8..9, 10..11) -> blocks W
    ];
    expect(wallArrows(layout, 2, 'center').map((a) => a.dir)).toEqual(['N']);

    // Multi-tile building blocking the remaining north side -> no arrows at all.
    const boxed: PlacedItem[] = [
      ...layout,
      { id: 'b1', kind: 'BUILDING', type: 'BASTION', x: 9, y: 7 }, // 3x3 covers (9..11, 7..9) -> blocks N (10, 9)
    ];
    expect(wallArrows(boxed, 2, 'center')).toEqual([]);
  });

  it('shows no arrows when the Command Center wall limit is reached (or walls are locked)', () => {
    const limit = limitAt('ENERGY_WALL', 2);
    expect(wallArrows([cc, w('w1', 10, 10)], 1, 'w1')).toEqual([]);

    const almost = Array.from({ length: limit - 1 }, (_, i) => w(`w${String(i)}`, 4 + (i % 10), 4 + Math.floor(i / 10)));
    expect(wallArrows([cc, ...almost], 2, 'w0').length).toBeGreaterThan(0);

    const full = [...almost, w('last', 15, 15)];
    expect(full).toHaveLength(limit);
    expect(wallArrows([cc, ...full], 2, 'last')).toEqual([]);
  });

  it('returns no arrows for non-walls or unknown ids', () => {
    expect(wallArrows([cc, w('w1', 10, 10)], 2, 'cc')).toEqual([]);
    expect(wallArrows([cc, w('w1', 10, 10)], 2, 'missing')).toEqual([]);
  });

  it('picks an arrow only on its own tile and never steals the wall tile itself', () => {
    const arrows = wallArrows([cc, w('w1', 10, 10)], 2, 'w1');
    const wallAt = tileCentre(10, 10, 1);
    const eastAt = tileCentre(11, 10, 1);
    expect(pickWallArrow(arrows, wallAt.wx, wallAt.wz)).toBeNull();
    expect(pickWallArrow(arrows, eastAt.wx, eastAt.wz)?.dir).toBe('E');
    expect(pickWallArrow(arrows, eastAt.wx + 0.45, eastAt.wz - 0.45)?.dir).toBe('E');
    expect(pickWallArrow(arrows, wallAt.wx + 1, wallAt.wz + 1)).toBeNull();
  });

  it('walks drag tiles along the arrow direction and stops before a blocked tile or the build edge', () => {
    const layout: PlacedItem[] = [
      cc,
      w('origin', 10, 10),
      { id: 'blocker', kind: 'BUILDING', type: 'BASTION', x: 13, y: 9 }, // covers (13..15, 9..11)
    ];
    expect(wallLineTiles(layout, { x: 10, y: 10 }, { dx: 1, dy: 0 }, 5)).toEqual([
      { x: 11, y: 10 },
      { x: 12, y: 10 },
    ]);
    expect(wallLineTiles(layout, { x: 10, y: 10 }, { dx: 1, dy: 0 }, 0)).toEqual([]);
    expect(wallLineTiles(layout, { x: 10, y: 10 }, { dx: 1, dy: 0 }, -2)).toEqual([]);
    expect(wallLineTiles([cc, w('edge', 36, 10)], { x: 36, y: 10 }, { dx: 1, dy: 0 }, 5)).toEqual([
      { x: 37, y: 10 },
      { x: 38, y: 10 },
    ]);
  });

  it('caps drag ghost preview count by remaining wall limit and affordable alloy', () => {
    const T0 = Date.UTC(2026, 11, 4);
    const base = settleDoc(starterBase(T0), T0);
    const doc = (alloy: number, existingWalls: number): BaseDoc => ({
      ...base,
      econ: {
        ...base.econ,
        resources: { ALLOY: alloy, CRYSTAL: 0, DEUTERIUM: 0 },
        buildings: [
          ...base.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 2 } : b)),
          ...Array.from({ length: existingWalls }, (_, i) => ({ id: `w${String(i)}`, type: 'ENERGY_WALL' as const, level: 1 })),
        ],
      },
    });
    const four = [{ x: 11, y: 10 }, { x: 12, y: 10 }, { x: 13, y: 10 }, { x: 14, y: 10 }];
    expect(previewWallCount(doc(10_000, 1), four)).toBe(4);
    expect(previewWallCount(doc(100, 1), four, 50)).toBe(2);
    expect(previewWallCount(doc(10_000, limitAt('ENERGY_WALL', 2) - 1), four)).toBe(1);
    expect(previewWallCount(doc(0, 1), four, 50)).toBe(0);
  });

  it('places a wall line via PLACE commands in order and stops at the first refusal', () => {
    const tiles = [{ x: 11, y: 10 }, { x: 12, y: 10 }, { x: 13, y: 10 }, { x: 14, y: 10 }];

    // All accepted
    const allSent: WallPlaceCommand[] = [];
    const ok = placeWallLine(tiles, (cmd) => { allSent.push(cmd); return true; });
    expect(ok).toEqual({ placed: tiles, stopped: false });
    expect(allSent).toEqual(tiles.map(({ x, y }) => ({ kind: 'PLACE', type: 'ENERGY_WALL', x, y })));

    // Refused on the 3rd tile: stops immediately and never sends the 4th.
    const sender = vi.fn<(cmd: WallPlaceCommand) => boolean>()
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    const partial = placeWallLine(tiles, sender);
    expect(partial).toEqual({ placed: [{ x: 11, y: 10 }, { x: 12, y: 10 }], stopped: true });
    expect(sender).toHaveBeenCalledTimes(3);
    expect(sender.mock.calls.map(([c]) => [c.x, c.y])).toEqual([[11, 10], [12, 10], [13, 10]]);

    // Refused on the 1st tile: nothing placed, stops after 1 call.
    const firstRefused = vi.fn<(cmd: WallPlaceCommand) => boolean>().mockReturnValue(false);
    expect(placeWallLine(tiles, firstRefused)).toEqual({ placed: [], stopped: true });
    expect(firstRefused).toHaveBeenCalledTimes(1);
  });

  it('maps WALL_LIMIT refusal and defines its copy with {{limit}} in all six locales', () => {
    expect(refusalKey('WALL_LIMIT')).toBe('WALL_LIMIT');
    for (const locale of [enBase2, trBase2, deBase2, esBase2, frBase2, jaBase2]) {
      expect(locale.refuse.WALL_LIMIT).toContain('{{limit}}');
    }
  });
});
