import { describe, expect, it } from 'vitest';
import { COSMETIC_IDS, canEquipCosmetic, cosmeticById, isRetiredCosmetic } from '../src/cosmeticCatalog.js';
import { PLAY_STORE_PRODUCTS, playSkuForStoreItem } from '../src/gemStore.js';
import { INVITE_CODE_ALPHABET, INVITE_CODE_LENGTH, REFERRAL, inviteCodeOf, referralTier } from '../src/referral.js';

describe('invite a friend (owner 2026-12-23)', () => {
  it('pays the inviter 100, 150 and 250 gems for the first three friends, 500 in all', () => {
    expect([1, 2, 3].map((n) => referralTier(n)?.gems)).toEqual([100, 150, 250]);
    expect(REFERRAL.tiers.reduce((sum, tier) => sum + tier.gems, 0)).toBe(500);
  });

  it('gives the new ring with the third friend only, and nothing after it', () => {
    expect([1, 2, 3].map((n) => referralTier(n)?.cosmeticId)).toEqual([undefined, undefined, 'ring-envoy']);
    for (const n of [0, 4, 1.5, -1]) expect(referralTier(n), String(n)).toBeNull();
  });

  it('pays the friend 100 gems at Command Center 3', () => {
    expect(REFERRAL.friendGems).toBe(100);
    expect(REFERRAL.friendLevel).toBe(3);
  });

  it('reads a code however it was typed, and nothing that is not one', () => {
    const code = 'K7MPQ2XW';
    expect(code).toHaveLength(INVITE_CODE_LENGTH);
    for (const typed of [code, 'k7mpq2xw', '  K7MPQ2XW ', 'k7mp-q2xw', 'K7MP Q2XW']) expect(inviteCodeOf(typed), typed).toBe(code);
    for (const wrong of ['', 'K7MPQ2X', 'K7MPQ2XWA', 'K7MPQ2X0', 'K7MPQ2XO', 'K7MPQ2X1', 'K7MPQ2XI', 'K7MPQ2XL', '../../etc', 'K7MPQ2Xİ']) {
      expect(inviteCodeOf(wrong), wrong).toBeNull();
    }
  });

  it('uses no letter or figure a player can take for another', () => {
    expect(new Set(INVITE_CODE_ALPHABET).size).toBe(INVITE_CODE_ALPHABET.length);
    for (const mark of '01OIL') expect(INVITE_CODE_ALPHABET).not.toContain(mark);
  });
});

describe('the Envoy ring is won, never sold', () => {
  it('is a planet ring only its owner can wear', () => {
    expect(COSMETIC_IDS).toContain('ring-envoy');
    expect(cosmeticById('ring-envoy')).toMatchObject({ category: 'RING', style: 'envoy', free: false });
    expect(canEquipCosmetic('ring-envoy', 'RING', [])).toBe(false);
    expect(canEquipCosmetic('ring-envoy', 'RING', ['ring-envoy'])).toBe(true);
  });

  it('is on no store shelf', () => {
    expect(isRetiredCosmetic('ring-envoy')).toBe(true);
    expect(playSkuForStoreItem('ring-envoy')).toBeNull();
    expect(PLAY_STORE_PRODUCTS.some((product) => product.itemId === 'ring-envoy')).toBe(false);
  });
});
