import { useProgress } from '@react-three/drei';
import { useEffect, useRef, useState } from 'react';
import { DustCurtain } from '../game-ui/index.js';

/** Quiet loading this long means the field is drawn (one picture's load can start the next). */
export const SCENE_SETTLE_MS = 300;
/** Never keep a battle covered longer than this, whatever is still loading. */
export const SCENE_HOLD_MS = 5000;

/** True once `active` has stayed false for the settle time, or the hold limit has passed; then it stays true. */
export function useSettled(active: boolean): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready) return;
    const hold = window.setTimeout(() => { setReady(true); }, SCENE_HOLD_MS);
    return () => { window.clearTimeout(hold); };
  }, [ready]);
  useEffect(() => {
    if (ready || active) return;
    const settle = window.setTimeout(() => { setReady(true); }, SCENE_SETTLE_MS);
    return () => { window.clearTimeout(settle); };
  }, [active, ready]);
  return ready;
}

/**
 * The dust over a field being arrived at, parting once three.js has stopped loading its pictures.
 * Mount it with the scene, so the wait starts when the scene does. `onReady` is told once, as it parts.
 */
export function ArrivalCurtain({ onReady }: { onReady?: () => void }) {
  const ready = useSettled(useProgress((s) => s.active));
  const told = useRef(false);
  useEffect(() => {
    if (!ready || told.current) return;
    told.current = true;
    onReady?.();
  }, [ready, onReady]);
  return <DustCurtain ready={ready} />;
}
