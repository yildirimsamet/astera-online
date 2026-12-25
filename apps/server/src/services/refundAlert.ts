import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { Tx } from '../db/client.js';
import { adminActions, cosmeticEntitlements, v2GemLedger } from '../db/schema.js';
import type { GemRefundReason } from './v2/gems.js';

const REFUND_REASONS: readonly GemRefundReason[] = ['IAP_REFUND', 'POLAR_REFUND', 'SHOPIER_REFUND'];

/** The stores that sell a look for money. One bought with gems, won or given goes without a refund. */
const MONEY_SOURCES = ['REVENUECAT', 'POLAR', 'SHOPIER', 'PADDLE'];

/**
 * Logs an admin alert (`IAP_REPEAT_REFUND_ALERT`) from an account's second refunded order on, gem packs and looks counted
 * together (owner 2026-12-25). Called once per refund, after its gems or looks were taken back in the same transaction.
 */
export async function alertRepeatRefund(
  tx: Tx,
  accountId: string,
  details: { reason: GemRefundReason; ref: string; amount?: number; balanceAfter?: number; looks?: readonly string[] },
  now: Date,
): Promise<boolean> {
  const [gems] = await tx.select({ count: sql<number>`count(*)::int` }).from(v2GemLedger)
    .where(and(eq(v2GemLedger.accountId, accountId), inArray(v2GemLedger.reason, [...REFUND_REASONS])));
  // `order_ref` is `<order>:<look>`: the four looks of the bundle are one order.
  const [looks] = await tx.select({
    count: sql<number>`count(distinct (${cosmeticEntitlements.source}, left(${cosmeticEntitlements.orderRef}, -(length(${cosmeticEntitlements.cosmeticId}) + 1))))::int`,
  }).from(cosmeticEntitlements).where(and(
    eq(cosmeticEntitlements.accountId, accountId),
    inArray(cosmeticEntitlements.source, MONEY_SOURCES),
    isNotNull(cosmeticEntitlements.revokedAt),
  ));
  const refundCount = (gems?.count ?? 0) + (looks?.count ?? 0);
  if (refundCount < 2) return false;
  await tx.insert(adminActions).values({
    actorAccountId: null,
    targetAccountId: accountId,
    action: 'IAP_REPEAT_REFUND_ALERT',
    details: { ...details, refundCount },
    createdAt: now,
  });
  return true;
}
