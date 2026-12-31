import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BarSheet, MOST_BARS, type BarItem } from '../src/v2base/battleBars.js';

/**
 * Owner 2026-12-31 ("performansı öldürmek istemiyorum"): the health bars were 152 of a crowded battle's 354 draws, two
 * or three sprites a ship. They are one draw now, and look as they did.
 */
const RED = new THREE.Color('#ad3434');
const bar = (over: Partial<BarItem> = {}): BarItem => ({ x: 4, y: 2, z: -3, width: 1.5, health: 0.5, ghost: 0.5, color: RED, ...over });
const read = (sheet: BarSheet, name: string, i: number): number[] => {
  const a = sheet.mesh.geometry.getAttribute(name);
  return Array.from({ length: a.itemSize }, (_, k) => a.array[i * a.itemSize + k]!);
};
const parts = (sheet: BarSheet): number => sheet.mesh.geometry.instanceCount;

describe('the battle\'s health bars, one draw', () => {
  it('draws a back and a fill a bar, both from the same left end, the fill as long as the health left', () => {
    const sheet = new BarSheet();
    sheet.draw([bar({ health: 0.25, ghost: 0.25 })]);
    expect(parts(sheet)).toBe(2);
    expect(sheet.mesh.visible).toBe(true);
    for (const i of [0, 1]) expect(read(sheet, 'aAt', i)).toEqual([4, 2, -3]);
    const [backFrom, backLong, backHigh] = read(sheet, 'aSize', 0), [fillFrom, fillLong, fillHigh] = read(sheet, 'aSize', 1);
    expect(backFrom).toBeCloseTo(-0.75, 6);
    expect(fillFrom).toBeCloseTo(-0.75, 6);
    expect(backLong).toBeCloseTo(1.5, 6);
    expect(fillLong).toBeCloseTo(1.5 * 0.25, 6);
    expect(fillHigh!).toBeLessThan(backHigh!);
  });

  it('shows what the last hits took, white, only while it is longer than the bar', () => {
    const sheet = new BarSheet();
    sheet.draw([bar({ health: 0.5, ghost: 0.8 })]);
    expect(parts(sheet)).toBe(3);
    expect(read(sheet, 'aSize', 1)[1]).toBeCloseTo(1.5 * 0.8, 6);
    expect(read(sheet, 'aColor', 1).slice(0, 3).every((c) => c > 0.85)).toBe(true);
    sheet.draw([bar({ health: 0.5, ghost: 0.5 })]);
    expect(parts(sheet)).toBe(2);
  });

  it('every back lies under every white piece, and those under every fill, however the ships overlap', () => {
    const sheet = new BarSheet();
    sheet.draw([bar({ x: 1, health: 0.4, ghost: 0.9 }), bar({ x: 2, health: 0.3 , ghost: 0.7 })]);
    const xs = Array.from({ length: parts(sheet) }, (_, i) => read(sheet, 'aAt', i)[0]);
    expect(xs).toEqual([1, 2, 1, 2, 1, 2]);
    expect([0, 1].map((i) => read(sheet, 'aSize', i)[1])).toEqual([1.5, 1.5]);
    expect(read(sheet, 'aSize', 4)[1]).toBeCloseTo(0.6, 6);
  });

  it('nothing hurt, nothing drawn; an empty bar keeps its back', () => {
    const sheet = new BarSheet();
    sheet.draw([]);
    expect(parts(sheet)).toBe(0);
    expect(sheet.mesh.visible).toBe(false);
    sheet.draw([bar({ health: 0, ghost: 0 })]);
    expect(parts(sheet)).toBe(2);
    expect(read(sheet, 'aSize', 1)[1]).toBeLessThan(0.01);
  });

  it('more bars than it has room for are left out, never written past its end', () => {
    const sheet = new BarSheet();
    expect(() => { sheet.draw(Array.from({ length: MOST_BARS + 40 }, () => bar({ ghost: 0.9 }))); }).not.toThrow();
    expect(parts(sheet)).toBe(MOST_BARS * 3);
  });
});
