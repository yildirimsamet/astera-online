import { describe, expect, it } from 'vitest';
import { GRID } from '@astera/rules/base2d';
import { TERRAIN_HALF, borderProps, viewClamp, viewHalf, zoomRange } from '../src/v2base/terrain.js';

/**
 * v2 STEP 5.4 (notebook 10.8; owner 2026-12-02 "uzay boşluğunda duruyor gibi olmamalı… alanın
 * kendisi kaymamalı"). The base stands on a planet's ground that runs past the screen in every
 * direction: the camera can roam over the base, but what it shows never leaves the land (CoC),
 * and the land round the field is closed with rocks, plants and cliffs, never on the field.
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
  const props = borderProps(7);

  it('puts nothing on the field or its one-tile margin, and everything on the land', () => {
    expect(props.length).toBeGreaterThan(200);
    for (const p of props) {
      expect(Math.max(Math.abs(p.x), Math.abs(p.z)) - p.radius, `${p.kind} at ${p.x.toFixed(1)},${p.z.toFixed(1)}`).toBeGreaterThanOrEqual(FIELD + 1);
      expect(Math.max(Math.abs(p.x), Math.abs(p.z)) + p.radius).toBeLessThanOrEqual(TERRAIN_HALF);
    }
  });

  it('is denser near the field than far out, and grows the same from the same seed', () => {
    const near = props.filter((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) < FIELD + 12).length;
    const nearArea = (2 * (FIELD + 12)) ** 2 - (2 * (FIELD + 1)) ** 2;
    const far = props.filter((p) => Math.max(Math.abs(p.x), Math.abs(p.z)) >= FIELD + 12).length;
    const farArea = (2 * TERRAIN_HALF) ** 2 - (2 * (FIELD + 12)) ** 2;
    expect(near / nearArea).toBeGreaterThan(far / farArea);
    expect(borderProps(7)).toEqual(props);
    expect(borderProps(8)).not.toEqual(props);
  });
});
