import { timingSafeEqual } from 'node:crypto';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { storeItemForPlaySku, type CosmeticId } from '@astera/rules';
import type { Db, Tx } from '../db/client.js';
import {
  accounts,
  cosmeticEntitlements,
  planets,
  players,
  revenuecatEvents,
  v2Bases,
  v2GemLedger,
} from '../db/schema.js';
import type { Env } from '../env.js';
import { publishShard } from '../stream/bus.js';
import { deferLegacyRefresh } from './legacy.js';
import { GameError } from './planet.js';
import { creditAccountGems, gemsSold, reverseAccountGems } from './v2/gems.js';

const ELEMENTAL_BUNDLE_SKINS: readonly CosmeticId[] = [
  'planet-lava',
  'planet-ice',
  'planet-toxic',
  'planet-desert',
];

const cosmeticsForItem = (itemId: CosmeticId | 'bundle'): readonly CosmeticId[] =>
  itemId === 'bundle' ? ELEMENTAL_BUNDLE_SKINS : [itemId];

const uuidSchema = z.string().uuid();

const webhookEventSchema = z.object({
  id: z.string().min(1).max(200),
  type: z.string().min(1).max(80),
  // RevenueCat sends absent ids as null (the dashboard TEST event, TRANSFER).
  app_user_id: z.string().nullish(),
  original_app_user_id: z.string().nullish(),
  product_id: z.string().nullish(),
  transaction_id: z.string().min(1).max(200).nullish(),
  original_transaction_id: z.string().min(1).max(200).nullish(),
  environment: z.enum(['PRODUCTION', 'SANDBOX']).default('PRODUCTION'),
  currency: z.string().max(16).nullish(),
  price_in_purchased_currency: z.number().finite().nullish(),
  price: z.number().finite().nullish(),
}).passthrough();

const webhookPayloadSchema = z.object({
  api_version: z.string().optional(),
  event: webhookEventSchema,
}).passthrough();

const PURCHASE_TYPES = new Set(['NON_RENEWING_PURCHASE', 'INITIAL_PURCHASE']);
const REVERSAL_TYPES = new Set(['CANCELLATION', 'EXPIRATION']);

export type RevenueCatFetch = (url: string, init: RequestInit) => Promise<Response>;

