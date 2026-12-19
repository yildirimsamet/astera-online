import { describe, expect, it, vi } from 'vitest';
import { buyThenSync } from '../src/lib/storePurchase.js';

/**
 * A GOOGLE PLAY PURCHASE IS TWO STEPS: Google takes the money, then our server credits it.
 *
 * The second step can fail on a bad connection while the first has already succeeded. The
 * RevenueCat webhook still delivers in that case, so the player must be told the payment went
 * through — never "payment failed", which invites them to pay a second time.
 */
describe('buying in the Android store', () => {
  it('delivers when Google takes the payment and the server credits it', async () => {
    const sync = vi.fn(() => Promise.resolve());
    expect(await buyThenSync(() => Promise.resolve(), sync)).toBe('delivered');
    expect(sync).toHaveBeenCalledOnce();
  });

  it('reports a paid purchase as on its way when only the server sync fails', async () => {
    expect(await buyThenSync(() => Promise.resolve(), () => Promise.reject(new Error('offline')))).toBe('paidPending');
  });

  it('says nothing when the player cancels Google\'s sheet, and does not sync', async () => {
    const sync = vi.fn(() => Promise.resolve());
    const cancelled = Object.assign(new Error('cancelled'), { userCancelled: true });
    expect(await buyThenSync(() => Promise.reject(cancelled), sync)).toBe('cancelled');
    expect(sync).not.toHaveBeenCalled();
  });

  it('fails when Google refuses the payment, and does not sync', async () => {
    const sync = vi.fn(() => Promise.resolve());
    expect(await buyThenSync(() => Promise.reject(new Error('declined')), sync)).toBe('failed');
    expect(await buyThenSync(() => Promise.reject(Object.assign(new Error('x'), { userCancelled: false })), sync)).toBe('failed');
    expect(sync).not.toHaveBeenCalled();
  });

  it('reports a payment Google is still waiting on as pending, never as failed, and does not sync yet', async () => {
    const sync = vi.fn(() => Promise.resolve());
    const pending = Object.assign(new Error('pending'), { code: '20', userCancelled: false });
    expect(await buyThenSync(() => Promise.reject(pending), sync)).toBe('paymentPending');
    expect(sync).not.toHaveBeenCalled();
  });
});
