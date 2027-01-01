import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { RaidLogEntry } from '../api/v2Schemas.js';
import { Dialog, GameButton, Glyph, StatPlaque, starRate } from '../game-ui/index.js';
import type { CssVars } from '../game-ui/style.js';
import { compact, full } from '../lib/format.js';
import { haptic } from '../lib/haptics.js';
import { observe } from '../lib/playerAnalytics/runtime.js';
import { PLAY_STORE } from '../lib/publisherPages.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { runtime } from '../platform/runtime.js';
import { FRONT_DOOR_ART, RESOURCE_ART, V2_ART } from '../ui/assets.js';
import { markRateAsked, markRateWent, rateDue, rateFigures } from './rateAsk.js';

/*
  VFX brief (owner 2027-01-01):
  - What happens: the fleet that has just won climbs over the home world into the sunrise, its drives burning. Five gold star
    plates are struck onto the sky before it one by one; each blow throws sparks, and the last and heaviest shakes the picture.
  - From the library: the front door's painted world, hulls and exhaust (`frontdoor/*.webp`), the battle's own star plate
    (`V2_ART.star`), sparks `impact-spark-3x3`.
  - Why it tells this event: it is the star a won battle is paid in, so the row reads as the victory going on, not as a form.
*/
/** The base stands calm this long before the question comes, so it never lands on a moving finger. */
export const RATE_PAUSE_MS = 1_500;
/** A press this soon was meant for the base under it. */
const GUARD_MS = 400;
const STARS = [1, 2, 3, 4, 5] as const;
const FIRST_STAR_MS = 420;
/** Longer than the star's own sound waits between two of its kind (`COOLDOWN.starWon`). */
const STAR_STEP_MS = 210;
const struckAt = (i: number): CssVars => ({ '--at': `${String(FIRST_STAR_MS + i * STAR_STEP_MS)}ms` });
const SHIPS = ['escortLeft', 'escortRight', 'flagship'] as const;

/**
 * THE QUESTION FOR A RATING (`rateAsk.ts` picks the moment). The stars are a picture, never a choice: a press anywhere on it
 * goes where the key goes, the same store page for everyone, and nothing here asks how many (Google's in-app review guide).
 */
export function RateAsk({ log, now, calm }: { log: readonly RaidLogEntry[]; now: number; /** Nothing else speaks on the base. */ calm: boolean }) {
  const [told, setTold] = useState<{ wins: number; loot: number } | null>(null);
  const latest = useRef({ log, now });
  latest.current = { log, now };
  const due = told === null && calm && runtime() === 'android' && rateDue(log, now);
  useEffect(() => {
    if (!due) return undefined;
    const timer = window.setInterval(() => {
      // A window the base does not know of (paid gems landing, the settings) is let finish first.
      if (document.querySelector('[role="dialog"]')) return;
      const seen = latest.current;
      // The question about alerts may have taken the visit in the meantime.
      if (!rateDue(seen.log, seen.now)) return;
      markRateAsked(seen.now);
      observe('surface_visible', { surface: 'rate_ask' }, 'live');
      setTold(rateFigures(seen.log));
    }, RATE_PAUSE_MS);
    return () => { window.clearInterval(timer); };
  }, [due]);
  if (told === null) return null;
  const close = (code: 'store' | 'later'): void => {
    if (code === 'store') markRateWent();
    observe('surface_closed', { surface: 'rate_ask', code }, 'live');
    setTold(null);
  };
  return createPortal(<RateDialog {...told} onStore={() => { close('store'); }} onLater={() => { close('later'); }} />, document.body);
}

export function RateDialog({ wins, loot, onStore, onLater }: { wins: number; loot: number; onStore: () => void; onLater: () => void }) {
  const { t } = useTranslation();
  const opened = useRef(performance.now());
  useEffect(() => {
    const blows = STARS.map((star, i) => window.setTimeout(() => {
      playSound('starWon', { rate: starRate(star) });
      haptic(star === STARS.length ? 'thunk' : 'tap');
    }, FIRST_STAR_MS + i * STAR_STEP_MS));
    return () => { for (const blow of blows) window.clearTimeout(blow); };
  }, []);
  // A real link: the app's own shell hands it to the Play Store, as it does the one of `UpdateRequired`.
  const store = {
    href: PLAY_STORE, target: '_blank', rel: 'noopener noreferrer',
    onClick: (e: { preventDefault: () => void }) => {
      if (performance.now() - opened.current < GUARD_MS) { e.preventDefault(); return; }
      playSound('confirm');
      haptic('commit');
      onStore();
    },
  };
  return (
    <Dialog ribbon={t('base2.rate.title')} tone="good" onBack={onLater} actions={<>
      <a {...store} {...OWN_SOUND} className="gk-btn gk-btn--action gk-btn--wide v2-rate__go">
        <span className="gk-btn__glyph"><Glyph id="star" /></span>
        <span className="grid justify-items-center gap-0.5"><span>{t('base2.rate.go')}</span><span className="gk-btn__detail">{t('base2.rate.how')}</span></span>
      </a>
      <GameButton tone="ghost" wide onPress={onLater}>{t('base2.ask.no')}</GameButton>
    </>}>
      <a {...store} className="v2-rate" data-rate-ask tabIndex={-1} aria-hidden="true">
        <img className="v2-rate__world" src={FRONT_DOOR_ART.world} alt="" draggable={false} />
        {SHIPS.map((ship) => (
          <span key={ship} className="v2-rate__ship" data-ship={ship}><span>
            <img src={FRONT_DOOR_ART[ship]} alt="" draggable={false} />
            <img className="gk-frontdoor__fire" src={FRONT_DOOR_ART[`${ship}Fire`]} alt="" draggable={false} />
          </span></span>
        ))}
        <span className="v2-rate__stars">
          {STARS.map((star, i) => (
            <span key={star} style={struckAt(i)}><img src={V2_ART.star} alt="" draggable={false} /></span>
          ))}
        </span>
      </a>
      <div className="v2-rate__figures">
        <StatPlaque art={V2_ART.victory} label={t('base2.rate.wins')} value={full(wins)} />
        {loot > 0 && <StatPlaque art={RESOURCE_ART.alloy} label={t('base2.rate.loot')} value={compact(loot)} />}
      </div>
      <p className="v2-rate__why">{t('base2.rate.body')}</p>
    </Dialog>
  );
}
