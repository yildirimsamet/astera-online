import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import { TokenService } from '../src/auth/tokens.js';
import { accounts, adWatches, scheduledEvents } from '../src/db/schema.js';
import { adUserId } from '../src/services/ads/admobSsv.js';
import { makeAccount, seedWorld, testDb, testEnv, type Fixture } from './helpers.js';
import type * as Bus from '../src/stream/bus.js';

const personal = vi.hoisted(() => [] as { playerId: string; kind: string }[]);
vi.mock('../src/stream/bus.js', async (importOriginal) => {
  const actual = await importOriginal<typeof Bus>();
  return { ...actual, publishAd: (...args: Parameters<typeof Bus.publishAd>) => {
    personal.push({ playerId: args[1], kind: 'private:ad' });
    return actual.publishAd(...args);
  } };
});

const MIN = 60_000;
const SECRET = 'admob-user-secret-that-is-at-least-32-chars';
const AD_UNIT = 'ca-app-pub-3940256099942544/5224354917';
const google = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const KEY_ID = 3335741209;
const keyFile = { keys: [{ keyId: KEY_ID, pem: google.publicKey.export({ type: 'spki', format: 'pem' }).toString() }] };

afterAll(async () => { const { close } = await testDb(); await close(); });

describe('rewarded ads service', () => {
  let fixture: Fixture;
  let app: ReturnType<typeof buildApp>['app'];
  let close: (() => Promise<void>) | null = null;
  let tokens: TokenService;
  let me: { authorization: string };
  let other: { authorization: string };
  let keysAvailable: boolean;

  async function start(over: Record<string, string> = {}) {
    if (close) await close();
    const built = buildApp({
      env: testEnv({ ADMOB_ENABLED: 'true', ADMOB_REWARDED_AD_UNIT: AD_UNIT, ADMOB_SSV_USER_SECRET: SECRET, ADS_TEST_PLACEMENT: 'true', ...over }),
      db: fixture.db, clock: fixture.clock, logger: pino({ level: 'silent' }),
      admobKeys: () => (keysAvailable ? Promise.resolve(keyFile) : Promise.reject(new Error('offline'))),
    });
    app = built.app;
    close = built.close;
    await app.ready();
  }

  beforeEach(async () => {
    fixture = await seedWorld(2);
    personal.length = 0;
    keysAvailable = true;
    tokens = new TokenService('test-secret-that-is-long-enough', 15, 30);
    me = { authorization: `Bearer ${await tokens.issueAccess(fixture.accountIds[0]!)}` };
    other = { authorization: `Bearer ${await tokens.issueAccess(fixture.accountIds[1]!)}` };
    await start();
  });

  afterEach(async () => { if (close) await close(); close = null; });

  const status = async (headers: Record<string, string> = me) => {
    const response = await app.inject({ method: 'GET', url: '/api/ads', headers });
    expect(response.statusCode).toBe(200);
    return response.json<{
      enabled: boolean; adUnitId: string | null;
      limits: { perHour: number; perDay: number; minGapSeconds: number } | null;
      account: { available: boolean; reason: string | null; retryAt: string | null; hourLeft: number; dayLeft: number; lastWatchedAt: string | null } | null;
      placements: { id: string; available: boolean; reason: string | null; retryAt: string | null; remainingToday: number; lastWatchedAt: string | null }[];
    }>();
  };

  const ticket = (headers: Record<string, string> = me, body: Record<string, unknown> = { placement: 'test.signal' }) =>
    app.inject({ method: 'POST', url: '/api/ads/tickets', headers, payload: body });

  const open = async (headers: Record<string, string> = me) => {
    const response = await ticket(headers);
    expect(response.statusCode).toBe(200);
    return response.json<{ ticketId: string; adUnitId: string; userId: string; customData: string; expiresAt: string }>();
  };

  /** Google's callback for a ticket, signed with the key the app was handed. */
  function ssvQuery(input: { customData: string; userId: string; transactionId?: string; adUnit?: string }): string {
    const signed = [
      'ad_network=5450213213286189855', `ad_unit=${input.adUnit ?? '5224354917'}`, `custom_data=${input.customData}`,
      'reward_amount=1', 'reward_item=signal', `timestamp=${fixture.clock.now().getTime()}`,
      `transaction_id=${input.transactionId ?? `tx-${randomUUID()}`}`, `user_id=${input.userId}`,
    ].join('&');
    const signature = sign('sha256', Buffer.from(signed), { key: google.privateKey, dsaEncoding: 'der' }).toString('base64url');
    return `${signed}&signature=${signature}&key_id=${KEY_ID}`;
  }

  const ssv = (query: string) => app.inject({ method: 'GET', url: `/api/ads/admob/ssv?${query}` });

  const watch = async (headers: Record<string, string> = me) => {
    const opened = await open(headers);
    const response = await ssv(ssvQuery(opened));
    expect(response.statusCode).toBe(200);
    return opened;
  };

  const row = async (id: string) => (await fixture.db.select().from(adWatches).where(eq(adWatches.id, id)))[0]!;

  it('stays dark while the operator switch is off', async () => {
    await start({ ADMOB_ENABLED: 'false', ADMOB_REWARDED_AD_UNIT: '', ADMOB_SSV_USER_SECRET: '' });
    expect(await status()).toEqual({ enabled: false, adUnitId: null, limits: null, account: null, placements: [] });
    const refused = await ticket();
    expect(refused.statusCode).toBe(503);
    expect(refused.json<{ error: string }>().error).toBe('ADS_UNAVAILABLE');
  });

  it('refuses to boot ads without an ad unit and a long user secret', () => {
    expect(() => testEnv({ ADMOB_ENABLED: 'true', ADMOB_REWARDED_AD_UNIT: AD_UNIT, ADMOB_SSV_USER_SECRET: 'short' })).toThrow();
    expect(() => testEnv({ ADMOB_ENABLED: 'true', ADMOB_REWARDED_AD_UNIT: '', ADMOB_SSV_USER_SECRET: SECRET })).toThrow();
    expect(() => testEnv({ ADMOB_REWARDED_AD_UNIT: 'not-an-ad-unit' })).toThrow();
  });

  it('answers both questions for a fresh account: may I watch now, and may I watch for this reward', async () => {
    expect(await status()).toEqual({
      enabled: true,
      adUnitId: AD_UNIT,
      limits: { perHour: 3, perDay: 10, minGapSeconds: 30 },
      account: { available: true, reason: null, retryAt: null, hourLeft: 3, dayLeft: 10, lastWatchedAt: null },
      placements: [
        { id: 'test.signal', available: true, reason: null, retryAt: null, remainingToday: 10, lastWatchedAt: null },
        { id: 'v2.shop_gems', available: true, reason: null, retryAt: null, remainingToday: 3, lastWatchedAt: null },
        { id: 'v2.queue_speedup', available: true, reason: null, retryAt: null, remainingToday: 5, lastWatchedAt: null },
        { id: 'v2.collector_boost', available: true, reason: null, retryAt: null, remainingToday: 2, lastWatchedAt: null },
        { id: 'v2.comeback_bonus', available: true, reason: null, retryAt: null, remainingToday: 5, lastWatchedAt: null },
        { id: 'v2.victory_chest', available: true, reason: null, retryAt: null, remainingToday: 1, lastWatchedAt: null },
      ],
    });
  });

  it('hides the test reward unless the environment offers it', async () => {
    await start({ ADS_TEST_PLACEMENT: 'false' });
    expect((await status()).placements.map((p) => p.id)).toEqual(['v2.shop_gems', 'v2.queue_speedup', 'v2.collector_boost', 'v2.comeback_bonus', 'v2.victory_chest']);
    const refused = await ticket();
    expect(refused.statusCode).toBe(404);
    expect(refused.json<{ error: string }>().error).toBe('AD_PLACEMENT_UNKNOWN');
  });

  it('opens a ticket without spending a right, and hands Google an opaque user id', async () => {
    const opened = await open();
    expect(opened).toEqual({
      ticketId: opened.customData,
      adUnitId: AD_UNIT,
      userId: adUserId(SECRET, fixture.accountIds[0]!),
      customData: opened.ticketId,
      expiresAt: new Date(fixture.clock.now().getTime() + 15 * MIN).toISOString(),
    });
    expect((await status()).account).toMatchObject({ hourLeft: 3, dayLeft: 10 });
    expect((await row(opened.ticketId)).status).toBe('ISSUED');
  });

  it.each([
    ['no session', {}, { placement: 'test.signal' }, 401],
    ['an unknown placement', null, { placement: 'free.money' }, 400],
    ['an extra field', null, { placement: 'test.signal', amount: 999 }, 400],
    ['a context the reward does not take', null, { placement: 'test.signal', context: { buildId: 'x' } }, 400],
  ])('refuses a ticket with %s', async (_name, headers, body, code) => {
    const response = await ticket(headers ?? me, body);
    expect(response.statusCode).toBe(code);
  });

  it('grants once Google confirms, tells the commander, and spends the right', async () => {
    const opened = await watch();
    const done = await row(opened.ticketId);
    expect(done).toMatchObject({ status: 'GRANTED', outcome: { kind: 'test' } });
    expect(done.verifiedAt?.getTime()).toBe(fixture.clock.now().getTime());
    expect(personal).toContainEqual({ playerId: fixture.playerIds[0], kind: 'private:ad' });
    const view = await app.inject({ method: 'GET', url: `/api/ads/tickets/${opened.ticketId}`, headers: me });
    expect(view.json()).toMatchObject({ id: opened.ticketId, placement: 'test.signal', status: 'GRANTED', outcome: { kind: 'test' } });
    expect((await status()).account).toMatchObject({ hourLeft: 2, dayLeft: 9, lastWatchedAt: fixture.clock.now().toISOString() });
  });

  it('lands a retried callback on the same watch, once', async () => {
    const opened = await open();
    const query = ssvQuery({ ...opened, transactionId: 'tx-retried' });
    expect((await ssv(query)).statusCode).toBe(200);
    expect((await ssv(query)).statusCode).toBe(200);
    expect(await fixture.db.select().from(adWatches).where(eq(adWatches.accountId, fixture.accountIds[0]!))).toHaveLength(1);
    expect(personal.filter((event) => event.kind === 'private:ad')).toHaveLength(1);
  });

  it('grants one reward when two callbacks race for one ticket', async () => {
    const opened = await open();
    const results = await Promise.all([ssv(ssvQuery(opened)), ssv(ssvQuery(opened))]);
    expect(results.map((r) => r.statusCode)).toEqual([200, 200]);
    expect((await row(opened.ticketId)).status).toBe('GRANTED');
    expect(personal.filter((event) => event.kind === 'private:ad')).toHaveLength(1);
  });

  it('counts the caps again when Google confirms, so parallel tickets cannot beat the hour', async () => {
    await watch();
    fixture.clock.advance(1);
    await watch();
    fixture.clock.advance(1);
    const [a, b] = [await open(), await open()];
    await Promise.all([ssv(ssvQuery(a)), ssv(ssvQuery(b))]);
    const statuses = [(await row(a.ticketId)).status, (await row(b.ticketId)).status].sort();
    expect(statuses).toEqual(['GRANTED', 'VOID']);
    const voided = [await row(a.ticketId), await row(b.ticketId)].find((w) => w.status === 'VOID')!;
    expect(voided.outcome).toEqual({ reason: 'HOURLY_CAP' });
  });

  it('refuses the fourth ticket of an hour and says when the next one opens', async () => {
    const first = fixture.clock.now().getTime();
    for (let i = 0; i < 3; i++) { await watch(); fixture.clock.advance(1); }
    const refused = await ticket();
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: 'AD_HOURLY_CAP', params: { retryAt: new Date(first + 60 * MIN).toISOString() } });
    expect((await status()).account).toMatchObject({ available: false, reason: 'HOURLY_CAP', hourLeft: 0 });
    fixture.clock.set(new Date(first + 60 * MIN));
    expect((await ticket()).statusCode).toBe(200);
  });

  it('holds 30 seconds between two ads', async () => {
    await watch();
    fixture.clock.advance(0.25);
    const refused = await ticket();
    expect(refused.json()).toMatchObject({ error: 'AD_MIN_GAP' });
    fixture.clock.advance(0.25);
    expect((await ticket()).statusCode).toBe(200);
  });

  it('keeps one account\'s caps away from another', async () => {
    for (let i = 0; i < 3; i++) { await watch(); fixture.clock.advance(1); }
    expect((await status(other)).account).toMatchObject({ available: true, hourLeft: 3 });
  });

  it('ignores a genuine callback that names somebody else, another ad unit, or a ticket too old', async () => {
    const mine = await open();
    await ssv(ssvQuery({ customData: mine.customData, userId: adUserId(SECRET, fixture.accountIds[1]!) }));
    await ssv(ssvQuery({ ...mine, adUnit: '1111111111' }));
    expect((await row(mine.ticketId)).status).toBe('ISSUED');
    fixture.clock.advance(61);
    expect((await ssv(ssvQuery(mine))).statusCode).toBe(200);
    expect((await row(mine.ticketId)).status).toBe('ISSUED');
    expect((await status()).account).toMatchObject({ hourLeft: 3 });
  });

  it('still pays a ticket that expired or was replaced, while Google confirms within the hour', async () => {
    const early = await open();
    fixture.clock.advance(20);
    await open();
    await ssv(ssvQuery(early));
    expect((await row(early.ticketId)).status).toBe('GRANTED');
  });

  it('answers 200 to a genuine callback for a ticket it never issued', async () => {
    expect((await ssv(ssvQuery({ customData: randomUUID(), userId: 'nobody' }))).statusCode).toBe(200);
  });

  it('answers 200 to the URL check in AdMob\'s console, which names no ticket', async () => {
    const signed = `ad_network=5450213213286189855&ad_unit=5224354917&reward_amount=1&reward_item=Reward&timestamp=${fixture.clock.now().getTime()}&transaction_id=123456789`;
    const signature = sign('sha256', Buffer.from(signed), { key: google.privateKey, dsaEncoding: 'der' }).toString('base64url');
    expect((await ssv(`${signed}&signature=${signature}&key_id=${KEY_ID}`)).statusCode).toBe(200);
  });

  it('refuses a forged callback outright', async () => {
    const opened = await open();
    const forged = ssvQuery(opened).replace(/signature=[^&]+/, 'signature=MEUCIQ');
    expect((await ssv(forged)).statusCode).toBe(401);
    expect((await ssv('user_id=me&custom_data=x')).statusCode).toBe(401);
    expect((await row(opened.ticketId)).status).toBe('ISSUED');
  });

  it('asks Google to retry when its key file cannot be read', async () => {
    keysAvailable = false;
    const opened = await open();
    expect((await ssv(ssvQuery(opened))).statusCode).toBe(503);
    expect((await row(opened.ticketId)).status).toBe('ISSUED');
  });

  it('shows a ticket only to its owner', async () => {
    const opened = await open();
    const response = await app.inject({ method: 'GET', url: `/api/ads/tickets/${opened.ticketId}`, headers: other });
    expect(response.statusCode).toBe(404);
  });

  it('lets dev and stage finish a test ad without Google, and nowhere else', async () => {
    const opened = await open();
    const done = await app.inject({ method: 'POST', url: `/api/ads/dev/complete/${opened.ticketId}`, headers: me });
    expect(done.statusCode).toBe(200);
    expect((await row(opened.ticketId)).status).toBe('GRANTED');
    const foreign = await open(other);
    expect((await app.inject({ method: 'POST', url: `/api/ads/dev/complete/${foreign.ticketId}`, headers: me })).statusCode).toBe(404);
    await start({ ADS_TEST_PLACEMENT: 'false' });
    expect((await app.inject({ method: 'POST', url: `/api/ads/dev/complete/${randomUUID()}`, headers: me })).statusCode).toBe(404);
  });

  it('serves an account without a seat, and erases its watches with the account', async () => {
    const { id: lone } = await makeAccount(fixture.db, 'Lone');
    const headers = { authorization: `Bearer ${await tokens.issueAccess(lone)}` };
    const opened = await watch(headers);
    expect((await row(opened.ticketId)).status).toBe('GRANTED');
    await fixture.db.delete(accounts).where(eq(accounts.id, lone));
    expect(await fixture.db.select().from(adWatches).where(eq(adWatches.accountId, lone))).toEqual([]);
  });

  it('leaves a safety-net settle event behind every confirmed watch with a seat', async () => {
    const opened = await watch();
    const events = await fixture.db.select().from(scheduledEvents)
      .where(and(eq(scheduledEvents.kind, 'ad_settle'), eq(scheduledEvents.refId, opened.ticketId)));
    expect(events).toHaveLength(1);
    expect(events[0]!.resolveAt.getTime()).toBe(fixture.clock.now().getTime() + MIN);
  });
});
