import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { REFERRAL } from '@astera/rules';
import { useApi } from '../../api/context.js';
import { AsteraWordmark } from '../../brand/Identity.js';
import { OpeningScene } from '../../brand/OpeningScene.js';
import { GameButton, Glyph } from '../../game-ui/index.js';
import { pendingInvite } from '../../lib/invite.js';
import { PLAY_STORE } from '../../lib/publisherPages.js';
import { InviteGift } from './InviteGift.js';
import { LoadingScreen } from '../../shell/LoadingScreen.js';

/** How long a new visitor waits for the friend's name before the game simply starts. */
const ASK_MS = 2_500;

/**
 * CALLED BY A FRIEND, on an Android browser (owner 2026-12-23): the app, which reads the code out of the Play link after
 * it is installed, or the game right here. Anywhere else there is nothing to choose, so this screen is not shown.
 */
export function InviteArrival({ onPlay }: { onPlay: () => void }) {
  const { t } = useTranslation();
  const api = useApi();
  const [code] = useState(pendingInvite);
  const [name, setName] = useState<string | null>(null);
  const play = useRef(onPlay);
  play.current = onPlay;
  useEffect(() => {
    let live = true;
    const goOn = (): void => {
      if (live) play.current();
      live = false;
    };
    if (code === null) { goOn(); return undefined; }
    const timer = setTimeout(goOn, ASK_MS);
    api.inviteFrom(code).then((from) => {
      clearTimeout(timer);
      if (live) setName(from.name);
    }, goOn);
    return () => { live = false; clearTimeout(timer); };
  }, [api, code]);

  if (name === null || code === null) return <LoadingScreen caption={t('loading.contact')} />;
  const store = `${PLAY_STORE}&referrer=${encodeURIComponent(`utm_source=invite&invite=${code}`)}`;
  return (
    <main className="brand-loading" aria-labelledby="invite-arrival-title">
      <div className="brand-loading-composition">
        <OpeningScene />
        <div className="brand-loading-center">
          <p className="brand-loading-name" aria-hidden="true">
            <AsteraWordmark className="brand-loading-wordmark" />
            <span className="brand-loading-online">ONLINE</span>
          </p>
        </div>
        <div className="gk-brandstatus gk-skin">
          <InviteGift />
          <h1 id="invite-arrival-title" className="gk-display gk-brandstatus__title">{t('invite.from', { name })}</h1>
          <p className="gk-sub gk-brandstatus__body">{t('invite.steps', { level: REFERRAL.friendLevel, gems: REFERRAL.friendGems })}</p>
          <a href={store} className="gk-btn gk-btn--action gk-btn--lg gk-btn--wide">
            <span className="gk-btn__glyph"><Glyph id="down" /></span><span>{t('invite.getApp')}</span>
          </a>
          <GameButton tone="steel" size="lg" wide onPress={onPlay}>{t('invite.playHere')}</GameButton>
        </div>
      </div>
    </main>
  );
}
