import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useQueryClient } from '@tanstack/react-query';
import { AD_REFUSALS, type AdRefusal } from '@astera/rules';
import { useAdStatus, useRewardedAd } from '../api/ads.js';
import type { AdStatus } from '../api/adSchemas.js';
import { ApiError } from '../api/client.js';
import { keys } from '../api/keys.js';
import { describeError } from '../i18n/errors.js';
import { haptic } from '../lib/haptics.js';
import type { RewardedPhase } from '../lib/rewardedAd.js';
import { playSound } from '../lib/sound.js';
import { countdown, useNow } from '../lib/time.js';
import { nativeAds } from '../platform/ads.js';
import { HoldButton } from '../v2/kit/HoldButton.js';

/**
 * WATCH → EARN: THE ONE CONTROL EVERY REWARDED AD GOES THROUGH.
 *
 * Before the press the card answers the player's three questions on one face: what
 * does this ad pay (written before the ad, a store rule), how many ads are left
 * this hour and today, and — when none are — why, and how long until the next.
 * The press is a short hold ("catch the signal"): an advert takes over the whole
 * screen, so it must never open from a stray tap.
 *
 * After the press the card tells apart the moments that feel alike from outside:
 * the ad loading, the ad on screen, the server confirming the watch, the reward
 * landing, a watch that did not count, and an ad closed early. The reward is the
 * server's verdict, never the phone's — the card waits for it.
 *
 * It draws nothing where ads do not exist: the web, an app without the bridge, a
 * server with ads off, or a reward the server does not offer right now.
 */
export interface RewardedOfferProps {
  placement: string;
  title: string;
  /** What the ad pays, in the player's words. */
  reward: string;
  context?: Record<string, unknown>;
  /** The server granted the reward: the surface shows it landing in the world. */
  onGranted?: (outcome: Record<string, unknown>) => void;
  className?: string;
}

export function RewardedOffer(props: RewardedOfferProps) {
  const native = nativeAds.available();
  const { data } = useAdStatus(native);
  const entry = data?.placements.find((placement) => placement.id === props.placement);
  if (!native || !data?.enabled || !data.limits || !data.account || !entry) return null;
  return <OfferCard {...props} entry={entry} account={data.account} limits={data.limits} />;
}

type Entry = AdStatus['placements'][number];

const LIVE = ['opening', 'showing', 'verifying'] as const;
type LivePhase = Extract<RewardedPhase, { kind: (typeof LIVE)[number] }>;
const isLive = (phase: RewardedPhase): phase is LivePhase => LIVE.some((kind) => kind === phase.kind);

const VOID_REASONS = ['HOURLY_CAP', 'DAILY_CAP', 'PLACEMENT_DAILY_CAP', 'PLACEMENT_COOLDOWN', 'MIN_GAP', 'CONTEXT_INVALID', 'RETIRED', 'UNDELIVERABLE'] as const;
const voidReason = (reason: string) => VOID_REASONS.find((known) => known === reason) ?? 'other';
const NATIVE_FAILURES = ['NO_FILL', 'CONSENT', 'UNAVAILABLE', 'NOT_READY', 'FAILED'] as const;
const nativeFailure = (code: string) => NATIVE_FAILURES.find((known) => known === code);
export const refusal = (entry: Entry): AdRefusal | null =>
  entry.available ? null : AD_REFUSALS.find((known) => known === entry.reason) ?? null;

/** A small margin past the reopening instant, so the server's clock agrees with ours. */
const REOPEN_SLACK_MS = 250;

