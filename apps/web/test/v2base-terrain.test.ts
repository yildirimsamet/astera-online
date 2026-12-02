import { describe, expect, it } from 'vitest';
import { GRID } from '@astera/rules/base2d';
import { ROCK_KINDS, TERRAIN_HALF, borderRocks, rockQuads, spriteOf, viewClamp, viewHalf, zoomRange } from '../src/v2base/terrain.js';

/**
 * v2 STEP 5.4 (notebook 10.8; owner 2026-12-02 "uzay boşluğunda duruyor gibi olmamalı… alanın
 * kendisi kaymamalı"). The base stands on a planet's ground that runs past the screen in every
 * direction: the camera can roam over the base, but what it shows never leaves the land (CoC),
 * and the land round the field is closed with moon rocks, craters and mountains (owner: no plants),
 * painted pictures in one draw call, never over the field.
 */
const FIELD = GRID.size / 2;
/** Does the whole visible ground lie on the land? (u: across the screen, v: into it; the land is |x|,|z| ≤ TERRAIN_HALF.) */
function viewOnLand(x: number, z: number, half: { across: number; deep: number }): boolean {
  const u = (x - z) / Math.SQRT2;
  const v = (x + z) / Math.SQRT2;
  for (const su of [-1, 1]) for (const sv of [-1, 1]) {
    const cu = u + su * half.across, cv = v + sv * half.deep;
    const wx = (cu + cv) / Math.SQRT2, wz = (cv - cu) / Math.SQRT2;
    if (Math.abs(wx) > TERRAIN_HALF + 1e-6 || Math.abs(wz) > TERRAIN_HALF + 1e-6) return false;
  }
  return true;
}

describe('v2 base terrain: the camera stays over land', () => {
  it('zooms out far enough to see the whole field across a phone, never so far the land ends', () => {
    for (const [w, h] of [[350, 740], [390, 844], [1440, 900], [768, 1024]] as const) {
      const zoom = zoomRange(w, h);
      const wide = viewHalf(w, h, zoom.min);
      expect(wide.across, `${String(w)}×${String(h)} sees the field across`).toBeGreaterThanOrEqual(FIELD * Math.SQRT2 * 0.98);
      expect(viewOnLand(0, 0, wide), `${String(w)}×${String(h)} at its widest`).toBe(true);
      expect(zoom.start).toBeGreaterThan(zoom.min);
      expect(zoom.max).toBeGreaterThan(zoom.start);
    }
  });

  it('holds the view on the land wherever the finger drags it, at any zoom', () => {
    const [w, h] = [350, 740];
    const zoom = zoomRange(w, h);
    for (const z of [zoom.min, zoom.start, zoom.max]) {
      const half = viewHalf(w, h, z);
      const drags: [number, number][] = [[0, 0], [500, 0], [0, -500], [-300, 300], [40, 40], [-21, 21]];
      for (const [x, y] of drags) {
        const at = viewClamp(x, y, half);
        expect(viewOnLand(at.x, at.z, half), `zoom ${z.toFixed(1)} drag ${String(x)},${String(y)}`).toBe(true);
        expect(Math.abs(at.x) <= FIELD + 1e-6 && Math.abs(at.z) <= FIELD + 1e-6, 'the view centre stays over the base').toBe(true);
      }
    }
    expect(viewClamp(3, -4, viewHalf(w, h, zoom.start))).toEqual({ x: 3, z: -4 });
  });
});

describe('v2 base terrain: the land round the field', () => {
  const rocks = borderRocks(7);

  it('is moon rock only: no plant, no tree', () => {
    expect(Object.keys(ROCK_KINDS).sort()).toEqual(['BOULDER', 'CLUSTER', 'CRATER', 'MOUNTAIN', 'SPIRE']);
    expect(new Set(rocks.map((r) => r.kind)).size).toBe(5);
  });

  it('never draws over the field, even the tall ones in front of it, and stays on the land', () => {
    expect(rocks.length).toBeGreaterThan(150);
    for (const r of rocks) {
      const [, , w, h] = spriteOf(r);
      const tall = (r.width * h) / w;
      // On screen (tiles): u across, y up; the field is the diamond |u| + √3·|y| ≤ FIELD·√2.
      const u = (r.x - r.z) / Math.SQRT2;
      const y = -(r.x + r.z) / Math.SQRT2 / Math.sqrt(3);
      const nearU = Math.min(u + r.width / 2, Math.max(u - r.width / 2, 0));
      const nearY = Math.min(y + tall, Math.max(y, 0));
      expect(Math.abs(nearU) + Math.sqrt(3) * Math.abs(nearY), `${r.kind} at ${r.x.toFixed(1)},${r.z.toFixed(1)}`).toBeGreaterThanOrEqual(FIELD * Math.SQRT2 + 1);
      expect(Math.max(Math.abs(r.x), Math.abs(r.z)) + r.width / 2).toBeLessThanOrEqual(TERRAIN_HALF);
    }
  });

  it('grows the same from the same seed', () => {
    expect(borderRocks(7)).toEqual(rocks);
    expect(borderRocks(8)).not.toEqual(rocks);
  });

  it('is one sheet of pictures, two triangles each, the far ones painted first, inside its atlas', () => {
    const quads = rockQuads(rocks);
    expect(quads.position.length).toBe(rocks.length * 4 * 3);
    expect(quads.index.length).toBe(rocks.length * 6);
    for (const uv of quads.uv) { expect(uv).toBeGreaterThanOrEqual(0); expect(uv).toBeLessThanOrEqual(1); }
    let last = -Infinity;
    for (let i = 0; i < rocks.length; i++) {
      // The quad's foot: its first corner and its second, both on the ground.
      const at = (k: number) => [quads.position[i * 12 + k * 3]!, quads.position[i * 12 + k * 3 + 1]!, quads.position[i * 12 + k * 3 + 2]!] as const;
      const [ax, ay, az] = at(0);
      const [bx, by, bz] = at(1);
      expect(ay).toBeCloseTo(0.02, 5);
      expect(by).toBeCloseTo(0.02, 5);
      const v = (ax + az + bx + bz) / 2;
      expect(v).toBeGreaterThanOrEqual(last - 1e-3);
      last = v;
    }
  });
});
