import { AD_QUEUE_SPEEDUP_MIN_REMAINING_MS, AD_QUEUE_SPEEDUP_MS } from '@astera/rules';
import { collectorHour, settleDoc, type BaseDoc, type ModuleId, type ShipType, type StoredResource, type TreeNodeId } from '@astera/rules/base2d';
import type { AdStatus } from '../api/adSchemas.js';
import { useAdStatus } from '../api/ads.js';
import { useNow } from '../lib/time.js';
import { nativeAds } from '../platform/ads.js';
import { useV2Base } from '../v2base/baseQuery.js';
import { useBaseGame } from '../v2base/baseGame.js';
import { jobsOf } from '../v2base/buildersModel.js';
import { SPENT, type SpeedupTarget } from './AdButton.js';

/** The running job an ad takes half an hour off, and what it is working on. */
export type AdJob = { target: SpeedupTarget; endsAt: number } & ({ type: string } | { node: TreeNodeId } | { ship: ShipType } | { module: ModuleId });

/** The job that ends soonest of those the whole half hour comes off, so nothing of the reward is lost; with none that long, the longest. */
export function adJob(doc: BaseDoc, now: number): AdJob | null {
  const research = doc.researching;
  const part = doc.moduleQueue;
  const jobs: AdJob[] = [
    // `toLevel` 0 is a drone clearing the ground: no ad helps it.
    ...jobsOf(doc, now).filter((job) => job.toLevel > 0).map((job) => ({ target: { targetKind: 'building' as const, buildingId: job.id }, endsAt: job.endsAt, type: job.type })),
    ...(research ? [{ target: { targetKind: 'research' as const }, endsAt: research.endsAt, ...('node' in research ? { node: research.node } : { ship: research.ship }) }] : []),
    ...(part ? [{ target: { targetKind: 'module' as const }, endsAt: part.endsAt, module: part.module }] : []),
  ].filter((job) => job.endsAt - now > AD_QUEUE_SPEEDUP_MIN_REMAINING_MS).sort((a, b) => a.endsAt - b.endsAt);
  return jobs.find((job) => job.endsAt - now >= AD_QUEUE_SPEEDUP_MS) ?? jobs.at(-1) ?? null;
}

export interface WatchOffers {
  gems: boolean;
  /** What an hour of every collector's output comes to; null while the stores have no room for any of it. */
  hour: Record<StoredResource, number> | null;
  job: AdJob | null;
  /** How many of them can be watched this moment. */
  open: number;
  /** Nothing here can be watched again today. */
  spent: boolean;
}

/** WHAT AN AD WOULD PAY THIS COMMANDER RIGHT NOW: only rewards the server offers and that would give something. */
export function watchOffers(status: AdStatus | undefined, input: BaseDoc | null, now: number): WatchOffers {
  const entry = (id: string) => status?.enabled ? status.placements.find((p) => p.id === id) : undefined;
  const doc = input && settleDoc(input, Math.max(now, input.econ.settledAt));
  const gems = entry('v2.shop_gems');
  const boost = entry('v2.collector_boost');
  const speedup = entry('v2.queue_speedup');
  const gained = doc && boost ? collectorHour(doc, now).gained : null;
  const hour = gained && Object.values(gained).some((amount) => amount > 0) ? gained : null;
  const job = doc && speedup ? adJob(doc, now) : null;
  const live = [gems, hour ? boost : undefined, job ? speedup : undefined].filter((p) => p !== undefined);
  return {
    gems: gems !== undefined, hour, job,
    open: live.filter((p) => p.available).length,
    spent: live.every((p) => !p.available && SPENT.some((reason) => reason === p.reason)),
  };
}

/** The offers as they stand, read again as jobs end and stores fill. A device without ads asks nothing. */
export function useWatchOffers(): WatchOffers & { km: number } {
  const native = nativeAds.available();
  const status = useAdStatus(native).data;
  const onBaseGame = useBaseGame() !== null;
  const base = useV2Base(native && onBaseGame).data;
  const now = useNow(5_000);
  return { ...watchOffers(status, base?.doc ?? null, now), km: base?.km ?? 0 };
}