function OfferCard({ placement, title, reward, context, onGranted, className = '', entry, account, limits }: RewardedOfferProps & {
  entry: Entry;
  account: NonNullable<AdStatus['account']>;
  limits: NonNullable<AdStatus['limits']>;
}) {
  const client = useQueryClient();
  const { phase, start } = useRewardedAd(placement, context);
  const blocked = refusal(entry);
  const retryAt = blocked === null || entry.retryAt === null ? null : Date.parse(entry.retryAt);

  // The wait ends on its own: ask the server again the moment it does.
  useEffect(() => {
    if (retryAt === null) return undefined;
    const timer = window.setTimeout(() => {
      void client.invalidateQueries({ queryKey: keys.ads });
    }, Math.max(0, retryAt - Date.now()) + REOPEN_SLACK_MS);
    return () => { window.clearTimeout(timer); };
  }, [client, retryAt]);

  // Each verdict answers once: the reward lands with a sound and a knock, a refusal buzzes.
  const answered = useRef<RewardedPhase>(phase);
  useEffect(() => {
    if (answered.current === phase) return;
    answered.current = phase;
    if (phase.kind === 'granted') {
      playSound('claim');
      haptic('thunk');
      onGranted?.(phase.outcome);
    } else if (phase.kind === 'void' || phase.kind === 'failed') {
      haptic('warn');
    }
  }, [phase, onGranted]);

  return (
    <RewardedOfferView
      placement={placement} title={title} reward={reward} className={className}
      entry={entry} account={account} limits={limits} phase={phase} onWatch={() => { void start(); }}
    />
  );
}

/** What the card draws for one state of the offer and one phase of a watch; the gallery photographs each. */
export function RewardedOfferView({ placement, title, reward, className = '', entry, account, limits, phase, onWatch }: {
  placement: string;
  title: string;
  reward: string;
  className?: string;
  entry: Entry;
  account: NonNullable<AdStatus['account']>;
  limits: NonNullable<AdStatus['limits']>;
  phase: RewardedPhase;
  onWatch: () => void;
}) {
  const { t } = useTranslation();
  const blocked = refusal(entry);
  const retryAt = blocked === null || entry.retryAt === null ? null : Date.parse(entry.retryAt);
  const live = isLive(phase);
  const result = resultLine(phase, reward, t);
  const glyph = live ? 'live' : phase.kind === 'granted' ? 'granted' : blocked === null ? 'ready' : 'closed';

  return (
    <section
      data-testid="rewarded-offer"
      data-placement={placement}
      data-phase={phase.kind}
      className={`relative overflow-hidden rounded-control border bg-v2-panel px-2.5 pb-2 pt-2 transition-colors duration-500 ${phase.kind === 'granted' ? 'border-v2-self/60' : 'border-v2-line'} ${className}`}
    >
      {phase.kind === 'granted' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-full animate-[sweep_1.1s_ease-out_1_both] bg-gradient-to-r from-transparent via-v2-self/20 to-transparent"
        />
      )}
      <div className="relative flex items-center gap-2.5">
        <SignalGlyph state={glyph} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-label font-semibold text-v2-ink">{title}</p>
          <p className="mt-0.5 text-caption leading-snug text-v2-ink-2">
            <span className="text-v2-ink-3">{t('ads.rewardLabel')} · </span>
            <span className="text-v2-ink">{reward}</span>
          </p>
        </div>
        <div data-testid="rewarded-rights" className="shrink-0 text-right">
          <span className="sr-only">{t('ads.rightsLabel', { hour: account.hourLeft, perHour: limits.perHour, day: account.dayLeft, perDay: limits.perDay })}</span>
          <span aria-hidden="true" className="flex justify-end gap-0.5">
            {Array.from({ length: limits.perHour }, (_, index) => (
              <span key={index} className={`h-1.5 w-3 rounded-full ${index < account.hourLeft ? 'bg-v2-self shadow-[0_0_6px] shadow-v2-self/60' : 'bg-v2-line-hi'}`} />
            ))}
          </span>
          <span aria-hidden="true" className="mt-1 block text-caption leading-tight tabular-nums text-v2-ink-2">
            {t('ads.rightsHour', { hour: account.hourLeft, perHour: limits.perHour })}
          </span>
          <span aria-hidden="true" className="block text-caption leading-tight tabular-nums text-v2-ink-3">
            {t('ads.rightsDay', { day: account.dayLeft, perDay: limits.perDay })}
          </span>
        </div>
      </div>

      <div className="relative mt-2">
        {live ? (
          <div
            data-rewarded-live=""
            role="status"
            aria-live="polite"
            className="relative flex h-11 items-center justify-center overflow-hidden rounded-control border border-v2-self/40 bg-v2-self/5 font-v2-ui text-body text-v2-ink"
          >
            <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1/2 animate-[shimmer_1.4s_linear_infinite] bg-gradient-to-r from-transparent via-v2-self/15 to-transparent" />
            <span className="relative">{t(`ads.phase.${phase.kind}`)}</span>
          </div>
        ) : blocked === null ? (
          <HoldButton marker="rewarded-watch" label={t('ads.watch')} onCommit={onWatch} />
        ) : (
          <ClosedOffer reason={blocked} retryAt={retryAt} />
        )}
      </div>

      {result !== null && (
        <p
          data-testid="rewarded-result"
          role="status"
          className={`relative mt-1.5 animate-[fade-in_240ms_ease-out] text-caption leading-snug ${result.tone}`}
        >
          {result.text}
        </p>
      )}
    </section>
  );
}

