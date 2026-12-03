import { useEffect, useRef } from 'react';
import { useBaseGame } from './baseGame.js';

/** The galaxy's selection while the base is on screen: a new one is shown on the galaxy, an old one is put away on arrival. */
export function useBaseFocus(focus: string | null, close: () => void): void {
  const game = useBaseGame();
  const onBase = game?.onBase === true;
  const was = useRef({ focus, onBase });
  const away = useRef(close);
  away.current = close;
  useEffect(() => {
    const before = was.current;
    was.current = { focus, onBase };
    if (!onBase || focus === null) return;
    if (!before.onBase) away.current();
    else if (focus !== before.focus) game.toGalaxy();
  }, [focus, onBase, game]);
}
