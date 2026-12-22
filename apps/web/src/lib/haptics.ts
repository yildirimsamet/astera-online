import { useSyncExternalStore } from 'react';

/**
 * Touch feedback.
 *
 * The cheapest dopamine in mobile gaming and the one most often skipped on the
 * web: a purchase that only changes a number feels like filing a form, and the
 * same purchase with 12ms of vibration feels like it happened. Ignored silently on
 * desktop and on iOS Safari, which is fine — it is reinforcement, never the signal
 * itself.
 */
export type Weight = 'tap' | 'commit' | 'warn' | 'thunk' | 'rumble' | 'warp' | 'quake';

const PATTERN: Record<Weight, number | number[]> = {
  tap: 10,
  commit: [14, 30, 22],
  warn: [30, 40, 30],
  /** A breaker landing home: one hard knock and the latch behind it. */
  thunk: [38, 28, 14],
  /** A furnace catching. */
  rumble: [18, 24, 26, 20, 34, 18, 48],
  /** A Command Center going up: its four blasts, on the beat of `CORE_CHAIN` (siegeFx). */
  quake: [70, 270, 45, 215, 45, 215, 80],
  /** Spooling up, then the drop out of the jump. */
  warp: [8, 30, 10, 26, 12, 20, 16, 14, 90],
};

/** On until the player turns it off, and remembered on this device like the sound (owner 2026-12-22). */
const KEY = 'astera.haptics';
let enabled = ((): boolean => {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
})();
const listeners = new Set<() => void>();
const subscribe = (notify: () => void): (() => void) => { listeners.add(notify); return () => { listeners.delete(notify); }; };

export const hapticsEnabled = (): boolean => enabled;
export const useHapticsEnabled = (): boolean => useSyncExternalStore(subscribe, hapticsEnabled, () => true);
export function setHapticsEnabled(next: boolean): void {
  enabled = next;
  try { localStorage.setItem(KEY, next ? 'on' : 'off'); } catch { /* The switch still works for this session. */ }
  for (const notify of listeners) notify();
}

/** Whether this device has vibration at all: without it there is nothing to switch. A computer's browser has the call but no touch. */
export const canVibrate = (): boolean => typeof navigator !== 'undefined' && 'vibrate' in navigator && navigator.maxTouchPoints !== 0;

export function haptic(weight: Weight = 'tap'): void { vibrate(PATTERN[weight]); }

/** When the vibration now playing ends (`performance.now()`). */
let until = 0;

/**
 * Every vibration in the game goes through here, so the player's switch holds for all of them. A new one ends the one
 * playing, so a short one never starts over a longer: the star won 30 ms later cut the Command Center's fall to nothing.
 */
export function vibrate(pattern: number | number[]): void {
  if (!enabled || !canVibrate()) return;
  const end = performance.now() + [pattern].flat().reduce((sum, ms) => sum + ms, 0);
  if (end < until) return;
  until = end;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Some browsers expose vibrate and then refuse it. Not worth a line of UI.
  }
}
