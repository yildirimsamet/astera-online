import { floorAt } from './moonLand.js';

/** How long a lost ship's wreck lies on the floor, seconds, the last of it sinking out (review 2026-12-15 C4). */
export const WRECK_S = 8;
const GRAVITY = 9;
const FALL_S = 0.9;
const SINK_S = 1.2;
const REST = 0.06;

/** One torn piece of a lost hull: thrown from where it flew, falling to the floor, lying there, then sinking. */
export interface WreckPiece { x: number; z: number; h: number; vx: number; vz: number; vy: number; spin: number; size: number; land: number; /** Where it lies down (`floorAt`). */ rest: number }

/**
 * The pieces a lost ship leaves (scene units: x, z on the floor; `h` the height it flew at; `bulk` its hull's size).
 * Fixed by where it died, so the same loss always breaks the same way.
 */
export function wreckPieces(x: number, z: number, h: number, bulk: number): WreckPiece[] {
  const count = 4;
  return Array.from({ length: count }, (_, i) => {
    const way = (i / count) * Math.PI * 2 + (x * 1.3 + z * 0.7);
    const out = (0.9 + 0.5 * Math.abs(Math.sin(x + i * 2.1))) * Math.min(1.6, bulk);
    const vy = 1.5 + Math.abs(Math.sin(z + i)) * 1.5;
    // When it reaches the floor: h + vy t - g t² / 2 = rest; the floor is the one under the place it is thrown to.
    const rest = REST + floorAt(x + Math.cos(way) * out, z + Math.sin(way) * out);
    const land = (vy + Math.sqrt(vy * vy + 2 * GRAVITY * (h - rest))) / GRAVITY;
    return { x, z, h, vx: (Math.cos(way) * out) / land, vz: (Math.sin(way) * out) / land, vy, spin: 4 + i * 1.7, size: bulk * (0.3 + 0.08 * ((i * 7) % 3)), land: Math.min(land, FALL_S * 2), rest };
  });
}

/** Where a piece is `t` s after the loss, and how far it has turned; `gone` once it has sunk out. */
export function pieceAt(p: WreckPiece, t: number): { x: number; y: number; z: number; turn: number; gone: boolean } {
  const k = Math.min(t, p.land);
  const sink = Math.max(0, t - (WRECK_S - SINK_S)) / SINK_S;
  const y = t < p.land ? p.h + p.vy * t - (GRAVITY * t * t) / 2 : p.rest - sink * p.size;
  return { x: p.x + p.vx * k, y: Math.max(y, p.rest - p.size), z: p.z + p.vz * k, turn: p.spin * k, gone: t >= WRECK_S };
}
