import { GRID } from '@astera/rules/base2d';

/**
 * THE PLANET UNDER THE BASE (notebook 5.4; owner 2026-12-02: "gerçekten bir gezegende zemin gibi…
 * alanın kendisi kaymamalı"). The base field stands in the middle of land that runs past the screen
 * in every direction. The camera may roam over the base; what it shows never leaves the land. World units are tiles, the field's
 * centre is (0, 0), the land is |x|, |z| ≤ TERRAIN_HALF.
 *
 * The camera looks down the (−1, −1) diagonal at PITCH: across the screen runs u = (x − z)/√2, into
 * it v = (x + z)/√2, and the ground into the screen is foreshortened by sin(PITCH) = 1/√3.
 */
export const TERRAIN_HALF = 110;
const FIELD = GRID.size / 2;
const SQRT3 = Math.sqrt(3);

/** How much ground half the screen shows at `zoom` (pixels per tile): across it and into it. */
export function viewHalf(widthPx: number, heightPx: number, zoom: number): { across: number; deep: number } {
  return { across: widthPx / (2 * zoom), deep: (heightPx * SQRT3) / (2 * zoom) };
}

/** Tiles across a phone at the widest, at opening, and the fewest at the closest. */
const ACROSS = { widest: 36, opening: 25, closest: 11 } as const;

/**
 * Zoom (pixels a tile). At the widest a phone sees most of the field and every building still reads; a
 * desk sees the whole field top to bottom. It opens on the middle of the base.
 */
export function zoomRange(widthPx: number, heightPx: number): { min: number; start: number; max: number } {
  const whole = (heightPx * SQRT3) / (2 * FIELD * Math.SQRT2 * 1.02);
  const onLand = (widthPx + heightPx * SQRT3) / (2 * TERRAIN_HALF * Math.SQRT2);
  const min = Math.max(Math.min(widthPx / ACROSS.widest, whole), onLand);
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
 * Where the camera may look: its centre over the base field, and the whole view on the land (the
 * view's corners reach |u| + |v| ≤ TERRAIN_HALF·√2 when the centre sits inside that diamond less the
 * view's own half-size). A drag past the edge stops at it.
 */
export function viewClamp(x: number, z: number, half: { across: number; deep: number }): { x: number; z: number } {
  let cx = Math.min(FIELD, Math.max(-FIELD, x));
  let cz = Math.min(FIELD, Math.max(-FIELD, z));
  const room = TERRAIN_HALF * Math.SQRT2 - half.across - half.deep;
  if (room <= 0) return { x: 0, z: 0 };
  const u = (cx - cz) / Math.SQRT2;
  const v = (cx + cz) / Math.SQRT2;
  const reach = Math.abs(u) + Math.abs(v);
  if (reach > room) {
    const k = room / reach;
    cx *= k;
    cz *= k;
  }
  return { x: cx, z: cz };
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
 * THE MOON ROUND THE FIELD (owner 2026-12-02: "ağaç değil… taşlar, kayalar, dağlar", and no crowd of
 * models in the outer ring). Painted rocks, craters and mountains cut from one atlas
 * (`moon-rocks.webp`, 1024²): the camera never turns, so a picture facing it looks solid, and the
 * whole land is one draw. Each picture is [x, y, w, h] in the atlas; `width` is in tiles; a kind lives in
 * its bands (0 by the field, 1 past it, 2 far out).
 */
export const ROCK_ATLAS_PX = 1024;
export const ROCK_KINDS = {
  CLUSTER: { width: [1.6, 3.2], weight: [5, 2, 0], art: [[625, 704, 177, 154], [821, 704, 193, 154], [10, 866, 184, 154]] },
  BOULDER: { width: [1.4, 4], weight: [4, 4, 1], art: [[4, 707, 196, 151], [229, 704, 153, 154], [427, 704, 165, 154]] },
  SPIRE: { width: [2, 4.5], weight: [0, 4, 1], art: [[250, 866, 112, 154], [452, 866, 116, 154], [660, 866, 108, 154]] },
  CRATER: { width: [4, 9], weight: [1, 3, 2], art: [[7, 544, 242, 152], [269, 544, 229, 152], [523, 544, 233, 152], [780, 544, 231, 152]] },
  MOUNTAIN: { width: [13, 24], weight: [0, 1, 9], art: [[64, 4, 384, 262], [574, 4, 388, 262], [56, 274, 400, 262], [601, 274, 334, 262]] },
} as const satisfies Record<string, { width: readonly [number, number]; weight: readonly [number, number, number]; art: readonly (readonly [number, number, number, number])[] }>;
export type RockKind = keyof typeof ROCK_KINDS;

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

const KINDS: readonly RockKind[] = ['CLUSTER', 'BOULDER', 'SPIRE', 'CRATER', 'MOUNTAIN'];

/** Would this picture cover any of the field on screen? (u across, y up, in tiles; the field is the diamond |u| + √3·|y| ≤ FIELD·√2.) */
function overField(x: number, z: number, width: number, tall: number): boolean {
  const u = (x - z) / Math.SQRT2;
  const y = -(x + z) / Math.SQRT2 / SQRT3;
  const nearU = Math.min(u + width / 2, Math.max(u - width / 2, 0));
  const nearY = Math.min(y + tall, Math.max(y, 0));
  return Math.abs(nearU) + SQRT3 * Math.abs(nearY) < FIELD * Math.SQRT2 + 1;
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
      if (ring < band.from || ring + width / 2 > TERRAIN_HALF || overField(x, z, width, (width * h) / w)) continue;
      if (out.some((r) => Math.hypot(r.x - x, r.z - z) < (r.width + width) * 0.42)) continue;
      out.push({ kind, art, x, z, width });
      placed++;
    }
  });
  return out.sort((p, q) => p.x + p.z - (q.x + q.z));
}

/** A rock's paint: the dust's own grey, rusty on iron, dark on basalt, blue-white on ice. */
export function rockTint(r: Pick<Rock, 'x' | 'z'>): [number, number, number] {
  const { iron, basalt, ice } = mineralsAt(r.x, r.z);
  const tint: [number, number, number] = [0.8, 0.74, 0.7];
  const to = (want: readonly [number, number, number], k: number) => { for (let c = 0; c < 3; c++) tint[c] = tint[c]! + (want[c]! - tint[c]!) * k; };
  to([0.92, 0.66, 0.46], iron);
  to([0.5, 0.48, 0.52], basalt);
  to([0.74, 0.92, 1.05], ice);
  return tint;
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
    const corners = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] as const;
    corners.forEach(([cu, cy], c) => {
      for (let k = 0; k < 3; k++) {
        const foot = k === 0 ? r.x : k === 1 ? 0.02 : r.z;
        position[i * 12 + c * 3 + k] = foot + right[k]! * cu * r.width + up[k]! * cy * tall;
      }
      color.set(tint, i * 12 + c * 3);
      uv[i * 8 + c * 2] = (px + (cu + 0.5) * w) / ROCK_ATLAS_PX;
      uv[i * 8 + c * 2 + 1] = 1 - (py + (1 - cy) * h) / ROCK_ATLAS_PX;
    });
    index.set([0, 1, 2, 0, 2, 3].map((n) => i * 4 + n), i * 6);
  });
  return { position, uv, color, index };
}
