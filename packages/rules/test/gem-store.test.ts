import { describe, expect, it } from 'vitest';
import {
  COSMETICS,
  GEM_PACKS,
  GEM_PACK_IDS,
  PLAY_STORE_PRODUCTS,
  gemPackById,
  isGemPackId,
  isRetiredCosmetic,
  playSkuForStoreItem,
  storeItemForPlaySku,
} from '../src/index.js';

describe('CoC gem packs and Google Play / RevenueCat SKU mapping', () => {
  it('defines the 6 Clash of Clans gem pack tiers and USD prices', () => {
    expect(GEM_PACK_IDS).toEqual(['gems-80', 'gems-500', 'gems-1200', 'gems-2500', 'gems-6500', 'gems-14000']);
    expect(GEM_PACKS.map((p) => [p.id, p.gems, p.usdCents])).toEqual([
      ['gems-80', 80, 99],
      ['gems-500', 500, 499],
      ['gems-1200', 1200, 999],
      ['gems-2500', 2500, 1999],
      ['gems-6500', 6500, 4999],
      ['gems-14000', 14000, 9999],
    ]);
    expect(isGemPackId('gems-500')).toBe(true);
    expect(isGemPackId('planet-lava')).toBe(false);
    expect(gemPackById('gems-500')?.gems).toBe(500);
  });

  it('prices the packs at Clash of Clans Turkey lira and the euro web tier (owner 2026-12-18)', () => {
    expect(GEM_PACKS.map((p) => [p.id, p.tryKurus, p.eurCents])).toEqual([
      ['gems-80', 1500, 119],
      ['gems-500', 7900, 599],
      ['gems-1200', 15900, 1199],
      ['gems-2500', 32900, 2399],
      ['gems-6500', 81900, 5999],
      ['gems-14000', 159900, 11999],
    ]);
  });

  it('maps every paid cosmetic, the elemental bundle, and all 6 gem packs to valid unique Play SKUs', () => {
    const paidCosmetics = COSMETICS.filter((c) => !c.free).map((c) => c.id);
    // 49 that are not free, less 3 retired ships (owner 2026-12-19) and the won Envoy ring (2026-12-23) = 45 + 1 bundle + 6 gem packs = 52 Play SKUs.
    expect(paidCosmetics.length).toBe(49);
    expect(PLAY_STORE_PRODUCTS.length).toBe(52);

    const skus = new Set<string>();
    for (const product of PLAY_STORE_PRODUCTS) {
      // Google Play product IDs: lowercase letters, digits, underscores, dots; starts with letter/digit.
      expect(product.playSku).toMatch(/^[a-z0-9][a-z0-9._]{2,99}$/);
      expect(skus.has(product.playSku)).toBe(false);
      skus.add(product.playSku);
      expect(playSkuForStoreItem(product.itemId)).toBe(product.playSku);
      expect(storeItemForPlaySku(product.playSku)).toEqual(product);
    }

    // Free flags are never mapped to paid Play SKUs.
    for (const free of COSMETICS.filter((c) => c.free)) {
      expect(playSkuForStoreItem(free.id)).toBeNull();
    }
  });

  it('stops selling the Scorpion, Shark and Stingray and keeps the Red Dragon on sale (owner 2026-12-19)', () => {
    expect(COSMETICS.filter((c) => isRetiredCosmetic(c.id)).map((c) => c.id)).toEqual(['ring-envoy', 'ship-scorpion', 'ship-shark', 'ship-stingray']);
    for (const id of ['ship-scorpion', 'ship-shark', 'ship-stingray']) expect(playSkuForStoreItem(id)).toBeNull();
    expect(isRetiredCosmetic('ship-red-dragon')).toBe(false);
    expect(playSkuForStoreItem('ship-red-dragon')).toBe('astera_cosmetic_ship_red_dragon');
    expect(isRetiredCosmetic('bundle')).toBe(false);
    expect(isRetiredCosmetic('gems-80')).toBe(false);
  });
});
