// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { SceneItem } from '../src/v2base/baseView.js';
import { conduitsOf } from '../src/v2base/conduits.js';

/**
 * THE DECK'S POWER LINES (owner 2026-12-25: the base screen redone, alive): every machine at work feeds the Command
 * Center along a line let into the floor. A line says one thing, that its machine is working, so it follows that alone.
 */
const item = (id: string, type: string, wx: number, wz: number, more: Partial<SceneItem> = {}): SceneItem => ({
  id, kind: 'BUILDING', type, node: type, level: 1, x: 0, y: 0, w: 3, h: 3, span: 3, wx, wz, yaw: 0, ...more,
});
const core = item('cc', 'COMMAND_CENTER', 1, -1);
const on = (...ids: string[]) => new Map(ids.map((id) => [id, { mode: 'on' as const }]));

describe('the deck\'s power lines', () => {
  it('runs from a working machine square across to the Command Center\'s axis, then along it to the middle', () => {
    const [line] = conduitsOf([core, item('a', 'ALLOY_MINE', 4, 9)], on('a'));
    // It is further off in z, so it crosses over in x first: the shorter leg is the side road, the longer the trunk.
    expect(line).toMatchObject({ id: 'a', works: true, points: [[4, 9], [1, 9], [1, -1]] });
    expect(line!.length).toBe(13);
    const [other] = conduitsOf([core, item('b', 'ALLOY_MINE', -12, 2)], on('b'));
    expect(other!.points).toEqual([[-12, 2], [-12, -1], [1, -1]]);
  });

  it('a machine right on the axis has one straight line, never a leg of no length', () => {
    const [line] = conduitsOf([core, item('a', 'ALLOY_MINE', 1, 9)], on('a'));
    expect(line!.points).toEqual([[1, 9], [1, -1]]);
  });

  it('a stopped machine\'s line is there but dead; what neither works nor stops has none', () => {
    const items = [core, item('a', 'ALLOY_MINE', 4, 9), item('g', 'LASER_TURRET', 8, 8), item('s', 'ALLOY_STORAGE', -8, 8)];
    const lines = conduitsOf(items, new Map([['a', { mode: 'off' as const }], ['s', { mode: 'still' as const }]]));
    expect(lines.map((l) => [l.id, l.works])).toEqual([['a', false]]);
  });

  it('draws none with nothing to feed: no Command Center, a fallen machine, nothing known of the work', () => {
    const mine = item('a', 'ALLOY_MINE', 4, 9);
    expect(conduitsOf([mine], on('a'))).toEqual([]);
    expect(conduitsOf([core, { ...mine, ruin: true }], on('a'))).toEqual([]);
    expect(conduitsOf([{ ...core, ruin: true }, mine], on('a'))).toEqual([]);
    expect(conduitsOf([core, mine], undefined)).toEqual([]);
    // The Command Center does not feed itself.
    expect(conduitsOf([core], on('cc'))).toEqual([]);
  });
});
