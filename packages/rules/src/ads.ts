/**
 * REWARDED ADS — HOW MANY, AND WHEN THE NEXT ONE IS ALLOWED.
 *
 * Owner, 2026-11-10: an account may watch 3 ads in any rolling hour and 10 in any
 * rolling 24 hours, at least 30 s apart. There is no midnight reset; every watch
 * gives its right back exactly one window after Google confirmed it.
 *
 * Nothing here is stored as a counter. The server reads the confirmed watches of
 * the last day and asks this function, so a cap change is retroactive and a count
 * can never drift from the ledger it is read from.
 */

import { utcDay } from './dailyQuests.js';

export const AD_HOUR_MS = 3_600_000;
export const AD_DAY_MS = 86_400_000;

export const AD_LIMITS = { perHour: 3, perDay: 10, minGapMs: 30_000 } as const;

/**
 * Every watch-to-earn placement. A placement adds its own daily cap and cooldown
 * on top of the account caps. `testOnly` placements exist on dev and stage only.
 *
 * Owner decisions (2026-12-18; gems 5 → 3 on 2026-12-23, back to 5 on 2026-12-31):
 *   - `v2.shop_gems`: 5 gems per ad, up to 3/day (15 gems/day).
 *   - `v2.queue_speedup`: 30 min off an active building/research/module queue,
 *     up to 5/day; if the job finished while the ad played, 3 gems fallback. The
 *     fallback never pays more than the gem ad.
 */
export const AD_SHOP_GEMS_REWARD = 5;
export const AD_QUEUE_SPEEDUP_MS = 30 * 60_000;
export const AD_QUEUE_SPEEDUP_MIN_REMAINING_MS = 60_000;
export const AD_QUEUE_SPEEDUP_FALLBACK_GEMS = 3;

/*
 * Owner decisions (2026-12-19):
 *   - `v2.collector_boost`: every working collector's hour of output lands in storage now, up to 2/day.
 *   - `v2.comeback_bonus`: a commander robbed of more than they won in the last 24 h takes +25 % of a won
 *     raid's loot from the system (the defender loses nothing more), never past that net loss.
 * Owner 2026-12-31: the same ad stands at the end of every raid that brought loot and pays 15 % of it, or the
 * comeback bonus where that is larger; once per raid, up to 5/day. The player is told the amounts, never the share.
 */
export const AD_COMEBACK_SHARE = 0.25;
export const AD_LOOT_SHARE = 0.15;
export const AD_COMEBACK_WINDOW_MS = AD_DAY_MS;

export const AD_PLACEMENT_IDS = ['test.signal', 'v2.shop_gems', 'v2.queue_speedup', 'v2.collector_boost', 'v2.comeback_bonus', 'v2.victory_chest'] as const;
export type AdPlacementId = typeof AD_PLACEMENT_IDS[number];

export const AD_PLACEMENTS: Record<AdPlacementId, { perDay: number; cooldownMs: number; testOnly: boolean; utcDay?: boolean }> = {
  'test.signal': { perDay: 10, cooldownMs: 0, testOnly: true },
  'v2.shop_gems': { perDay: 3, cooldownMs: 0, testOnly: false },
  'v2.queue_speedup': { perDay: 5, cooldownMs: 0, testOnly: false },
  'v2.collector_boost': { perDay: 2, cooldownMs: 0, testOnly: false },
  'v2.comeback_bonus': { perDay: 5, cooldownMs: 0, testOnly: false },
  // Resets at UTC midnight in lockstep with v2_victory_chest_claims (1/UTC day, no rolling 24h cross-day lockout).
  'v2.victory_chest': { perDay: 1, cooldownMs: 0, testOnly: false, utcDay: true },
};

export const isAdPlacementId = (value: string): value is AdPlacementId => AD_PLACEMENT_IDS.some((id) => id === value);

export interface AdPlacementRule {
  id: AdPlacementId;
  perDay: number;
  cooldownMs: number;
  testOnly: boolean;
  utcDay?: boolean;
}

export const adPlacementRule = (id: AdPlacementId): AdPlacementRule => ({ id, ...AD_PLACEMENTS[id] });

