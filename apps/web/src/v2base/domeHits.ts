/**
 * WHERE A GUARDIAN'S DOME IS STRUCK (owner 2026-12-22, GF-15). In the siege several domes stood over one another and hid
 * the ships under them. Now its shell is a trace over a ring of plates along the deck, and the plates a shot stops on light up.
 */
export interface DomeHit { x: number; y: number; /** When the round arrives (s, the drawing clock's). */ at: number }

/** How long the struck plates stay lit (s). */
export const DOME_HIT_S = 0.45;
/** How near a dome's edge a stop has to be to be its own (tiles): the Guardian moves while the round flies. */
const NEAR = 1.5;

/** The newest strike still lit on a dome: the way to it from the middle and how bright, 1–0; null, none. */
export function domeStrike(hits: readonly DomeHit[], dome: { x: number; y: number; dome: number }, now: number): { x: number; z: number; power: number } | null {
  let best: { x: number; z: number; power: number } | null = null;
  for (const h of hits) {
    const power = 1 - (now - h.at) / DOME_HIT_S;
    if (h.at > now || power <= 0 || (best && best.power >= power)) continue;
    const dx = h.x - dome.x, dy = h.y - dome.y, d = Math.hypot(dx, dy);
    if (d === 0 || Math.abs(d - dome.dome) > NEAR) continue;
    best = { x: dx / d, z: dy / d, power };
  }
  return best;
}
