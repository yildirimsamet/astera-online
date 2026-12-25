import { useEffect, useRef } from 'react';
import { canShareFilm } from '../../platform/battleShare.js';
import { sentBeforeStart } from './sentPost.js';
import { useBattleShare } from './useBattleShare.js';

/** Android may close the game while X is in front: opened again soon after, it goes on where the commander left, at the post's link. */
export function useShareReturn(ready: boolean, onLink: () => void): void {
  const open = useBattleShare().data?.open === true;
  const asked = useRef(false);
  useEffect(() => {
    if (!ready || !open || asked.current) return;
    asked.current = true;
    if (canShareFilm() && sentBeforeStart()) onLink();
  }, [ready, open, onLink]);
}
