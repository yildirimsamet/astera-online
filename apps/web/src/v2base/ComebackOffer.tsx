import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import { full } from '../lib/format.js';
import { nativeAds } from '../platform/ads.js';
import { AdButton } from '../ui/AdButton.js';
import { RESOURCE_ART } from '../ui/assets.js';

const ART = { ALLOY: RESOURCE_ART.alloy, CRYSTAL: RESOURCE_ART.crystal, DEUTERIUM: RESOURCE_ART.deuterium } as const;
const RESOURCES = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const;

/**
 * THE COMEBACK BONUS AT A WON RAID'S END (owner 2026-12-19): for a commander robbed of more than they won in the
 * last day, an ad adds a quarter of this raid's loot from nowhere (the defender loses nothing more). It says why
 * it is offered and what it pays; the server's quote decides both, and a commander it would pay nothing sees nothing.
 */
export function ComebackOffer({ raidId }: { raidId: string }) {
  return nativeAds.available() ? <Offer raidId={raidId} /> : null;
}

function Offer({ raidId }: { raidId: string }) {
  const { t } = useTranslation();
  const api = useApi();
  const client = useQueryClient();
  const { data } = useQuery({ queryKey: keys.v2RaidComeback(raidId), queryFn: () => api.v2RaidComeback(raidId) });
  const pays = data ? RESOURCES.filter((r) => data.bonus[r] > 0) : [];
  if (!data || pays.length === 0) return null;
  return (
    <div className="gk-comeback">
      <p className="gk-comeback__why">{t('ads.comebackWhy')}</p>
      <p className="gk-comeback__pays gk-num" data-testid="comeback-pays">
        {pays.map((r) => <span key={r}><img src={ART[r]} alt="" draggable={false} />+{full(data.bonus[r])}</span>)}
      </p>
      <AdButton placement="v2.comeback_bonus" reward={t('ads.comebackShort')} context={{ raidId }} wide
        onGranted={() => { void client.invalidateQueries({ queryKey: keys.v2RaidComeback(raidId) }); }} />
    </div>
  );
}
