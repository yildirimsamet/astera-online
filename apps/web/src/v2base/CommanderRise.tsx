import { useCallback, useEffect, useState } from 'react';
import { LevelBadge } from '../game-ui/index.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';

/*
  VFX brief (the Commander Ship gains a level, design audit A1, 2026-12-30):
  - What happens: the ship's old rank plate stands before it on the plinth; the new one, heavier, drops and knocks it off. The
    blow throws sparks off the metal and dust off the plinth, and the ship over it takes the shock and settles.
  - From the library: the kit's own level plate (`LevelBadge`), dust `sck-smoke-8x8` and sparks `impact-spark-3x3`, in the
    clan's new level's own fall (`.gk-rankup__*`).
  - Why it tells this event: a level is a rank plate, and the old one leaves for good; the figures it raised roll after it.
*/
/** The new plate touches the plinth (`.gk-rankup__new`); the figures roll (`ROLL_S`); the plate goes to its corner. */
const PHASES = { strike: { ms: 620, next: 'count' }, count: { ms: 1_100, next: 'home' }, home: { ms: 380, next: null } } as const;
export const ROLL_S = 0.95;
export type RisePhase = keyof typeof PHASES;

/**
 * A LEVEL GAINED ON THIS SHEET (UI-07, UI-08): the same family as `CommanderWon`, smaller, on the sheet itself. `ask` when
 * the level is bought; the moment plays once the base holds it, so a refused one has none. `from`: the level it was.
 */
export function useRise(level: number): { from: number | null; phase: RisePhase | null; ask: () => void; skip: () => void } {
  const [asked, setAsked] = useState<number | null>(null);
  const [step, setStep] = useState<RisePhase>('strike');
  const from = asked !== null && level > asked ? asked : null;
  const phase = from === null ? null : step;
  const skip = useCallback(() => { setAsked(null); }, []);
  useEffect(() => {
    if (phase === null) return undefined;
    if (phase === 'count') { playSound('landHeavy'); haptic('thunk'); }
    if (phase === 'home') playSound('rankup');
    const { ms, next } = PHASES[phase];
    const timer = window.setTimeout(() => { if (next === null) skip(); else setStep(next); }, ms);
    return () => { window.clearTimeout(timer); };
  }, [phase, skip]);
  return { from, phase, ask: () => { setAsked(level); setStep('strike'); }, skip };
}

/** How far the figures have rolled, 0 to 1: fast first, then it settles. Still at 0 until `on`. */
export function useRoll(on: boolean): number {
  const [share, setShare] = useState(0);
  useEffect(() => {
    if (!on) return undefined;
    const began = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const k = Math.min(1, Math.max(0, (now - began) / 1000 / ROLL_S));
      setShare(1 - (1 - k) ** 3);
      if (k < 1) frame = requestAnimationFrame(tick);
    });
    return () => { cancelAnimationFrame(frame); setShare(0); };
  }, [on]);
  return share;
}

/** The two rank plates before the ship, over `UnitStage`. */
export function RisePlates({ from, to }: { from: number; to: number }) {
  return (
    <div className="gk-crise__plates" aria-hidden="true">
      <span className="gk-rankup__old"><LevelBadge level={from} /></span>
      <span className="gk-rankup__dust" /><span className="gk-rankup__dust" data-side="right" />
      <span className="gk-rankup__new"><LevelBadge level={to} /></span>
      <span className="gk-rankup__spark" />
    </div>
  );
}
