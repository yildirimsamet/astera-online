import { describe, expect, it } from 'vitest';
import { levelsOf } from '../src/base2d/index.js';
import { SIEGE, aimAlong, beginTick, createSiege, flowField, invalidateFields, nextStep, wallCost, type SiegeLayoutItem } from '../src/siege2d/index.js';

/**
 * v2 STEP 2.3 (plan §4.2, LD-06). One distance field per target building, shared by every ship
 * going for it: footprint tiles 0, other buildings closed, a wall costs `10 + hp/25`, wall-jumpers
 * ignore walls. A field is rebuilt only after a wall or building falls.
 */
const N = SIEGE.size;
const at = (f: Float64Array, x: number, y: number): number => f[y * N + x]!;
const cannon = (x: number, y: number, id = 'c'): SiegeLayoutItem => ({ id, kind: 'BUILDING', type: 'BASTION', level: 1, x, y });
const wall = (x: number, y: number): SiegeLayoutItem => ({ id: `w${String(x)}_${String(y)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 1, x, y });

describe('siege2d flow field', () => {
  it('is 0 on the target and grows by 1 a tile in the open', () => {
    const s = createSiege({ layout: [cannon(20, 20)], seed: 1 });
    const f = flowField(s, 0, false);
    expect(at(f, 21, 21)).toBe(0);
    expect(at(f, 23, 21)).toBe(1);
    expect(at(f, 26, 21)).toBe(4);
    expect(at(f, 23, 23)).toBeCloseTo(Math.SQRT2, 12);
  });

  it('never routes through another building', () => {
    const s = createSiege({ layout: [cannon(20, 20, 'a'), cannon(24, 20, 'b')], seed: 1 });
    const f = flowField(s, 0, false);
    expect(at(f, 25, 21)).toBe(Number.POSITIVE_INFINITY);
  });

  it('prices a wall at 10 + hp/25 and goes round it when that is cheaper', () => {
    expect(wallCost(100)).toBe(14);
    const ring: SiegeLayoutItem[] = [cannon(20, 20)];
    for (let i = 19; i <= 23; i++) ring.push(wall(i, 19), wall(i, 23));
    for (let i = 20; i <= 22; i++) ring.push(wall(19, i), wall(23, i));
    const closed = flowField(createSiege({ layout: ring, seed: 1 }), 0, false);
    expect(at(closed, 21, 24)).toBe(1 + wallCost(levelsOf('ENERGY_WALL')[0]!.hp!));   // straight through the wall below
    const open = flowField(createSiege({ layout: ring.filter((w) => w.id !== 'w21_23'), seed: 1 }), 0, false);
    expect(at(open, 21, 24)).toBe(2);                               // through the gap
    const jumper = flowField(createSiege({ layout: ring, seed: 1 }), 0, true);
    expect(at(jumper, 21, 24)).toBe(2);
  });

  it('steps toward the target, the same way every time', () => {
    const s = createSiege({ layout: [cannon(20, 20)], seed: 1 });
    const f = flowField(s, 0, false);
    expect(nextStep(s, f, 30.5, 21.5)).toEqual({ x: 29, y: 21 });
    expect(nextStep(s, f, 21.5, 21.5)).toBeNull();                     // already there
    expect(nextStep(s, f, 30.5, 30.5)).toEqual({ x: 29, y: 29 });
  });

  it('never cuts a corner past a wall: the step it takes is one the field allows', () => {
    const s = createSiege({ layout: [cannon(20, 20), wall(24, 23), wall(23, 24)], seed: 1 });
    const step = nextStep(s, flowField(s, 0, false), 24.5, 24.5)!;
    expect(step).not.toEqual({ x: 23, y: 23 });
    const over = createSiege({ layout: [cannon(20, 20), wall(24, 23), wall(23, 24)], seed: 1 });
    expect(nextStep(over, flowField(over, 0, true), 24.5, 24.5, true)).toEqual({ x: 23, y: 23 });
  });

  it('after a fall, rebuilds at most two stale fields a tick and keeps using the old ones meanwhile', () => {
    const layout = [cannon(4, 4, 'a'), cannon(12, 4, 'b'), cannon(20, 4, 'c'), cannon(28, 4, 'd')];
    const s = createSiege({ layout, seed: 1 });
    const before = [0, 1, 2, 3].map((i) => flowField(s, i, false));
    invalidateFields(s);
    beginTick(s);
    const after = [0, 1, 2, 3].map((i) => flowField(s, i, false));
    expect(after.map((f, i) => f !== before[i])).toEqual([true, true, false, false]);
    beginTick(s);
    expect([2, 3].map((i) => flowField(s, i, false) !== before[i])).toEqual([true, true]);
  });

  it('is cached until a wall or building falls', () => {
    const layout = [cannon(20, 20), wall(21, 23)];
    const s = createSiege({ layout, seed: 1 });
    const f1 = flowField(s, 0, false);
    expect(flowField(s, 0, false)).toBe(f1);
    s.walls[23 * N + 21] = 0;
    invalidateFields(s);
    beginTick(s);
    const f2 = flowField(s, 0, false);
    expect(f2).not.toBe(f1);
    expect(at(f2, 21, 23)).toBe(1);
  });
});

/**
 * Owner 2026-12-16 (ships piling and turning back and forth by a breach): at a corner the straight line to a far point
 * comes and goes with each small step, so a ship aiming anew each tick turned between two points. It keeps the point it
 * aimed at while it still sees it, has not reached it, and that point lies the same way as the fresh one.
 */
describe('siege2d aimAlong: a ship keeps its aim at a corner', () => {
  // A wall along y = 26 with a breach at x = 19; the ship is south of it, beside the breach.
  const barred = (tx: number, ty: number): boolean => ty === 26 && tx !== 19;
  const path = (at: { x: number; y: number }): { x: number; y: number } | null => (at.y > 20 ? { x: 19, y: at.y - 1 } : null);
  /** What is left of the way from a tile: to the breach's column, then north to y = 20 (south to y = 32 for `south`). */
  const north = (tx: number, ty: number): number => ty - 20 + Math.abs(tx - 19);
  const lane = { x: -0.1, y: 0.19 };

  it('keeps a point it still sees, has not reached, and that lies the way the fresh aim does', () => {
    // By the corner the breach is seen only by a hair: a fresh aim takes the tile before it, a kept one stays.
    const kept = { x: 19.4, y: 26.69 };
    const fresh = aimAlong(20.18, 27.14, { x: 19, y: 27 }, lane, path, barred, north);
    expect(fresh).toEqual({ x: 19.4, y: 27.69 });
    expect(aimAlong(20.18, 27.14, { x: 19, y: 27 }, lane, path, barred, north, undefined, kept)).toEqual(kept);
  });

  it('keeps a far point past a corner its middle line grazes, while its path first turns aside there', () => {
    // North of the wall, pushed a hair into the tile beside the breach: its path goes aside to the breach, then south.
    const south = (at: { x: number; y: number }): { x: number; y: number } | null => (at.y < 32 ? { x: 19, y: at.y + 1 } : null);
    const toSouth = (tx: number, ty: number): number => 32 - ty + Math.abs(tx - 19);
    const kept = { x: 19.6, y: 31.35 };
    expect(aimAlong(20.03, 25.75, { x: 19, y: 25 }, lane, south, barred, toSouth)).not.toEqual(kept);
    expect(aimAlong(20.03, 25.75, { x: 19, y: 25 }, lane, south, barred, toSouth, undefined, kept)).toEqual(kept);
  });

  it('keeps a point in a breach its path turns back from beyond, round the wall\'s far side (owner 2026-12-16: a Sniper there turned to and fro)', () => {
    // A wall west (x = 15, from y = 15 south) and one north (y = 15, from x = 17 east), the breach between at (16, 15):
    // the way goes north through the breach, west past the first wall's end, and back south down its far side.
    const barredU = (tx: number, ty: number): boolean => (tx === 15 && ty >= 15) || (ty === 15 && tx >= 17);
    const uTurn = (at: { x: number; y: number }): { x: number; y: number } | null => {
      if (at.x >= 17 && at.y === 16) return { x: 16, y: 16 };
      if (at.x === 16 && at.y >= 15) return { x: 16, y: at.y - 1 };
      if (at.y === 14 && at.x > 14) return { x: at.x - 1, y: 14 };
      return at.x === 14 && at.y < 20 ? { x: 14, y: at.y + 1 } : null;
    };
    const toGoU = (tx: number, ty: number): number => (tx <= 14 ? 20 - ty + 14 - tx : ty <= 14 ? 6 + tx - 14 + 14 - ty : 8 + ty - 14 + tx - 16);
    const laneU = { x: 0.3, y: 0.28 };
    // Pushed a hair east, into the tile whose first step is back west: the breach is seen only by a hair, and the far
    // end of its path lies behind it.
    const kept = { x: 16 + 0.5 + laneU.x, y: 15 + 0.5 + laneU.y };
    expect(aimAlong(17.01, 16.73, { x: 16, y: 16 }, laneU, uTurn, barredU, toGoU)).toEqual({ x: 16 + 0.5 + laneU.x, y: 16 + 0.5 + laneU.y });
    expect(aimAlong(17.01, 16.73, { x: 16, y: 16 }, laneU, uTurn, barredU, toGoU, undefined, kept)).toEqual(kept);
  });

  it('drops a point behind it, one out of sight, and one it has reached', () => {
    const fresh = aimAlong(19.5, 25.2, { x: 19, y: 24 }, lane, path, barred, north);
    expect(aimAlong(19.5, 25.2, { x: 19, y: 24 }, lane, path, barred, north, undefined, { x: 19.4, y: 26.69 })).toEqual(fresh);
    expect(aimAlong(20.6, 27.1, { x: 19, y: 27 }, lane, path, barred, north, undefined, { x: 22.5, y: 25.5 }))
      .toEqual(aimAlong(20.6, 27.1, { x: 19, y: 27 }, lane, path, barred, north));
    expect(aimAlong(19.45, 26.75, { x: 19, y: 26 }, lane, path, barred, north, undefined, { x: 19.4, y: 26.69 }))
      .toEqual(aimAlong(19.45, 26.75, { x: 19, y: 26 }, lane, path, barred, north));
  });
});
