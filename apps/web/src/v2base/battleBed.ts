import type { SiegeMoment } from './siegeView.js';

/** How long the bed keeps back for a big moment (s). */
export const BED_DUCK_S = 1.2;
/** The bed with no shot fired: the fleets are closing. */
const CLOSING = 0.2;
/** How fast the fight's thickness is forgotten (s), and how fast the bed follows it. */
const MEMORY_S = 1;
const FOLLOW_S = 0.6;
/** Shots a second at which the bed is halfway to full. */
const HALF = 9;
const WEIGHT: Partial<Record<SiegeMoment['kind'], number>> = { BLOW: 1, SHOT: 1, LOSS: 5, FALL: 8, TRAP: 4, SHATTER: 3, BOLT: 3 };

/**
 * HOW LOUD THE FIGHT'S FAR ROAR IS (owner 2026-12-22; AU-05). It follows how thick the fight is, a shot a step and a loss
 * several, and keeps back while the Command Center goes up, so that blast stands in a clear place.
 */
export class BattleBed {
  private heat = 0;
  private now = 0;
  private ducked = 0;

  /** The bed's loudness after a frame of `delta` s with these moments, 0–1. */
  level(moments: readonly SiegeMoment[], delta: number): number {
    for (const m of moments) this.heat += (WEIGHT[m.kind] ?? 0) / MEMORY_S;
    this.heat *= Math.exp(-delta / MEMORY_S);
    if (moments.some((m) => m.kind === 'FALL' && m.by === 'COMMAND_CENTER')) this.ducked = BED_DUCK_S;
    const want = CLOSING + (1 - CLOSING) * (this.heat / (this.heat + HALF));
    this.now += (want - this.now) * (1 - Math.exp(-delta / FOLLOW_S));
    this.ducked = Math.max(0, this.ducked - delta);
    return this.now * (this.ducked > 0 ? 0.3 : 1);
  }
}
