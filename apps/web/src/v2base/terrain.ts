import { GRID } from '@astera/rules/base2d';
import { BASE_SIDES, FIELD_GAP, MEYDAN, fieldToWorld } from '@astera/rules/siege2d';
import { ISO, fitZoom, type Pose } from './cameraView.js';

/**
 * THE PLANET UNDER THE BASE (notebook 5.4; owner 2026-12-02: "gerçekten bir gezegende zemin gibi…
 * alanın kendisi kaymamalı"). The base field stands in the middle of land that runs past the screen
 * in every direction. The camera may roam over the base; what it shows never leaves the land. World units are tiles, the field's
 * centre is (0, 0), the land is |x|, |z| ≤ TERRAIN_HALF.
 *
 * The camera is a true 3D eye (`cameraView.ts`, owner 2026-12-09): the ground runs on to the horizon, so whatever the
 * tilt the screen below the horizon is land (`GROUND_HALF`); the place it looks at stays over the base (`viewClamp`).
 */
export const TERRAIN_HALF = 165;
export const FIELD = GRID.size / 2;

/** How far the plain ground runs each way (tiles): far enough that its edge is the horizon from any eye. */
export const GROUND_HALF = 3000;
/** The camera's far plane: past the plain's far corner. */
export const CAMERA_FAR = 5000;

/** Tiles across a phone at the widest, at opening, and the fewest at the closest. */
const ACROSS = { widest: 36, battle: 96, opening: 25, closest: 11, lineUp: 28 } as const;
/** Room kept round each field's middle when the battle's ground is seen whole (its mark of chevrons, tiles). */
const MARK_ROOM = 7;

/**
 * Zoom (pixels a tile). At the widest a phone sees most of the field and every building still reads; a
 * desk sees the whole field top to bottom. It opens on the middle of the base.
 */
/** The one nearness the camera comes to when the line-up begins (owner 2026-12-07): the strip across, its ships big enough to tap. */
export const lineUpZoom = (widthPx: number): number => widthPx / ACROSS.lineUp;

export function zoomRange(widthPx: number, heightPx: number, reach = FIELD, pose: Pose = ISO): { min: number; start: number; max: number } {
  const size = { width: widthPx, height: heightPx };
  // A desk sees the whole field top to bottom (by projection: the eye's near corner comes out bigger than its far one);
  // a phone, narrower, sees most of it across.
  const corners = [[-FIELD, -FIELD], [FIELD, -FIELD], [FIELD, FIELD], [-FIELD, FIELD]].map(([x, z]) => ({ x: x!, y: 0, z: z! }));
  const whole = fitZoom({ x: 0, z: 0 }, pose, size, corners, 0.5, widthPx / ACROSS.closest, false);
  // Over a battle's ground the camera pulls back to show the middle of all four fields round the base at once (owner
  // 2026-12-07: choose the field by touching it), with room for each field's mark round it; buildings are smaller there.
  const middles = BASE_SIDES.flatMap((side) => {
    const m = fieldToWorld(side, MEYDAN.width / 2, MEYDAN.depth / 2);
    return [[-MARK_ROOM, 0], [MARK_ROOM, 0], [0, -MARK_ROOM], [0, MARK_ROOM]].map(([dx, dz]) => ({ x: m.x - FIELD + dx!, y: 0, z: m.y - FIELD + dz! }));
  });
  const min = reach > FIELD
    ? Math.min(widthPx / ACROSS.battle, fitZoom({ x: 0, z: 0 }, pose, size, middles, 0.5, widthPx / ACROSS.widest))
    : Math.min(widthPx / ACROSS.widest, whole);
  const max = Math.max(widthPx / ACROSS.closest, min * 1.8);
  // T-17 (review 2026-12-11, UI-14): base opening zoom on the short edge and cap at 1.45× min so desktop sees the base cleanly.
  const opening = Math.min(widthPx, heightPx) / ACROSS.opening;
  return { min, start: Math.min(max * 0.8, min * 1.45, Math.max(min * 1.2, opening)), max: Math.min(max, 110) };
}

/** T-09 (review 2026-12-11, UI-01/UI-07): place the construction drone outside the 3D building footprint and above its roof. */
export function droneOrbit(item: { w: number; h: number }, roof: number): { front: number; top: number; sway: number } {
  const half = Math.min(item.w, item.h) * 0.5;
  return { front: half + 0.35, top: roof + 0.45, sway: half * 0.44 };
}

/** How large the marks over the roofs are drawn at `zoom`: they follow the camera, inside what can be read and pressed. */
export const tagScale = (zoom: number, opening: number): number => Math.min(1.15, Math.max(0.72, Math.sqrt(zoom / opening)));

/**
 * How large the name over a chosen building is drawn at `zoom` (owner 2026-12-09: right at the closest zoom, too big
 * far out): as drawn at the closest, down with the buildings to 0.6 at the widest, where it still reads.
 */
export const nameScale = (zoom: number, range: { min: number; max: number }): number =>
  0.6 + 0.4 * Math.min(1, Math.max(0, (zoom - range.min) / Math.max(1e-6, range.max - range.min)));

/** A step of the camera's glide to where it was sent; null once it is there. */
export function glide(from: { x: number; z: number }, to: { x: number; z: number }, seconds: number): { x: number; z: number } | null {
  if (Math.hypot(to.x - from.x, to.z - from.z) < 0.03) return null;
  const k = 1 - Math.exp(-7 * seconds);
  return { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k };
}

/** Where the camera may look: the place at the screen's middle stays over the base (or its battlefields, `reach`). */
export function viewClamp(x: number, z: number, reach = FIELD): { x: number; z: number } {
  return { x: Math.min(reach, Math.max(-reach, x)), z: Math.min(reach, Math.max(-reach, z)) };
}

