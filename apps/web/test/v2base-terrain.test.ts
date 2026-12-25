import { describe, expect, it } from 'vitest';
import { GRID } from '@astera/rules/base2d';
import { BASE_SIDES, MEYDAN, fieldToWorld } from '@astera/rules/siege2d';
import { FOV_Y, ISO, eyeOf, screenOf, tacticalPose, type View } from '../src/v2base/cameraView.js';
import { FIELD_REACH, groundZones, edgeLamps, mineralsAt, nearFade, rimFade, viewClamp, zoomRange, glide, tagScale, nameScale, GROUND_HALF, CAMERA_FAR, skyStars } from '../src/v2base/terrain.js';

/**
 * v2 STEP 5.4 (notebook 10.8; owner 2026-12-02 "uzay boşluğunda duruyor gibi olmamalı… alanın
 * kendisi kaymamalı"). The base stands on a planet's ground that runs past the screen in every
 * direction: the camera can roam over the base, but what it shows never leaves the land (CoC).
 * What that land is: `v2base-moon-land.test.ts`.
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
    // T-17 (review 2026-12-11, UI-14): desktop opens near the full base (~1.2–1.5x min), not 3.6x zoomed into one corner.
    const deskRange = zoomRange(1440, 900);
    expect(deskRange.start).toBeLessThanOrEqual(deskRange.min * 1.5 + 1e-6);
    const phoneRange = zoomRange(350, 812);
    expect(phoneRange.start).toBeCloseTo(14, 1);
  });

  it('keeps the place it looks at over the base wherever the finger drags it', () => {
    const drags: [number, number][] = [[0, 0], [500, 0], [0, -500], [-300, 300], [40, 40], [-21, 21]];
    for (const [x, y] of drags) {
      const at = viewClamp(x, y);
      expect(Math.abs(at.x) <= FIELD + 1e-6 && Math.abs(at.z) <= FIELD + 1e-6, `drag ${String(x)},${String(y)}`).toBe(true);
    }
    expect(viewClamp(3, -4)).toEqual({ x: 3, z: -4 });
  });

  /**
   * Owner 2026-12-09 R1: "Bu üs'te bir yamukluk mu var? … okların ucuna doğru daralıyor mu?" Choosing a side, the camera
   * stands far over the base and its four fields; the 40° lens made that square close in hard toward the far side (its
   * far edge 63 % of the near one). Seen whole, the far edge is more than seven tenths of the near edge on the screen.
   */
  it('seen whole, the battle ground narrows only a little toward the far side', () => {
    const w = 350, h = 740;
    // Squared to the screen (yaw 0) so the near and far sides are edges; the tilt is the game's.
    const view: View = { x: 0, z: 0, zoom: zoomRange(w, h, FIELD_REACH).min, pose: { yaw: 0, pitch: ISO.pitch } };
    const half = FIELD_REACH;
    const at = (x: number, z: number) => screenOf(view, SIZE(w, h), { x, y: 0, z });
    const ys = [[-half, -half], [half, -half], [half, half], [-half, half]].map(([x, z]) => at(x!, z!));
    const byDepth = [...ys].sort((a, b) => a.y - b.y);
    const farSide = Math.hypot(byDepth[0]!.x - byDepth[1]!.x, byDepth[0]!.y - byDepth[1]!.y);
    const nearSide = Math.hypot(byDepth[2]!.x - byDepth[3]!.x, byDepth[2]!.y - byDepth[3]!.y);
    expect(farSide / nearSide).toBeGreaterThan(0.7);
  });

  /** The tilt is fixed (owner 2026-12-09): the screen's top ray dips ISO.pitch − FOV_Y / 2 below the horizon. */
  it('the ground runs past the top of the screen: from the farthest eye its edge lies beyond the topmost ray', () => {
    const w = 350, h = 740;
    for (const reach of [FIELD, FIELD_REACH]) {
      const far: View = { x: reach, z: reach, zoom: zoomRange(w, h, reach).min, pose: { yaw: 0, pitch: ISO.pitch } };
      const eye = eyeOf(far, SIZE(w, h));
      const toEdge = GROUND_HALF - Math.max(Math.abs(eye.x), Math.abs(eye.z));
      expect((Math.atan(eye.y / toEdge) * 180) / Math.PI).toBeLessThan((ISO.pitch * 180) / Math.PI - FOV_Y / 2);
      expect(Math.hypot(eye.x, eye.z) + 1).toBeLessThan(CAMERA_FAR);
      expect(GROUND_HALF * Math.SQRT2 * 1.1).toBeLessThan(CAMERA_FAR);
    }
  });
});

describe('v2 base terrain: a rock before the eye', () => {
  it('thins away when it stands close in front of a low eye, so it never stands over the base', () => {
    // `reach` is how far the eye is from the place it looks at.
    expect(nearFade(10, 100)).toBe(0);
    expect(nearFade(50, 100)).toBe(1);
    expect(nearFade(35, 100)).toBeGreaterThan(0);
    expect(nearFade(35, 100)).toBeLessThan(1);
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
});

describe('v2 marks scale with the camera (owner 2026-12-03)', () => {
  it('the name over a chosen building is as drawn at the closest zoom and shrinks with the buildings to 0.6 at the widest (owner 2026-12-09)', () => {
    const range = zoomRange(350, 812);
    expect(nameScale(range.max, range)).toBe(1);
    expect(nameScale(range.min, range)).toBe(0.6);
    expect(nameScale(range.start, range)).toBeLessThan(0.75);
    expect(nameScale((range.min + range.max) / 2, range)).toBeCloseTo(0.8);
    expect(nameScale(range.max * 2, range)).toBe(1);
    expect(nameScale(range.min / 2, range)).toBe(0.6);
  });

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

/** Savaş kalbi §12 Z2: what lies level in the moon's land. */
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
