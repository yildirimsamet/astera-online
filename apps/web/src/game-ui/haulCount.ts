import { useEffect, useRef, useState } from 'react';

/** A haul figure takes this long to roll to its new value (owner 2026-12-06). */
export const COUNT_UP_S = 0.9;

/** The figure `seconds` into a roll from `from` to `to`: it moves fast first and settles (ease-out cubic), in whole numbers. */
export function countUp(from: number, to: number, seconds: number): number {
  const k = Math.min(1, Math.max(0, seconds / COUNT_UP_S));
  return Math.round(from + (to - from) * (1 - (1 - k) ** 3));
}

/**
 * A figure that rolls to each new value, small ones too (unlike the status bar's `useCountUp`, which skips trickles: a haul
 * grows in hits and every hit should be seen). The first value shows as it is; a new one rolls from what is on screen.
 */
export function useHaulCount(value: number): number {
  const [shown, setShown] = useState(value);
  const on = useRef(value);
  useEffect(() => {
    const from = on.current;
    if (from === value) return undefined;
    const began = performance.now();
    let frame = 0;
    const tick = (now: number): void => {
      const seconds = (now - began) / 1000;
      on.current = countUp(from, value, seconds);
      setShown(on.current);
      if (seconds < COUNT_UP_S) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); };
  }, [value]);
  return shown;
}
