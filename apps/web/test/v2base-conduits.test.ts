// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { SceneItem } from '../src/v2base/baseView.js';
import { conduitWays, conduitsOf, type Run } from '../src/v2base/conduits.js';

/**
 * THE DECK'S POWER LINES (owner 2026-12-25: the base screen redone, alive): every machine at work feeds the Command
 * Center along a line let into the floor. A line says one thing, that its machine is working, so it follows that alone.
 */
const item = (id: string, type: string, wx: number, wz: number, more: Partial<SceneItem> = {}): SceneItem => ({
  id, kind: 'BUILDING', type, node: type, level: 1, x: 0, y: 0, w: 3, h: 3, span: 3, wx, wz, yaw: 0, ...more,
});
const core = item('cc', 'COMMAND_CENTER', 0, 0, { w: 4, h: 4, span: 4 });
const on = (...ids: string[]) => new Map(ids.map((id) => [id, { mode: 'on' as const }]));
const lineOf = (items: SceneItem[], id: string) => conduitsOf(items, on(id), conduitWays(items))[0]!;
/** The line's every tile-long step. */
const steps = (runs: readonly Run[]) => runs.flatMap(({ points: [[ax, az], [bx, bz]], raised }) => {
  const n = Math.abs(bx - ax) + Math.abs(bz - az), ux = (bx - ax) / n, uz = (bz - az) / n;
  return Array.from({ length: n }, (_, k) => ({ x: ax + ux * (k + 0.5), z: az + uz * (k + 0.5), raised }));
});
const inside = (i: SceneItem, x: number, z: number) => Math.abs(x - i.wx) < i.w / 2 && Math.abs(z - i.wz) < i.h / 2;
const lengthOf = (runs: readonly Run[]) => steps(runs).length;

describe('the deck\'s power lines', () => {
  it('runs straight over the open floor from the machine\'s side to the middle of the Command Center\'s', () => {
    expect(lineOf([core, item('a', 'ALLOY_MINE', 0.5, 10.5)], 'a').runs).toEqual([{ from: 0, points: [[0, 9], [0, 2]], raised: false }]);
  });

  it('turns as seldom as it can: off to the side it has one corner', () => {
    const { runs } = lineOf([core, item('a', 'ALLOY_MINE', 12.5, 9.5)], 'a');
    expect(runs.filter((r) => !r.raised)).toHaveLength(2);
    expect(runs.at(-1)!.points[1]).toSatisfy(([x, z]: readonly number[]) => Math.abs(x!) + Math.abs(z!) === 2);
  });

  /** Owner 2026-12-25: a base built wall to wall showed no charge, its lines lay under the buildings. */
  it('goes between the buildings, never through one, and is lifted to the plates\' tops where it passes them', () => {
    const between = item('g', 'LASER_TURRET', 0.5, 5.5), items = [core, item('a', 'ALLOY_MINE', 0.5, 10.5), between];
    const { runs } = lineOf(items, 'a');
    for (const s of steps(runs)) for (const i of items) expect(inside(i, s.x, s.z)).toBe(false);
    // One tile longer than the shortest way, for one corner less.
    expect(lengthOf(runs)).toBe(9);
    expect(steps(runs).filter((s) => s.z > 4 && s.z < 7).map((s) => s.raised)).toEqual([true, true, true]);
    expect(steps(runs).find((s) => s.z > 7 && s.z < 9)!.raised).toBe(false);
    // Each piece knows how far along the line it begins: the charge crosses from one to the next.
    let along = 0;
    for (const r of runs) { expect(r.from).toBe(along); along += lengthOf([r]); }
  });

  it('a full block of buildings still lets every machine through, and one against the Command Center has a line long enough to see', () => {
    const block: SceneItem[] = [core];
    for (let i = -3; i <= 2; i++) for (let j = -3; j <= 2; j++) {
      const x = i * 3 + 1.5 + (i >= 0 ? 2 : -2), z = j * 3 + 1.5 + (j >= 0 ? 2 : -2);
      block.push(item(`${String(i)}:${String(j)}`, 'ALLOY_MINE', x, z));
    }
    block.push(item('near', 'ALLOY_MINE', -0.5, 3.5));
    const ways = conduitWays(block);
    for (const b of block.slice(1)) {
      const runs = ways.get(b.id)!;
      expect(lengthOf(runs)).toBeGreaterThanOrEqual(3);
      for (const s of steps(runs)) for (const i of block) expect(inside(i, s.x, s.z)).toBe(false);
    }
  });

  it('a stopped machine\'s line is there but dead; what neither works nor stops has none', () => {
    const items = [core, item('a', 'ALLOY_MINE', 4.5, 9.5), item('g', 'LASER_TURRET', 8.5, 8.5), item('s', 'ALLOY_STORAGE', -8.5, 8.5)];
    const lines = conduitsOf(items, new Map([['a', { mode: 'off' as const }], ['s', { mode: 'still' as const }]]), conduitWays(items));
    expect(lines.map((l) => [l.id, l.works])).toEqual([['a', false]]);
  });

  it('draws none with nothing to feed: no Command Center, a fallen machine, nothing known of the work', () => {
    const mine = item('a', 'ALLOY_MINE', 4.5, 9.5);
    const lines = (items: SceneItem[], live: Parameters<typeof conduitsOf>[1]) => conduitsOf(items, live, conduitWays(items));
    expect(lines([mine], on('a'))).toEqual([]);
    expect(lines([core, { ...mine, ruin: true }], on('a'))).toEqual([]);
    expect(lines([{ ...core, ruin: true }, mine], on('a'))).toEqual([]);
    expect(lines([core, mine], undefined)).toEqual([]);
    // The Command Center does not feed itself.
    expect(lines([core], on('cc'))).toEqual([]);
  });
});
