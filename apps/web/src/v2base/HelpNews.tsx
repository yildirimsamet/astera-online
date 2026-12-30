import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { serverNow } from '../lib/clock.js';
import { useToast } from '../ui/Toast.js';
import { useV2Base } from './baseQuery.js';
import { GATHER_MS, helpLine, readHelpSeen, unseenHelps, writeHelpSeen } from './helpNews.js';

/**
 * A MATE'S HELP IS TOLD IN THE GAME (owner 2026-12-29): one line for all that came since the last one, on entering and while
 * playing, where the game says its other news. No push, no chat, no log. `ready`: nothing else has the screen; `covered`: a
 * battle or another full screen took it, and the line goes with it. An open dialog or sheet is waited for as well.
 */
export function HelpNews({ ready, covered, onBuilding }: { ready: boolean; covered: boolean; onBuilding: (id: string) => void }) {
  const { t, i18n } = useTranslation();
  const say = useToast();
  const helps = useV2Base().data?.helpNews;
  const seen = useRef(readHelpSeen());
  const takeBack = useRef<(() => void) | null>(null);
  const opener = useRef(onBuilding);
  opener.current = onBuilding;
  useEffect(() => {
    if (!helps) return;
    const told = (at: number) => { seen.current = at; writeHelpSeen(at); };
    // A phone that has no mark cannot tell what was told on another: it begins from now, so nothing is told twice.
    if (seen.current === null) { told(Math.max(serverNow(), ...helps.map((h) => h.at))); return; }
    const fresh = unseenHelps(helps, seen.current);
    if (!ready || fresh.length === 0) return;
    // Each help that comes meanwhile begins the wait again.
    const timer = window.setInterval(() => {
      if (document.querySelector('[role="dialog"]')) return;
      window.clearInterval(timer);
      told(Math.max(...fresh.map((h) => h.at)));
      const [first, ...rest] = [...new Set(fresh.map((h) => h.building))];
      takeBack.current = say(helpLine(t, i18n.language, fresh), 'info',
        { long: true, onPress: first !== undefined && rest.length === 0 ? () => { opener.current(first); } : undefined });
    }, GATHER_MS);
    return () => { window.clearInterval(timer); };
  }, [helps, ready, say, t, i18n.language]);
  useEffect(() => { if (covered) { takeBack.current?.(); takeBack.current = null; } }, [covered]);
  return null;
}
