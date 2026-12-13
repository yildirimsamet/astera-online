import { useEffect, useRef, useState } from 'react';
import { settleDoc, type BaseDoc } from '@astera/rules/base2d';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { clearedSince, type Cleared } from './machines.js';

export interface ClearedNow extends Cleared { at: number }
/** How long what it paid stands where it was. */
const SHOW_MS = 2200;

/** THE MOMENT DEBRIS IS CLEARED, seen on this screen (owner 2026-12-03; CoC): what it paid stands where it was. */
export function useCleared(doc: BaseDoc | undefined, moment: number): readonly ClearedNow[] {
  const before = useRef<BaseDoc | null>(null);
  const timers = useRef(new Set<number>());
  const [cleared, setCleared] = useState<readonly ClearedNow[]>([]);
  useEffect(() => () => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current.clear();
  }, []);
  useEffect(() => {
    if (!doc) { before.current = null; return; }
    const now = settleDoc(doc, Math.max(moment, doc.econ.settledAt));
    const fresh = before.current ? clearedSince(before.current, now) : [];
    before.current = now;
    if (fresh.length === 0) return;
    playSound(fresh.some((c) => c.gems > 0) ? 'cargo' : 'build');
    haptic('commit');
    const at = performance.now();
    setCleared((was) => [...was, ...fresh.map((c) => ({ ...c, at }))]);
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      setCleared((was) => was.filter((c) => c.at !== at));
    }, SHOW_MS);
    timers.current.add(id);
  }, [doc, moment]);
  return cleared;
}
