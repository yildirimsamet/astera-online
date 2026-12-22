import { useEffect, useState } from 'react';

/** How long the battle's picture stays after it is over, for the cargo rocket to light up and climb away (`liftoffAt`). */
export const LIFTOFF_HOLD_MS = 3200;
/** A battle that ended on the field has no rocket: only its last blast is waited for (owner 2026-12-22: 3 s of an empty field). */
export const FIELD_HOLD_MS = 1200;

/** True once `over` has been true for as long as its last picture takes: the rocket's climb, or without one the last blast. */
export function useLiftoffHold(over: boolean, rocket = true): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!over) { setHeld(false); return; }
    const timer = window.setTimeout(() => { setHeld(true); }, rocket ? LIFTOFF_HOLD_MS : FIELD_HOLD_MS);
    return () => { window.clearTimeout(timer); };
  }, [over, rocket]);
  return held;
}
