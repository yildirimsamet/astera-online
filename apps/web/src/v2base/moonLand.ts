/**
 * THE LAND ROUND THE BASE (owner 2026-12-25): four level grounds where fleets land and fight, a sunken road round the
 * deck, a site in each corner among stepped bluffs; one land for the base and for its battles. `tools/moonbase` makes it
 * offline, sun and shadows included; here is how its shipped files are read. World units are tiles, x east, z south, the
 * base's middle at the origin.
 */
/** Half its width; how far out its picture is at its densest (`dense` pixels a tile, of `size`); the sunken road's level, the landing grounds'; half the deck, how far out the road's far wall stands, and half a bridge's width (one in the middle of each side). */
export const LAND = { half: 128, near: 56, dense: 12, size: 2048, level: -1.7, field: -0.05, deck: 19.5, wall: 25, bridge: 2 } as const;

/** Its rocks, border stones and beacons (tools/moonbase/rocks.py), in the file's order: how high each stands at scale 1 (one tile to each side). */
export const LAND_ROCKS = [
  { node: 'bluff_0', top: 1.041 }, { node: 'bluff_1', top: 0.807 }, { node: 'bluff_2', top: 1.366 }, { node: 'spire_0', top: 2.609 }, { node: 'boulder_0', top: 1.246 },
  { node: 'boulder_1', top: 1.028 }, { node: 'boulder_2', top: 1.494 }, { node: 'stone_0', top: 1.161 }, { node: 'stone_1', top: 0.818 }, { node: 'sand_0', top: 0.624 },
  { node: 'sand_1', top: 1.144 }, { node: 'sand_2', top: 0.867 }, { node: 'ore_0', top: 1.384 }, { node: 'kerb_0', top: 0.374 }, { node: 'kerb_1', top: 0.434 },
  { node: 'beacon', top: 2.72 },
] as const;

const STEPS = { near: 70, far: 24 } as const;
/** Where the mesh's lines lie, on both axes: closer over the base's surroundings, wider towards the edge. */
export const LAND_LINES: readonly number[] = (() => {
  const out = [0];
  for (let i = 1; i <= STEPS.near; i++) out.push((LAND.near * i) / STEPS.near);
  for (let i = 1; i <= STEPS.far; i++) out.push(LAND.near + ((LAND.half - LAND.near) * i) / STEPS.far);
  return [...out.slice(1).map((v) => -v).reverse(), ...out];
})();

/** Where a tile lies across the land's picture (0–1), the last tone held past its edge. */
export function landUv(v: number): number {
  const half = LAND.size / 2, inner = LAND.near * LAND.dense, a = Math.min(LAND.half, Math.abs(v));
  const px = a <= LAND.near ? a * LAND.dense : inner + ((a - LAND.near) * (half - inner)) / (LAND.half - LAND.near);
  return 0.5 + (Math.sign(v) * px) / LAND.size;
}

/** A rock: which of `LAND_ROCKS`, where, its turn and size, how much of the sun reaches it (0 in a hill's shadow). */
export interface LandRock { kind: number; x: number; y: number; z: number; yaw: number; scale: number; lit: number }
export interface MoonLand { heights: Float32Array; rocks: LandRock[] }

const ROCK_FIELDS = 7;
/** Heights are whole thousandths of a tile. */
const HEIGHT_STEP = 0.001;

/** A land file (`tools/moonbase/pack.py`): the rocks' number, the rocks, then the height at each crossing of `LAND_LINES`. */
export function parseLand(buffer: ArrayBuffer): MoonLand {
  const count = new DataView(buffer).getUint32(0, true), lines = LAND_LINES.length;
  const heightsAt = 4 + count * ROCK_FIELDS * 4;
  if (buffer.byteLength !== heightsAt + lines * lines * 2) throw new Error(`moon land: ${String(buffer.byteLength)} bytes, not what ${String(count)} rocks and ${String(lines)} lines take`);
  const f = new Float32Array(buffer, 4, count * ROCK_FIELDS);
  const rocks = Array.from({ length: count }, (_, i): LandRock => {
    const [kind = 0, x = 0, y = 0, z = 0, yaw = 0, scale = 0, lit = 0] = f.subarray(i * ROCK_FIELDS, (i + 1) * ROCK_FIELDS);
    return { kind, x, y, z, yaw, scale, lit };
  });
  return { heights: Float32Array.from(new Int16Array(buffer, heightsAt), (h) => h * HEIGHT_STEP), rocks };
}

