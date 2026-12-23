import type { CosmeticId } from './cosmeticCatalog.js';

/**
 * INVITE A FRIEND (owner 2026-12-23). What is shown to players: the rewards, the friend's two steps (a verified email
 * and `friendLevel`) and the code. This file ships inside the client, so how an invite is checked for abuse is not
 * written here: that stays in the server (`services/v2/referrals.ts`).
 */
export interface ReferralTier {
  readonly gems: number;
  readonly cosmeticId?: CosmeticId;
}

export const REFERRAL = {
  /** The inviter's rewards, one for each of the first three friends, once in an account's life. */
  tiers: [{ gems: 100 }, { gems: 150 }, { gems: 250, cosmeticId: 'ring-envoy' }] satisfies readonly ReferralTier[],
  /** The friend's own reward. */
  friendGems: 100,
  /** The Command Center level the friend reaches. */
  friendLevel: 3,
  /** A code is taken by an account at most this old. */
  acceptWithinMs: 48 * 3_600_000,
} as const;

/** What the inviter's `n`th friend (1–3) pays; null for any other. */
export const referralTier = (n: number): ReferralTier | null => REFERRAL.tiers[n - 1] ?? null;

/** No 0/O, 1/I/L: a code is read aloud and typed by hand. */
export const INVITE_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const INVITE_CODE_LENGTH = 8;
const CODE = new RegExp(`^[${INVITE_CODE_ALPHABET}]{${String(INVITE_CODE_LENGTH)}}$`);

/** The code in what a player typed or a link carried (any case, spaces and dashes left out), or null. */
export function inviteCodeOf(typed: string): string | null {
  const code = typed.replace(/[\s-]/g, '').toUpperCase();
  return CODE.test(code) ? code : null;
}
