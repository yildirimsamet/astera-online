import { useTranslation } from 'react-i18next';
import type { BattleShare } from '../../api/battleShareSchemas.js';
import { Banner, GameButton, InfoPeek } from '../../game-ui/index.js';
import { chipTime, useNow } from '../../lib/time.js';
import { canShareFilm } from '../../platform/battleShare.js';
import { SHARE_ART } from '../../ui/assets.js';
import { sentWaiting } from './sentPost.js';
import { shareState } from './shareFlow.js';
import { GemPrize, ShareDrone, ShareTrack } from './ShareTrack.js';
import { useBattleShare } from './useBattleShare.js';
import './share.css';

/** The step each state stands at (`SHARE_STEPS`). X having been opened is no proof of a post (owner 2026-12-31). */
const AT = { OPEN: 0, LOST: 1, LINK: 0, WAITING: 3, CHECKING: 3, DONE: 4 } as const;

/** SHARE, BRING THE LINK, GET THE GEMS (owner 2026-12-25): the weekly share on the Rewards page, always with the one move it is waiting for. */
export function ShareBoard({ onShare, onBattle }: { onShare: (battle: BattleShare['battle']) => void; onBattle?: (() => void) | undefined }) {
  const { t } = useTranslation();
  const share = useBattleShare().data;
  const now = useNow(30_000);
  if (!share || !canShareFilm()) return null;
  const state = shareState(share, sentWaiting(), now);
  const { gems, battle } = share;
  const said = state === 'WAITING' ? t('share.boardWaiting', { gems, time: chipTime(share.waiting!.dueAt.getTime() - now) })
    : state === 'CHECKING' ? t('share.boardChecking')
      : state === 'DONE' ? t('share.boardDone', { time: chipTime(share.resetsAt.getTime() - now) })
        : state === 'LINK' ? t('share.boardLink', { gems })
          : state === 'LOST' ? t('share.boardLost') : t(battle ? 'share.line' : 'share.boardWin', { gems });
  const last = share.open ? share.waiting : null;
  return (
    <section className="share-board" data-state={state} aria-label={t('share.boardTitle')}>
      <header className="share-board__head">
        <ShareDrone src={SHARE_ART.drone} />
        <h3 className="gk-display">{t('share.boardTitle')}</h3>
        {state !== 'DONE' && <GemPrize gems={gems} />}
      </header>
      <ShareTrack gems={gems} at={AT[state]} />
      <InfoPeek about={t('share.ruleAbout')} fact={said} rule={t('share.rule', { gems })} />
      {last && <p className="share-board__last">{last.dueAt.getTime() > now ? t('share.lineWaiting', { time: chipTime(last.dueAt.getTime() - now) }) : t('share.boardChecking')}</p>}
      {state !== 'DONE' && <Banner glyph="eye" title={t('share.forX')} body={t('share.forXBody')} />}
      {state === 'LINK' && <GameButton tone="action" wide glyph="check" onPress={() => { onShare(null); }}>{t('share.bringLink')}</GameButton>}
      {(state === 'OPEN' || state === 'LOST' || state === 'LINK') && (battle
        ? <GameButton tone={state === 'LINK' ? 'steel' : 'action'} wide glyph="share" onPress={() => { onShare(battle); }}>{t('share.shareLast')}</GameButton>
        : onBattle && <GameButton tone="steel" wide glyph="attack" onPress={onBattle}>{t('share.toBattle')}</GameButton>)}
      {state === 'LOST' && <GameButton tone="steel" wide glyph="check" onPress={() => { onShare(null); }}>{t('share.bringLink')}</GameButton>}
    </section>
  );
}
