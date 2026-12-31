import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cornerPaint, type Picture } from '../src/v2base/cornerPaint.js';

/**
 * Owner 2026-12-31 ("karttaki gibi"): a hull's picture is hundreds of small pieces packed side by side, so read from as far
 * as a battle stands, every plate mixed with its black neighbours and the fleet turned grey. Each corner of the hull
 * carries the plain paint of the plates round it instead.
 */
/** A picture of `size` pixels a side, coloured by its place (0–1, from the top left). */
const picture = (size: number, at: (u: number, v: number) => readonly [number, number, number]): Picture => {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.set([...at((x + 0.5) / size, (y + 0.5) / size), 255], (y * size + x) * 4);
  return { data, width: size, height: size };
};
/** One plate a unit across whose picture is the square from (u, v), `span` wide. */
const plate = (u: number, v: number, span: number): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([u, v, u + span, v, u + span, v + span, u, v + span]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
const corners = (paint: Uint8Array): number[][] => Array.from({ length: paint.length / 4 }, (_, i) => [...paint.subarray(i * 4, i * 4 + 4)]);
const AS_LAID = new THREE.Matrix3();
const WHITE = [230, 230, 230] as const, BLACK = [10, 10, 10] as const, TEAL = [20, 120, 130] as const;

describe('the plain paint at a hull\'s corners', () => {
  it('a white plate crossed by black panel lines is white, not grey', () => {
    const lined = picture(128, (u, v) => ((u * 10) % 1 < 0.14 || (v * 10) % 1 < 0.14 ? BLACK : WHITE));
    for (const [r, g, b] of corners(cornerPaint(plate(0, 0, 1), lined, null, AS_LAID))) for (const c of [r, g, b]) expect(c).toBeGreaterThan(215);
  });

  it('takes nothing from the piece packed beside it', () => {
    const halves = picture(128, (u) => (u < 0.5 ? TEAL : BLACK));
    for (const [r, g, b] of corners(cornerPaint(plate(0.05, 0.05, 0.44), halves, null, AS_LAID))) {
      expect(Math.abs(r! - TEAL[0])).toBeLessThan(4);
      expect(Math.abs(g! - TEAL[1])).toBeLessThan(4);
      expect(Math.abs(b! - TEAL[2])).toBeLessThan(4);
    }
  });

  it('a dark part stays dark', () => {
    for (const [r] of corners(cornerPaint(plate(0, 0, 1), picture(64, () => BLACK), null, AS_LAID))) expect(r).toBeLessThan(14);
  });

  it('carries how deep in the hull\'s own shade the corner sits; full light where the model does not say', () => {
    const shade = picture(64, () => [90, 0, 0]);
    expect(corners(cornerPaint(plate(0, 0, 1), picture(64, () => WHITE), shade, AS_LAID)).map((c) => c[3])).toEqual([90, 90, 90, 90]);
    expect(corners(cornerPaint(plate(0, 0, 1), picture(64, () => WHITE), null, AS_LAID)).map((c) => c[3])).toEqual([255, 255, 255, 255]);
  });

  it('reads the picture where the model lays it (packed corners are laid by a matrix)', () => {
    const halves = picture(128, (u) => (u < 0.5 ? TEAL : WHITE));
    const right = new THREE.Matrix3().set(0.4, 0, 0.55, 0, 0.4, 0.1, 0, 0, 1);
    for (const [r] of corners(cornerPaint(plate(0, 0, 1), halves, null, right))) expect(r).toBeGreaterThan(220);
  });

  it('a hull without an index is read too', () => {
    expect(corners(cornerPaint(plate(0, 0, 1).toNonIndexed(), picture(32, () => TEAL), null, AS_LAID))).toHaveLength(6);
  });
});
