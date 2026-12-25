import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../../api/context.js';
import { keys } from '../../api/keys.js';
import { GemDelivery } from '../../game-ui/GemDelivery.js';
import { pillIcon } from '../flyResource.js';
import { heldGems, holdGems, releaseGems, useHeldGems } from '../gemsLanding.js';
import { useBattleShare } from './useBattleShare.js';

const counter = () => pillIcon('gem');

/** The post stood its day and its gems are in (owner 2026-12-25): they arrive once, as a paid pack does (`GemPurchases`). */
export function ShareReward({ ready }: { ready: boolean }) {
  const { t } = useTranslation();
  const api = useApi();
  const queries = useQueryClient();
  const unseen = useBattleShare().data?.unseen ?? null;
  const { mutate: see } = useMutation({ mutationFn: (id: string) => api.seeShare(id), retry: 2, onSuccess: (share) => { queries.setQueryData(keys.battleShare, share); } });
  /** Taken in this session: a read that overtook the server's own mark does not bring it back. */
  const taken = useRef<string | null>(null);
  const [delivery, setDelivery] = useState<{ id: string; gems: number } | null>(null);
  const waiting = useHeldGems() > 0;
  useEffect(() => {
    // Read again here: another delivery may have taken the counter in this same moment.
    if (!ready || delivery || !unseen || unseen.id === taken.current || waiting || heldGems() > 0) return;
    holdGems(unseen.gems);
    setDelivery(unseen);
  }, [ready, delivery, unseen, waiting]);
  const holding = delivery !== null;
  useEffect(() => (holding ? releaseGems : undefined), [holding]);
  if (!delivery) return null;
  return (
    <GemDelivery gems={delivery.gems} title={t('share.rewardTitle')} line={t('share.rewardLine')} unit={t('skins.gemsTab')} action={t('skins.boughtCollect')} counter={counter}
      onCollect={() => { taken.current = delivery.id; see(delivery.id); }} onLand={releaseGems} onDone={() => { setDelivery(null); }} />
  );
}
