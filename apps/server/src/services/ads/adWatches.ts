import { and, asc, eq, gt, lt, or, sql } from 'drizzle-orm';
import {
  AD_DAY_MS,
  AD_LIMITS,
  AD_PLACEMENTS,
  AD_PLACEMENT_IDS,
  adAllowance,
  adPlacementRule,
  isAdPlacementId,
  type AdAllowance,
  type AdPlacementId,
  type AdRefusal,
  type AdWatch,
} from '@astera/rules';
import type { Db, Queryable, Tx } from '../../db/client.js';
import { adWatches, players } from '../../db/schema.js';
import type { Env } from '../../env.js';
import { publishAd } from '../../stream/bus.js';
import { schedule } from '../../worker/queue.js';
import { GameError } from '../planet.js';
import { AD_HANDLERS, type AdGrantResult, type AdSeat } from './adPlacements.js';
import { adUserId, type AdmobCallback } from './admobSsv.js';

/**
 * THE REWARDED-AD LEDGER: TICKET → GOOGLE'S CONFIRMATION → REWARD.
 *
 *   1. `issueAdTicket` checks the caps and opens a ticket. It spends nothing.
 *   2. Google's signed callback (`recordAdmobWatch`) confirms the watch. The caps
 *      are counted AGAIN, under an account lock, so parallel tickets cannot beat
 *      them; the watch is then written as VERIFIED, which is what counts.
 *   3. `settleAdWatch` hands it to the placement handler, in its own transaction,
 *      so a reward that cannot land now leaves a confirmed watch behind instead of
 *      rolling it back. A settle event a minute later is the safety net.
 */

const MINUTE_MS = 60_000;
/** How long a ticket stays the one the client should play. */
const TICKET_MS = 15 * MINUTE_MS;
/** Google may confirm late; a watched ad within this hour is still honoured. */
const CONFIRM_WINDOW_MS = 60 * MINUTE_MS;
const SETTLE_SAFETY_MS = MINUTE_MS;
const SETTLE_RETRY_MS = 15 * MINUTE_MS;
/** A reward that still cannot land after a week is told so, not retried forever. */
const UNDELIVERABLE_MS = 7 * AD_DAY_MS;

export interface AdSettings {
  enabled: boolean;
  adUnitId: string;
  userSecret: string;
  testPlacement: boolean;
}

export const adSettings = (env: Env): AdSettings => ({
  enabled: env.ADMOB_ENABLED,
  adUnitId: env.ADMOB_REWARDED_AD_UNIT,
  userSecret: env.ADMOB_SSV_USER_SECRET,
  testPlacement: env.ADS_TEST_PLACEMENT,
});

const offered = (settings: AdSettings, id: AdPlacementId): boolean => !AD_PLACEMENTS[id].testOnly || settings.testPlacement;

const iso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());

const REFUSAL_MESSAGES: Record<AdRefusal, string> = {
  DAILY_CAP: 'You have watched every ad of the last 24 hours.',
  HOURLY_CAP: 'You have watched every ad for this hour.',
  PLACEMENT_DAILY_CAP: 'This reward is used up for now.',
  PLACEMENT_COOLDOWN: 'This reward is not ready yet.',
  MIN_GAP: 'Wait a moment before the next ad.',
};

const unavailable = () => new GameError('ADS_UNAVAILABLE', 'Ads are not available right now.', 503);

/** The account's confirmed watches of the last day: the only thing the caps count. */
async function confirmedWatches(q: Queryable, accountId: string, now: Date): Promise<AdWatch[]> {
  const rows = await q
    .select({ placement: adWatches.placement, at: adWatches.verifiedAt })
    .from(adWatches)
    .where(and(eq(adWatches.accountId, accountId), gt(adWatches.verifiedAt, new Date(now.getTime() - AD_DAY_MS))));
  return rows.flatMap((row) => (row.at ? [{ placement: row.placement, at: row.at.getTime() }] : []));
}