/** The only part that ticks: a closed offer counting down to its next ad. */
function ClosedOffer({ reason, retryAt }: { reason: AdRefusal; retryAt: number | null }) {
  const { t } = useTranslation();
  const now = useNow(1000);
  return (
    <HoldButton
      marker="rewarded-watch"
      label={t('ads.watch')}
      disabledReason={t(`ads.blocked.${reason}`, { time: countdown(retryAt === null ? 0 : retryAt - now) })}
      onCommit={() => undefined}
    />
  );
}

/** What a finished watch says, shared with the small `AdButton`. */
export function resultLine(phase: RewardedPhase, reward: string, t: TFunction): { text: string; tone: string } | null {
  switch (phase.kind) {
    case 'granted': return { text: t('ads.granted', { reward }), tone: 'font-semibold text-v2-self' };
    case 'pending': return { text: t('ads.pending'), tone: 'text-v2-ink-2' };
    case 'skipped': return { text: t('ads.skipped'), tone: 'text-v2-ink-2' };
    case 'void': return { text: t('ads.void', { reason: t(`ads.voidReason.${voidReason(phase.reason)}`) }), tone: 'text-v2-warn' };
    case 'failed': {
      const known = nativeFailure(phase.code);
      return { text: known ? t(`ads.failed.${known}`) : describeError(new ApiError(phase.code, '', 0)), tone: 'text-v2-warn' };
    }
    default: return null;
  }
}

/**
 * A receiving dish and its waves: breathing while an ad is free, dark while the
 * limit holds, racing while the ad plays and is confirmed, and a ring thrown off
 * when the reward lands.
 */
function SignalGlyph({ state }: { state: 'ready' | 'closed' | 'live' | 'granted' }) {
  const waves = state === 'closed' ? 'opacity-30' : state === 'live' ? 'animate-[meter-pulse_0.8s_ease-in-out_infinite]' : 'animate-[ember_2.4s_ease-in-out_infinite]';
  return (
    <span aria-hidden="true" className={`relative grid size-9 shrink-0 place-items-center rounded-full border ${state === 'closed' ? 'border-v2-line text-v2-ink-3' : 'border-v2-self/40 bg-v2-self/10 text-v2-self'}`}>
      {state === 'granted' && (
        <span className="absolute inset-0 animate-[signal-burst_900ms_cubic-bezier(0.2,0.7,0.2,1)_both] rounded-full border-2 border-v2-self" />
      )}
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 13a7 7 0 0 0 7 7" />
        <path d="M5 13l7 7" />
        <path d="M8.5 16.5 4 21" />
        <g className={waves}>
          <path d="M13 4a7 7 0 0 1 7 7" />
          <path d="M13 8a3 3 0 0 1 3 3" />
        </g>
        <circle cx="12.5" cy="11.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    </span>
  );
}
