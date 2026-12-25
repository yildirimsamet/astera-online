import { useTranslation } from 'react-i18next';
import { Glyph } from '../../game-ui/index.js';
import { V2_ART } from '../../ui/assets.js';
import { LinkIcon } from './LinkIcons.js';

/** What a commander has to understand (owner 2026-12-25): share it, copy its link, bring the link here, take the gems a day later. The same four everywhere. */
export const SHARE_STEPS = [
  { glyph: 'share', key: 'share.stepShare' }, { glyph: 'link', key: 'share.stepLink' }, { glyph: 'recall', key: 'share.stepBring' }, { glyph: 'gem', key: 'share.stepGems' },
] as const;

/** The four, stop by stop: those behind are lit, the one at hand stands out. `at` past the last: all done. */
export function ShareTrack({ gems, at }: { gems: number; at: number }) {
  const { t } = useTranslation();
  return (
    <ol className="share-track">
      {SHARE_STEPS.map(({ glyph, key }, i) => (
        <li key={key} data-state={i < at ? 'done' : i === at ? 'now' : 'next'} {...(i === at ? { 'aria-current': 'step' as const } : {})}>
          <span className="share-track__stop">
            {i < at ? <Glyph id="check" /> : glyph === 'gem' ? <img src={V2_ART.gem} alt="" draggable={false} /> : glyph === 'link' ? <LinkIcon /> : <Glyph id={glyph} />}
          </span>
          <span className="share-track__label">{t(key, { gems })}</span>
        </li>
      ))}
    </ol>
  );
}

/** The drone that films the battle, hanging in the air with its lamp on. */
export function ShareDrone({ src }: { src: string }) {
  return <span className="share-drone" aria-hidden="true"><img src={src} alt="" draggable={false} /><i className="share-drone__lamp" /></span>;
}

export function GemPrize({ gems }: { gems: number }) {
  return <span className="share-prize gk-display gk-num"><img src={V2_ART.gem} alt="" draggable={false} />+{gems}</span>;
}
