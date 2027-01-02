import { describe, expect, it } from 'vitest';
import {
  AD_DAY_MS,
  AD_HOUR_MS,
  AD_LIMITS,
  AD_PLACEMENTS,
  AD_QUEUE_SPEEDUP_FALLBACK_GEMS,
  AD_QUEUE_SPEEDUP_MIN_REMAINING_MS,
  AD_QUEUE_SPEEDUP_MS,
  AD_SHOP_GEMS_REWARD,
  adAllowance,
  type AdPlacementRule,
  type AdWatch,
} from '../src/index.js';

const NOW = Date.UTC(2026, 10, 10, 12, 0, 0);
const MIN = 60_000;
const test = (offsetMs: number): AdWatch => ({ placement: 'test.signal', at: NOW + offsetMs });
const signal: AdPlacementRule = { id: 'test.signal', ...AD_PLACEMENTS['test.signal'] };

describe('ad allowance — the owner caps of 2026-11-10', () => {
  it('states the caps: 3 an hour, 10 a day, 30 s apart', () => {
    expect(AD_LIMITS).toEqual({ perHour: 3, perDay: 10, minGapMs: 30_000 });
    expect(AD_HOUR_MS).toBe(60 * MIN);
    expect(AD_DAY_MS).toBe(24 * 60 * MIN);
  });

  it('gives a fresh account every right', () => {
    expect(adAllowance([], signal, NOW)).toEqual({
      ok: true, hourLeft: 3, dayLeft: 10, placementDayLeft: 10, lastWatchedAt: null, placementLastWatchedAt: null,
    });
  });

  it('holds 30 s between two ads, and frees the right on the exact boundary', () => {
    expect(adAllowance([test(-10_000)], signal, NOW)).toMatchObject({ ok: false, reason: 'MIN_GAP', retryAt: NOW + 20_000 });
    expect(adAllowance([test(-30_000)], signal, NOW)).toMatchObject({ ok: true, hourLeft: 2, dayLeft: 9 });
  });

  it('closes the hour on the third ad and reopens it when the oldest leaves the rolling window', () => {
    const watches = [test(-50 * MIN), test(-40 * MIN), test(-30 * MIN)];
    expect(adAllowance(watches, signal, NOW)).toMatchObject({
      ok: false, reason: 'HOURLY_CAP', retryAt: NOW + 10 * MIN, hourLeft: 0, dayLeft: 7,
    });
    expect(adAllowance(watches, signal, NOW + 10 * MIN)).toMatchObject({ ok: true, hourLeft: 1 });
  });

  it('counts a watch exactly one hour old as gone from the hour', () => {
    const watches = [test(-60 * MIN), test(-40 * MIN), test(-30 * MIN)];
    expect(adAllowance(watches, signal, NOW)).toMatchObject({ ok: true, hourLeft: 1, dayLeft: 7 });
  });

  it('waits for enough old watches to leave when a history is over the cap', () => {
    const watches = [test(-55 * MIN), test(-50 * MIN), test(-45 * MIN), test(-40 * MIN)];
    // Four in the hour: two must leave before one is under three, so the second oldest decides.
    expect(adAllowance(watches, signal, NOW)).toMatchObject({ reason: 'HOURLY_CAP', retryAt: NOW + 10 * MIN, hourLeft: 0 });
  });

  it('closes the day on the tenth ad of a rolling 24 hours, with no midnight reset', () => {
    const watches = Array.from({ length: 10 }, (_, i) => test(-(23 * 60 - i * 120) * MIN));
    const result = adAllowance(watches, signal, NOW);
    expect(result).toMatchObject({ ok: false, reason: 'DAILY_CAP', dayLeft: 0, retryAt: NOW + 60 * MIN });
    expect(adAllowance(watches, signal, NOW + 60 * MIN)).toMatchObject({ ok: true, dayLeft: 1 });
  });

  it('answers with the moment every limit has cleared, and names the one that binds', () => {
    const day = Array.from({ length: 9 }, (_, i) => test(-(22 * 60 - i * 120) * MIN));
    const watches = [...day, test(-5_000)];
    const result = adAllowance(watches, signal, NOW);
    expect(result).toMatchObject({ ok: false, reason: 'DAILY_CAP', retryAt: NOW + 2 * 60 * MIN });
  });

  it('applies a placement cap and cooldown on top of the account caps', () => {
    const rare: AdPlacementRule = { id: 'test.signal', perDay: 2, cooldownMs: 90 * MIN, testOnly: true };
    expect(adAllowance([test(-60 * MIN)], rare, NOW)).toMatchObject({
      ok: false, reason: 'PLACEMENT_COOLDOWN', retryAt: NOW + 30 * MIN, placementDayLeft: 1,
    });
    expect(adAllowance([test(-20 * 60 * MIN), test(-3 * 60 * MIN)], rare, NOW)).toMatchObject({
      ok: false, reason: 'PLACEMENT_DAILY_CAP', retryAt: NOW + 4 * 60 * MIN, placementDayLeft: 0,
    });
  });

  it('charges every placement to the account caps, but only its own to its placement caps', () => {
    // A placement retired from the catalogue still spent an ad of the account's day.
    const other: AdWatch = { placement: 'retired.reward', at: NOW - 40 * MIN };
    const rare: AdPlacementRule = { id: 'test.signal', perDay: 1, cooldownMs: 0, testOnly: true };
    expect(adAllowance([other], rare, NOW)).toMatchObject({
      ok: true, hourLeft: 2, dayLeft: 9, placementDayLeft: 1, lastWatchedAt: NOW - 40 * MIN, placementLastWatchedAt: null,
    });
  });

  it('counts a watch stamped slightly ahead of this clock instead of ignoring it', () => {
    expect(adAllowance([test(5_000)], signal, NOW)).toMatchObject({ ok: false, reason: 'MIN_GAP', retryAt: NOW + 35_000 });
  });

  it('answers the account-wide question when no placement is named', () => {
    expect(adAllowance([], null, NOW)).toEqual({
      ok: true, hourLeft: 3, dayLeft: 10, placementDayLeft: null, lastWatchedAt: null, placementLastWatchedAt: null,
    });
    const hour = [test(-50 * MIN), test(-40 * MIN), test(-30 * MIN)];
    expect(adAllowance(hour, null, NOW)).toMatchObject({ ok: false, reason: 'HOURLY_CAP', retryAt: NOW + 10 * MIN });
    // A placement cooldown never closes the account.
    const rare: AdPlacementRule = { id: 'test.signal', perDay: 1, cooldownMs: 90 * MIN, testOnly: true };
    expect(adAllowance([test(-59 * MIN)], rare, NOW)).toMatchObject({ ok: false });
    expect(adAllowance([test(-59 * MIN)], null, NOW)).toMatchObject({ ok: true, hourLeft: 2 });
  });

  it('drops the 30 s pacing when Google confirms a watch, so a late callback never burns a watched ad', () => {
    expect(adAllowance([test(-5_000)], signal, NOW, { pacing: false })).toMatchObject({ ok: true, hourLeft: 2 });
    const hour = [test(-50 * MIN), test(-40 * MIN), test(-5_000)];
    expect(adAllowance(hour, signal, NOW, { pacing: false })).toMatchObject({ ok: false, reason: 'HOURLY_CAP' });
  });

  it('reports the latest watch whatever order the history arrives in', () => {
    const result = adAllowance([test(-2 * MIN), test(-90 * MIN), test(-30 * MIN)], signal, NOW);
    expect(result).toMatchObject({ lastWatchedAt: NOW - 2 * MIN, placementLastWatchedAt: NOW - 2 * MIN });
  });

  // Owner 2026-12-23: 3 gems an ad, down from 5; the stand-in never pays more than the gem ad itself.
  it('defines live v2 placements with the owner reward and daily limits (2026-12-18, 2026-12-23)', () => {
    expect(AD_PLACEMENTS['v2.shop_gems']).toEqual({ perDay: 3, cooldownMs: 0, testOnly: false });
    expect(AD_PLACEMENTS['v2.queue_speedup']).toEqual({ perDay: 5, cooldownMs: 0, testOnly: false });
    expect(AD_SHOP_GEMS_REWARD).toBe(5);
    expect(AD_QUEUE_SPEEDUP_MS).toBe(30 * MIN);
    expect(AD_QUEUE_SPEEDUP_MIN_REMAINING_MS).toBe(60_000);
    expect(AD_QUEUE_SPEEDUP_FALLBACK_GEMS).toBe(3);
  });

  it('resets UTC-day placements (v2.victory_chest) at UTC midnight instead of locking out next morning', () => {
    const chestRule: AdPlacementRule = { id: 'v2.victory_chest', ...AD_PLACEMENTS['v2.victory_chest'] };
    const day1Late = Date.UTC(2027, 0, 2, 22, 0, 0);
    const day1AlmostMidnight = Date.UTC(2027, 0, 2, 23, 30, 0);
    const day2Midnight = Date.UTC(2027, 0, 3, 0, 0, 0);
    const day2Morning = Date.UTC(2027, 0, 3, 9, 0, 0);
    const watch: AdWatch = { placement: 'v2.victory_chest', at: day1Late };
    expect(adAllowance([watch], chestRule, day1AlmostMidnight)).toMatchObject({
      ok: false, reason: 'PLACEMENT_DAILY_CAP', retryAt: day2Midnight, placementDayLeft: 0,
    });
    // Next morning (11h later, new UTC day) is open again while global 24h account cap still counts the watch.
    expect(adAllowance([watch], chestRule, day2Morning)).toMatchObject({
      ok: true, placementDayLeft: 1, dayLeft: 9,
    });
  });
});
