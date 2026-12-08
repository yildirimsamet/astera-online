import { describe, expect, it } from 'vitest';
import { GRID } from '@astera/rules/base2d';
import { LAND_PX } from '../src/v2base/spriteArt.generated.js';
import { BASE_SIDES, MEYDAN, fieldToWorld } from '@astera/rules/siege2d';
import { tacticalPose, type Pose } from '../src/v2base/cameraView.js';
import { FIELD_REACH, groundZones, ROCK_KINDS, TERRAIN_HALF, borderRocks, edgeLamps, isRockKind, mineralsAt, rimFade, rockQuads, rockTint, spriteOf, viewClamp, viewHalf, zoomRange, glide, tagScale } from '../src/v2base/terrain.js';

/**
 * v2 STEP 5.4 (notebook 10.8; owner 2026-12-02 "uzay boşluğunda duruyor gibi olmamalı… alanın
 * kendisi kaymamalı"). The base stands on a planet's ground that runs past the screen in every
 * direction: the camera can roam over the base, but what it shows never leaves the land (CoC),
 * and the land round the field is closed with moon rocks, craters and mountains (owner: no plants),
 * painted pictures in one draw call, never over the field.
 */
const FIELD = GRID.size / 2;
/** The same for a camera turned to `pose`: every corner of what it sees lies on the land. */
function seenOnLand(x: number, z: number, half: { across: number; deep: number }, pose: Pose): boolean {
  const across = { x: Math.cos(pose.yaw), z: -Math.sin(pose.yaw) }, down = { x: Math.sin(pose.yaw), z: Math.cos(pose.yaw) };
  for (const sa of [-1, 1]) for (const sd of [-1, 1]) {
    const wx = x + sa * half.across * across.x + sd * half.deep * down.x, wz = z + sa * half.across * across.z + sd * half.deep * down.z;
    if (Math.abs(wx) > TERRAIN_HALF + 1e-6 || Math.abs(wz) > TERRAIN_HALF + 1e-6) return false;
  }
  return true;
}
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
  it('zooms out to a base still worth looking at, never to a speck or past the land (owner 2026-12-03: "fazla zoom-out olmasın")', () => {
    for (const [w, h] of [[350, 740], [390, 844], [412, 915], [1440, 900], [768, 1024]] as const) {
      const zoom = zoomRange(w, h);
      const name = `${String(w)}×${String(h)}`;
      const wide = viewHalf(w, h, zoom.min);
      // A 3-tile building is never under 34 px wide on screen.
      expect(zoom.min * 3 * Math.SQRT2, `${name} building at its smallest`).toBeGreaterThanOrEqual(34);
      expect(viewOnLand(0, 0, wide), `${name} at its widest`).toBe(true);
      expect(zoom.start).toBeGreaterThan(zoom.min);
      expect(zoom.max).toBeGreaterThan(zoom.start);
    }
    // A desk sees the whole field at once.
    expect(viewHalf(1440, 900, zoomRange(1440, 900).min).deep).toBeGreaterThanOrEqual(FIELD * Math.SQRT2 * 0.98);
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

  it('is rock and crystal only: no plant, no tree', () => {
    expect(Object.keys(ROCK_KINDS).sort()).toEqual(['BOULDER', 'CLUSTER', 'CRATER', 'CRYSTAL', 'MOUNTAIN', 'SPIRE']);
    expect(new Set(rocks.map((r) => r.kind)).size).toBe(6);
  });

  it('crystals are rare, and keep their own light whatever ground they stand on (owner 2026-12-03: a sci-fi planet)', () => {
    const crystals = rocks.filter((r) => r.kind === 'CRYSTAL');
    expect(crystals.length).toBeGreaterThan(5);
    expect(crystals.length).toBeLessThan(rocks.length * 0.12);
    for (const r of crystals) expect(rockTint(r)).toEqual([1, 1, 1]);
  });

  it('every picture is inside the painted atlas', () => {
    const [w, h] = LAND_PX;
    for (const kind of Object.keys(ROCK_KINDS).filter(isRockKind)) for (let art = 0; art < ROCK_KINDS[kind].art.length; art++) {
      const [x, y, pw, ph] = spriteOf({ kind, art });
      expect(x >= 0 && y >= 0 && x + pw <= w && y + ph <= h, `${kind} ${String(art)}`).toBe(true);
    }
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

describe('v2 land: more than one grey (owner 2026-12-03)', () => {
  it('the field is plain dust; outside it iron, basalt and ice each cover a fair share and the rest stays dust', () => {
    for (const [x, z] of [[0, 0], [15, -15], [-18, 18]] as const) expect(mineralsAt(x, z)).toEqual({ iron: 0, basalt: 0, ice: 0 });
    const share = { iron: 0, basalt: 0, ice: 0, dust: 0 };
    let n = 0;
    for (let x = -60; x <= 60; x += 2) for (let z = -60; z <= 60; z += 2) {
      if (Math.max(Math.abs(x), Math.abs(z)) < 28) continue;
      const m = mineralsAt(x, z);
      n++;
      if (m.iron > 0.5) share.iron++;
      else if (m.basalt > 0.5) share.basalt++;
      else if (m.ice > 0.5) share.ice++;
      else share.dust++;
    }
    for (const k of ['iron', 'basalt', 'ice'] as const) expect(share[k] / n, k).toBeGreaterThan(0.07);
    expect(share.dust / n).toBeGreaterThan(0.2);
  });

  it('a rock wears the colour of the ground it stands on', () => {
    const rocks = borderRocks(7);
    const tints = rocks.filter((r) => r.kind !== 'CRYSTAL').map((r) => rockTint(r));
    for (const t of tints) for (const c of t) { expect(c).toBeGreaterThan(0.2); expect(c).toBeLessThanOrEqual(1.1); }
    const red = tints.filter((t) => t[0] > t[2] * 1.15).length;
    const blue = tints.filter((t) => t[2] > t[0] * 1.08).length;
    expect(red).toBeGreaterThan(rocks.length * 0.06);
    expect(blue).toBeGreaterThan(rocks.length * 0.06);
    expect(rockQuads(rocks).color.length).toBe(rocks.length * 12);
  });
});

describe('v2 marks scale with the camera (owner 2026-12-03)', () => {
  it('as painted at the opening zoom, smaller far out and a little larger close, never unreadable', () => {
    expect(tagScale(14, 14)).toBe(1);
    expect(tagScale(9, 14)).toBeLessThan(1);
    expect(tagScale(2, 14)).toBe(0.72);
    expect(tagScale(30, 14)).toBeGreaterThan(1);
    expect(tagScale(99, 14)).toBe(1.15);
  });

  it('the camera glides to what it is sent to and stops there', () => {
    let at = { x: -8, z: 6 };
    for (let i = 0; i < 90; i++) at = glide(at, { x: 3, z: 2 }, 1 / 60) ?? at;
    expect(Math.hypot(at.x - 3, at.z - 2)).toBeLessThan(0.05);
    expect(glide({ x: 3, z: 2 }, { x: 3, z: 2 }, 1 / 60)).toBeNull();
  });
});

describe('v2 field floor: it melts into the dust at a square rim', () => {
  // The field is square: its floor stays whole out to its corners, then fades over a band past them.
  const fade = (u: number, v: number) => rimFade(u, v, 0.88, 1);
  it('is whole inside and gone past the outer edge', () => {
    expect(fade(0, 0)).toBe(1);
    expect(fade(0.7, 0.7)).toBe(1);
    expect(fade(1, 0)).toBe(0);
    expect(fade(0, -1.2)).toBe(0);
  });
  it('fades steadily across the band', () => {
    const along = [0.88, 0.91, 0.94, 0.97, 1].map((u) => fade(u, 0));
    for (let i = 1; i < along.length; i++) expect(along[i]!).toBeLessThan(along[i - 1]!);
  });
  it('keeps a square field’s corner whole where a round fade would have eaten it', () => {
    const corner = 0.66;
    expect(fade(corner, corner)).toBe(1);
    expect(Math.hypot(corner, corner)).toBeGreaterThan(0.88);
  });
});

describe('v2 edge lamps (owner 2026-12-03: small neons, a sci-fi planet)', () => {
  it('stand on the outline of the land that can be built on, evenly, on every side', () => {
    const lamps = edgeLamps();
    const lo = GRID.buildMin - FIELD;
    const hi = GRID.buildMax + 1 - FIELD;
    for (const l of lamps) expect(l.along === 'x' ? [lo, hi] : [lo, hi], `${String(l.x)},${String(l.z)}`).toContain(l.along === 'x' ? l.z : l.x);
    const side = (pick: (l: { x: number; z: number; along: 'x' | 'z' }) => boolean) => lamps.filter(pick).length;
    const counts = [side((l) => l.along === 'x' && l.z === lo), side((l) => l.along === 'x' && l.z === hi), side((l) => l.along === 'z' && l.x === lo), side((l) => l.along === 'z' && l.x === hi)];
    expect(new Set(counts).size).toBe(1);
    expect(counts[0]).toBeGreaterThan(6);
    expect(lamps.length).toBeLessThan(80);
  });
});

/** The four battlefields round the base (meydan plan 2026-12-06): open ground, and the camera can go there in a battle. */
describe('v2 base terrain: the battlefields', () => {
  it('no rock stands on any of the four fields', () => {
    for (const seed of [7, 8, 9]) {
      for (const r of borderRocks(seed)) {
        for (const side of BASE_SIDES) {
          const a = fieldToWorld(side, 0, 0), b = fieldToWorld(side, MEYDAN.width, MEYDAN.depth);
          const [x0, x1] = [Math.min(a.x, b.x) - FIELD, Math.max(a.x, b.x) - FIELD];
          const [z0, z1] = [Math.min(a.y, b.y) - FIELD, Math.max(a.y, b.y) - FIELD];
          const inside = r.x + r.width / 2 > x0 && r.x - r.width / 2 < x1 && r.z + r.width / 2 > z0 && r.z - r.width / 2 < z1;
          expect(inside, `${side} seed ${String(seed)} rock at ${r.x.toFixed(1)},${r.z.toFixed(1)}`).toBe(false);
        }
      }
    }
  });
  it('in the tactical camera (savaş kalbi §10.3 A) the view stays on the land, still reaches every field, and pulls back to the whole field width', () => {
    for (const side of BASE_SIDES) {
      const pose = tacticalPose(side);
      const zoom = zoomRange(350, 740, FIELD_REACH, pose);
      for (const z of [zoom.min, zoom.start, zoom.max]) {
        const half = viewHalf(350, 740, z, pose);
        for (const [x, y] of [[0, 0], [500, 0], [0, -500], [-300, 300], [140, 140]] as const) {
          const at = viewClamp(x, y, half, FIELD_REACH, pose);
          expect(seenOnLand(at.x, at.z, half, pose), `${side} zoom ${z.toFixed(1)} drag ${String(x)},${String(y)}`).toBe(true);
        }
      }
      const mid = fieldToWorld(side, MEYDAN.width / 2, MEYDAN.depth / 2);
      const half = viewHalf(350, 740, zoom.start, pose);
      const at = viewClamp(mid.x - FIELD, mid.y - FIELD, half, FIELD_REACH, pose);
      expect(Math.hypot(at.x - (mid.x - FIELD), at.z - (mid.y - FIELD)), side).toBeLessThan(1e-6);
      expect(viewHalf(350, 740, zoom.min, pose).across * 2, side).toBeGreaterThanOrEqual(MEYDAN.width);
    }
    // Looking further down, the screen's height covers less ground into it.
    expect(viewHalf(350, 740, 10, tacticalPose('S')).deep).toBeLessThan(viewHalf(350, 740, 10).deep);
  });
  it('in a battle the view reaches the middle of every field', () => {
    const half = viewHalf(350, 740, zoomRange(350, 740).start);
    for (const side of BASE_SIDES) {
      const mid = fieldToWorld(side, MEYDAN.width / 2, MEYDAN.depth / 2);
      const at = viewClamp(mid.x - FIELD, mid.y - FIELD, half, FIELD_REACH);
      expect(Math.hypot(at.x - (mid.x - FIELD), at.z - (mid.y - FIELD)), side).toBeLessThan(1e-6);
    }
  });
});

/** Savaş kalbi §12 Z2: the ground is three real materials laid by zone, so it reads from any camera angle. */
describe('v2 ground zones', () => {
  it('the built ground is the buildable square, the lamps on its outline', () => {
    const { base } = groundZones();
    const lamps = edgeLamps();
    expect(Math.min(...lamps.map((l) => l.z))).toBe(base.z0);
    expect(Math.max(...lamps.map((l) => l.x))).toBe(base.x1);
    expect(base.x1 - base.x0).toBe(GRID.buildMax + 1 - GRID.buildMin);
  });

  it('each side\'s landing deck covers its battlefield exactly, plates on whole tiles, clear of the base', () => {
    const { base, fields } = groundZones();
    expect(fields).toHaveLength(4);
    for (const [i, side] of BASE_SIDES.entries()) {
      const f = fields[i]!;
      const a = fieldToWorld(side, 0, 0), b = fieldToWorld(side, MEYDAN.width, MEYDAN.depth);
      expect(f).toEqual({ x0: Math.min(a.x, b.x) - FIELD, x1: Math.max(a.x, b.x) - FIELD, z0: Math.min(a.y, b.y) - FIELD, z1: Math.max(a.y, b.y) - FIELD });
      for (const v of [f.x0, f.x1, f.z0, f.z1]) expect(Number.isInteger(v)).toBe(true);
      const apart = f.x0 >= base.x1 || f.x1 <= base.x0 || f.z0 >= base.z1 || f.z1 <= base.z0;
      expect(apart, side).toBe(true);
    }
  });
});
