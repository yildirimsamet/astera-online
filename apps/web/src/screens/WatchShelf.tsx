import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AD_PLACEMENTS, AD_QUEUE_SPEEDUP_MS, AD_SHOP_GEMS_REWARD, type AdPlacementId } from '@astera/rules';
import type { ModuleId, ShipType, StoredResource, TreeNodeId } from '@astera/rules/base2d';
import { BayCard, CostLine, Glyph, artIconSrc } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { countdown, useNow } from '../lib/time.js';
import { nativeAds } from '../platform/ads.js';
import { useAdSlot } from '../ui/AdButton.js';
import { STAT_ART, V2_ART } from '../ui/assets.js';
import { useWatchOffers, type AdJob } from '../ui/watchOffers.js';
import { PART_ART, itemArt } from '../v2base/art.js';
import { itemKey } from '../v2base/names.js';
import { useShipArt } from '../v2base/shipSkin.js';
import { treeArt } from '../v2base/treeModel.js';

/**
 * WATCH AN AD, EARN (owner 2026-12-31): every reward an ad pays this moment, on one shelf of the rewards page, as picture
 * cards among the day's jobs. Its title says they are ads, each card says what it pays before the press and how many are
 * left; a spent one stays in its place and rests. What would pay nothing is not offered, and a device without ads has no shelf.
 */
export function WatchShelf({ arrive = false }: {
  /** The HUD's key led here: the page opens with the shelf in the middle. */
  arrive?: boolean;
}) {
  return nativeAds.available() ? <Shelf arrive={arrive} /> : null;
}

function Shelf({ arrive }: { arrive: boolean }) {
  const { t } = useTranslation();
  const { gems, hour, job } = useWatchOffers();
  const root = useRef<HTMLElement>(null);
  const shown = gems || hour !== null || job !== null;
  useEffect(() => {
    if (arrive && shown && root.current && 'scrollIntoView' in root.current) root.current.scrollIntoView({ block: 'center' });
  }, [arrive, shown]);
  if (!shown) return null;
  return (
    <section ref={root} data-testid="watch-shelf" className="rw-shelf" aria-labelledby="rw-watch">
      <header className="rw-shelf__head"><h3 id="rw-watch" className="gk-display">{t('ads.shelf')}</h3></header>
      <ul className="rw-shelf__cards">
        {gems && <WatchCard id="gems" placement="v2.shop_gems" size="wide" art="/assets/v2base/invites/gems-100.webp" look="var(--gk-gem)" title={t('ads.freeGems')}
          reward={t('ads.shopGemsReward', { gems: full(AD_SHOP_GEMS_REWARD) })} pays={<span className="gk-cost__part gk-num"><img src={V2_ART.gem} alt="" draggable={false} />+{full(AD_SHOP_GEMS_REWARD)}</span>} />}
        {hour && <HourCard hour={hour} />}
        {job && <JobCard job={job} />}
      </ul>
    </section>
  );
}

function HourCard({ hour }: { hour: Record<StoredResource, number> }) {
  const { t } = useTranslation();
  return <WatchCard id="hour" placement="v2.collector_boost" art={artIconSrc('cargo')} look="var(--gk-alloy)" title={t('ads.collectorShort')} reward={t('ads.collectorShort')}
    pays={<CostLine cost={{ alloy: hour.ALLOY, crystal: hour.CRYSTAL, deuterium: hour.DEUTERIUM }} />} />;
}

function JobCard({ job }: { job: AdJob }) {
  const { t } = useTranslation();
  const shipArt = useShipArt();
  const now = useNow();
  const of = {
    node: (id: TreeNodeId) => [treeArt(id), t(`base2.tree.items.${id}.name`)],
    ship: (id: ShipType) => [shipArt(id), t(`base2.ships.${id}`)],
    module: (id: ModuleId) => [PART_ART[id], t(`base2.modules.items.${id}.name`)],
  };
  const [art = '', name = ''] = 'type' in job ? [itemArt(job.type), t(`base2.items.${itemKey(job.type)}`)]
    : 'node' in job ? of.node(job.node) : 'ship' in job ? of.ship(job.ship) : of.module(job.module);
  const reward = t('ads.speedupShort', { minutes: AD_QUEUE_SPEEDUP_MS / 60_000 });
  return <WatchCard id="job" placement="v2.queue_speedup" context={job.target} art={art} look="var(--gk-stat-time)" title={name} reward={`${reward} · ${name}`}
    pays={<span className="gk-cost__part gk-num"><img src={STAT_ART.time} alt="" draggable={false} />{reward}<small className="rw-shelf__left">{countdown(Math.max(0, job.endsAt - now))}</small></span>} />;
}

function WatchCard({ id, placement, context, art, look, title, reward, pays, size = 'half' }: {
  id: string; placement: AdPlacementId; context?: Record<string, unknown>; art: string; look: string; title: string;
  /** What it pays, in words for a reader. */
  reward: string; pays: ReactNode; size?: 'half' | 'wide';
}) {
  const { t } = useTranslation();
  const slot = useAdSlot(placement, context);
  const count = <span className="rw-shelf__count gk-num" title={t('ads.leftToday')}>{full(slot.left)}/{full(AD_PLACEMENTS[placement].perDay)}</span>;
  return (
    <li data-watch={id}>
      <BayCard size={size} art={art} look={look} title={title} tone="watch" spoken={t('ads.watchFor', { reward, left: slot.left })}
        pending={slot.busy} resting={slot.wait !== null} onPress={slot.start}
        foot={slot.wait === null ? <><Glyph id="play" /><b>{t('ads.watch')}</b>{count}</> : <><Glyph id="clock" /><b className="gk-num">{slot.wait}</b>{count}</>}>
        {pays}
      </BayCard>
    </li>
  );
}
