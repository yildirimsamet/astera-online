import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { haptic } from '../lib/haptics.js';
import { full } from '../lib/format.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { V2_ART } from '../ui/assets.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { Medal, type Place } from '../ui/Medal.js';
import { Glyph } from './icons.js';

/** The gems a place pays, beside who holds it; nothing for a place that pays none. */
export function GemPrize({ gems }: { gems: number }) {
  const { t } = useTranslation();
  if (gems <= 0) return null;
  return (
    <span className="gk-gemprize gk-num" data-gems={gems}>
      <img src={V2_ART.gem} alt="" draggable={false} />{full(gems)}<span className="sr-only">{` ${t('skins.gemsTab')}`}</span>
    </span>
  );
}

export interface PodiumSpot {
  id: string;
  /** The whole place in one line, for who cannot see it. */
  spoken: string;
  /** What stands on the step, at that many pixels. */
  art: (size: number) => ReactNode;
  name: string;
  /** Beside what stands there: a mark worn. */
  mark?: ReactNode;
  score: ReactNode;
  gems: number;
  self?: boolean;
  /** What a press on the place opens. */
  press?: { label: string; onPress: () => void };
}

const PLACES: readonly Place[] = [1, 2, 3];
const ART_PX: Readonly<Record<Place, number>> = { 1: 66, 2: 52, 3: 52 };

/**
 * THE FIRST THREE OF A RANKING on the painted steps of the hangar (`kit/podium.webp`): the gold step in the middle, silver
 * left, bronze right. A step nobody holds stays in sight with what it pays.
 */
export function Podium({ label, spots, free }: { label: string; spots: readonly PodiumSpot[]; free: { word: string; gems: readonly number[] } }) {
  return (
    <ol className="gk-podium" aria-label={label}>
      {PLACES.map((place) => {
        const spot = spots[place - 1];
        return (
          <li key={spot?.id ?? place} className="gk-podium__spot" data-place={place} {...(spot?.self ? { 'aria-current': 'true' as const } : {})}>
            {spot ? <Taken spot={spot} place={place} /> : (
              <>
                <Coin place={place} />
                <div className="gk-podium__face"><span className="gk-podium__free">{free.word}</span><GemPrize gems={free.gems[place - 1] ?? 0} /></div>
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}

const Coin = ({ place }: { place: Place }) => <span className="gk-podium__coin"><Medal place={place} size={24} /></span>;

function Taken({ spot: { spoken, art, name, mark, score, gems, press }, place }: { spot: PodiumSpot; place: Place }) {
  const own = useOwnPress(() => { playSound('tap'); haptic('tap'); press?.onPress(); });
  return (
    <>
      <span className="sr-only">{spoken}</span>
      <div className="gk-podium__art" aria-hidden="true">{art(ART_PX[place])}</div>
      {mark && <span className="gk-podium__mark">{mark}</span>}
      <Coin place={place} />
      <div className="gk-podium__face" data-rank={place}>
        <span className="gk-podium__name" aria-hidden="true">{name}</span>
        <span className="gk-podium__score" aria-hidden="true">{score}</span>
        <GemPrize gems={gems} />
      </div>
      {press && (
        <button type="button" {...OWN_SOUND} className="gk-podium__press" aria-label={press.label} onPointerDown={own.onPointerDown} onClick={own.onClick}>
          <span className="gk-podium__play"><Glyph id="play" /></span>
        </button>
      )}
    </>
  );
}
