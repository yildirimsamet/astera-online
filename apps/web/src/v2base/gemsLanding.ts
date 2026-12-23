import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { COUNT_UP_S, countUp } from '../game-ui/haulCount.js';

/**
 * THE GEM COUNTER WAITS FOR A PAID PACK (owner 2026-12-23, UI-06), as the stores wait for a haul (`haul.ts`). The gems are the
 * commander's before they are shown: while they are being delivered the counter reads what it held without them, and it
 * rolls up as they land. Only the figure waits: they can be spent all the while.
 */
let held = 0;
const listeners = new Set<() => void>();
const set = (next: number): void => {
  if (held === next) return;
  held = next;
  for (const tell of listeners) tell();
};
export const heldGems = (): number => held;
export function holdGems(gems: number): void { set(gems); }
export function releaseGems(): void { set(0); }
const subscribe = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };
export const useHeldGems = (): number => useSyncExternalStore(subscribe, heldGems);

/** The gems as the counter is to show them. A debt is shown as it is, and a pack never takes the figure under nothing. */
export function useLandedGems(gems: number): number {
  const waiting = useHeldGems();
  const before = gems < 0 ? gems : Math.max(0, gems - waiting);
  /** The figure the roll starts from, and how far into it; null while the counter reads the truth. */
  const [roll, setRoll] = useState<{ from: number; seconds: number } | null>(null);
  const shown = useRef<number | null>(null);
  if (waiting > 0) shown.current = before;
  useEffect(() => {
    if (waiting > 0 || shown.current === null) return undefined;
    const from = shown.current;
    shown.current = null;
    const began = performance.now();
    setRoll({ from, seconds: 0 });
    let frame = 0;
    const tick = (at: number): void => {
      const seconds = (at - began) / 1000;
      setRoll(seconds >= COUNT_UP_S ? null : { from, seconds });
      if (seconds < COUNT_UP_S) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); setRoll(null); };
  }, [waiting]);
  // Just let go: until the roll takes over, the figure stays where it was held.
  if (waiting > 0 || shown.current !== null) return shown.current ?? before;
  return roll === null || roll.from >= gems ? gems : countUp(roll.from, gems, roll.seconds);
}