/** Broadest first: when two limits clear at the same instant, the broader one is named. */
export const AD_REFUSALS = ['DAILY_CAP', 'HOURLY_CAP', 'PLACEMENT_DAILY_CAP', 'PLACEMENT_COOLDOWN', 'MIN_GAP'] as const;
export type AdRefusal = typeof AD_REFUSALS[number];

/** One confirmed watch. `placement` is free text: a retired placement still spent an ad. */
export interface AdWatch {
  placement: string;
  at: number;
}

interface AdRights {
  hourLeft: number;
  dayLeft: number;
  /** Null when the question was account-wide. */
  placementDayLeft: number | null;
  lastWatchedAt: number | null;
  placementLastWatchedAt: number | null;
}

export type AdAllowance =
  | ({ ok: true } & AdRights)
  | ({ ok: false; reason: AdRefusal; retryAt: number } & AdRights);

/** When a rolling-window cap frees a slot: once enough of the oldest have left. */
function capRelease(times: readonly number[], cap: number, window: number): number | null {
  if (times.length < cap) return null;
  const sorted = [...times].sort((a, b) => a - b);
  return (sorted[sorted.length - cap] ?? 0) + window;
}

const latest = (times: readonly number[]): number | null => (times.length ? Math.max(...times) : null);

/**
 * "May this account watch an ad now?" with `placement = null`, or "may it watch one
 * for this reward?" with a placement. The answer carries the moment it may.
 *
 * `pacing: false` is the question asked when Google confirms a watch. The 30 s gap
 * paces how often an ad may START; a confirmation that arrives late, after the next
 * ad's, must not burn an ad the player already watched. Every cap still holds.
 */
export function adAllowance(
  watches: readonly AdWatch[],
  placement: AdPlacementRule | null,
  now: number,
  { pacing = true }: { pacing?: boolean } = {},
): AdAllowance {
  // A watch stamped ahead of this clock (replica skew) is inside every window.
  const day = watches.filter((watch) => now - watch.at < AD_DAY_MS).map((watch) => watch.at);
  const hour = day.filter((at) => now - at < AD_HOUR_MS);
  const mine = placement ? watches.filter((watch) => watch.placement === placement.id) : [];
  const todayUtc = placement?.utcDay ? utcDay(now) : null;
  const own = todayUtc
    ? mine.filter((watch) => watch.at >= todayUtc.startMs).map((watch) => watch.at)
    : mine.filter((watch) => now - watch.at < AD_DAY_MS).map((watch) => watch.at);
  const lastWatchedAt = latest(watches.map((watch) => watch.at));
  const placementLastWatchedAt = latest(mine.map((watch) => watch.at));
  const rights: AdRights = {
    hourLeft: Math.max(0, AD_LIMITS.perHour - hour.length),
    dayLeft: Math.max(0, AD_LIMITS.perDay - day.length),
    placementDayLeft: placement ? Math.max(0, placement.perDay - own.length) : null,
    lastWatchedAt,
    placementLastWatchedAt,
  };

  const releases: Record<AdRefusal, number | null> = {
    DAILY_CAP: capRelease(day, AD_LIMITS.perDay, AD_DAY_MS),
    HOURLY_CAP: capRelease(hour, AD_LIMITS.perHour, AD_HOUR_MS),
    PLACEMENT_DAILY_CAP: !placement
      ? null
      : todayUtc
        ? (own.length >= placement.perDay ? todayUtc.endMs : null)
        : capRelease(own, placement.perDay, AD_DAY_MS),
    PLACEMENT_COOLDOWN: placement && placementLastWatchedAt !== null ? placementLastWatchedAt + placement.cooldownMs : null,
    MIN_GAP: !pacing || lastWatchedAt === null ? null : lastWatchedAt + AD_LIMITS.minGapMs,
  };

  let binding: { reason: AdRefusal; retryAt: number } | null = null;
  for (const reason of AD_REFUSALS) {
    const retryAt = releases[reason];
    if (retryAt === null || retryAt <= now) continue;
    if (!binding || retryAt > binding.retryAt) binding = { reason, retryAt };
  }
  return binding ? { ok: false, ...binding, ...rights } : { ok: true, ...rights };
}