/** The line at or before `v`, and how far on towards the next it lies. */
function lineAt(v: number): [number, number] {
  let i = LAND_LINES.findIndex((l) => l > v) - 1;
  if (i < 0) i = v < 0 ? 0 : LAND_LINES.length - 2;
  const a = LAND_LINES[i]!, b = LAND_LINES[i + 1]!;
  return [i, Math.min(1, Math.max(0, (v - a) / (b - a)))];
}

/** How high the land lies at a place. */
export function heightAt(land: MoonLand, x: number, z: number): number {
  const [j, u] = lineAt(x), [i, v] = lineAt(z), n = LAND_LINES.length;
  const h = (a: number, b: number) => land.heights[a * n + b]!;
  return (h(i, j) * (1 - u) + h(i, j + 1) * u) * (1 - v) + (h(i + 1, j) * (1 - u) + h(i + 1, j + 1) * u) * v;
}

/** Where what falls in battle comes to rest: at ground level (0), or down on the sunken road when nothing spans it there. */
export function floorAt(x: number, z: number): number {
  const out = Math.max(Math.abs(x), Math.abs(z)), across = Math.min(Math.abs(x), Math.abs(z));
  return out > LAND.deck && out < LAND.wall && across > LAND.bridge ? LAND.level : 0;
}

/** The levels something `reach` across the ground lies on there: also the sunken road's by its edges, where it falls on both. */
export function floorsUnder(x: number, z: number, reach: number): readonly number[] {
  const out = Math.max(Math.abs(x), Math.abs(z));
  return out > LAND.deck - reach && out < LAND.wall + reach ? BOTH_LEVELS : GROUND_LEVEL;
}
const GROUND_LEVEL = [0] as const, BOTH_LEVELS = [0, LAND.level] as const;

export type Road = readonly (readonly [x: number, z: number])[];
/** Half the way between a truck's axles (tiles): it turns as its two axles follow the road. */
const AXLE = 0.42;
export interface OnRoad { x: number; z: number; heading: number }
/** A closed road, measured once. */
export interface RoadLine {
  length: number;
  /** Something `along` tiles round it, and which way it faces (a turn about y, 0 looks to +z). */
  at: (along: number) => OnRoad;
  /** How far round the nearest place to (x, z) is, looked for within `reach` tiles of `along` and counted on from there. */
  near: (x: number, z: number, along: number, reach: number) => number;
}
export function roadLine(road: Road): RoadLine {
  const runs = [0];
  for (let i = 1; i < road.length; i++) runs.push(runs[i - 1]! + Math.hypot(road[i]![0] - road[i - 1]![0], road[i]![1] - road[i - 1]![1]));
  const length = runs.at(-1)!;
  const round = (v: number) => ((v % length) + length) % length;
  const place = (along: number): [number, number] => {
    const run = round(along);
    let lo = 1, hi = road.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (runs[mid]! < run) lo = mid + 1; else hi = mid; }
    const [ax, az] = road[lo - 1]!, [bx, bz] = road[lo]!, k = (run - runs[lo - 1]!) / (runs[lo]! - runs[lo - 1]!);
    return [ax + (bx - ax) * k, az + (bz - az) * k];
  };
  return {
    length,
    at: (along) => {
      const [bx, bz] = place(along - AXLE), [fx, fz] = place(along + AXLE);
      return { x: (bx + fx) / 2, z: (bz + fz) / 2, heading: Math.atan2(fx - bx, fz - bz) };
    },
    near: (x, z, along, reach) => {
      let best = Infinity, found = along;
      for (let i = 1; i < road.length; i++) {
        const [ax, az] = road[i - 1]!, [bx, bz] = road[i]!, long = runs[i]! - runs[i - 1]!;
        const k = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (long * long)));
        // How far on from where it is, the short way round.
        const on = round(runs[i - 1]! + k * long - along + length / 2) - length / 2;
        if (Math.abs(on) > reach) continue;
        const off = Math.hypot(ax + (bx - ax) * k - x, az + (bz - az) * k - z);
        if (off < best) { best = off; found = along + on; }
      }
      return found;
    },
  };
}