const lockAccount = (tx: Tx, accountId: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`ads:${accountId}`}))`);

const seatOf = async (q: Queryable, accountId: string): Promise<string | null> => {
  const [seat] = await q.select({ id: players.id }).from(players).where(eq(players.accountId, accountId)).limit(1);
  return seat?.id ?? null;
};

interface AllowanceView {
  available: boolean;
  reason: AdRefusal | null;
  retryAt: string | null;
}

const allowanceView = (allowance: AdAllowance): AllowanceView => ({
  available: allowance.ok,
  reason: allowance.ok ? null : allowance.reason,
  retryAt: allowance.ok ? null : iso(allowance.retryAt),
});

export interface AdStatusView {
  enabled: boolean;
  adUnitId: string | null;
  limits: { perHour: number; perDay: number; minGapSeconds: number } | null;
  /** May this account watch an ad now? */
  account: (AllowanceView & { hourLeft: number; dayLeft: number; lastWatchedAt: string | null }) | null;
  /** May it watch one for this reward? Every placement this environment offers. */
  placements: (AllowanceView & { id: AdPlacementId; remainingToday: number; lastWatchedAt: string | null })[];
}

export async function adStatus(db: Db, settings: AdSettings, accountId: string, now: Date): Promise<AdStatusView> {
  if (!settings.enabled) return { enabled: false, adUnitId: null, limits: null, account: null, placements: [] };
  const watches = await confirmedWatches(db, accountId, now);
  const account = adAllowance(watches, null, now.getTime());
  return {
    enabled: true,
    adUnitId: settings.adUnitId,
    limits: { perHour: AD_LIMITS.perHour, perDay: AD_LIMITS.perDay, minGapSeconds: AD_LIMITS.minGapMs / 1000 },
    account: { ...allowanceView(account), hourLeft: account.hourLeft, dayLeft: account.dayLeft, lastWatchedAt: iso(account.lastWatchedAt) },
    placements: AD_PLACEMENT_IDS.filter((id) => offered(settings, id)).map((id) => {
      const allowance = adAllowance(watches, adPlacementRule(id), now.getTime());
      return {
        id,
        ...allowanceView(allowance),
        remainingToday: allowance.placementDayLeft ?? 0,
        lastWatchedAt: iso(allowance.placementLastWatchedAt),
      };
    }),
  };
}

export interface AdTicketView {
  ticketId: string;
  adUnitId: string;
  /** Passed to the SDK as the server-side-verification user id. */
  userId: string;
  /** Passed to the SDK as `customData`; Google returns it in the callback. */
  customData: string;
  expiresAt: string;
}

export async function issueAdTicket(
  db: Db,
  settings: AdSettings,
  accountId: string,
  placement: AdPlacementId,
  rawContext: Record<string, unknown>,
  now: Date,
): Promise<AdTicketView> {
  if (!settings.enabled) throw unavailable();
  if (!offered(settings, placement)) throw new GameError('AD_PLACEMENT_UNKNOWN', 'This reward is not offered.', 404);
  const handler = AD_HANDLERS[placement];
  const context = handler.context.safeParse(rawContext);
  if (!context.success) throw new GameError('AD_CONTEXT_INVALID', 'This reward has no valid target.', 400);
  return db.transaction(async (tx) => {
    const allowance = adAllowance(await confirmedWatches(tx, accountId, now), adPlacementRule(placement), now.getTime());
    if (!allowance.ok) {
      throw new GameError(`AD_${allowance.reason}`, REFUSAL_MESSAGES[allowance.reason], 409, { retryAt: new Date(allowance.retryAt).toISOString() });
    }
    const seat: AdSeat = { accountId, playerId: await seatOf(tx, accountId) };
    const refusal = await handler.precondition(tx, seat, context.data, now);
    if (refusal) throw new GameError(refusal, 'That reward cannot be earned right now', 409);
    const expiresAt = new Date(now.getTime() + TICKET_MS);
    const [row] = await tx
      .insert(adWatches)
      .values({ accountId, playerId: seat.playerId, placement, context: context.data, issuedAt: now, expiresAt, adUnit: settings.adUnitId })
      .returning({ id: adWatches.id });
    const id = row!.id;
    return { ticketId: id, adUnitId: settings.adUnitId, userId: adUserId(settings.userSecret, accountId), customData: id, expiresAt: expiresAt.toISOString() };
  });
}

export interface AdTicketStatus {
  id: string;
  placement: string;
  status: 'ISSUED' | 'VERIFIED' | 'GRANTED' | 'VOID';
  outcome: Record<string, unknown> | null;
  issuedAt: string;
  expiresAt: string;
  verifiedAt: string | null;
  grantedAt: string | null;
}

export async function adTicketStatus(db: Db, accountId: string, id: string): Promise<AdTicketStatus> {
  const [row] = await db.select().from(adWatches).where(and(eq(adWatches.id, id), eq(adWatches.accountId, accountId))).limit(1);
  if (!row) throw new GameError('AD_TICKET_UNKNOWN', 'This ad watch could not be found.', 404);
  return {
    id: row.id,
    placement: row.placement,
    status: row.status,
    outcome: row.outcome ?? null,
    issuedAt: row.issuedAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    verifiedAt: row.verifiedAt?.toISOString() ?? null,
    grantedAt: row.grantedAt?.toISOString() ?? null,
  };
}

/** AdMob reports the numeric half of `ca-app-pub-…/NNNNNNNNNN`. */
const sameAdUnit = (issued: string | null, reported: string): boolean =>
  issued !== null && (issued === reported || issued.split('/')[1] === reported);

async function scheduleSettle(q: Queryable, watchId: string, playerId: string | null, at: Date): Promise<void> {
  if (!playerId) return;
  const [seat] = await q.select({ seasonId: players.seasonId }).from(players).where(eq(players.id, playerId)).limit(1);
  if (!seat) return;
  await schedule(q, { seasonId: seat.seasonId, kind: 'ad_settle', refId: watchId, dedupeKey: `ad-settle:${watchId}:${at.getTime()}`, resolveAt: at });
}

export type AdCallbackOutcome = 'GRANTED' | 'VERIFIED' | 'VOID' | 'DUPLICATE' | 'UNKNOWN_TICKET' | 'MISMATCH' | 'STALE';

/**
 * Google confirmed a watch. Every refusal here still answers 200 upstream: the
 * signature was genuine, and a retry would be refused the same way.
 */
export async function recordAdmobWatch(
  db: Db,
  settings: AdSettings,
  callback: AdmobCallback,
  now: Date,
  onSettleError?: (error: unknown) => void,
): Promise<AdCallbackOutcome> {
  const confirmed = await db.transaction(async (tx): Promise<AdCallbackOutcome> => {
    const [seen] = await tx.select({ id: adWatches.id }).from(adWatches).where(eq(adWatches.transactionId, callback.transactionId)).limit(1);
    if (seen) return 'DUPLICATE';
    const [ticket] = await tx.select().from(adWatches).where(eq(adWatches.id, callback.customData)).for('update').limit(1);
    if (!ticket) return 'UNKNOWN_TICKET';
    if (ticket.status !== 'ISSUED') return 'DUPLICATE';
    if (callback.userId !== adUserId(settings.userSecret, ticket.accountId) || !sameAdUnit(ticket.adUnit, callback.adUnit)) return 'MISMATCH';
    if (now.getTime() - ticket.issuedAt.getTime() > CONFIRM_WINDOW_MS) return 'STALE';
    await lockAccount(tx, ticket.accountId);
    const rule = isAdPlacementId(ticket.placement) ? adPlacementRule(ticket.placement) : null;
    const allowance = adAllowance(await confirmedWatches(tx, ticket.accountId, now), rule, now.getTime(), { pacing: false });
    const confirmation = { verifiedAt: now, transactionId: callback.transactionId };
    if (!allowance.ok) {
      // Watched, so it counts; over a cap, so it pays nothing.
      await tx.update(adWatches).set({ ...confirmation, status: 'VOID', outcome: { reason: allowance.reason } }).where(eq(adWatches.id, ticket.id));
      if (ticket.playerId) await publishAd(tx, ticket.playerId);
      return 'VOID';
    }
    await tx.update(adWatches).set({ ...confirmation, status: 'VERIFIED' }).where(eq(adWatches.id, ticket.id));
    await scheduleSettle(tx, ticket.id, ticket.playerId, new Date(now.getTime() + SETTLE_SAFETY_MS));
    return 'VERIFIED';
  });
  if (confirmed !== 'VERIFIED') return confirmed;
  try {
    return await settleAdWatch(db, callback.customData, now);
  } catch (error) {
    // The confirmed watch is committed and the safety-net event will settle it.
    onSettleError?.(error);
    return 'VERIFIED';
  }
}

async function grantFor(tx: Tx, watch: typeof adWatches.$inferSelect, now: Date): Promise<AdGrantResult> {
  if (!isAdPlacementId(watch.placement)) return { kind: 'void', reason: 'RETIRED' };
  const handler = AD_HANDLERS[watch.placement];
  const context = handler.context.safeParse(watch.context);
  if (!context.success) return { kind: 'void', reason: 'CONTEXT_INVALID' };
  return handler.grant(tx, { accountId: watch.accountId, playerId: watch.playerId, watchId: watch.id }, context.data, now);
}

/** Hand a confirmed watch to its placement. Safe to call any number of times. */
export async function settleAdWatch(db: Db, id: string, now: Date): Promise<'GRANTED' | 'VOID' | 'VERIFIED' | 'DUPLICATE'> {
  return db.transaction(async (tx) => {
    const [watch] = await tx.select().from(adWatches).where(eq(adWatches.id, id)).for('update').limit(1);
    if (watch?.status !== 'VERIFIED') return 'DUPLICATE';
    let result = await grantFor(tx, watch, now);
    if (result.kind === 'retry' && watch.verifiedAt && now.getTime() - watch.verifiedAt.getTime() > UNDELIVERABLE_MS) {
      result = { kind: 'void', reason: 'UNDELIVERABLE' };
    }
    if (result.kind === 'retry') {
      await scheduleSettle(tx, watch.id, watch.playerId, new Date(now.getTime() + SETTLE_RETRY_MS));
      return 'VERIFIED';
    }
    await tx.update(adWatches)
      .set(result.kind === 'granted'
        ? { status: 'GRANTED', grantedAt: now, outcome: result.outcome }
        : { status: 'VOID', outcome: { reason: result.reason } })
      .where(eq(adWatches.id, watch.id));
    if (watch.playerId) await publishAd(tx, watch.playerId);
    return result.kind === 'granted' ? 'GRANTED' : 'VOID';
  });
}

/** Worker: a settle that threw is tried again later rather than burning the queue's attempts. */
export async function settleAdWatchLater(db: Db, id: string, now: Date): Promise<void> {
  try {
    await settleAdWatch(db, id, now);
  } catch (error) {
    const [watch] = await db.select({ playerId: adWatches.playerId }).from(adWatches).where(eq(adWatches.id, id)).limit(1);
    if (!watch) throw error;
    await scheduleSettle(db, id, watch.playerId, new Date(now.getTime() + SETTLE_RETRY_MS));
  }
}

/** Dev and stage: finish a test-placement ticket as if Google had confirmed it. */
export async function completeTestAd(db: Db, settings: AdSettings, accountId: string, id: string, now: Date): Promise<AdCallbackOutcome> {
  const [ticket] = await db.select().from(adWatches).where(and(eq(adWatches.id, id), eq(adWatches.accountId, accountId))).limit(1);
  if (!settings.testPlacement || !ticket || !isAdPlacementId(ticket.placement) || !AD_PLACEMENTS[ticket.placement].testOnly) {
    throw new GameError('AD_TICKET_UNKNOWN', 'This ad watch could not be found.', 404);
  }
  return recordAdmobWatch(db, settings, {
    adUnit: ticket.adUnit ?? '',
    customData: ticket.id,
    userId: adUserId(settings.userSecret, accountId),
    transactionId: `test:${ticket.id}`,
    timestamp: now.getTime(),
    keyId: 'test',
  }, now);
}

const SWEEP_BATCH = 100;

/**
 * The safety net under the settle events (review 2026-12-19): a confirmed watch still unsettled after a retry
 * interval is tried again here. A watch with no seat has no event to carry it, so only this reaches it; after a
 * week of "not now" it is voided as UNDELIVERABLE, as an event-driven one is.
 */
export async function sweepAdWatches(db: Db, now: Date): Promise<void> {
  const stuck = await db.select({ id: adWatches.id }).from(adWatches)
    .where(and(eq(adWatches.status, 'VERIFIED'), lt(adWatches.verifiedAt, new Date(now.getTime() - SETTLE_RETRY_MS))))
    .orderBy(asc(adWatches.verifiedAt)).limit(SWEEP_BATCH);
  for (const { id } of stuck) await settleAdWatchLater(db, id, now);
}

/** Unconfirmed tickets go after two days; the ledger keeps 90 days of watches. */
export async function pruneAdWatches(db: Db, now: Date): Promise<void> {
  await db.delete(adWatches).where(or(
    and(eq(adWatches.status, 'ISSUED'), lt(adWatches.issuedAt, new Date(now.getTime() - 2 * AD_DAY_MS))),
    lt(adWatches.issuedAt, new Date(now.getTime() - 90 * AD_DAY_MS)),
  ));
}
