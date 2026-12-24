import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Db, Tx } from '../../db/client.js';
import type { Env } from '../../env.js';
import { adminActions, cosmeticEntitlements, v2GemLedger } from '../../db/schema.js';
import { publish } from '../../stream/bus.js';
import { settleDoc, type BaseDoc } from '@astera/rules/base2d';
import { revokeLooksInTx } from '../cosmetics.js';
import { docOf, ensureBaseInTx, saveBase, settleRow, type BaseRow } from './base.js';

/**
 * Gems live on a v2 base (review 2026-12-19): a server running the v1 galaxy sells no gem pack and credits none,
 * since a credit seats a v2 commander for a player of the v1 galaxy.
 */
export const gemsSold = (env: Pick<Env, 'ASTERA_ENGINE_MODE'>): boolean => env.ASTERA_ENGINE_MODE === 'v2';

export type GemCreditReason =
  | 'AD_REWARD'
  | 'AD_REWARD_FALLBACK'
  | 'IAP_REVENUECAT'
  | 'POLAR'
  | 'SHOPIER'
  | 'WELCOME_BOX'
  | 'MILESTONE_REWARD'
  | 'REFERRAL'
  | 'REFERRAL_FRIEND'
  | 'CHALLENGE'
  | 'ADMIN_GRANT';

export type GemRefundReason = 'IAP_REFUND' | 'POLAR_REFUND' | 'SHOPIER_REFUND';

/** A pack paid for with money, whatever store took it: the credits their commander is shown (`newGemPurchases`). */
const PURCHASE_REASONS: readonly GemCreditReason[] = ['IAP_REVENUECAT', 'POLAR', 'SHOPIER'];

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
  // A replay writes nothing, not even the settle's debris line: the balance is only read.
  if (await seenRef(tx, reason, ref)) return { applied: false, balance: settleDoc(docOf(row), now.getTime()).econ.gems };
  return creditSettledGems(tx, row, await settleRow(tx, row, now), amount, reason, ref, now);
}

const seenRef = async (tx: Tx, reason: string, ref: string): Promise<boolean> => {
  const [seen] = await tx.select({ id: v2GemLedger.id }).from(v2GemLedger)
    .where(and(eq(v2GemLedger.reason, reason), eq(v2GemLedger.ref, ref))).limit(1);
  return seen !== undefined;
};

/**
 * Credit gems onto a base its caller has already locked and settled (`settleRow` booked that settle's debris
 * gems). The settled document is always saved, credit or not, so the same debris line is never booked twice.
 */
export async function creditSettledGems(
  tx: Tx,
  row: BaseRow,
  settled: BaseDoc,
  amount: number,
  reason: GemCreditReason,
  ref: string,
  now: Date,
): Promise<{ applied: boolean; balance: number }> {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error(`Invalid gem credit amount: ${String(amount)}`);
  if (await seenRef(tx, reason, ref)) {
    await saveBase(tx, row, settled, now);
    return { applied: false, balance: settled.econ.gems };
  }
  const nextBalance = settled.econ.gems + amount;
  const nextDoc = { ...settled, econ: { ...settled.econ, gems: nextBalance } };
  await tx.insert(v2GemLedger).values({ accountId: row.accountId, delta: amount, balance: nextBalance, reason, ref, at: now });
  await saveBase(tx, row, nextDoc, now);
  await publish(tx, row.home.playerId, 'build_complete');
  if (PURCHASE_REASONS.includes(reason)) await publish(tx, row.home.playerId, 'private:purchase');
  return { applied: true, balance: nextBalance };
}

/** The most purchases listed, and marked, at once. */
export const MAX_SEEN = 50;

/** The paid packs this commander has not been shown yet, the oldest first (owner 2026-12-23: a purchase is celebrated). */
export async function newGemPurchases(db: Db, accountId: string): Promise<{ id: number; gems: number }[]> {
  return db.select({ id: v2GemLedger.id, gems: v2GemLedger.delta }).from(v2GemLedger)
    .where(and(eq(v2GemLedger.accountId, accountId), isNull(v2GemLedger.seenAt), inArray(v2GemLedger.reason, [...PURCHASE_REASONS])))
    .orderBy(asc(v2GemLedger.id)).limit(MAX_SEEN);
}

export async function seeGemPurchases(db: Db, accountId: string, ids: readonly number[], now: Date): Promise<void> {
  await db.update(v2GemLedger).set({ seenAt: now })
    .where(and(eq(v2GemLedger.accountId, accountId), isNull(v2GemLedger.seenAt), inArray(v2GemLedger.id, [...ids])));
}

/**
 * A refund's debt is paid with the looks its gems could buy (owner 2026-12-24): the newest first, each whole order at the gems
 * it took, until the balance is no longer below zero. Answers the balance after it; looks paid with money are never touched.
 */
async function takeBackLooks(tx: Tx, row: BaseRow, debt: number, now: Date): Promise<number> {
  const { accountId } = row;
  const held = await tx.select({ id: cosmeticEntitlements.cosmeticId, orderRef: cosmeticEntitlements.orderRef }).from(cosmeticEntitlements)
    .where(and(eq(cosmeticEntitlements.accountId, accountId), eq(cosmeticEntitlements.source, 'GEMS'), isNull(cosmeticEntitlements.revokedAt)));
  if (held.length === 0) return debt;
  const orders = await tx.select({ ref: v2GemLedger.ref, delta: v2GemLedger.delta }).from(v2GemLedger)
    .where(and(eq(v2GemLedger.accountId, accountId), eq(v2GemLedger.reason, 'SKIN'), isNotNull(v2GemLedger.ref)))
    .orderBy(desc(v2GemLedger.id));
  let balance = debt;
  for (const { ref, delta } of orders) {
    if (balance >= 0) break;
    const looks = held.filter((look) => look.orderRef === `${String(ref)}:${look.id}`).map((look) => look.id);
    if (ref === null || looks.length === 0) continue;
    await revokeLooksInTx(tx, accountId, 'GEMS', ref, looks, now);
    balance -= delta;
    await tx.insert(v2GemLedger).values({ accountId, delta: -delta, balance, reason: 'SKIN_TAKEN_BACK', ref, at: now });
  }
  if (balance !== debt) await publish(tx, row.home.playerId, 'private:cosmetics');
  return balance;
}

/**
 * Reverse gems after a store refund/chargeback (owner 2026-12-18, CoC/Supercell negative debt model).
 *
 * Balance may go negative if the player already spent the refunded gems: looks bought with gems go back first
 * (`takeBackLooks`). For the rest, all gem spending requires `gems >= price`, blocking further spends until new
 * earned or purchased gems clear the debt.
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
  if (await seenRef(tx, reason, ref)) return { applied: false, balance: settleDoc(docOf(row), now.getTime()).econ.gems, repeatRefundAlert: false };
  const settled = await settleRow(tx, row, now);

  const refunded = settled.econ.gems - amount;
  await tx.insert(v2GemLedger).values({ accountId, delta: -amount, balance: refunded, reason, ref, at: now });
  const nextBalance = refunded < 0 ? await takeBackLooks(tx, row, refunded, now) : refunded;
  const nextDoc = { ...settled, econ: { ...settled.econ, gems: nextBalance } };
  // Taken back before it was shown: there is nothing left to celebrate.
  await tx.update(v2GemLedger).set({ seenAt: now })
    .where(and(eq(v2GemLedger.accountId, accountId), eq(v2GemLedger.ref, ref), isNull(v2GemLedger.seenAt)));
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
