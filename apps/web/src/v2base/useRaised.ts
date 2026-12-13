import { useEffect, useRef, useState } from 'react';
import { settleDoc, type BaseDoc, type BaseItemType } from '@astera/rules/base2d';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { raisedSince } from './machines.js';

export interface Raised { id: string; type: BaseItemType; level: number; at: number }
/** How long the new level stands over the roof. */
const SHOW_MS = 2400;

/** THE MOMENT A BUILDING REACHES ITS LEVEL, seen on this screen (not one found done on opening it). */
export function useRaised(doc: BaseDoc | undefined, moment: number): readonly Raised[] {
  const before = useRef<BaseDoc | null>(null);
  const timers = useRef(new Set<number>());
  const [raised, setRaised] = useState<readonly Raised[]>([]);
  useEffect(() => () => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current.clear();
  }, []);
  useEffect(() => {
    if (!doc) { before.current = null; return; }
    const now = settleDoc(doc, Math.max(moment, doc.econ.settledAt));
    const fresh = before.current ? raisedSince(before.current, now) : [];
    before.current = now;
    if (fresh.length === 0) return;
    playSound('rankup');
    haptic('commit');
    const at = performance.now();
    setRaised((was) => [...was.filter((r) => !fresh.some((f) => f.id === r.id)), ...fresh.map((f) => ({ ...f, at }))]);
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      setRaised((was) => was.filter((r) => r.at !== at));
    }, SHOW_MS);
    timers.current.add(id);
  }, [doc, moment]);
  return raised;
}
