import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AdStatus } from '../../api/adSchemas.js';
import type { RewardedPhase } from '../../lib/rewardedAd.js';
import { RewardedOfferView } from '../../ui/RewardedOffer.js';

type Entry = AdStatus['placements'][number];
type Account = NonNullable<AdStatus['account']>;

const LIMITS = { perHour: 3, perDay: 10, minGapSeconds: 30 };
const open: Entry = { id: 'test.signal', available: true, reason: null, retryAt: null, remainingToday: 7, lastWatchedAt: null };
const account = (hourLeft: number, dayLeft: number): Account =>
  ({ available: hourLeft > 0 && dayLeft > 0, reason: null, retryAt: null, hourLeft, dayLeft, lastWatchedAt: null });

/**
 * EVERY FACE OF THE WATCH → EARN CARD, ONE UNDER ANOTHER AT PHONE WIDTH.
 *
 * The web never draws the real card (no ads there), so the camera sees it here:
 * open, closed with its countdown, each phase of a watch, and each verdict.
 */
export function RewardedOfferGallery() {
  const { t } = useTranslation();
  const [now] = useState(() => Date.now());
  const closed = (reason: NonNullable<Entry['reason']>, ms: number): Entry =>
    ({ ...open, available: false, reason, retryAt: new Date(now + ms).toISOString() });
  const states: { label: string; entry: Entry; account: Account; phase: RewardedPhase }[] = [
    { label: 'ready', entry: open, account: account(2, 7), phase: { kind: 'idle' } },
    { label: 'opening', entry: open, account: account(2, 7), phase: { kind: 'opening' } },
    { label: 'showing', entry: open, account: account(2, 7), phase: { kind: 'showing' } },
    { label: 'verifying', entry: open, account: account(2, 7), phase: { kind: 'verifying', ticketId: 't' } },
    { label: 'granted', entry: open, account: account(1, 6), phase: { kind: 'granted', outcome: { kind: 'test' } } },
    { label: 'min gap', entry: closed('MIN_GAP', 24_000), account: account(1, 6), phase: { kind: 'idle' } },
    { label: 'hourly cap', entry: closed('HOURLY_CAP', (38 * 60 + 12) * 1000), account: account(0, 4), phase: { kind: 'granted', outcome: { kind: 'test' } } },
    { label: 'daily cap', entry: closed('DAILY_CAP', (5 * 3600 + 14 * 60) * 1000), account: account(0, 0), phase: { kind: 'idle' } },
    { label: 'void', entry: open, account: account(2, 7), phase: { kind: 'void', reason: 'HOURLY_CAP' } },
    { label: 'skipped', entry: open, account: account(2, 7), phase: { kind: 'skipped' } },
    { label: 'no fill', entry: open, account: account(2, 7), phase: { kind: 'failed', code: 'NO_FILL' } },
    { label: 'pending', entry: open, account: account(1, 6), phase: { kind: 'pending', ticketId: 't' } },
  ];
  return (
    <div className="mx-auto flex w-full max-w-[350px] flex-col gap-3 bg-v2-void px-2 py-3">
      {states.map((state) => (
        <div key={state.label} data-gallery-state={state.label}>
          <p className="mb-1 font-mono text-micro uppercase text-v2-ink-3">{state.label}</p>
          <RewardedOfferView
            placement="test.signal"
            title={t('ads.testTitle')}
            reward={t('ads.testReward')}
            entry={state.entry}
            account={state.account}
            limits={LIMITS}
            phase={state.phase}
            onWatch={() => undefined}
          />
        </div>
      ))}
    </div>
  );
}