/** A thing the colony built that moves, and where it rests: `y` its pivot's height, `turn` about y (0 looks to +z), `lean` from level (a dish's: up from the horizon). tools/moonbase/colony.py builds its foot under it. */
export interface Mover { x: number; z: number; y: number; turn: number; lean: number; scale: number }
/** The solar wings, all to the scene's sun. */
export const PANELS: readonly Mover[] = [
  { x: 30.5, z: -36.3, y: -0.35, turn: -0.59, lean: 0.62, scale: 1 },
  { x: 33.5, z: -37.2, y: -0.35, turn: -0.59, lean: 0.62, scale: 1 },
  { x: 36.6, z: -37.4, y: -0.35, turn: -0.59, lean: 0.62, scale: 1 },
  { x: 31.4, z: -33.4, y: -0.35, turn: -0.59, lean: 0.62, scale: 1 },
  { x: 34.5, z: -34.3, y: -0.35, turn: -0.59, lean: 0.62, scale: 1 },
  { x: 37.7, z: -34.6, y: -0.35, turn: -0.59, lean: 0.62, scale: 1 },
];
export const DISHES: readonly Mover[] = [
  { x: 36.4, z: -30.7, y: 1.05, turn: 0.5, lean: 0.8, scale: 1 },
];
/** The mine's screw, hung over the pit. */
export const DRILLS: readonly Mover[] = [
  { x: -34, z: 34, y: 0.85, turn: 0, lean: 0, scale: 1 },
];
/** The dead ship's loose plate. */
export const HULLS: readonly Mover[] = [
  { x: 33.5, z: 30.2, y: -1.3, turn: 0.9, lean: 0.24, scale: 1 },
];
/** The crystals, on the ground, each `scale` tiles high, leaning towards its `turn` (its own +x). */
export const SHARDS: readonly { x: number; z: number; scale: number; turn: number; lean: number }[] = [
  { x: -34, z: -34, scale: 3.7, turn: 0.4, lean: 0.06 },
  { x: -32.85, z: -33.51, scale: 2.5, turn: -0.4, lean: 0.34 },
  { x: -34.8, z: -33.11, scale: 2.8, turn: -2.3, lean: 0.3 },
  { x: -34.75, z: -35.06, scale: 2.2, turn: 2.18, lean: 0.38 },
  { x: -33.3, z: -34.85, scale: 1.7, turn: 0.88, lean: 0.46 },
  { x: -33.09, z: -30.72, scale: 2, turn: -1.3, lean: 0.12 },
  { x: -34.12, z: -29.9, scale: 1.1, turn: -1.6, lean: 0.4 },
  { x: -31.84, z: -30.63, scale: 1.3, turn: -1, lean: 0.35 },
  { x: -37.7, z: -33.85, scale: 1.9, turn: -3.1, lean: 0.16 },
  { x: -38.35, z: -35.15, scale: 1, turn: 2.88, lean: 0.42 },
  { x: -33.29, z: -37.73, scale: 1.6, turn: 1.38, lean: 0.14 },
  { x: -31.84, z: -38.06, scale: 0.9, turn: 1.08, lean: 0.4 },
  { x: -29.62, z: -33.56, scale: 1.4, turn: -0.1, lean: 0.2 },
  { x: -36.93, z: -30.72, scale: 0.8, turn: -2.3, lean: 0.3 },
];
