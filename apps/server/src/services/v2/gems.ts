import { and, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from '../../db/client.js';
import { adminActions, v2GemLedger } from '../../db/schema.js';
import { publish } from '../../stream/bus.js';
import { ensureBaseInTx, saveBase, settleRow } from './base.js';

export type GemCreditReason =
  | 'AD_REWARD'
  | 'AD_REWARD_FALLBACK'
  | 'IAP_REVENUECAT'
  | 'POLAR'
  | 'SHOPIER'
  | 'ADMIN_GRANT';

export type GemRefundReason = 'IAP_REFUND' | 'POLAR_REFUND' | 'SHOPIER_REFUND';

const REFUND_REASONS: readonly GemRefundReason[] = ['IAP_REFUND', 'POLAR_REFUND', 'SHOPIER_REFUND'];

/**
 * Atomically credit gems to an account's v2 base (EN-03, EN-09).
 *
 * Idempotent on `(reason, ref)`: replaying the same RevenueCat transaction, Polar/Shopier order,
 * or AdMob watch id returns `{ applied: false }` with the current balance and writes nothing.
 */
export async function creditAccountGems(
  tx: Tx,
  accountId: string,
  amount: number,
  reason: GemCreditReason,
  ref: string,
  now: Date,
): Promise<{ applied: boolean; balance: number }> {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error(`Invalid gem credit amount: ${String(amount)}`);
  const row = await ensureBaseInTx(tx, accountId, now);
  const [seen] = await tx
    .select({ id: v2GemLedger.id })
    .from(v2GemLedger)
    .where(and(eq(v2GemLedger.reason, reason), eq(v2GemLedger.ref, ref)))
    .limit(1);
  const settled = await settleRow(tx, row, now);
  if (seen) return { applied: false, balance: settled.econ.gems };

  const nextBalance = settled.econ.gems + amount;
  const nextDoc = { ...settled, econ: { ...settled.econ, gems: nextBalance } };
  await tx.insert(v2GemLedger).values({ accountId, delta: amount, balance: nextBalance, reason, ref, at: now });
  await saveBase(tx, row, nextDoc, now);
  await publish(tx, row.home.playerId, 'build_complete');
  return { applied: true, balance: nextBalance };
}

/**
 * Reverse gems after a store refund/chargeback (owner 2026-12-18, CoC/Supercell negative debt model).
 *
 * Balance may go negative if the player already spent the refunded gems; all gem spending requires
 * `gems >= price`, blocking further spends until new earned or purchased gems clear the debt.
 * Logs an admin alert (`IAP_REPEAT_REFUND_ALERT`) whenever an account reaches 2+ refunds.
 */
export async function reverseAccountGems(
  tx: Tx,
  accountId: string,
  amount: number,
  reason: GemRefundReason,
  ref: string,
  now: Date,
): Promise<{ applied: boolean; balance: number; repeatRefundAlert: boolean }> {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error(`Invalid gem refund amount: ${String(amount)}`);
  const row = await ensureBaseInTx(tx, accountId, now);
  const [seen] = await tx
    .select({ id: v2GemLedger.id })
    .from(v2GemLedger)
    .where(and(eq(v2GemLedger.reason, reason), eq(v2GemLedger.ref, ref)))
    .limit(1);
  const settled = await settleRow(tx, row, now);
  if (seen) return { applied: false, balance: settled.econ.gems, repeatRefundAlert: false };

  const nextBalance = settled.econ.gems - amount;
  const nextDoc = { ...settled, econ: { ...settled.econ, gems: nextBalance } };
  await tx.insert(v2GemLedger).values({ accountId, delta: -amount, balance: nextBalance, reason, ref, at: now });
  await saveBase(tx, row, nextDoc, now);
  await publish(tx, row.home.playerId, 'build_complete');

  const [countRow] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(v2GemLedger)
    .where(and(eq(v2GemLedger.accountId, accountId), inArray(v2GemLedger.reason, [...REFUND_REASONS])));
  const refundCount = countRow?.count ?? 1;
  const repeatRefundAlert = refundCount >= 2;
  if (repeatRefundAlert) {
    await tx.insert(adminActions).values({
      actorAccountId: null,
      targetAccountId: accountId,
      action: 'IAP_REPEAT_REFUND_ALERT',
      details: { reason, ref, amount, balanceAfter: nextBalance, refundCount },
      createdAt: now,
    });
  }
  return { applied: true, balance: nextBalance, repeatRefundAlert };
}
