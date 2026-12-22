import { useCallback, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AD_PLACEMENTS, isAdPlacementId } from '@astera/rules';
import { runRewardedAd, type RewardedPhase } from '../lib/rewardedAd.js';
import { nativeAds } from '../platform/ads.js';
import { useApi } from './context.js';
import { keys } from './keys.js';

/** `enabled` is false where rewarded ads do not exist (the web): nothing is read there. */
export function useAdStatus(enabled: boolean) {
  const api = useApi();
  return useQuery({ queryKey: keys.ads, queryFn: () => api.ads(), enabled, staleTime: 30_000 });
}

const wait = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });

/** The watch flow, one ad at a time: `start` plays an ad for a placement, `phase` is where it stands, `cancel` calls off one still loading. */
export function useRewardedAd() {
  const api = useApi();
  const client = useQueryClient();
  const [phase, setPhase] = useState<RewardedPhase>({ kind: 'idle' });
  const running = useRef(false);
  const cancelled = useRef(false);

  const start = useCallback(async (placement: string, context: Record<string, unknown>): Promise<RewardedPhase | null> => {
    if (running.current) return null;
    running.current = true;
    cancelled.current = false;
    try {
      return await runRewardedAd({
        openTicket: (id, ctx) => api.openAdTicket(id, ctx),
        ticketStatus: (id) => api.adTicket(id),
        completeTest: (id) => api.completeTestAd(id),
        ads: nativeAds,
        wait,
        now: () => Date.now(),
      }, {
        placement,
        context,
        testOnly: isAdPlacementId(placement) && AD_PLACEMENTS[placement].testOnly,
        cancelled: () => cancelled.current,
      }, setPhase);
    } finally {
      running.current = false;
      await client.invalidateQueries({ queryKey: keys.ads });
    }
  }, [api, client]);

  const cancel = useCallback(() => { cancelled.current = true; }, []);
  return { phase, start, cancel };
}
