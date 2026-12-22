import type { SiegeMoment } from './siegeView.js';

/**
 * THE LAST KILL PLAYS SLOWLY (owner 2026-12-22; GF-05: a freeze is the picture's, never the fight's). For half a second
 * the picture runs at a quarter of its pace, then a little fast until it is back with the battle. The engine, the orders
 * and the server's clock know nothing of it: the picture is at most 0.4 s late, and the server takes orders 5 s late.
 */
export const LAST_KILL = { seconds: 0.5, rate: 0.25, catchUp: 1.25, most: 0.4 } as const;

export class SlowMotion {
  private left = 0;
  /** How far the picture is behind the battle now (s). */
  lag = 0;

  start(): void {
    this.left = Math.min(LAST_KILL.seconds, (LAST_KILL.most - this.lag) / (1 - LAST_KILL.rate));
  }

  /** How fast the picture runs over the next `delta` real seconds: 1, the battle's own pace. */
  rate(delta: number): number {
    if (delta <= 0) return 1;
    if (this.left > 0) {
      const slow = Math.min(this.left, delta);
      this.left = this.left - slow < 1e-6 ? 0 : this.left - slow;
      const lost = slow * (1 - LAST_KILL.rate);
      this.lag = Math.min(LAST_KILL.most, this.lag + lost);
      return 1 - lost / delta;
    }
    const back = Math.min(this.lag, delta * (LAST_KILL.catchUp - 1));
    this.lag = this.lag - back < 1e-6 ? 0 : this.lag - back;
    return 1 + back / delta;
  }
}

/** Whether a frame's moments hold the kill that ended the field or the whole battle; `was`, the phase the frame before. */
export function lastKill(was: 'FIELD' | 'SIEGE', now: { phase: 'FIELD' | 'SIEGE'; finished: boolean }, moments: readonly SiegeMoment[]): boolean {
  const over = now.finished || (was === 'FIELD' && now.phase === 'SIEGE');
  return over && moments.some((m) => m.kind === 'LOSS' || m.kind === 'FALL');
}
