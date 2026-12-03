import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { dropPoint } from './baseView.js';
import type { Point } from './CameraRig.js';
import { Hush } from './dropFeel.js';
import { dropAt, type DropAnswer, type LiveRaid } from './liveRaid.js';
import { refusalKey } from './names.js';
import { useFlash } from './useFlash.js';

/** The red zone stays this long after a drop that was refused over it. */
const RED_MS = 1500;

/**
 * A FINGER THAT DROPS SHIPS (GF-03 every input answers at once; AU-02). Each ship that goes ticks and buzzes; one
 * that cannot says why once, in red over the field, and shows the red zone.
 */
export function useDrops(session: () => LiveRaid | null, onDropped: (answer: Extract<DropAnswer, { ok: true }>) => void): {
  drop: (at: Point) => void; word: { id: number; text: string } | null; say: (code: string) => void; red: boolean;
} {
  const { t } = useTranslation();
  const hush = useMemo(() => new Hush(), []);
  const [word, setWord] = useState<{ id: number; text: string } | null>(null);
  const [red, showRed] = useFlash(RED_MS);
  const dropped = useRef(onDropped);
  dropped.current = onDropped;
  const say = useCallback((code: string) => {
    if (!hush.heard(code, performance.now())) return;
    playSound('refuse');
    haptic('warn');
    if (code === 'RED_ZONE') showRed();
    setWord((was) => ({ id: (was?.id ?? 0) + 1, text: t(`base2.refuse.${refusalKey(code)}`, { km: '' }) }));
  }, [hush, showRed, t]);
  const drop = (at: Point) => {
    const live = session();
    if (!live) return;
    const { x, y } = dropPoint(at.wx, at.wz);
    const answer = dropAt(live, x, y);
    if (!answer.ok) { say(answer.code); return; }
    playSound('launch');
    playSound('tick', { key: 'drop' });
    haptic('tap');
    setWord(null);
    dropped.current(answer);
  };
  return { drop, word, say, red };
}
