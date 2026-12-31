import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { StoredResource } from '@astera/rules/base2d';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import { GameButton, Glyph } from '../game-ui/index.js';
import { adRewardOf } from '../lib/adReward.js';
import { compact, full } from '../lib/format.js';
import { nativeAds } from '../platform/ads.js';
import { useAdSlot } from '../ui/AdButton.js';
import { RESOURCE_ART } from '../ui/assets.js';

const ART = { ALLOY: RESOURCE_ART.alloy, CRYSTAL: RESOURCE_ART.crystal, DEUTERIUM: RESOURCE_ART.deuterium } as const;
const NAME = { ALLOY: 'vocabulary.resource.alloy', CRYSTAL: 'vocabulary.resource.crystal', DEUTERIUM: 'vocabulary.resource.deuterium' } as const;
const RESOURCES = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const;
type Amounts = Record<StoredResource, number>;

/**
 * MORE OF WHAT THE RAID WON (owner 2026-12-31): one key right under the loot, its face the very amounts an ad adds, never
 * a share. The server's quote decides them: 15 % of the loot, or the larger comeback bonus of a robbed commander
 * (owner 2026-12-19), as far as the stores have room. Nothing to add, or no ad left today: nothing is shown.
 */
export function MoreLoot({ raidId }: { raidId: string }) {
  return nativeAds.available() ? <Offer raidId={raidId} /> : null;
}

function Offer({ raidId }: { raidId: string }) {
  const { t } = useTranslation();
  const api = useApi();
  const [taken, setTaken] = useState<Amounts | null>(null);
  const onGranted = useCallback((outcome: Record<string, unknown>) => {
    const reward = adRewardOf(outcome);
    if (reward?.kind === 'comeback') setTaken(reward.bonus);
  }, []);
  const slot = useAdSlot('v2.comeback_bonus', { raidId }, onGranted);
  const { data } = useQuery({ queryKey: keys.v2RaidComeback(raidId), queryFn: () => api.v2RaidComeback(raidId), enabled: slot.shown });
  if (taken) return <p className="gk-more-taken" role="status"><Glyph id="check" /><Added amounts={taken} />{t('ads.moreLootTaken')}</p>;
  const pays = data ? RESOURCES.filter((r) => data.bonus[r] > 0) : [];
  if (!slot.shown || !data || pays.length === 0) return null;
  const reward = pays.map((r) => `+${full(data.bonus[r])} ${t(NAME[r])}`).join(', ');
  return (
    <GameButton tone="self" size="sm" glyph="play" wide named className="gk-more" pending={slot.busy} disabledReason={slot.wait}
      detail={t(data.comeback ? 'ads.moreLootRobbed' : 'ads.moreLoot')} spoken={t('ads.watchFor', { reward, left: slot.left })} onPress={slot.start}>
      <Added amounts={data.bonus} />
    </GameButton>
  );
}

function Added({ amounts }: { amounts: Amounts }) {
  return <span className="gk-more__sums gk-num" data-testid="more-loot">{RESOURCES.filter((r) => amounts[r] > 0).map((r) => <span key={r}><img src={ART[r]} alt="" draggable={false} />+{amounts[r] < 10_000 ? full(amounts[r]) : compact(amounts[r])}</span>)}</span>;
}
