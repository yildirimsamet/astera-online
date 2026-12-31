import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { AD_QUEUE_SPEEDUP_MIN_REMAINING_MS, AD_QUEUE_SPEEDUP_MS, AD_REFUSALS, type AdRefusal } from '@astera/rules';
import { useAdStatus } from '../api/ads.js';
import type { AdStatus } from '../api/adSchemas.js';
import { keys } from '../api/keys.js';
import { ActionTile, GameButton } from '../game-ui/index.js';
import { countdown, useNow } from '../lib/time.js';
import { nativeAds } from '../platform/ads.js';
import { useAdWatch } from './AdWatch.js';

/** The day is spent: the press leaves the screen until tomorrow instead of counting down for hours. */
export const SPENT: readonly AdRefusal[] = ['DAILY_CAP', 'PLACEMENT_DAILY_CAP'];
/** A small margin past the reopening instant, so the server's clock agrees with ours. */
const REOPEN_SLACK_MS = 250;

const refusal = (entry: AdStatus['placements'][number]): AdRefusal | null =>
  entry.available ? null : AD_REFUSALS.find((known) => known === entry.reason) ?? null;

export interface AdSlot {
  /** A device with ads and a server offering this reward, the day's rights spent or not. */
  offered: boolean;
  /** Offered, with rights left today: a press beside a thing leaves the screen when they are spent. */
  shown: boolean;
  /** The day's ads of this reward still to watch. */
  left: number;
  /** An ad is opening, playing or being confirmed, whichever press asked for it: one plays at a time. */
  busy: boolean;
  /** A short wait before the next ad, as a countdown; null when it may play now. */
  wait: string | null;
  start: () => void;
}

/**
 * ONE WATCH-TO-EARN REWARD'S STATE AND PRESS (owner 2026-12-19). The watch itself, its waiting and its prize are the
 * window's (`AdWatch.tsx`), so they outlive the press.
 */
export function useAdSlot(placement: string, context: Record<string, unknown> = {}, onGranted?: (outcome: Record<string, unknown>) => void): AdSlot {
  const client = useQueryClient();
  const native = nativeAds.available();
  const { data } = useAdStatus(native);
  const { running, start } = useAdWatch();
  const entry: AdStatus['placements'][number] | undefined = data?.placements.find((p) => p.id === placement);
  const blocked = entry ? refusal(entry) : null;
  const retryAt = blocked === null || !entry?.retryAt ? null : Date.parse(entry.retryAt);
  const now = useNow(1000);

  // The wait ends on its own: ask the server again the moment it does.
  useEffect(() => {
    if (retryAt === null) return undefined;
    const timer = window.setTimeout(() => { void client.invalidateQueries({ queryKey: keys.ads }); }, Math.max(0, retryAt - Date.now()) + REOPEN_SLACK_MS);
    return () => { window.clearTimeout(timer); };
  }, [client, retryAt]);

  const busy = running !== null;
  const offered = native && Boolean(data?.enabled && entry);
  const shown = offered && (running === placement || blocked === null || !SPENT.includes(blocked));
  return {
    offered,
    shown,
    left: entry?.remainingToday ?? 0,
    busy,
    wait: retryAt === null ? null : countdown(Math.max(0, retryAt - now)),
    start: () => { if (!busy && blocked === null) start({ placement, context, onGranted }); },
  };
}

interface AdButtonProps {
  placement: string;
  /** What the ad pays, short: "−30 dk", "+5 Elmas". */
  reward: string;
  context?: Record<string, unknown>;
  onGranted?: (outcome: Record<string, unknown>) => void;
  wide?: boolean;
  /** Worn as a tile among a chosen building's presses instead of a button. */
  tile?: boolean;
}

/**
 * THE SMALL WATCH-TO-EARN PRESS: a play mark and what the ad pays, beside the thing it helps. One tap opens
 * the ad (an ad can be closed, and closing pays nothing). Nothing is drawn where the reward cannot be had today,
 * and on a device without ads nothing is even asked.
 */
export function AdButton(props: AdButtonProps) {
  return nativeAds.available() ? <AdPress {...props} /> : null;
}

function AdPress({ placement, reward, context, onGranted, wide = false, tile = false }: AdButtonProps) {
  const { t } = useTranslation();
  const slot = useAdSlot(placement, context, onGranted);
  if (!slot.shown) return null;
  const spoken = t('ads.watchFor', { reward, left: slot.left });
  if (tile) return <ActionTile glyph="play" tone="self" label={slot.busy ? '…' : slot.wait ?? reward} spoken={spoken} onPress={slot.start} />;
  return (
    <GameButton tone="self" size="sm" glyph="play" wide={wide} pending={slot.busy} disabledReason={slot.wait}
      spoken={spoken} onPress={slot.start}>
      {reward}
    </GameButton>
  );
}

/** What the queue speedup ad aims at (the server's own `v2.queue_speedup` context). */
export type SpeedupTarget = { targetKind: 'building'; buildingId: string } | { targetKind: 'research' } | { targetKind: 'module' };

/** The −30 min ad beside a running job's Finish; not in the job's last minute, where the ad would pay only its gem stand-in. */
export function SpeedupAd({ target, endsAt, now, tile = false }: { target: SpeedupTarget; endsAt: number; now: number; tile?: boolean }) {
  const { t } = useTranslation();
  if (endsAt - now <= AD_QUEUE_SPEEDUP_MIN_REMAINING_MS) return null;
  return <AdButton placement="v2.queue_speedup" reward={t('ads.speedupShort', { minutes: AD_QUEUE_SPEEDUP_MS / 60_000 })} context={target} tile={tile} />;
}
