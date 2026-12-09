import { useEffect } from 'react';

/*
  THE HEIGHT THE GAME HAS ON SCREEN (owner phone playtest 2026-11-18, item 23). In a phone browser the
  foot of the game sometimes lay under the browser's bottom bar, out of reach: the page had taken the
  height it would have with the bars hidden. The window's inner height is the page's real height, so it
  is kept on the root as `--app-h`, and every full screen is drawn in it (`h-dvh` reads it, `100dvh`
  only stands in before it is known). On a cold start the bar can come in with no resize event at all
  (owner 2026-12-09 S6: the dock lay under Brave's bar until a reload), so the height is also looked at
  every half second; it is written only when it changed.
*/
export function watchAppHeight(win: Window = window): () => void {
  const root = win.document.documentElement;
  let written = 0;
  const write = (): void => {
    if (win.innerHeight === written) return;
    written = win.innerHeight;
    root.style.setProperty('--app-h', `${String(written)}px`);
  };
  write();
  const look = win.setInterval(write, 500);
  const events = ['resize', 'orientationchange', 'pageshow'] as const;
  for (const event of events) win.addEventListener(event, write);
  win.visualViewport?.addEventListener('resize', write);
  return () => {
    win.clearInterval(look);
    for (const event of events) win.removeEventListener(event, write);
    win.visualViewport?.removeEventListener('resize', write);
    root.style.removeProperty('--app-h');
  };
}

let screens = 0;

/** While a game screen is up the page itself never scrolls, so the browser's bars never slide away and back. */
export function useAppScreen(): void {
  useEffect(() => {
    const root = document.documentElement;
    screens += 1;
    root.setAttribute('data-app-screen', '');
    return () => {
      screens -= 1;
      if (screens === 0) root.removeAttribute('data-app-screen');
    };
  }, []);
}
