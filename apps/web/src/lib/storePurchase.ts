/** What one Google Play purchase came to, as the store screen tells it. */
export type StorePurchaseOutcome = 'delivered' | 'paidPending' | 'cancelled' | 'failed';

const userCancelled = (reason: unknown): boolean =>
  typeof reason === 'object' && reason !== null && 'userCancelled' in reason && reason.userCancelled === true;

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
    return userCancelled(reason) ? 'cancelled' : 'failed';
  }
  try {
    await sync();
    return 'delivered';
  } catch {
    return 'paidPending';
  }
}
