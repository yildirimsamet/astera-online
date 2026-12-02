import { GRID } from '@astera/rules/base2d';

/**
 * THE PLANET UNDER THE BASE (notebook 5.4; owner 2026-12-02: "gerçekten bir gezegende zemin gibi…
 * alanın kendisi kaymamalı"). The base field stands in the middle of land that runs past the screen
 * in every direction. The camera may roam over the base; what it shows never leaves the land, the
 * way Clash of Clans' camera never shows the edge of the world. World units are tiles, the field's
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
  return { min, start: Math.max(min * 1.2, widthPx / (28 * Math.SQRT2)), max: widthPx / 10 };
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
 * WHAT GROWS ROUND THE FIELD (CoC: an open meadow round the village, closed by a thick ring of
 * trees). Just past the field, a few small plants and stones; then the forest ring, mostly trees
 * with rocks and the odd balloon plant; far out, big rocks and cliffs. Each kind has variants
 * (`<KIND>_<n>` kit nodes), a footprint radius in tiles and a weight within its band.
 */
export const ENV_KINDS = {
  GRASS: { band: 0, radius: [0.5, 0.8], variants: 5, weight: 4 },
  PLANT: { band: 0, radius: [0.6, 1.0], variants: 3, weight: 2 },
  STONES: { band: 0, radius: [0.5, 0.9], variants: 5, weight: 2 },
  FLOWER: { band: 0, radius: [0.6, 1.0], variants: 3, weight: 1 },
  TREE: { band: 1, radius: [1.6, 2.6], variants: 4, weight: 8 },
  ROCK: { band: 1, radius: [1.0, 2.0], variants: 8, weight: 3 },
  BALLOON: { band: 1, radius: [1.1, 1.7], variants: 3, weight: 1 },
  BOULDER: { band: 2, radius: [3.5, 7], variants: 4, weight: 3 },
  CLIFF: { band: 2, radius: [5, 9], variants: 5, weight: 1 },
} as const satisfies Record<string, { band: 0 | 1 | 2; radius: readonly [number, number]; variants: number; weight: number }>;
export type EnvKind = keyof typeof ENV_KINDS;

export interface EnvProp { kind: EnvKind; variant: number; x: number; z: number; yaw: number; radius: number }

/** The bands, by distance from the field's edge (Chebyshev): where each starts, ends, and how many tiles² per prop. */
const BANDS = [
  { from: FIELD + 1, to: FIELD + 6, per: 7 },
  { from: FIELD + 6, to: FIELD + 28, per: 9 },
  { from: FIELD + 28, to: TERRAIN_HALF, per: 90 },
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

/** The land's props for a base, grown from its seed: none on the field or its one-tile margin, none off the land, few overlapping. */
export function borderProps(seed: number): EnvProp[] {
  const random = rng(seed);
  const out: EnvProp[] = [];
  const kinds = Object.entries(ENV_KINDS).flatMap(([k, spec]) => (isEnvKind(k) ? [{ kind: k, ...spec }] : []));
  BANDS.forEach((band, b) => {
    const area = (2 * band.to) ** 2 - (2 * band.from) ** 2;
    const want = Math.round(area / band.per);
    const choices = kinds.filter((k) => k.band === b);
    let tries = 0;
    let placed = 0;
    while (placed < want && tries < want * 12) {
      tries++;
      const x = (random() * 2 - 1) * band.to;
      const z = (random() * 2 - 1) * band.to;
      const ring = Math.max(Math.abs(x), Math.abs(z));
      const pick = weighted(choices, random());
      if (!pick || ring < band.from || ring >= band.to) continue;
      const radius = pick.radius[0] + random() * (pick.radius[1] - pick.radius[0]);
      if (ring - radius < FIELD + 1 || ring + radius > TERRAIN_HALF) continue;
      if (out.some((p) => Math.hypot(p.x - x, p.z - z) < (p.radius + radius) * 0.75)) continue;
      out.push({ kind: pick.kind, variant: Math.floor(random() * pick.variants), x, z, yaw: random() * Math.PI * 2, radius });
      placed++;
    }
  });
  return out;
}

const isEnvKind = (k: string): k is EnvKind => Object.hasOwn(ENV_KINDS, k);

function weighted<T extends { weight: number }>(choices: readonly T[], r: number): T | undefined {
  const total = choices.reduce((sum, c) => sum + c.weight, 0);
  let at = r * total;
  for (const c of choices) { at -= c.weight; if (at < 0) return c; }
  return choices[choices.length - 1];
}
