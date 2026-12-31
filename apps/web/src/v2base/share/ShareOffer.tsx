import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { haptic } from '../../lib/haptics.js';
import { observe } from '../../lib/playerAnalytics/runtime.js';
import { OWN_SOUND, playSound } from '../../lib/sound.js';
import { chipTime, useNow } from '../../lib/time.js';
import { canShareFilm } from '../../platform/battleShare.js';
import { SHARE_ART } from '../../ui/assets.js';
import { sentWaiting } from './sentPost.js';
import { shareState } from './shareFlow.js';
import { GemPrize, ShareDrone } from './ShareTrack.js';
import { useBattleShare } from './useBattleShare.js';
import './share.css';

/**
 * SHARE THIS BATTLE (owner 2026-12-25), over the way home of a won field: the drone that filmed it comes in after the stars.
 * It names its gems only while this week still pays them. Nothing is shown on a phone whose app cannot share a film.
 * One line on the plate (owner 2026-12-31): how the gems are earned is told in the studio it opens.
 */
export function ShareOffer({ onShare }: { onShare: () => void }) {
  const { t } = useTranslation();
  const share = useBattleShare().data;
  const now = useNow(30_000);
  const shown = share !== undefined && canShareFilm();
  useEffect(() => { if (shown) observe('surface_visible', { surface: 'share_offer' }); }, [shown]);
  if (!shown) return null;
  const state = shareState(share, sentWaiting(), now);
  const pays = state === 'OPEN' || state === 'LOST' || state === 'LINK';
  const line = state === 'WAITING' && share.waiting ? t('share.lineWaiting', { time: chipTime(share.waiting.dueAt.getTime() - now) })
    : pays ? t('share.line', { gems: share.gems }) : t('share.lineAgain');
  return (
    <button type="button" {...OWN_SOUND} className="share-offer" aria-label={`${t('share.title')}. ${line}`} data-pays={pays || undefined} onClick={() => { playSound('tap'); haptic('tap'); onShare(); }}>
      <ShareDrone src={SHARE_ART.drone} />
      <b className="gk-display">{t('share.title')}</b>
      {pays && <GemPrize gems={share.gems} />}
    </button>
  );
}
