/**
 * HOW LIGHT FALLS ROUND A BLACK HOLE, worked out once instead of per pixel per frame.
 *
 * A ray's whole path round a still black hole depends on one number: how wide of the centre it was
 * aimed (the impact parameter `b`). So every path fits in one small table: for a ray aimed at `b`,
 * how far from the hole it is after turning through the angle `phi`. The shader reads where a ray
 * crosses the disc with two lookups, which bends the far side of the disc over the hole exactly as
 * gravity does and costs a phone almost nothing.
 *
 * Lengths are in horizon radii. The path obeys u'' = 1.5u² − u with u = 1/r (Schwarzschild).
 */

/** A ray aimed closer than this falls in: the edge of the shadow. */
export const CRITICAL_AIM = (3 * Math.sqrt(3)) / 2;
/** The widest aim the table holds, and the furthest turn: two crossings of the disc. */
export const WIDEST_AIM = 11;
export const FURTHEST_TURN = 2 * Math.PI;

/** The aim held by column `x` (0..1): columns crowd round the critical aim, where paths change fastest. */
export function aimAt(x: number): number {
  const s = 2 * x - 1;
  return s < 0 ? CRITICAL_AIM * (1 - s * s) : CRITICAL_AIM + (WIDEST_AIM - CRITICAL_AIM) * s * s;
}

/** 1/r along one path at `rows` even turns; 1 once it has fallen in, 0 once it has left for good. */
export function lightPath(aim: number, rows: number): Float32Array {
  const out = new Float32Array(rows);
  const steps = 24;
  const h = FURTHEST_TURN / ((rows - 1) * steps);
  const pull = (u: number) => 1.5 * u * u - u;
  let u = 0;
  let v = 1 / Math.max(aim, 1e-3);
  let ended: number | null = null;
  for (let row = 1; row < rows; row++) {
    for (let step = 0; step < steps && ended === null; step++) {
      const k1 = v, l1 = pull(u);
      const k2 = v + h / 2 * l1, l2 = pull(u + h / 2 * k1);
      const k3 = v + h / 2 * l2, l3 = pull(u + h / 2 * k2);
      const k4 = v + h * l3, l4 = pull(u + h * k3);
      u += h / 6 * (k1 + 2 * k2 + 2 * k3 + k4);
      v += h / 6 * (l1 + 2 * l2 + 2 * l3 + l4);
      if (u >= 1) ended = 1;
      else if (u <= 0) ended = 0;
    }
    out[row] = ended ?? u;
  }
  return out;
}

/** The table itself, row by row: aim across, turn down. */
export function lightTable(columns: number, rows: number): Float32Array {
  const table = new Float32Array(columns * rows);
  for (let column = 0; column < columns; column++) {
    const path = lightPath(aimAt(column / (columns - 1)), rows);
    for (let row = 0; row < rows; row++) table[row * columns + column] = path[row] ?? 0;
  }
  return table;
}
