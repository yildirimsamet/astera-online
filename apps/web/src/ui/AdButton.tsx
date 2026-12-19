import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { AD_QUEUE_SPEEDUP_MIN_REMAINING_MS, AD_QUEUE_SPEEDUP_MS, AD_REFUSALS, type AdRefusal } from '@astera/rules';
import { useAdStatus, useRewardedAd } from '../api/ads.js';
import type { AdStatus } from '../api/adSchemas.js';
import { ApiError } from '../api/client.js';
import { keys } from '../api/keys.js';
import { ActionTile, GameButton } from '../game-ui/index.js';
import { describeError } from '../i18n/errors.js';
import { haptic } from '../lib/haptics.js';
import type { RewardedPhase } from '../lib/rewardedAd.js';
import { playSound } from '../lib/sound.js';
import { countdown, useNow } from '../lib/time.js';
import { nativeAds } from '../platform/ads.js';
import { useToast } from './Toast.js';

/** The day is spent: the press leaves the screen until tomorrow instead of counting down for hours. */
const SPENT: readonly AdRefusal[] = ['DAILY_CAP', 'PLACEMENT_DAILY_CAP'];
const LIVE: readonly RewardedPhase['kind'][] = ['opening', 'showing', 'verifying'];
/** A small margin past the reopening instant, so the server's clock agrees with ours. */
const REOPEN_SLACK_MS = 250;

const VOID_REASONS = ['HOURLY_CAP', 'DAILY_CAP', 'PLACEMENT_DAILY_CAP', 'PLACEMENT_COOLDOWN', 'MIN_GAP', 'CONTEXT_INVALID', 'RETIRED', 'UNDELIVERABLE'] as const;
const voidReason = (reason: string) => VOID_REASONS.find((known) => known === reason) ?? 'other';
const NATIVE_FAILURES = ['NO_FILL', 'CONSENT', 'UNAVAILABLE', 'NOT_READY', 'FAILED'] as const;
const nativeFailure = (code: string) => NATIVE_FAILURES.find((known) => known === code);
const refusal = (entry: AdStatus['placements'][number]): AdRefusal | null =>
  entry.available ? null : AD_REFUSALS.find((known) => known === entry.reason) ?? null;

/** What a finished watch says: the reward landed, is on its way, was closed early, did not count, or failed. */
function resultText(phase: RewardedPhase, reward: string, t: TFunction): string | null {
  switch (phase.kind) {
    case 'granted': return t('ads.granted', { reward });
    case 'pending': return t('ads.pending');
    case 'skipped': return t('ads.skipped');
    case 'void': return t('ads.void', { reason: t(`ads.voidReason.${voidReason(phase.reason)}`) });
    case 'failed': {
      const known = nativeFailure(phase.code);
      return known ? t(`ads.failed.${known}`) : describeError(new ApiError(phase.code, '', 0));
    }
    default: return null;
  }
}

export interface AdSlot {
  /** The press may be drawn at all: a device with ads, a server offering this reward, rights left today. */
  shown: boolean;
  /** The day's ads of this reward still to watch. */
  left: number;
  /** An ad is opening, playing or being confirmed. */
  busy: boolean;
  /** A short wait before the next ad, as a countdown; null when it may play now. */
  wait: string | null;
  start: () => void;
}

/**
 * ONE WATCH-TO-EARN REWARD'S STATE AND PRESS (owner 2026-12-19). The ad's verdict is the server's: the reward
 * lands with a sound and a knock and a line saying what it paid; a refusal or a closed ad says why.
 */
export function useAdSlot(placement: string, reward: string, context?: Record<string, unknown>, onGranted?: (outcome: Record<string, unknown>) => void): AdSlot {
  const { t } = useTranslation();
  const toast = useToast();
  const client = useQueryClient();
  const native = nativeAds.available();
  const { data } = useAdStatus(native);
  const { phase, start } = useRewardedAd(placement, context);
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

  const answered = useRef<RewardedPhase>(phase);
  useEffect(() => {
    if (answered.current === phase) return;
    answered.current = phase;
    if (phase.kind === 'granted') {
      // Every reward here changes the base on the server (gems, stores, a job's clock): read it again.
      void client.invalidateQueries({ queryKey: keys.v2Base });
      playSound('claim');
      haptic('thunk');
      onGranted?.(phase.outcome);
    } else if (phase.kind === 'void' || phase.kind === 'failed') {
      haptic('warn');
    }
    const line = resultText(phase, reward, t);
    if (line) toast(line, phase.kind === 'void' || phase.kind === 'failed' ? 'warn' : 'info');
  }, [client, phase, onGranted, reward, t, toast]);

  const busy = LIVE.includes(phase.kind);
  const shown = native && Boolean(data?.enabled && entry) && (busy || blocked === null || !SPENT.includes(blocked));
  return {
    shown,
    left: entry?.remainingToday ?? 0,
    busy,
    wait: retryAt === null ? null : countdown(Math.max(0, retryAt - now)),
    start: () => { if (!busy && blocked === null) void start(); },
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
  const slot = useAdSlot(placement, reward, context, onGranted);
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
