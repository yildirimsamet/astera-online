import { useEffect, useState } from 'react';
import type { LiveRaid } from './liveRaid.js';
import { FLEE_HOLD_MS, fieldBeaten } from './motherShip.js';

/** How long the battle's picture stays after it is over, for the cargo rocket to light up and climb away (`liftoffAt`). */
export const LIFTOFF_HOLD_MS = 3200;
/** A battle that ended on the field has no rocket: only its last blast is waited for (owner 2026-12-22: 3 s of an empty field). */
export const FIELD_HOLD_MS = 1200;

/** What flies off when a battle ends: the cargo rocket of a won field, the mother ship of a beaten pirate fleet, or nothing. */
export type Leaving = 'ROCKET' | 'MOTHER_SHIP' | null;
export const leavingOf = (live: Pick<LiveRaid, 'battle'> | null): Leaving =>
  ((live?.battle?.siegeAt ?? -1) >= 0 ? 'ROCKET' : live && fieldBeaten(live) ? 'MOTHER_SHIP' : null);
const HOLD_MS = { ROCKET: LIFTOFF_HOLD_MS, MOTHER_SHIP: FLEE_HOLD_MS } as const;

/** True once `over` has been true for as long as its last picture takes: what flies off, or without it the last blast. */
export function useLiftoffHold(over: boolean, leaving: Leaving = 'ROCKET'): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!over) { setHeld(false); return; }
    const timer = window.setTimeout(() => { setHeld(true); }, leaving ? HOLD_MS[leaving] : FIELD_HOLD_MS);
    return () => { window.clearTimeout(timer); };
  }, [over, leaving]);
  return held;
}
