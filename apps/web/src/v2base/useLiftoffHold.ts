import { useEffect, useState } from 'react';

/** How long the battle's picture stays after it is over, for the cargo rocket to light up and climb away (`liftoffAt`). */
export const LIFTOFF_HOLD_MS = 3200;

/** True once `over` has been true for `LIFTOFF_HOLD_MS`: the end screen waits for the rocket. */
export function useLiftoffHold(over: boolean): boolean {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!over) { setHeld(false); return; }
    const timer = window.setTimeout(() => { setHeld(true); }, LIFTOFF_HOLD_MS);
    return () => { window.clearTimeout(timer); };
  }, [over]);
  return held;
}
