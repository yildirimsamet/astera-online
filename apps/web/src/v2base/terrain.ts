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

/** Zoom out to the whole field across the screen (never further than the land allows); in to ten pixels a tile short of a building's detail. */
export function zoomRange(widthPx: number, heightPx: number): { min: number; start: number; max: number } {
  const fieldAcross = widthPx / (2 * FIELD * Math.SQRT2);
  const onLand = (widthPx + heightPx * SQRT3) / (2 * TERRAIN_HALF * Math.SQRT2);
  const min = Math.max(fieldAcross, onLand);
  return { min, start: Math.max(min * 1.2, widthPx / (21 * Math.SQRT2)), max: widthPx / 10 };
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

/** The rocks as one sheet of quads facing the camera, feet on the ground, the far ones first. */
export function rockQuads(rocks: readonly Rock[]): { position: Float32Array; uv: Float32Array; index: Uint16Array } {
  const position = new Float32Array(rocks.length * 12);
  const uv = new Float32Array(rocks.length * 8);
  const index = new Uint16Array(rocks.length * 6);
  // Across the screen, and up it (the camera looks down the (−1, −1) diagonal, up is 1/√3 back and √2/√3 up).
  const right = [Math.SQRT1_2, 0, -Math.SQRT1_2] as const;
  const up = [-1 / Math.sqrt(6), Math.SQRT2 / SQRT3, -1 / Math.sqrt(6)] as const;
  rocks.forEach((r, i) => {
    const [px, py, w, h] = spriteOf(r);
    const tall = (r.width * h) / w;
    const corners = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] as const;
    corners.forEach(([cu, cy], c) => {
      for (let k = 0; k < 3; k++) {
        const foot = k === 0 ? r.x : k === 1 ? 0.02 : r.z;
        position[i * 12 + c * 3 + k] = foot + right[k]! * cu * r.width + up[k]! * cy * tall;
      }
      uv[i * 8 + c * 2] = (px + (cu + 0.5) * w) / ROCK_ATLAS_PX;
      uv[i * 8 + c * 2 + 1] = 1 - (py + (1 - cy) * h) / ROCK_ATLAS_PX;
    });
    index.set([0, 1, 2, 0, 2, 3].map((n) => i * 4 + n), i * 6);
  });
  return { position, uv, index };
}