/** Constant-time verification of the `Authorization: Bearer <secret>` header configured in RevenueCat. */
export function verifyRevenueCatAuth(header: string | undefined, secret: string): boolean {
  if (!header || !secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`, 'utf8');
  const received = Buffer.from(header.trim(), 'utf8');
  if (expected.length !== received.length) return false;
  return timingSafeEqual(expected, received);
}

async function grantCosmeticsInTx(
  tx: Tx,
  accountId: string,
  itemId: CosmeticId | 'bundle',
  txId: string,
  now: Date,
): Promise<boolean> {
  let granted = false;
  for (const skinId of cosmeticsForItem(itemId)) {
    const inserted = await tx
      .insert(cosmeticEntitlements)
      .values({ accountId, cosmeticId: skinId, source: 'REVENUECAT', orderRef: `${txId}:${skinId}`, grantedAt: now })
      .onConflictDoNothing()
      .returning({ id: cosmeticEntitlements.id });
    if (inserted.length > 0) granted = true;
  }
  if (granted) {
    deferLegacyRefresh(tx, accountId, now);
    const ownerSeasons = await tx.select({ id: players.seasonId }).from(players).where(eq(players.accountId, accountId));
    for (const seasonId of new Set(ownerSeasons.map((r) => r.id))) await publishShard(tx, seasonId, 'world');
  }
  return granted;
}

async function revokeCosmeticsInTx(
  tx: Tx,
  accountId: string,
  itemId: CosmeticId | 'bundle',
  txId: string,
  now: Date,
): Promise<void> {
  for (const skinId of cosmeticsForItem(itemId)) {
    await tx
      .update(cosmeticEntitlements)
      .set({ revokedAt: now })
      .where(and(
        eq(cosmeticEntitlements.source, 'REVENUECAT'),
        eq(cosmeticEntitlements.orderRef, `${txId}:${skinId}`),
        isNull(cosmeticEntitlements.revokedAt),
      ));
    const [active] = await tx
      .select({ id: cosmeticEntitlements.id })
      .from(cosmeticEntitlements)
      .where(and(
        eq(cosmeticEntitlements.accountId, accountId),
        eq(cosmeticEntitlements.cosmeticId, skinId),
        isNull(cosmeticEntitlements.revokedAt),
      ))
      .limit(1);
    if (active) continue;
    const changed = await tx
      .update(planets)
      .set({ equippedSkinId: null })
      .where(and(
        eq(planets.equippedSkinId, skinId),
        inArray(planets.controllerPlayerId, tx.select({ id: players.id }).from(players).where(eq(players.accountId, accountId))),
      ))
      .returning({ seasonId: planets.seasonId });
    for (const seasonId of new Set(changed.map((r) => r.seasonId))) await publishShard(tx, seasonId, 'world');
  }
  deferLegacyRefresh(tx, accountId, now);
  const ownerSeasons = await tx.select({ id: players.seasonId }).from(players).where(eq(players.accountId, accountId));
  for (const seasonId of new Set(ownerSeasons.map((r) => r.id))) await publishShard(tx, seasonId, 'world');
}

export interface RevenueCatProcessResult {
  status: 'PROCESSED' | 'IGNORED' | 'REVERSED' | 'DUPLICATE';
  reason?: string;
}

/**
 * Process one RevenueCat webhook event atomically and idempotently (EN-03, EN-09).
 * Duplicate `event.id` or duplicate `(store_transaction_id, type)` events are safe no-ops.
 */
export async function processRevenueCatWebhook(
  db: Db,
  env: Env,
  rawPayload: unknown,
  now: Date,
): Promise<RevenueCatProcessResult> {
  const parsed = webhookPayloadSchema.safeParse(rawPayload);
  if (!parsed.success) throw new GameError('REVENUECAT_PAYLOAD_INVALID', 'Invalid RevenueCat webhook payload', 400);
  const ev = parsed.data.event;

  if (ev.type === 'TEST') return { status: 'IGNORED', reason: 'TEST' };

  const productId = ev.product_id ?? '';
  const txId = ev.transaction_id ?? ev.original_transaction_id ?? null;
  const candidateUserId = ev.app_user_id ?? ev.original_app_user_id ?? '';
  const accountIdParsed = uuidSchema.safeParse(candidateUserId);
  const product = storeItemForPlaySku(productId);

  return db.transaction(async (tx): Promise<RevenueCatProcessResult> => {
    const isSandboxBlocked = ev.environment === 'SANDBOX' && !env.REVENUECAT_ACCEPT_SANDBOX;
    const isPurchase = PURCHASE_TYPES.has(ev.type);
    const isReversal = REVERSAL_TYPES.has(ev.type);

    if (isSandboxBlocked || (!isPurchase && !isReversal) || !product || !accountIdParsed.success || !txId) {
      await tx
        .insert(revenuecatEvents)
        .values({
          id: ev.id,
          type: ev.type,
          accountId: accountIdParsed.success ? accountIdParsed.data : null,
          productId: productId || 'unknown',
          storeTransactionId: null,
          environment: ev.environment,
          currency: ev.currency ?? null,
          priceInPurchasedCurrency: ev.price_in_purchased_currency ?? null,
          priceUsd: ev.price ?? null,
          status: 'IGNORED',
          payload: ev as Record<string, unknown>,
          processedAt: now,
        })
        .onConflictDoNothing();
      return {
        status: 'IGNORED',
        reason: isSandboxBlocked ? 'SANDBOX_DISABLED' : !product ? 'UNKNOWN_PRODUCT' : 'UNHANDLED',
      };
    }

    const accountId = accountIdParsed.data;
    const [account] = await tx
      .select({ id: accounts.id })
      .from(accounts)
      .where(eq(accounts.id, accountId))
      .for('update')
      .limit(1);
    if (!account) {
      await tx
        .insert(revenuecatEvents)
        .values({
          id: ev.id,
          type: ev.type,
          accountId: null,
          productId,
          storeTransactionId: null,
          environment: ev.environment,
          currency: ev.currency ?? null,
          priceInPurchasedCurrency: ev.price_in_purchased_currency ?? null,
          priceUsd: ev.price ?? null,
          status: 'IGNORED',
          payload: ev as Record<string, unknown>,
          processedAt: now,
        })
        .onConflictDoNothing();
      return { status: 'IGNORED', reason: 'ACCOUNT_NOT_FOUND' };
    }

    const targetStatus: 'PROCESSED' | 'REVERSED' = isPurchase ? 'PROCESSED' : 'REVERSED';
    const [recorded] = await tx
      .insert(revenuecatEvents)
      .values({
        id: ev.id,
        type: ev.type,
        accountId,
        productId,
        storeTransactionId: txId,
        environment: ev.environment,
        currency: ev.currency ?? null,
        priceInPurchasedCurrency: ev.price_in_purchased_currency ?? null,
        priceUsd: ev.price ?? null,
        status: targetStatus,
        payload: ev as Record<string, unknown>,
        processedAt: now,
      })
      .onConflictDoNothing()
      .returning({ id: revenuecatEvents.id });

    if (!recorded) return { status: 'DUPLICATE' };

    if (isPurchase) {
      // A reversal that arrived ahead of its purchase wins: never deliver an already-cancelled order.
      const [earlierReversal] = await tx
        .select({ id: revenuecatEvents.id })
        .from(revenuecatEvents)
        .where(and(
          eq(revenuecatEvents.storeTransactionId, txId),
          inArray(revenuecatEvents.type, [...REVERSAL_TYPES]),
        ))
        .limit(1);
      if (earlierReversal) {
        await tx.update(revenuecatEvents).set({ status: 'IGNORED' }).where(eq(revenuecatEvents.id, ev.id));
        return { status: 'IGNORED', reason: 'ALREADY_REVERSED' };
      }
      if (product.kind === 'gems') {
        // Refused, not dropped: the whole event rolls back and the store delivers it again once the server runs v2.
        if (!gemsSold(env)) throw new GameError('GEMS_UNAVAILABLE', 'Gems are not sold on this server yet', 503);
        await creditAccountGems(tx, accountId, product.gems, 'IAP_REVENUECAT', txId, now);
      } else {
        await grantCosmeticsInTx(tx, accountId, product.itemId, txId, now);
      }
      return { status: 'PROCESSED' };
    }

    // Reversal (CANCELLATION / EXPIRATION)
    if (product.kind === 'gems') {
      // Only gems that were actually delivered on this order are taken back; the reversal row still blocks a late purchase.
      const [delivered] = await tx
        .select({ id: v2GemLedger.id })
        .from(v2GemLedger)
        .where(and(
          eq(v2GemLedger.accountId, accountId),
          eq(v2GemLedger.reason, 'IAP_REVENUECAT'),
          eq(v2GemLedger.ref, txId),
        ))
        .limit(1);
      if (!delivered) return { status: 'IGNORED', reason: 'NOT_DELIVERED' };
      await reverseAccountGems(tx, accountId, product.gems, 'IAP_REFUND', txId, now);
    } else {
      await revokeCosmeticsInTx(tx, accountId, product.itemId, txId, now);
    }
    return { status: 'REVERSED' };
  });
}

const rcSubscriberResponseSchema = z.object({
  subscriber: z.object({
    non_subscriptions: z.record(
      z.string(),
      z.array(z.object({
        id: z.string().min(1),
        store_transaction_id: z.string().min(1).optional(),
        is_sandbox: z.boolean().default(false),
        purchase_date: z.string().optional(),
      }).passthrough()),
    ).default({}),
  }).passthrough(),
}).passthrough();

/**
 * Immediate post-purchase sync: asks RevenueCat's REST API for the account's verified one-time
 * purchases and passes them through the exact same idempotent delivery pipeline as webhooks.
 */
export async function syncRevenueCatSubscriber(
  db: Db,
  env: Env,
  accountId: string,
  now: Date,
  fetchImpl: RevenueCatFetch = (url, init) => fetch(url, init),
): Promise<{ synced: number; gems: number | null; ownedCosmeticIds: string[] }> {
  if (!env.REVENUECAT_ENABLED || !env.REVENUECAT_SECRET_API_KEY) {
    throw new GameError('REVENUECAT_UNAVAILABLE', 'In-app billing is not available yet', 503);
  }
  const response = await fetchImpl(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(accountId)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${env.REVENUECAT_SECRET_API_KEY}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new GameError('REVENUECAT_UNAVAILABLE', 'Could not verify purchases with RevenueCat', 502);
  }
  const parsed = rcSubscriberResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new GameError('REVENUECAT_UNAVAILABLE', 'Unexpected RevenueCat subscriber response', 502);
  }

  let synced = 0;
  for (const [productId, purchases] of Object.entries(parsed.data.subscriber.non_subscriptions)) {
    if (!storeItemForPlaySku(productId)) continue;
    for (const p of purchases) {
      if (p.is_sandbox && !env.REVENUECAT_ACCEPT_SANDBOX) continue;
      // The webhook keys a purchase by the store's order id; one without it is left to the webhook, never
      // credited a second time under RevenueCat's own id.
      const txId = p.store_transaction_id;
      if (!txId) continue;
      const res = await processRevenueCatWebhook(db, env, {
        api_version: '1.0',
        event: {
          id: `sync:${txId}`,
          type: 'NON_RENEWING_PURCHASE',
          app_user_id: accountId,
          product_id: productId,
          transaction_id: txId,
          environment: p.is_sandbox ? 'SANDBOX' : 'PRODUCTION',
        },
      }, now);
      if (res.status === 'PROCESSED') synced += 1;
    }
  }

  const [base] = await db.select({ doc: v2Bases.doc }).from(v2Bases).where(eq(v2Bases.accountId, accountId)).limit(1);
  const owned = await db
    .select({ cosmeticId: cosmeticEntitlements.cosmeticId })
    .from(cosmeticEntitlements)
    .where(and(eq(cosmeticEntitlements.accountId, accountId), isNull(cosmeticEntitlements.revokedAt)));
  return {
    synced,
    gems: base?.doc.econ.gems ?? null,
    ownedCosmeticIds: owned.map((r) => r.cosmeticId),
  };
}
