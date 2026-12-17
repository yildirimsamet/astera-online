import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { AdmobKeyRing, adUserId, verifyAdmobCallback } from '../src/services/ads/admobSsv.js';

const NOW = Date.UTC(2026, 10, 10, 12, 0, 0);
const HOUR = 3_600_000;

const pair = () => generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const pem = (key: ReturnType<typeof pair>['publicKey']) => key.export({ type: 'spki', format: 'pem' }).toString();

const google = pair();
const KEY_ID = 3335741209;
const keyFile = (keys: { keyId: number; pem: string }[] = [{ keyId: KEY_ID, pem: pem(google.publicKey) }]) => ({ keys });

/** A callback exactly as AdMob builds one: signed fields, then `signature`, then `key_id`. */
function callback(over: Record<string, string | undefined> = {}, signer = google.privateKey, keyId = KEY_ID): string {
  const fields: Record<string, string | undefined> = {
    ad_network: '5450213213286189855',
    ad_unit: '5224354917',
    custom_data: randomUUID(),
    reward_amount: '1',
    reward_item: 'signal',
    timestamp: String(NOW),
    transaction_id: `tx-${randomUUID()}`,
    user_id: 'opaque-user',
    ...over,
  };
  const signed = Object.entries(fields).flatMap(([k, v]) => (v === undefined ? [] : [`${k}=${v}`])).join('&');
  const signature = sign('sha256', Buffer.from(signed), { key: signer, dsaEncoding: 'der' }).toString('base64url');
  return `${signed}&signature=${signature}&key_id=${keyId}`;
}

const ring = (file: unknown = keyFile()) => {
  const fetchKeys = vi.fn(() => Promise.resolve(file));
  return { fetchKeys, keys: new AdmobKeyRing(fetchKeys) };
};

describe('AdMob server-side verification', () => {
  it('accepts a callback Google signed and returns its fields', async () => {
    const { keys } = ring();
    const id = randomUUID();
    const result = await verifyAdmobCallback(callback({ custom_data: id, transaction_id: 'tx-1' }), keys, NOW);
    expect(result).toEqual({
      watch: { adUnit: '5224354917', customData: id, userId: 'opaque-user', transactionId: 'tx-1', timestamp: NOW, keyId: String(KEY_ID) },
    });
  });

  it('refuses a callback whose signed fields were changed afterwards', async () => {
    const { keys } = ring();
    const genuine = callback({ user_id: 'victim' });
    expect(await verifyAdmobCallback(genuine.replace('user_id=victim', 'user_id=attacker'), keys, NOW)).toBeNull();
  });

  it('refuses a callback signed with somebody else\'s key', async () => {
    const { keys } = ring();
    expect(await verifyAdmobCallback(callback({}, pair().privateKey), keys, NOW)).toBeNull();
  });

  it.each([
    ['no signature', (q: string) => q.slice(0, q.indexOf('&signature='))],
    ['garbage signature', (q: string) => q.replace(/signature=[^&]+/, 'signature=%%%')],
    ['empty query', () => ''],
    ['no key id', (q: string) => q.replace(/&key_id=\d+$/, '')],
  ])('refuses %s', async (_name, mangle) => {
    const { keys } = ring();
    expect(await verifyAdmobCallback(mangle(callback()), keys, NOW)).toBeNull();
  });

  // AdMob's console checks the URL with a genuine call before it lets the owner save it;
  // its user id and custom data are optional fields there, so it often names no ticket.
  it.each([
    ['custom data that is not a ticket id', { custom_data: 'not-a-ticket' }],
    ['no custom data and no user id', { custom_data: undefined, user_id: undefined }],
  ])('knows a call Google signed with %s is genuine but names no watch', async (_name, over) => {
    const { keys } = ring();
    expect(await verifyAdmobCallback(callback(over), keys, NOW)).toEqual({ watch: null });
  });

  it('still refuses an unsigned call that names no ticket', async () => {
    const { keys } = ring();
    const genuine = callback({ custom_data: undefined, user_id: undefined });
    expect(await verifyAdmobCallback(genuine.replace(/timestamp=\d+/, 'timestamp=1'), keys, NOW)).toBeNull();
  });

  it('fetches the key file once and keeps it for a day', async () => {
    const { keys, fetchKeys } = ring();
    await verifyAdmobCallback(callback(), keys, NOW);
    await verifyAdmobCallback(callback(), keys, NOW + 23 * HOUR);
    expect(fetchKeys).toHaveBeenCalledTimes(1);
    await verifyAdmobCallback(callback(), keys, NOW + 24 * HOUR);
    expect(fetchKeys).toHaveBeenCalledTimes(2);
  });

  it('re-reads the key file once for a key it has not seen, so Google can rotate', async () => {
    const rotated = pair();
    const files = [keyFile(), keyFile([{ keyId: 42, pem: pem(rotated.publicKey) }])];
    const fetchKeys = vi.fn(() => Promise.resolve(files.shift()));
    const keys = new AdmobKeyRing(fetchKeys);
    await verifyAdmobCallback(callback(), keys, NOW);
    expect(await verifyAdmobCallback(callback({}, rotated.privateKey, 42), keys, NOW + 2 * 60_000)).not.toBeNull();
    expect(fetchKeys).toHaveBeenCalledTimes(2);
  });

  it('does not let unknown key ids hammer Google: one re-read a minute at most', async () => {
    const { keys, fetchKeys } = ring();
    await verifyAdmobCallback(callback(), keys, NOW);
    for (let i = 0; i < 5; i++) await verifyAdmobCallback(callback({}, google.privateKey, 1000 + i), keys, NOW + 1000);
    expect(fetchKeys).toHaveBeenCalledTimes(1);
  });

  it('throws when Google\'s key file cannot be read at all, so the callback is retried later', async () => {
    const keys = new AdmobKeyRing(() => Promise.reject(new Error('offline')));
    await expect(verifyAdmobCallback(callback(), keys, NOW)).rejects.toThrow('offline');
  });

  it('keeps the last good keys when a refresh fails', async () => {
    let fail = false;
    const keys = new AdmobKeyRing(() => (fail ? Promise.reject(new Error('offline')) : Promise.resolve(keyFile())));
    await verifyAdmobCallback(callback(), keys, NOW);
    fail = true;
    expect(await verifyAdmobCallback(callback(), keys, NOW + 25 * HOUR)).not.toBeNull();
  });

  it('refuses a malformed key file', async () => {
    const keys = new AdmobKeyRing(() => Promise.resolve({ keys: 'nope' }));
    await expect(verifyAdmobCallback(callback(), keys, NOW)).rejects.toThrow();
  });

  it('gives Google an opaque, stable user id that is not the account id', () => {
    const account = randomUUID();
    const id = adUserId('a-secret-that-is-at-least-32-characters', account);
    expect(id).toBe(adUserId('a-secret-that-is-at-least-32-characters', account));
    expect(id).not.toContain(account);
    expect(id).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(adUserId('another-secret-that-is-32-characters-long', account)).not.toBe(id);
  });
});
