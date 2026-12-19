/** What one Google Play purchase came to, as the store screen tells it. */
export type StorePurchaseOutcome = 'delivered' | 'paidPending' | 'paymentPending' | 'cancelled' | 'failed';

const userCancelled = (reason: unknown): boolean =>
  typeof reason === 'object' && reason !== null && 'userCancelled' in reason && reason.userCancelled === true;

/** RevenueCat's PAYMENT_PENDING_ERROR: Google waits on a slow payment method; the webhook delivers once it clears. */
const PAYMENT_PENDING = '20';
const paymentPending = (reason: unknown): boolean =>
  typeof reason === 'object' && reason !== null && 'code' in reason && String(reason.code) === PAYMENT_PENDING;

/**
 * Google takes the payment, then our server credits it (`POST /api/store/revenuecat/sync`).
 *
 * Once Google has taken the money the purchase is never reported as failed: if the sync does
 * not answer, the RevenueCat webhook still delivers, and "failed" would invite a second payment.
 */
export async function buyThenSync(purchase: () => Promise<unknown>, sync: () => Promise<unknown>): Promise<StorePurchaseOutcome> {
  try {
    await purchase();
  } catch (reason) {
    return userCancelled(reason) ? 'cancelled' : paymentPending(reason) ? 'paymentPending' : 'failed';
  }
  try {
    await sync();
    return 'delivered';
  } catch {
    return 'paidPending';
  }
}
