import { useEffect, type ReactNode } from 'react';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { Glyph } from './icons.js';
import type { CssVars } from './style.js';

/** The seal falls this long before it strikes (`gk-goal-seal`). */
export const GOAL_STAMP_HIT_MS = 170;
/** From the seal's fall until the next goal may take the card. */
export const GOAL_STAMP_MS = 900;

/**
 * THE NEXT GOAL (owner 2026-12-26). One wide key between the base's two corner keys: the goal's own picture, what to do,
 * and one line under it: why, or what stands in the way. A done goal is stamped: the seal falls, strikes the plate and stays.
 */
export function GoalCard({ tag, title, line, art, tone = 'self', fill, stamped = false, spoken, onPress }: {
  tag: string;
  title: string;
  /** Why it is worth doing, what is short, or how long it still takes. */
  line: ReactNode;
  art: string;
  /** `action` only while something is to be taken: amber is the Build key's own. `hostile`: no goal, an attack on the base nobody has read yet. */
  tone?: 'self' | 'action' | 'hostile';
  /** 0…1 along the foot: the price saved, or the work done. */
  fill?: number | undefined;
  stamped?: boolean;
  /** Tag, title, reason and state in one sentence for a reader. */
  spoken: string;
  onPress: () => void;
}) {
  useEffect(() => {
    if (!stamped) return undefined;
    const hit = window.setTimeout(() => { playSound('lever'); haptic('thunk'); }, GOAL_STAMP_HIT_MS);
    return () => { window.clearTimeout(hit); };
  }, [stamped]);
  const own = useOwnPress(() => {
    if (stamped) return;
    playSound('tap');
    haptic('tap');
    onPress();
  });
  const done: CssVars = { '--done': `${String(Math.round(Math.min(1, Math.max(0, fill ?? 0)) * 100))}%` };
  return (
    <button type="button" {...OWN_SOUND} className="gk gk-goal" data-tone={tone} aria-label={spoken} {...(stamped ? { 'data-stamped': '', 'aria-disabled': true } : {})}
      onPointerDown={own.onPointerDown} onClick={own.onClick}>
      <img className="gk-goal__art" src={art} alt="" draggable={false} />
      <span className="gk-goal__words">
        <span className="gk-goal__tag">{tag}</span>
        <span className="gk-goal__title">{title}</span>
        <span className="gk-goal__line">{line}</span>
      </span>
      <span className="gk-goal__go" aria-hidden="true"><Glyph id="next" /></span>
      {fill !== undefined && <span className="gk-goal__fill" aria-hidden="true" style={done} />}
      {stamped && <span className="gk-goal__stamp" aria-hidden="true"><Glyph id="check" /></span>}
    </button>
  );
}
