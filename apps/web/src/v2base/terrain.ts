import { GRID } from '@astera/rules/base2d';
import { BASE_SIDES, FIELD_GAP, MEYDAN, fieldToWorld } from '@astera/rules/siege2d';
import { ISO, type Pose } from './cameraView.js';
import { LAND_ART, LAND_PX } from './spriteArt.generated.js';

/**
 * THE PLANET UNDER THE BASE (notebook 5.4; owner 2026-12-02: "gerçekten bir gezegende zemin gibi…
 * alanın kendisi kaymamalı"). The base field stands in the middle of land that runs past the screen
 * in every direction. The camera may roam over the base; what it shows never leaves the land. World units are tiles, the field's
 * centre is (0, 0), the land is |x|, |z| ≤ TERRAIN_HALF.
 *
 * The camera looks down from a `Pose` (`cameraView.ts`): over the base the (−1, −1) diagonal at the isometric pitch,
 * where across the screen runs u = (x − z)/√2, into it v = (x + z)/√2, and the ground into the screen is foreshortened
 * by sin(pitch) = 1/√3; over a battle's field square on to it, steeper.
 */
export const TERRAIN_HALF = 140;
export const FIELD = GRID.size / 2;
const SQRT3 = Math.sqrt(3);

/** How much ground half the screen shows at `zoom` (pixels per tile): across it and into it. */
export function viewHalf(widthPx: number, heightPx: number, zoom: number, pose: Pose = ISO): { across: number; deep: number } {
  return { across: widthPx / (2 * zoom), deep: heightPx / (2 * zoom * Math.sin(pose.pitch)) };
}

/** How far the view of that half reaches from its centre along the land's two axes. */
function spanOf(half: { across: number; deep: number }, pose: Pose): { x: number; z: number } {
  const c = Math.abs(Math.cos(pose.yaw)), s = Math.abs(Math.sin(pose.yaw));
  return { x: half.across * c + half.deep * s, z: half.across * s + half.deep * c };
}

/** Tiles across a phone at the widest, at opening, and the fewest at the closest. */
const ACROSS = { widest: 36, battle: 82, opening: 25, closest: 11, lineUp: 28 } as const;

/**
 * Zoom (pixels a tile). At the widest a phone sees most of the field and every building still reads; a
 * desk sees the whole field top to bottom. It opens on the middle of the base.
 */
/** The one nearness the camera comes to when the line-up begins (owner 2026-12-07): the strip across, its ships big enough to tap. */
export const lineUpZoom = (widthPx: number): number => widthPx / ACROSS.lineUp;

export function zoomRange(widthPx: number, heightPx: number, reach = FIELD, pose: Pose = ISO): { min: number; start: number; max: number } {
  const whole = heightPx / (Math.sin(pose.pitch) * 2 * FIELD * Math.SQRT2 * 1.02);
  const unit = spanOf(viewHalf(widthPx, heightPx, 1, pose), pose);
  const onLand = Math.max(unit.x, unit.z) / TERRAIN_HALF;
  // Over a battle's ground (its fields round the base) the camera may pull back to show all four fields at once
  // (owner 2026-12-07: choose the field by touching it): buildings are smaller there, never past the land.
  const widest = reach > FIELD ? ACROSS.battle : ACROSS.widest;
  const min = Math.max(Math.min(widthPx / widest, reach > FIELD ? Infinity : whole), onLand);
  const max = Math.max(widthPx / ACROSS.closest, min * 1.8);
  return { min, start: Math.min(max * 0.8, Math.max(min * 1.2, widthPx / ACROSS.opening)), max: Math.min(max, 110) };
}

/** How large the marks over the roofs are drawn at `zoom`: they follow the camera, inside what can be read and pressed. */
export const tagScale = (zoom: number, opening: number): number => Math.min(1.15, Math.max(0.72, Math.sqrt(zoom / opening)));

/** A step of the camera's glide to where it was sent; null once it is there. */
export function glide(from: { x: number; z: number }, to: { x: number; z: number }, seconds: number): { x: number; z: number } | null {
  if (Math.hypot(to.x - from.x, to.z - from.z) < 0.03) return null;
  const k = 1 - Math.exp(-7 * seconds);
  return { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k };
}

/**
 * Where the camera may look: its centre over the base field, and the whole view on the land (the view's corners
 * stay inside |x|, |z| ≤ TERRAIN_HALF when the centre is inside that square less how far the view reaches along each
 * axis; seen isometric, the diamond |u| + |v| ≤ TERRAIN_HALF·√2 less the view's own half-size). A drag past the edge
 * stops at it, drawn in towards the middle.
 */
