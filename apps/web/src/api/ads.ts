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

/** One placement's watch flow: `start` plays an ad, `phase` is where it stands. */
export function useRewardedAd(placement: string, context: Record<string, unknown> = {}) {
  const api = useApi();
  const client = useQueryClient();
  const [phase, setPhase] = useState<RewardedPhase>({ kind: 'idle' });
  const running = useRef(false);
  const target = useRef(context);
  target.current = context;

  const start = useCallback(async (): Promise<RewardedPhase | null> => {
    if (running.current) return null;
    running.current = true;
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
        context: target.current,
        testOnly: isAdPlacementId(placement) && AD_PLACEMENTS[placement].testOnly,
      }, setPhase);
    } finally {
      running.current = false;
      await client.invalidateQueries({ queryKey: keys.ads });
    }
  }, [api, client, placement]);

  const reset = useCallback(() => { setPhase({ kind: 'idle' }); }, []);
  return { phase, start, reset };
}
