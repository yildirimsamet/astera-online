import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { GemDelivery } from '../game-ui/GemDelivery.js';
import { pillIcon } from './flyResource.js';
import { holdGems, releaseGems } from './gemsLanding.js';

const counter = () => pillIcon('gem');

/** The gems arrive as every gift of gems does: the counter waits for them, and rolls up as they land. */
export function RewardGems({ gems, title, line, onDone }: { gems: number; title: string; line?: string; onDone: () => void }) {
  const { t } = useTranslation();
  /** Once these have landed, what the counter holds is somebody else's. */
  const landed = useRef(false);
  useEffect(() => {
    holdGems(gems);
    return () => { if (!landed.current) releaseGems(); };
  }, [gems]);
  return createPortal(
    <GemDelivery gems={gems} title={title} line={line ?? t('invite.rewardLine')} unit={t('skins.gemsTab')} action={t('skins.boughtCollect')} counter={counter}
      onCollect={() => undefined} onLand={() => { landed.current = true; releaseGems(); }} onDone={onDone} />,
    document.body,
  );
}