export function viewClamp(x: number, z: number, half: { across: number; deep: number }, out = FIELD, pose: Pose = ISO): { x: number; z: number } {
  const cx = Math.min(out, Math.max(-out, x));
  const cz = Math.min(out, Math.max(-out, z));
  const span = spanOf(half, pose);
  const roomX = TERRAIN_HALF - span.x, roomZ = TERRAIN_HALF - span.z;
  if (roomX <= 0 || roomZ <= 0) return { x: 0, z: 0 };
  const k = Math.min(1, Math.abs(cx) > roomX ? roomX / Math.abs(cx) : 1, Math.abs(cz) > roomZ ? roomZ / Math.abs(cz) : 1);
  return { x: cx * k, z: cz * k };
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
 * THE LAND ROUND THE FIELD (owner 2026-12-02: "ağaç değil… taşlar, kayalar, dağlar"; 2026-12-03: "bir sci-fi gezegen
 * üstünü andırmalı"). Painted rocks, craters, mountains and here and there a vein of crystal, cut into one atlas by
 * `tools/v2-base-sprites.py` (`LAND`): the camera never turns, so a picture facing it looks solid, and the whole
 * land is one draw. `width` is in tiles; a kind lives in its bands (0 by the field, 1 past it, 2 far out).
 */
export const ROCK_KINDS = {
  CLUSTER: { width: [1.6, 3.2], weight: [5, 2, 0], art: LAND_ART.CLUSTER },
  BOULDER: { width: [2.4, 5], weight: [3, 4, 1], art: LAND_ART.BOULDER },
  SPIRE: { width: [2, 4.5], weight: [1, 4, 1], art: LAND_ART.SPIRE },
  CRYSTAL: { width: [2.2, 3.6], weight: [0.9, 0.8, 0.2], art: LAND_ART.CRYSTAL },
  CRATER: { width: [4, 9], weight: [1, 3, 2], art: LAND_ART.CRATER },
  MOUNTAIN: { width: [10, 19], weight: [0, 1, 9], art: LAND_ART.MOUNTAIN },
} as const satisfies Record<string, { width: readonly [number, number]; weight: readonly [number, number, number]; art: readonly (readonly [number, number, number, number])[] }>;
export type RockKind = keyof typeof ROCK_KINDS;
export const isRockKind = (kind: string): kind is RockKind => Object.hasOwn(ROCK_KINDS, kind);

/** A picture's foot stands at (x, z). */
export interface Rock { kind: RockKind; art: number; x: number; z: number; width: number }

export const spriteOf = (r: Pick<Rock, 'kind' | 'art'>): readonly [number, number, number, number] => {
  const art: readonly (readonly [number, number, number, number])[] = ROCK_KINDS[r.kind].art;
  return art[r.art] ?? art[0]!;
};

/** The bands, by distance from the field's edge (Chebyshev): where each starts, ends, and how many tiles² per picture. */
const BANDS = [
  { from: FIELD + 1, to: FIELD + 7, per: 22 },
  { from: FIELD + 7, to: FIELD + 22, per: 42 },
  { from: FIELD + 22, to: TERRAIN_HALF, per: 170 },
] as const;

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KINDS: readonly RockKind[] = ['CLUSTER', 'BOULDER', 'SPIRE', 'CRYSTAL', 'CRATER', 'MOUNTAIN'];

/** Would this picture cover any of the field on screen? (u across, y up, in tiles; the field is the diamond |u| + √3·|y| ≤ FIELD·√2.) */
function overField(x: number, z: number, width: number, tall: number): boolean {
  const u = (x - z) / Math.SQRT2;
  const y = -(x + z) / Math.SQRT2 / SQRT3;
  const nearU = Math.min(u + width / 2, Math.max(u - width / 2, 0));
  const nearY = Math.min(y + tall, Math.max(y, 0));
  return Math.abs(nearU) + SQRT3 * Math.abs(nearY) < FIELD * Math.SQRT2 + 1;
}

/** In a battle the view may go out over the four fields round the base (meydan plan 2026-12-06). */
export const FIELD_REACH = FIELD + FIELD_GAP + MEYDAN.depth;

/** The four battlefields in scene units (x, z from the base's centre), each grown by `margin`. */
const MEYDANS = BASE_SIDES.map((side) => {
  const a = fieldToWorld(side, 0, 0), b = fieldToWorld(side, MEYDAN.width, MEYDAN.depth);
  return { x0: Math.min(a.x, b.x) - FIELD, x1: Math.max(a.x, b.x) - FIELD, z0: Math.min(a.y, b.y) - FIELD, z1: Math.max(a.y, b.y) - FIELD };
});
/** A rectangle on the ground in scene units. */
export interface Zone { x0: number; x1: number; z0: number; z1: number }
/**
 * Where each ground material lies (savaş kalbi §12 Z2): the built ground on the buildable square (the lamps' outline),
 * a landing deck on each battlefield (whole tiles, so its plates line up with the grid), the planet's surface elsewhere.
 */
export function groundZones(): { base: Zone; fields: Zone[] } {
  const lo = GRID.buildMin - FIELD, hi = GRID.buildMax + 1 - FIELD;
  return { base: { x0: lo, x1: hi, z0: lo, z1: hi }, fields: MEYDANS.map((m) => ({ ...m })) };
}
/** Would a rock this wide, and this tall on screen (it stands toward −x −z), stand on a battlefield? */
function overMeydan(x: number, z: number, width: number, tall: number): boolean {
  const lift = tall / Math.SQRT2;
  const r = width / 2 + 1;
  return MEYDANS.some((m) => x + r > m.x0 && x - r - lift < m.x1 && z + r > m.z0 && z - r - lift < m.z1);
}

/** The land's rocks for a base, grown from its seed: none over the field, none off the land, few on top of another. */
export function borderRocks(seed: number): Rock[] {
  const random = rng(seed);
  const out: Rock[] = [];
  // The big ones first, so the small ones fill what is left.
  ([2, 1, 0] as const).forEach((b) => {
    const band = BANDS[b];
    const want = Math.round(((2 * band.to) ** 2 - (2 * band.from) ** 2) / band.per);
    const total = KINDS.reduce((sum, k) => sum + ROCK_KINDS[k].weight[b], 0);
    let placed = 0;
    for (let tries = 0; placed < want && tries < want * 12; tries++) {
      const x = (random() * 2 - 1) * band.to;
      const z = (random() * 2 - 1) * band.to;
      let at = random() * total;
      const kind = KINDS.find((k) => { at -= ROCK_KINDS[k].weight[b]; return at < 0; }) ?? 'BOULDER';
      const spec = ROCK_KINDS[kind];
      const width = spec.width[0] + random() * (spec.width[1] - spec.width[0]);
      const art = Math.floor(random() * spec.art.length);
      const ring = Math.max(Math.abs(x), Math.abs(z));
      const [, , w, h] = spriteOf({ kind, art });
      if (ring < band.from || ring + width / 2 > TERRAIN_HALF || overField(x, z, width, (width * h) / w) || overMeydan(x, z, width, (width * h) / w)) continue;
      if (out.some((r) => Math.hypot(r.x - x, r.z - z) < (r.width + width) * 0.42)) continue;
      out.push({ kind, art, x, z, width });
      placed++;
    }
  });
  return out.sort((p, q) => p.x + p.z - (q.x + q.z));
}

/** A rock's paint: the dust's own slate, rusty on iron, dark on basalt, blue-white on ice. A crystal keeps its own light. */
export function rockTint(r: Pick<Rock, 'kind' | 'x' | 'z'>): [number, number, number] {
  if (r.kind === 'CRYSTAL') return [1, 1, 1];
  const { iron, basalt, ice } = mineralsAt(r.x, r.z);
  const tint: [number, number, number] = [0.86, 0.9, 1];
  const to = (want: readonly [number, number, number], k: number) => { for (let c = 0; c < 3; c++) tint[c] = tint[c]! + (want[c]! - tint[c]!) * k; };
  to([1.05, 0.78, 0.62], iron);
  to([0.6, 0.62, 0.72], basalt);
  to([0.8, 0.98, 1.1], ice);
  return tint;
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

/** The rocks as one sheet of quads facing the camera, feet on the ground, the far ones first. */
export function rockQuads(rocks: readonly Rock[]): { position: Float32Array; uv: Float32Array; color: Float32Array; index: Uint16Array } {
  const position = new Float32Array(rocks.length * 12);
  const uv = new Float32Array(rocks.length * 8);
  const color = new Float32Array(rocks.length * 12);
  const index = new Uint16Array(rocks.length * 6);
  // Across the screen, and up it (the camera looks down the (−1, −1) diagonal, up is 1/√3 back and √2/√3 up).
  const right = [Math.SQRT1_2, 0, -Math.SQRT1_2] as const;
  const up = [-1 / Math.sqrt(6), Math.SQRT2 / SQRT3, -1 / Math.sqrt(6)] as const;
  rocks.forEach((r, i) => {
    const [px, py, w, h] = spriteOf(r);
    const tall = (r.width * h) / w;
    const tint = rockTint(r);
    // Half of them mirrored, so one painting does not read as the same rock twice.
    const turned = (Math.floor(r.x * 7 + r.z * 13) & 1) === 0 ? 1 : -1;
    const corners = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] as const;
    corners.forEach(([cu, cy], c) => {
      for (let k = 0; k < 3; k++) {
        const foot = k === 0 ? r.x : k === 1 ? 0.02 : r.z;
        position[i * 12 + c * 3 + k] = foot + right[k]! * cu * r.width + up[k]! * cy * tall;
      }
      color.set(tint, i * 12 + c * 3);
      uv[i * 8 + c * 2] = (px + (cu * turned + 0.5) * w) / LAND_PX[0];
      uv[i * 8 + c * 2 + 1] = 1 - (py + (1 - cy) * h) / LAND_PX[1];
    });
    index.set([0, 1, 2, 0, 2, 3].map((n) => i * 4 + n), i * 6);
  });
  return { position, uv, color, index };
}
