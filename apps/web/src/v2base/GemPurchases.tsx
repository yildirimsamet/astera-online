import { GEM_PACKS } from '@astera/rules';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGemPurchases, useSeeGemPurchases } from '../api/queries.js';
import { GemDelivery } from '../game-ui/GemDelivery.js';
import { pillIcon } from './flyResource.js';
import { holdGems, releaseGems, useHeldGems } from './gemsLanding.js';

const counter = () => pillIcon('gem');

/**
 * EVERY PAID PACK IS CELEBRATED, ONCE (owner 2026-12-23). Shopier takes the money in another tab, Polar on its own page and
 * Google in its own sheet, so the server says what was paid and not yet shown, wherever and whenever the player is back.
 * `ready`: nothing else has the screen (a battle, a scene still loading, a building in hand). What waited comes as one delivery.
 */
export function GemPurchases({ ready }: { ready: boolean }) {
  const { t } = useTranslation();
  const bought = useGemPurchases().data;
  const { mutate: see } = useSeeGemPurchases();
  /** Taken in this session: a read that overtook the server's own mark does not bring them back. */
  const taken = useRef(new Set<number>());
  const [delivery, setDelivery] = useState<{ ids: number[]; gems: number } | null>(null);
  /** The counter holds one figure: another delivery on its way (an invite's reward) lands first. */
  const waiting = useHeldGems() > 0;
  useEffect(() => {
    if (!ready || delivery || !bought || waiting) return;
    const fresh = bought.filter(({ id }) => !taken.current.has(id));
    if (fresh.length === 0) return;
    const gems = fresh.reduce((sum, p) => sum + p.gems, 0);
    holdGems(gems);
    setDelivery({ ids: fresh.map(({ id }) => id), gems });
  }, [ready, delivery, bought, waiting]);
  useEffect(() => releaseGems, []);
  if (!delivery) return null;
  const pack = delivery.ids.length === 1 ? GEM_PACKS.find((p) => p.gems === delivery.gems) : undefined;
  return (
    <GemDelivery gems={delivery.gems} title={t('skins.boughtTitle')} line={t('skins.boughtLine')} unit={t('skins.gemsTab')} action={t('skins.boughtCollect')}
      {...(pack ? { pack: t(`skins.pack-${pack.id}`) } : {})} counter={counter}
      onCollect={() => {
        for (const id of delivery.ids) taken.current.add(id);
        see(delivery.ids);
      }}
      onLand={releaseGems}
      onDone={() => { releaseGems(); setDelivery(null); }} />
  );
}