/**
 * The stars over an airless moon (owner 2026-09-24: space is black, depth, stars, and never heavy): directions above
 * the horizon, evenly over the dome, each with how bright it is; most faint, a few bright.
 */
export function skyStars(count = 900): { x: number; y: number; z: number; light: number }[] {
  const rand = (k: number) => { const h = Math.sin(k * 12.9898 + 78.233) * 43758.5453; return h - Math.floor(h); };
  return Array.from({ length: count }, (_, i) => {
    const y = 0.02 + 0.98 * rand(i * 3 + 1), round = 2 * Math.PI * rand(i * 3 + 2), flat = Math.sqrt(1 - y * y);
    return { x: flat * Math.cos(round), y, z: flat * Math.sin(round), light: 0.15 + 0.85 * rand(i * 3 + 3) ** 4 };
  });
}

/** Smooth value noise in [0, 1] from a hashed lattice. */
export function noise2(x: number, y: number): number {
  const hash = (i: number, j: number) => {
    const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return h - Math.floor(h);
  };
  const i = Math.floor(x), j = Math.floor(y);
  const fx = x - i, fy = y - j;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
export const octaves = (x: number, y: number): number => noise2(x, y) * 0.55 + noise2(x * 2.1 + 9, y * 2.1 + 4) * 0.3 + noise2(x * 4.7 + 2, y * 4.7 + 7) * 0.15;
export const ramp = (from: number, to: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t); };
/**
 * How much of a square floor shows at (u, v), -1…1 from its middle: whole out to `inner`, gone at `outer`,
 * measured along a rounded square (a superellipse) so a square field keeps its corners.
 */
export function rimFade(u: number, v: number, inner: number, outer: number): number {
  const d = (Math.abs(u) ** 6 + Math.abs(v) ** 6) ** (1 / 6);
  return 1 - ramp(inner, outer, d);
}

/**
 * What lies on the ground there, 0–1 each: rusty iron plains, dark basalt seas, pale ice. The field itself is
 * plain dust (the base's colours stand on it); the minerals fade in from its edge.
 */
export function mineralsAt(x: number, z: number): { iron: number; basalt: number; ice: number } {
  const out = ramp(FIELD - 1, FIELD + 5, Math.max(Math.abs(x), Math.abs(z)) + (noise2(x / 3, z / 3) - 0.5) * 3);
  if (out <= 0) return { iron: 0, basalt: 0, ice: 0 };
  return {
    iron: ramp(0.5, 0.62, octaves(x / 24 + 31, z / 24 + 7)) * out,
    basalt: ramp(0.52, 0.62, octaves(x / 19 + 71, z / 19 + 53)) * out,
    ice: ramp(0.57, 0.66, octaves(x / 15 + 11, z / 15 + 93)) * out,
  };
}

/**
 * How solid a rock is drawn `d` tiles from the eye when the eye is `reach` tiles from the place it looks at: a rock in
 * the near quarter of that way is not drawn, one past 45 % of it whole, between it thins (a screen-door dither, the
 * shader in `MoonLand`): a low eye looking past a spire at the base sees the base.
 */
export const NEAR_FADE = { from: 0.25, to: 0.45 } as const;
export function nearFade(d: number, reach: number): number {
  const t = Math.min(1, Math.max(0, (d / reach - NEAR_FADE.from) / (NEAR_FADE.to - NEAR_FADE.from)));
  return t * t * (3 - 2 * t);
}

/** In a battle the view may go out over the four fields round the base (meydan plan 2026-12-06). */
export const FIELD_REACH = FIELD + FIELD_GAP + MEYDAN.depth;

/** The four battlefields in scene units (x, z from the base's centre). */
const MEYDANS = BASE_SIDES.map((side) => {
  const a = fieldToWorld(side, 0, 0), b = fieldToWorld(side, MEYDAN.width, MEYDAN.depth);
  return { x0: Math.min(a.x, b.x) - FIELD, x1: Math.max(a.x, b.x) - FIELD, z0: Math.min(a.y, b.y) - FIELD, z1: Math.max(a.y, b.y) - FIELD };
});
/** A rectangle on the ground in scene units. */
export interface Zone { x0: number; x1: number; z0: number; z1: number }
/**
 * What lies level (savaş kalbi §12 Z2): the square that can be built on (the lamps' outline) and a landing deck on each
 * battlefield (whole tiles, so its plates line up with the grid); the moon round them is `moonLand.ts`.
 */
export function groundZones(): { base: Zone; fields: Zone[] } {
  const lo = GRID.buildMin - FIELD, hi = GRID.buildMax + 1 - FIELD;
  return { base: { x0: lo, x1: hi, z0: lo, z1: hi }, fields: MEYDANS.map((m) => ({ ...m })) };
}
/** A lamp let into the ground, as long as a short dash lying along `along`. */
export interface EdgeLamp { x: number; z: number; along: 'x' | 'z' }
const LAMP_EVERY = 3;
/** Where the lamps stand: on the outline of the land that can be built on, every few tiles, the same on each side. */
export function edgeLamps(): EdgeLamp[] {
  const lo = GRID.buildMin - FIELD;
  const hi = GRID.buildMax + 1 - FIELD;
  const out: EdgeLamp[] = [];
  for (let t = lo + LAMP_EVERY / 2; t < hi; t += LAMP_EVERY) {
    for (const edge of [lo, hi]) out.push({ x: t, z: edge, along: 'x' }, { x: edge, z: t, along: 'z' });
  }
  return out;
}
