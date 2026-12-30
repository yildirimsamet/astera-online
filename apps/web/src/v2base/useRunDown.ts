import { useEffect, useRef, useState } from 'react';
import { COUNT_UP_S, countUp } from '../game-ui/haulCount.js';

/**
 * THE END OF A RUNNING JOB, AS IT IS SHOWN. Something took time off it (a clan mate's help, a film watched): the end runs
 * down to its new place, so the bar is seen to move and does not jump. A later end is another job's and stands at once.
 * `id`: whose job it is; another thing's end is never run from.
 */
export function useRunDown(id: string, endsAt: number | null): number | null {
  const on = useRef({ id, endsAt });
  const [shown, setShown] = useState(on.current);
  useEffect(() => {
    const from = on.current.id === id ? on.current.endsAt : null;
    const put = (at: number | null): void => { on.current = { id, endsAt: at }; setShown(on.current); };
    if (from === null || endsAt === null || endsAt >= from) { put(endsAt); return undefined; }
    const began = performance.now();
    let frame = 0;
    const tick = (now: number): void => {
      const seconds = (now - began) / 1000;
      put(countUp(from, endsAt, seconds));
      if (seconds < COUNT_UP_S) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); };
  }, [id, endsAt]);
  return shown.id !== id || shown.endsAt === null || endsAt === null ? endsAt : Math.max(shown.endsAt, endsAt);
}
