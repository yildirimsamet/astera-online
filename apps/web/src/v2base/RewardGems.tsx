import { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { GemDelivery, type PourKind } from '../game-ui/GemDelivery.js';
import { pillIcon } from './flyResource.js';
import { holdGems, releaseGems } from './gemsLanding.js';
import { holdReward, releaseReward } from './haul.js';

const counter = (kind: PourKind) => pillIcon(kind);

/**
 * The gems arrive as every gift of gems does: the counter waits for them, and rolls up as they land. A reward with `cargo`
 * pours its metal from the same pod, and the stores' figures wait for it the same way.
 */
export function RewardGems({ gems, cargo, title, onDone }: { gems: number; cargo?: { alloy: number; crystal: number }; title: string; onDone: () => void }) {
  const { t } = useTranslation();
  const { alloy, crystal } = cargo ?? { alloy: 0, crystal: 0 };
  /** Once these have landed, what the counter holds is somebody else's. */
  const landed = useRef(false);
  const release = useCallback((): void => { releaseGems(); releaseReward(); }, []);
  useEffect(() => {
    if (gems > 0) holdGems(gems);
    if (alloy + crystal > 0) holdReward({ ALLOY: alloy, CRYSTAL: crystal, DEUTERIUM: 0 });
    return () => { if (!landed.current) release(); };
  }, [gems, alloy, crystal, release]);
  return createPortal(
    <GemDelivery gems={gems} {...(cargo ? { cargo } : { line: t('invite.rewardLine') })} title={title} unit={t('skins.gemsTab')} action={t(cargo ? 'base2.card.collect' : 'skins.boughtCollect')} counter={counter}
      onCollect={() => undefined} onLand={() => { landed.current = true; release(); }} onDone={onDone} />,
    document.body,
  );
}
