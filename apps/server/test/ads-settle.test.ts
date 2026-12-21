import { and, eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { BASE_RULESET_VERSION } from '@astera/rules';
import { adWatches, scheduledEvents, seasons } from '../src/db/schema.js';
import type { AdGrantResult } from '../src/services/ads/adPlacements.js';
import { adUserId } from '../src/services/ads/admobSsv.js';
import { issueAdTicket, pruneAdWatches, recordAdmobWatch, sweepAdWatches, type AdSettings } from '../src/services/ads/adWatches.js';
import { HANDLERS } from '../src/worker/handlers.js';
import { EventWorker } from '../src/worker/loop.js';
import { seedWorld, testDb, type Fixture } from './helpers.js';
import type * as Placements from '../src/services/ads/adPlacements.js';

/**
 * A REWARD THAT CANNOT LAND NOW MUST NOT BURN THE AD THE PLAYER WATCHED.
 *
 * The test placement always grants, so its handler is replaced here by one each
 * case steers: not now, broken, or never.
 */
const grant = vi.hoisted(() => ({ next: [] as (() => Promise<AdGrantResult>)[] }));
vi.mock('../src/services/ads/adPlacements.js', async (importOriginal) => {
  const actual = await importOriginal<typeof Placements>();
  const steered = { ...actual.AD_HANDLERS['test.signal'], grant: () => (grant.next.shift() ?? (() => Promise.resolve<AdGrantResult>({ kind: 'granted', outcome: { kind: 'test' } })))() };
  return { ...actual, AD_HANDLERS: { 'test.signal': steered } };
});

const MIN = 60_000;
const settings: AdSettings = {
  enabled: true,
  adUnitId: 'ca-app-pub-3940256099942544/5224354917',
  userSecret: 'admob-user-secret-that-is-at-least-32-chars',
  testPlacement: true,
};

afterAll(async () => { const { close } = await testDb(); await close(); });

describe('settling a confirmed ad', () => {
  let fixture: Fixture;
  let account: string;

  beforeEach(async () => {
    fixture = await seedWorld(1);
    account = fixture.accountIds[0]!;
    grant.next = [];
  });

  const confirm = async () => {
    const ticket = await issueAdTicket(fixture.db, settings, account, 'test.signal', {}, fixture.clock.now());
    const outcome = await recordAdmobWatch(fixture.db, settings, {
      adUnit: '5224354917', customData: ticket.ticketId, userId: adUserId(settings.userSecret, account),
      transactionId: `tx-${ticket.ticketId}`, timestamp: fixture.clock.now().getTime(), keyId: '1',
    }, fixture.clock.now(), () => undefined);
    return { id: ticket.ticketId, outcome };
  };

  const row = async (id: string) => (await fixture.db.select().from(adWatches).where(eq(adWatches.id, id)))[0]!;
  const settleEvents = (id: string) => fixture.db.select().from(scheduledEvents)
    .where(and(eq(scheduledEvents.kind, 'ad_settle'), eq(scheduledEvents.refId, id)));

  /** Run every due settle event for this watch, as the worker would. */
  async function runDue(id: string) {
    for (const event of await settleEvents(id)) {
      if (event.status !== 'pending' || event.resolveAt > fixture.clock.now()) continue;
      await HANDLERS.ad_settle!({ db: fixture.db, clock: fixture.clock }, event);
      await fixture.db.update(scheduledEvents).set({ status: 'done' }).where(eq(scheduledEvents.id, event.id));
    }
  }

  it('keeps a "not now" watch confirmed, counted, and tries again in 15 minutes', async () => {
    grant.next.push(() => Promise.resolve({ kind: 'retry', reason: 'VACATION_ACTIVE' }));
    const { id, outcome } = await confirm();
    expect(outcome).toBe('VERIFIED');
    expect(await row(id)).toMatchObject({ status: 'VERIFIED', grantedAt: null });
    const times = (await settleEvents(id)).map((event) => event.resolveAt.getTime() - fixture.clock.now().getTime()).sort((a, b) => a - b);
    expect(times).toEqual([MIN, 15 * MIN]);
    fixture.clock.advance(15);
    await runDue(id);
    expect(await row(id)).toMatchObject({ status: 'GRANTED', outcome: { kind: 'test' } });
  });

  it('commits the confirmation even when the reward code throws, and the safety net pays later', async () => {
    grant.next.push(() => Promise.reject(new Error('planet lock lost')));
    const { id, outcome } = await confirm();
    expect(outcome).toBe('VERIFIED');
    expect((await row(id)).status).toBe('VERIFIED');
    fixture.clock.advance(1);
    await runDue(id);
    expect((await row(id)).status).toBe('GRANTED');
  });

  it('reschedules instead of burning the queue when the worker\'s own settle throws', async () => {
    grant.next.push(
      () => Promise.reject(new Error('first')),
      () => Promise.reject(new Error('second')),
    );
    const { id } = await confirm();
    fixture.clock.advance(1);
    await runDue(id);
    expect((await row(id)).status).toBe('VERIFIED');
    expect((await settleEvents(id)).filter((event) => event.status === 'pending')).toHaveLength(1);
    fixture.clock.advance(15);
    await runDue(id);
    expect((await row(id)).status).toBe('GRANTED');
  });

  it('records a reward that can never land as VOID, with the reason, still counted', async () => {
    grant.next.push(() => Promise.resolve({ kind: 'void', reason: 'TARGET_GONE' }));
    const { id, outcome } = await confirm();
    expect(outcome).toBe('VOID');
    expect(await row(id)).toMatchObject({ status: 'VOID', outcome: { reason: 'TARGET_GONE' } });
    expect((await row(id)).verifiedAt).not.toBeNull();
  });

  it('gives up after a week of "not now" and says so', async () => {
    grant.next.push(() => Promise.resolve({ kind: 'retry', reason: 'VACATION_ACTIVE' }));
    const { id } = await confirm();
    fixture.clock.advance(7 * 24 * 60 + 1);
    grant.next.push(() => Promise.resolve({ kind: 'retry', reason: 'VACATION_ACTIVE' }));
    await runDue(id);
    expect(await row(id)).toMatchObject({ status: 'VOID', outcome: { reason: 'UNDELIVERABLE' } });
  });

  /** Review 2026-12-19: a watch with no seat has no settle event to carry it; the hourly sweep does. */
  it('settles a seatless watch whose reward could not land at once, from the sweep', async () => {
    const ticket = await issueAdTicket(fixture.db, settings, account, 'test.signal', {}, fixture.clock.now());
    await fixture.db.update(adWatches).set({ playerId: null }).where(eq(adWatches.id, ticket.ticketId));
    grant.next.push(() => Promise.resolve({ kind: 'retry', reason: 'UNDER_ATTACK' }));
    expect(await recordAdmobWatch(fixture.db, settings, {
      adUnit: '5224354917', customData: ticket.ticketId, userId: adUserId(settings.userSecret, account),
      transactionId: `tx-${ticket.ticketId}`, timestamp: fixture.clock.now().getTime(), keyId: '1',
    }, fixture.clock.now(), () => undefined)).toBe('VERIFIED');
    expect(await settleEvents(ticket.ticketId)).toEqual([]);
    await sweepAdWatches(fixture.db, fixture.clock.now());
    expect((await row(ticket.ticketId)).status).toBe('VERIFIED');
    fixture.clock.advance(16);
    await sweepAdWatches(fixture.db, fixture.clock.now());
    expect(await row(ticket.ticketId)).toMatchObject({ status: 'GRANTED', outcome: { kind: 'test' } });
  });

  it('forgets unconfirmed tickets after two days and the ledger after ninety', async () => {
    const watched = await confirm();
    fixture.clock.advance(1);
    const unwatched = await issueAdTicket(fixture.db, settings, account, 'test.signal', {}, fixture.clock.now());
    // Now two days and one minute after the unwatched ticket.
    fixture.clock.advance(2 * 24 * 60 + 1);
    await pruneAdWatches(fixture.db, fixture.clock.now());
    expect((await fixture.db.select({ id: adWatches.id }).from(adWatches)).map((w) => w.id)).toEqual([watched.id]);
    // One minute short of ninety days after the watch, then one past.
    fixture.clock.advance(88 * 24 * 60 - 3);
    await pruneAdWatches(fixture.db, fixture.clock.now());
    expect(await fixture.db.select().from(adWatches)).toHaveLength(1);
    fixture.clock.advance(2);
    await pruneAdWatches(fixture.db, fixture.clock.now());
    expect(await fixture.db.select().from(adWatches)).toEqual([]);
    expect(unwatched.ticketId).not.toBe(watched.id);
  });

  it('settles once however often the event fires', async () => {
    const { id } = await confirm();
    expect((await row(id)).status).toBe('GRANTED');
    fixture.clock.advance(1);
    grant.next.push(() => Promise.reject(new Error('must not be called')));
    await runDue(id);
    expect(await row(id)).toMatchObject({ status: 'GRANTED', outcome: { kind: 'test' } });
    expect(grant.next).toHaveLength(1);
  });

  it('claims and settles due ad_settle events when the worker runs in v2 mode', async () => {
    grant.next.push(() => Promise.resolve({ kind: 'retry', reason: 'UNDER_ATTACK' }));
    const { id, outcome } = await confirm();
    expect(outcome).toBe('VERIFIED');
    fixture.clock.advance(15);
    // A v2 worker takes only v2 worlds' events (b5112c38): the seeded world becomes one, as every world is after the cutover.
    await fixture.db.update(seasons).set({ rulesetVersion: BASE_RULESET_VERSION });
    const worker = new EventWorker(fixture.db, fixture.clock, { pollMs: 1000, batch: 100, staleMinutes: 5, engineMode: 'v2' }, pino({ level: 'silent' }));
    const result = await worker.tick();
    expect(result.claimed).toBeGreaterThanOrEqual(1);
    expect(await row(id)).toMatchObject({ status: 'GRANTED', outcome: { kind: 'test' } });
  });

  it('runs the hourly ad sweep and prune pass when the worker runs in v2 mode', async () => {
    const ticket = await issueAdTicket(fixture.db, settings, account, 'test.signal', {}, fixture.clock.now());
    await fixture.db.update(adWatches).set({ playerId: null }).where(eq(adWatches.id, ticket.ticketId));
    grant.next.push(() => Promise.resolve({ kind: 'retry', reason: 'UNDER_ATTACK' }));
    expect(await recordAdmobWatch(fixture.db, settings, {
      adUnit: '5224354917', customData: ticket.ticketId, userId: adUserId(settings.userSecret, account),
      transactionId: `tx-${ticket.ticketId}`, timestamp: fixture.clock.now().getTime(), keyId: '1',
    }, fixture.clock.now(), () => undefined)).toBe('VERIFIED');
    fixture.clock.advance(1);
    const unwatched = await issueAdTicket(fixture.db, settings, account, 'test.signal', {}, fixture.clock.now());
    fixture.clock.advance(2 * 24 * 60 + 1);
    const worker = new EventWorker(fixture.db, fixture.clock, { pollMs: 1000, batch: 100, staleMinutes: 5, engineMode: 'v2' }, pino({ level: 'silent' }));
    await worker.tick();
    expect(await row(ticket.ticketId)).toMatchObject({ status: 'GRANTED', outcome: { kind: 'test' } });
    const remaining = await fixture.db.select({ id: adWatches.id }).from(adWatches);
    expect(remaining.map((w) => w.id)).toEqual([ticket.ticketId]);
    expect(unwatched.ticketId).not.toBe(ticket.ticketId);
  });
});
