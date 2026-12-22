import { Capacitor } from '@capacitor/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/api/client.js';
import { adStatusSchema, adTicketStatusSchema } from '../src/api/adSchemas.js';
import { createNativeAds, type AsteraAdsPlugin } from '../src/platform/ads.js';
import { runRewardedAd, type RewardedDeps, type RewardedPhase } from '../src/lib/rewardedAd.js';

afterEach(() => { vi.restoreAllMocks(); });

const TICKET = {
  ticketId: '7d1c3f0e-3a5c-4a8e-9f61-2c1b5c7e4d10',
  adUnitId: 'ca-app-pub-3940256099942544/5224354917',
  userId: 'opaque',
  customData: '7d1c3f0e-3a5c-4a8e-9f61-2c1b5c7e4d10',
  expiresAt: '2026-11-11T12:15:00.000Z',
};

const status = (value: 'ISSUED' | 'VERIFIED' | 'GRANTED' | 'VOID', outcome: Record<string, unknown> | null = null) => ({
  id: TICKET.ticketId, placement: 'test.signal', status: value, outcome,
  issuedAt: '2026-11-11T12:00:00.000Z', expiresAt: TICKET.expiresAt, verifiedAt: null, grantedAt: null,
});

function deps(over: Partial<RewardedDeps> = {}, statuses: ReturnType<typeof status>[] = [status('GRANTED', { kind: 'test' })]) {
  let clock = 0;
  const base: RewardedDeps = {
    openTicket: vi.fn(() => Promise.resolve(TICKET)),
    ticketStatus: vi.fn(() => Promise.resolve(statuses.length > 1 ? statuses.shift()! : statuses[0]!)),
    completeTest: vi.fn(() => Promise.resolve()),
    ads: {
      prepare: vi.fn(() => Promise.resolve({ canRequestAds: true, privacyOptionsRequired: false })),
      load: vi.fn(() => Promise.resolve()),
      show: vi.fn(() => Promise.resolve({ earned: true })),
    },
    wait: vi.fn((ms: number) => { clock += ms; return Promise.resolve(); }),
    now: () => clock,
  };
  return { ...base, ...over };
}

async function run(d: RewardedDeps, testOnly = false, cancelled = () => false) {
  const phases: RewardedPhase['kind'][] = [];
  const end = await runRewardedAd(d, { placement: 'test.signal', context: {}, testOnly, cancelled }, (phase) => { phases.push(phase.kind); });
  return { end, phases };
}

