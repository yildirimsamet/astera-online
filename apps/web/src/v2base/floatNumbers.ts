/**
 * REPAIR NUMBERS (owner 2026-12-06): on every heal a "+N" rises 0.8 tile over the healed ship in 0.9 s and fades; six at
 * most, the oldest going first. Pure: `SiegeLayer` draws them.
 */
/** `h`: the height of the hull it rises from (the old fixed `SHIP_H + 0.7` floated inside the higher ships). */
export interface Float { x: number; y: number; h?: number; text: string; born: number }

export const FLOAT_S = 0.9;
export const FLOAT_RISE = 0.8;
export const FLOAT_MOST = 6;

/** The list with `f` added, the newest six kept. */
export const addFloat = (list: readonly Float[], f: Float): Float[] => [...list, f].slice(-FLOAT_MOST);

/** How far up it is and how clear, `now` seconds on the clock it was born on; null when it is gone (or not yet born). */
export function floatAt(f: Float, now: number): { rise: number; alpha: number } | null {
  const age = now - f.born;
  if (age < 0 || age >= FLOAT_S) return null;
  const k = age / FLOAT_S;
  // It climbs steadily, stays clear for the first half, then fades.
  return { rise: FLOAT_RISE * k, alpha: k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5 };
}
