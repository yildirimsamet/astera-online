import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { InviteClaim } from '../../api/referralSchemas.js';
import { GemDelivery } from '../../game-ui/GemDelivery.js';
import { SkinReveal } from '../../screens/SkinReveal.js';
import { isWelcomeSkin } from '../../screens/welcomeSkins.js';
import { pillIcon } from '../flyResource.js';
import { holdGems, releaseGems } from '../gemsLanding.js';

const counter = () => pillIcon('gem');

/**
 * An invite's reward, already paid (owner 2026-12-23; UI-06, UI-07): the gems arrive as a paid pack does, and once they
 * are home the third friend's ring gets its own moment, the one the welcome week's looks have.
 */
export function InviteReward({ granted, onDone }: { granted: InviteClaim['granted']; onDone: () => void }) {
  const { t } = useTranslation();
  const { gems, cosmeticId } = granted;
  const look = isWelcomeSkin(cosmeticId) ? cosmeticId : null;
  const [delivered, setDelivered] = useState(false);
  /** Once these have landed, what the counter holds is somebody else's. */
  const landed = useRef(false);
  useEffect(() => {
    holdGems(gems);
    return () => { if (!landed.current) releaseGems(); };
  }, [gems]);
  if (delivered && look !== null) return <SkinReveal id={look} onClose={onDone}>{null}</SkinReveal>;
  return createPortal(
    <GemDelivery gems={gems} title={t('invite.rewardTitle')} line={t('invite.rewardLine')} unit={t('skins.gemsTab')} action={t('skins.boughtCollect')} counter={counter}
      onCollect={() => undefined} onLand={() => { landed.current = true; releaseGems(); }}
      onDone={() => { if (look === null) onDone(); else setDelivered(true); }} />,
    document.body,
  );
}