describe('the rewarded ad flow, from a held press to a reward the server granted', () => {
  it('opens a ticket, plays the ad with its verification ids, and ends on the server\'s grant', async () => {
    const d = deps();
    const { end, phases } = await run(d);
    expect(end).toEqual({ kind: 'granted', outcome: { kind: 'test' } });
    expect(phases).toEqual(['opening', 'showing', 'verifying', 'granted']);
    expect(d.ads.load).toHaveBeenCalledWith(TICKET.adUnitId);
    expect(d.ads.show).toHaveBeenCalledWith({ adUnitId: TICKET.adUnitId, userId: 'opaque', customData: TICKET.ticketId });
    expect(d.completeTest).not.toHaveBeenCalled();
  });

  it('never trusts the phone: an earned ad still waits for the server', async () => {
    const d = deps({}, [status('ISSUED'), status('VERIFIED'), status('GRANTED', { kind: 'test' })]);
    const { end } = await run(d);
    expect(end.kind).toBe('granted');
    expect(d.ticketStatus).toHaveBeenCalledTimes(3);
  });

  it('asks the dev server to stand in for Google on a test placement only', async () => {
    const d = deps();
    await run(d, true);
    expect(d.completeTest).toHaveBeenCalledWith(TICKET.ticketId);
  });

  it('pays nothing for an ad closed before the reward, and says so', async () => {
    const d = deps({ ads: { ...deps().ads, show: vi.fn(() => Promise.resolve({ earned: false })) } });
    const { end } = await run(d);
    expect(end).toEqual({ kind: 'skipped' });
    expect(d.ticketStatus).not.toHaveBeenCalled();
  });

  it('carries the server\'s refusal and its reopening time', async () => {
    const d = deps({ openTicket: vi.fn(() => Promise.reject(new ApiError('AD_HOURLY_CAP', 'cap', 409, { retryAt: '2026-11-11T13:00:00.000Z' }))) });
    const { end } = await run(d);
    expect(end).toEqual({ kind: 'failed', code: 'AD_HOURLY_CAP', retryAt: '2026-11-11T13:00:00.000Z' });
    expect(d.ads.show).not.toHaveBeenCalled();
  });

  it('never plays an ad the player called off while it was loading (owner 2026-12-22)', async () => {
    const d = deps();
    const { end } = await run(d, false, () => true);
    expect(end).toEqual({ kind: 'idle' });
    expect(d.ads.show).not.toHaveBeenCalled();
  });

  it('gives up on an ad that never finishes loading', async () => {
    const d = deps({ ads: { ...deps().ads, load: vi.fn(() => new Promise<void>(() => undefined)) } });
    const { end } = await run(d);
    expect(end).toEqual({ kind: 'failed', code: 'FAILED' });
    expect(d.now()).toBe(20_000);
    expect(d.ads.show).not.toHaveBeenCalled();
  });

  it('stops before an ad when the player has not consented to ads', async () => {
    const d = deps({ ads: { ...deps().ads, prepare: vi.fn(() => Promise.resolve({ canRequestAds: false, privacyOptionsRequired: true })) } });
    expect((await run(d)).end).toEqual({ kind: 'failed', code: 'CONSENT' });
  });

  it('tells an empty ad inventory apart from a broken one', async () => {
    const empty = deps({ ads: { ...deps().ads, load: vi.fn(() => Promise.reject(Object.assign(new Error('no fill'), { code: 'NO_FILL' }))) } });
    expect((await run(empty)).end).toEqual({ kind: 'failed', code: 'NO_FILL' });
    const broken = deps({ ads: { ...deps().ads, show: vi.fn(() => Promise.reject(new Error('boom'))) } });
    expect((await run(broken)).end).toEqual({ kind: 'failed', code: 'FAILED' });
  });

  it('reports a refused reward with the server\'s reason', async () => {
    const d = deps({}, [status('VOID', { reason: 'HOURLY_CAP' })]);
    expect((await run(d)).end).toEqual({ kind: 'void', reason: 'HOURLY_CAP' });
  });

  it('stops waiting after a minute and promises the reward will still come', async () => {
    const d = deps({}, [status('ISSUED')]);
    const { end } = await run(d);
    expect(end).toEqual({ kind: 'pending', ticketId: TICKET.ticketId });
    // This clock moves with every wait asked for, the ad's 20 s to load included.
    expect(d.now() - 20_000).toBeGreaterThanOrEqual(60_000);
    expect(d.now() - 20_000).toBeLessThan(65_000);
  });

  it('keeps polling through a dropped connection while it waits', async () => {
    const answers = [Promise.reject(new Error('offline')), Promise.resolve(status('GRANTED', { kind: 'test' }))];
    const d = deps({ ticketStatus: vi.fn(() => answers.shift()!) });
    expect((await run(d)).end.kind).toBe('granted');
  });
});

