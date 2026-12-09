import { describe, expect, it } from 'vitest';
import { GRID } from '@astera/rules/base2d';
import { LAND_PX } from '../src/v2base/spriteArt.generated.js';
import { BASE_SIDES, MEYDAN, fieldToWorld } from '@astera/rules/siege2d';
import { ISO, MIN_PITCH, eyeOf, screenOf, tacticalPose, type View } from '../src/v2base/cameraView.js';
import { FIELD_REACH, groundZones, ROCK_KINDS, TERRAIN_HALF, borderRocks, edgeLamps, isRockKind, mineralsAt, rimFade, rockQuads, rockTint, spriteOf, viewClamp, zoomRange, glide, tagScale, GROUND_HALF, CAMERA_FAR, skyStars } from '../src/v2base/terrain.js';

/**
 * v2 STEP 5.4 (notebook 10.8; owner 2026-12-02 "uzay boşluğunda duruyor gibi olmamalı… alanın
 * kendisi kaymamalı"). The base stands on a planet's ground that runs past the screen in every
 * direction: the camera can roam over the base, but what it shows never leaves the land (CoC),
 * and the land round the field is closed with moon rocks, craters and mountains (owner: no plants),
 * painted pictures in one draw call, never over the field.
 */
const FIELD = GRID.size / 2;
const SIZE = (w: number, h: number) => ({ width: w, height: h });
/** Whether a ground point is on the screen of `view`. */
const onScreen = (view: View, w: number, h: number, x: number, z: number): boolean => {
  const p = screenOf(view, SIZE(w, h), { x, y: 0, z });
  return p.x >= -1e-6 && p.x <= w + 1e-6 && p.y >= -1e-6 && p.y <= h + 1e-6;
};

/** An airless moon's sky (owner 2026-09-24: space is black, depth, stars; never heavy): seen when the eye looks out low. */
describe('v2 base terrain: the stars over the horizon', () => {
  it('are few, each a direction above the horizon, some bright and most faint, the same every time', () => {
    const stars = skyStars();
    expect(stars.length).toBeGreaterThan(400);
    expect(stars.length).toBeLessThanOrEqual(1500);
    for (const s of stars) {
      expect(Math.hypot(s.x, s.y, s.z)).toBeCloseTo(1, 9);
      expect(s.y).toBeGreaterThan(0.01);
      expect(s.light).toBeGreaterThan(0);
      expect(s.light).toBeLessThanOrEqual(1);
    }
    expect(stars.filter((s) => s.light > 0.7).length).toBeLessThan(stars.length * 0.15);
    expect(skyStars()).toEqual(stars);
  });
});

/** Owner 2026-12-09: a true 3D camera over a planet's ground that runs on to the horizon. */
describe('v2 base terrain: the camera over the land', () => {
  it('zooms out to a base still worth looking at, never to a speck (owner 2026-12-03: "fazla zoom-out olmasın")', () => {
    for (const [w, h] of [[350, 740], [390, 844], [412, 915], [1440, 900], [768, 1024]] as const) {
      const zoom = zoomRange(w, h);
      const name = `${String(w)}×${String(h)}`;
      // A 3-tile building where the camera looks is never under 34 px wide on screen.
      expect(zoom.min * 3 * Math.SQRT2, `${name} building at its smallest`).toBeGreaterThanOrEqual(34);
      expect(zoom.start).toBeGreaterThan(zoom.min);
      expect(zoom.max).toBeGreaterThan(zoom.start);
    }
    // A desk sees the whole field at once, from the base's own angle.
    const desk: View = { x: 0, z: 0, zoom: zoomRange(1440, 900).min, pose: ISO };
    for (const [x, z] of [[-FIELD, -FIELD], [FIELD, -FIELD], [FIELD, FIELD], [-FIELD, FIELD]] as const) expect(onScreen(desk, 1440, 900, x, z)).toBe(true);
  });

  it('keeps the place it looks at over the base wherever the finger drags it', () => {
    const drags: [number, number][] = [[0, 0], [500, 0], [0, -500], [-300, 300], [40, 40], [-21, 21]];
    for (const [x, y] of drags) {
      const at = viewClamp(x, y);
      expect(Math.abs(at.x) <= FIELD + 1e-6 && Math.abs(at.z) <= FIELD + 1e-6, `drag ${String(x)},${String(y)}`).toBe(true);
    }
    expect(viewClamp(3, -4)).toEqual({ x: 3, z: -4 });
  });

  it('the ground runs on to the horizon: from the farthest, lowest eye its edge is within a degree of the true horizon', () => {
    const w = 350, h = 740;
    for (const reach of [FIELD, FIELD_REACH]) {
      const far: View = { x: reach, z: reach, zoom: zoomRange(w, h, reach).min, pose: { yaw: 0, pitch: MIN_PITCH } };
      const eye = eyeOf(far, SIZE(w, h));
      const toEdge = GROUND_HALF - Math.max(Math.abs(eye.x), Math.abs(eye.z));
      expect((Math.atan(eye.y / toEdge) * 180) / Math.PI).toBeLessThan(1);
      expect(Math.hypot(eye.x, eye.z) + 1).toBeLessThan(CAMERA_FAR);
      expect(GROUND_HALF * Math.SQRT2 * 1.1).toBeLessThan(CAMERA_FAR);
    }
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
  it('in the tactical camera (savaş kalbi §10.3 A) the view reaches every field and pulls back to the whole field width', () => {
    for (const side of BASE_SIDES) {
      const pose = tacticalPose(side);
      const zoom = zoomRange(350, 740, FIELD_REACH, pose);
      const mid = fieldToWorld(side, MEYDAN.width / 2, MEYDAN.depth / 2);
      const at = viewClamp(mid.x - FIELD, mid.y - FIELD, FIELD_REACH);
      expect(Math.hypot(at.x - (mid.x - FIELD), at.z - (mid.y - FIELD)), side).toBeLessThan(1e-6);
      // At the widest, both long edges of the field at its middle are on the screen.
      const wide: View = { x: at.x, z: at.z, zoom: zoom.min, pose };
      for (const k of [0, MEYDAN.width]) {
        const edge = fieldToWorld(side, k, MEYDAN.depth / 2);
        expect(onScreen(wide, 350, 740, edge.x - FIELD, edge.y - FIELD), side).toBe(true);
      }
      for (const [x, y] of [[0, 0], [500, 0], [0, -500], [-300, 300], [140, 140]] as const) {
        const c = viewClamp(x, y, FIELD_REACH);
        expect(Math.abs(c.x) <= FIELD_REACH + 1e-6 && Math.abs(c.z) <= FIELD_REACH + 1e-6).toBe(true);
      }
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
