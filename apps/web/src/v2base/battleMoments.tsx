import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BANNER_MS, BattleBanner, nextWordId, starRate } from '../game-ui/index.js';
import type { SiegeTeam } from '@astera/rules/siege2d';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import type { Shot } from './battleShot.js';
import { cameraCue, fleetMet } from './battleView.js';

/** The win is read before the siege is named. */
export const FIELD_WON_MS = 1700;
/** The word and its toll wait for the last blast, which plays slowly (`LAST_KILL`), to be seen first. */
const AFTER_BLAST_S = 0.35;
/** A siege this many ticks old was come back to, not won just now. */
const FRESH_TICKS = 60;

export interface OpeningWord { id: number; key: 'fieldWon' | 'siege' }

interface Watched { phase: 'FIELD' | 'SIEGE'; tick: number; siegeAt: number; field: { ships: readonly { team: SiegeTeam }[] } }

/**
 * THE FIELD WON, THEN THE SIEGE (owner 2026-12-22, UI-08): the win is told and tolled, then the siege is named. The camera
 * goes to the base at once, once (owner 2026-12-31: waiting on the empty field it missed the cargo rocket's landing; owner
 * 2026-12-09 R5: after that it is the player's). Where no fleet stood on the field nothing was won: the siege is named at once.
 */
export function useSiegeOpening(shoot: (shot: Shot) => void): { observe: (b: Watched) => void; word: OpeningWord | null } {
  const [word, setWord] = useState<OpeningWord | null>(null);
  const opened = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => { window.clearTimeout(timer.current); }, []);
  const observe = useCallback((b: Watched) => {
    if (cameraCue(b, opened.current) !== 'SIEGE') return;
    opened.current = true;
    shoot('SIEGE');
    const siege = () => { setWord({ id: nextWordId(), key: 'siege' }); };
    if (!fleetMet(b) || b.tick - b.siegeAt > FRESH_TICKS) { siege(); return; }
    playSound('fieldWon', { delay: AFTER_BLAST_S });
    haptic('commit');
    setWord({ id: nextWordId(), key: 'fieldWon' });
    timer.current = window.setTimeout(siege, FIELD_WON_MS);
  }, [shoot]);
  return { observe, word };
}

/** The banners of a battle's screen: the field won, and each star. Outside the HUD, which leaves before the last star has been seen. */
export function BattleBanners({ opening, score }: { opening: OpeningWord | null; score: Score | null }) {
  const { t } = useTranslation();
  return (
    <div className="v2-battle__banner">
      <BattleBanner banner={opening?.key === 'fieldWon' ? { id: opening.id, text: t('base2.battle.fieldWon') } : null} />
      <StarBanner score={score} />
    </div>
  );
}

interface Score { percent: number; stars: number }

/** What won the newest star; null when none was won. The Command Center's is named first when two come at once. */
export function starWon(was: Score, now: Score): 'starHalf' | 'starCore' | 'starAll' | null {
  if (now.stars <= was.stars) return null;
  if (now.percent >= 100) return 'starAll';
  const half = was.percent < 50 && now.percent >= 50 ? 1 : 0;
  return now.stars - was.stars > half ? 'starCore' : 'starHalf';
}

/** A star won in the battle: stamped large with its reason, then flown into the score (`BattleScore`, which waits for it). */
export function StarBanner({ score }: { score: Score | null }) {
  const { t } = useTranslation();
  const [was, setWas] = useState(score);
  const [won, setWon] = useState<{ id: number; key: 'starHalf' | 'starCore' | 'starAll'; star: number } | null>(null);
  if (score && (score.stars !== was?.stars || score.percent !== was.percent)) {
    setWas(score);
    const key = was && starWon(was, score);
    if (key) setWon({ id: nextWordId(), key, star: score.stars });
  }
  useEffect(() => {
    if (!won) return;
    playSound('starWon', { rate: starRate(won.star) });
    haptic('commit');
    const gone = window.setTimeout(() => { setWon(null); }, BANNER_MS);
    return () => { window.clearTimeout(gone); };
  }, [won]);
  return <BattleBanner banner={won && { id: won.id, text: t(`base2.battle.${won.key}`), star: won.star }} />;
}