describe('the AsteraAds bridge', () => {
  /** The Android app with the plugin compiled in (or not). */
  const asAndroid = (plugin = true) => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    vi.spyOn(Capacitor, 'isPluginAvailable').mockReturnValue(plugin);
  };

  const plugin = (over: Partial<AsteraAdsPlugin> = {}): AsteraAdsPlugin => ({
    prepare: vi.fn(() => Promise.resolve({ canRequestAds: true, privacyOptionsRequired: true })),
    consent: vi.fn(() => Promise.resolve({ canRequestAds: true, privacyOptionsRequired: true })),
    load: vi.fn(() => Promise.resolve({})),
    show: vi.fn(() => Promise.resolve({ earned: true })),
    privacyOptions: vi.fn(() => Promise.resolve({})),
    ...over,
  });

  it('is unavailable without the native plugin', async () => {
    asAndroid(false);
    const ads = createNativeAds(plugin());
    expect(ads.available()).toBe(false);
    await expect(ads.prepare()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('stays off on the web even where a plugin would answer', () => {
    vi.spyOn(Capacitor, 'isPluginAvailable').mockReturnValue(true);
    expect(createNativeAds(plugin()).available()).toBe(false);
  });

  it('prepares once and shares the answer', async () => {
    asAndroid();
    const native = plugin();
    const ads = createNativeAds(native);
    const [a, b] = await Promise.all([ads.prepare(), ads.prepare()]);
    expect(a).toEqual({ canRequestAds: true, privacyOptionsRequired: true });
    expect(b).toBe(a);
    expect(native.prepare).toHaveBeenCalledTimes(1);
  });

  it('turns a malformed native answer into a failure instead of a reward', async () => {
    asAndroid();
    const ads = createNativeAds(plugin({ show: vi.fn(() => Promise.resolve({ earned: 'yes' })) }));
    await expect(ads.show({ adUnitId: 'x', userId: 'y', customData: 'z' })).rejects.toMatchObject({ code: 'FAILED' });
  });

  it('remembers across launches that this player must be able to reopen the ad privacy choice', async () => {
    asAndroid();
    localStorage.clear();
    const ads = createNativeAds(plugin());
    expect(ads.privacyRequired()).toBe(false);
    await ads.prepare();
    expect(ads.privacyRequired()).toBe(true);
    expect(createNativeAds(plugin()).privacyRequired()).toBe(true);
    await createNativeAds(plugin({ prepare: vi.fn(() => Promise.resolve({ canRequestAds: true, privacyOptionsRequired: false })) })).prepare();
    expect(createNativeAds(plugin()).privacyRequired()).toBe(false);
  });

  it('never offers the ad privacy choice where there are no ads', () => {
    localStorage.setItem('astera.ads.privacy.v1', '1');
    expect(createNativeAds(plugin()).privacyRequired()).toBe(false);
    localStorage.clear();
  });

  /** Owner 2026-12-18: the Important notice asks Google's consent check at launch, without starting the ad SDK. */
  it('asks the consent check alone, and remembers the way back to it', async () => {
    asAndroid();
    localStorage.clear();
    const native = plugin();
    const ads = createNativeAds(native);
    expect(await ads.consent()).toEqual({ canRequestAds: true, privacyOptionsRequired: true });
    expect(native.consent).toHaveBeenCalledTimes(1);
    expect(native.prepare).not.toHaveBeenCalled();
    expect(ads.privacyRequired()).toBe(true);
    localStorage.clear();
  });

  it('answers the consent check as "no ads" where it cannot be asked', async () => {
    asAndroid(false);
    expect(await createNativeAds(plugin()).consent()).toEqual({ canRequestAds: false, privacyOptionsRequired: false });
    asAndroid();
    const broken = createNativeAds(plugin({ consent: vi.fn(() => Promise.reject(new Error('offline'))) }));
    expect(await broken.consent()).toEqual({ canRequestAds: false, privacyOptionsRequired: false });
  });

  it('keeps the native error code', async () => {
    asAndroid();
    const ads = createNativeAds(plugin({ load: vi.fn(() => Promise.reject(Object.assign(new Error('none'), { code: 'NO_FILL' }))) }));
    await expect(ads.load('x')).rejects.toMatchObject({ code: 'NO_FILL' });
  });
});

describe('the ad status wire format', () => {
  it('reads a dark server and a live one', () => {
    expect(adStatusSchema.parse({ enabled: false, adUnitId: null, limits: null, account: null, placements: [] }).enabled).toBe(false);
    const live = adStatusSchema.parse({
      enabled: true, adUnitId: TICKET.adUnitId, limits: { perHour: 3, perDay: 10, minGapSeconds: 30 },
      account: { available: false, reason: 'HOURLY_CAP', retryAt: '2026-11-11T13:00:00.000Z', hourLeft: 0, dayLeft: 7, lastWatchedAt: '2026-11-11T12:10:00.000Z' },
      placements: [{ id: 'future.reward', available: true, reason: null, retryAt: null, remainingToday: 3, lastWatchedAt: null }],
    });
    // A placement this client does not know yet must not break the whole read.
    expect(live.placements[0]!.id).toBe('future.reward');
  });

  it('reads a ticket\'s settlement', () => {
    expect(adTicketStatusSchema.parse(status('GRANTED', { kind: 'test' })).status).toBe('GRANTED');
    expect(() => adTicketStatusSchema.parse({ ...status('GRANTED'), status: 'PAID' })).toThrow();
  });
});
