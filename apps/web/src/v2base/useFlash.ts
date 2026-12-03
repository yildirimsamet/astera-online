import { useCallback, useEffect, useState } from 'react';

/** Something shown for a moment (the red zone after a refused drop): on, and what turns it on again. */
export function useFlash(ms: number): [boolean, () => void] {
  const [shots, setShots] = useState(0);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (shots === 0) return;
    setOn(true);
    const id = setTimeout(() => { setOn(false); }, ms);
    return () => { clearTimeout(id); };
  }, [shots, ms]);
  return [on, useCallback(() => { setShots((n) => n + 1); }, [])];
}
