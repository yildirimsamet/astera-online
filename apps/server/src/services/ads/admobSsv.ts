import { createHmac, createPublicKey, verify, type KeyObject } from 'node:crypto';
import { z } from 'zod';

/**
 * ADMOB SERVER-SIDE VERIFICATION: THE ONLY PROOF THAT AN AD WAS WATCHED.
 *
 * When a rewarded ad completes, Google's servers call our URL with the watch's
 * fields, an ECDSA signature over them and the id of the key that made it. The
 * client's own "I watched it" moves nothing; this signature does.
 *
 * WHAT IS SIGNED is the query string up to `&signature=`, decoded the way Google's
 * reference verifier (Tink `RewardedAdsVerifier`, via `URI.getQuery()`) decodes
 * it. `signature` and `key_id` are always the last two parameters.
 */

export const ADMOB_VERIFIER_KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';

const DAY_MS = 86_400_000;
/** A key id we do not hold may mean Google rotated; it may also be a forger knocking. */
const REFETCH_GAP_MS = 60_000;

const keyFileSchema = z.object({
  keys: z.array(z.object({ keyId: z.number().int(), pem: z.string().min(1) })).min(1),
});

export type FetchAdmobKeys = () => Promise<unknown>;

export const fetchAdmobKeys: FetchAdmobKeys = async () => {
  const response = await fetch(ADMOB_VERIFIER_KEYS_URL, { signal: AbortSignal.timeout(5_000) });
  if (!response.ok) throw new Error(`AdMob verifier keys answered HTTP ${response.status}`);
  const body: unknown = await response.json();
  return body;
};

/** Google's public keys, read once a day and again when an unknown key id appears. */
export class AdmobKeyRing {
  private keys = new Map<string, KeyObject>();
  private fetchedAt = Number.NEGATIVE_INFINITY;
  private triedAt = Number.NEGATIVE_INFINITY;
  private inflight: Promise<void> | null = null;

  constructor(private readonly fetchKeys: FetchAdmobKeys = fetchAdmobKeys) {}

  async key(keyId: string, now: number): Promise<KeyObject | null> {
    const stale = now - this.fetchedAt >= DAY_MS;
    const unknown = !this.keys.has(keyId);
    if ((stale || unknown) && (this.keys.size === 0 || now - this.triedAt >= REFETCH_GAP_MS)) {
      try {
        await this.refresh(now);
      } catch (error) {
        // Old keys still verify old signatures; with none at all the caller must retry later.
        if (this.keys.size === 0) throw error;
      }
    }
    return this.keys.get(keyId) ?? null;
  }

  private refresh(now: number): Promise<void> {
    this.triedAt = now;
    this.inflight ??= (async () => {
      try {
        const file = keyFileSchema.parse(await this.fetchKeys());
        this.keys = new Map(file.keys.map((entry) => [String(entry.keyId), createPublicKey(entry.pem)]));
        this.fetchedAt = now;
      } finally {
        this.inflight = null;
      }
    })();
    return this.inflight;
  }
}

const proofSchema = z.object({
  key_id: z.string().regex(/^\d{1,20}$/),
  signature: z.string().regex(/^[A-Za-z0-9_-]+={0,2}$/),
});

const watchSchema = z.object({
  ad_unit: z.string().regex(/^\d{1,20}$/),
  custom_data: z.string().uuid(),
  user_id: z.string().min(1).max(64),
  transaction_id: z.string().min(1).max(128),
  timestamp: z.string().regex(/^\d{1,16}$/).transform(Number),
});

export interface AdmobCallback {
  /** The numeric half of the ad unit id, as AdMob reports it. */
  adUnit: string;
  /** Our ticket id. */
  customData: string;
  userId: string;
  transactionId: string;
  timestamp: number;
  keyId: string;
}

const decode = (value: string): string | null => {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
};

/**
 * What Google signed, or null for anything it did not. `watch` is null for a genuine
 * call that names none of our tickets: AdMob's console checks the URL that way before
 * it can be saved. Throws only when Google's key file cannot be read at all — a
 * retryable outage, not a forgery.
 */
export async function verifyAdmobCallback(rawQuery: string, keys: AdmobKeyRing, now: number): Promise<{ watch: AdmobCallback | null } | null> {
  const cut = rawQuery.indexOf('&signature=');
  if (cut <= 0) return null;
  const signed = decode(rawQuery.slice(0, cut));
  const params = Object.fromEntries(new URLSearchParams(rawQuery));
  const proof = proofSchema.safeParse(params);
  if (signed === null || !proof.success) return null;
  const key = await keys.key(proof.data.key_id, now);
  if (!key) return null;
  const valid = verify('sha256', Buffer.from(signed, 'utf8'), { key, dsaEncoding: 'der' }, Buffer.from(proof.data.signature, 'base64url'));
  if (!valid) return null;
  const fields = watchSchema.safeParse(params);
  if (!fields.success) return { watch: null };
  return {
    watch: {
      adUnit: fields.data.ad_unit,
      customData: fields.data.custom_data,
      userId: fields.data.user_id,
      transactionId: fields.data.transaction_id,
      timestamp: fields.data.timestamp,
      keyId: proof.data.key_id,
    },
  };
}

/** The user id Google sees: stable per account, never the account id itself. */
export const adUserId = (secret: string, accountId: string): string =>
  createHmac('sha256', secret).update(accountId).digest('base64url').slice(0, 32);
