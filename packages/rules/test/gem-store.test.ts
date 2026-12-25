import { describe, expect, it } from 'vitest';
import {
  BUNDLE_EUR_CENTS,
  COSMETICS,
  COSMETIC_EUR_CENTS,
  cosmeticEurCents,
  LEGEND_RING_IDS,
  LEGEND_SKIN_IDS,
  GEM_PACKS,
  GEM_PACK_IDS,
  PLAY_STORE_PRODUCTS,
  gemPackById,
  gemsForEurCents,
  isGemPackId,
  isRetiredCosmetic,
  playSkuForStoreItem,
  skinGemPrice,
  storeItemForPlaySku,
} from '../src/index.js';
import { STARTING_GEMS, nextDockPrice } from '../src/base2d/index.js';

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
    // 62 that are not free, less 3 retired ships (owner 2026-12-19) and the won Envoy ring (2026-12-23) = 58 + 1 bundle + 6 gem packs = 65 Play SKUs.
    expect(paidCosmetics.length).toBe(62);
    expect(PLAY_STORE_PRODUCTS.length).toBe(65);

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

/** Owner 2026-12-24: a look can be bought with gems, for about its money's worth at the 1,200-gem pack's rate, so the 250 gems
 * a new commander keeps after the tutorial do not buy a planet look (300). */
describe('what a look costs in gems', () => {
  it('turns euro cents into gems at the 1,200-gem pack, ending in 0 or 5', () => {
    expect([299, 199, 249, 399, 849].map(gemsForEurCents)).toEqual([300, 200, 250, 400, 850]);
    // The owner's own two examples: 123 gems is 125, 91 gems is 90.
    expect(gemsForEurCents((123 * 1199) / 1200)).toBe(125);
    expect(gemsForEurCents((91 * 1199) / 1200)).toBe(90);
  });

  it('keeps every money price as it was', () => {
    expect(COSMETIC_EUR_CENTS).toEqual({ PLANET: 299, RING: 199, ENGINE: 249, FLAG: 199, PROBE: 399, SHIP: 399, MINER: 299 });
    expect(BUNDLE_EUR_CENTS).toBe(849);
  });

  it('asks 3.49 € or 350 gems for a legendary world, and the category price for everything else (owner 2026-12-24)', () => {
    for (const id of LEGEND_SKIN_IDS) {
      expect(cosmeticEurCents(id), id).toBe(349);
      expect(skinGemPrice(id), id).toBe(350);
    }
    const legends: readonly string[] = [...LEGEND_SKIN_IDS, ...LEGEND_RING_IDS];
    for (const item of COSMETICS.filter((c) => !legends.includes(c.id))) expect(cosmeticEurCents(item.id), item.id).toBe(COSMETIC_EUR_CENTS[item.category]);
  });

  it('asks 2.99 € or 300 gems for a legendary ring: above every other ring, below a legendary world', () => {
    for (const id of LEGEND_RING_IDS) {
      expect(cosmeticEurCents(id), id).toBe(299);
      expect(skinGemPrice(id), id).toBe(300);
      expect(playSkuForStoreItem(id), id).toBe(`astera_cosmetic_${id.replace('-', '_')}`);
    }
  });

  it('prices everything the money shop sells, and nothing else', () => {
    const sold = PLAY_STORE_PRODUCTS.flatMap((p) => p.kind === 'cosmetic' ? [p.itemId] : []);
    for (const id of sold) expect(skinGemPrice(id), id).toBeGreaterThan(0);
    for (const item of COSMETICS) expect(skinGemPrice(item.id) !== null, item.id).toBe(sold.includes(item.id));
    expect(skinGemPrice('bundle')).toBe(850);
    expect(skinGemPrice('planet-lava')).toBe(300);
    expect(skinGemPrice('ship-red-dragon')).toBe(400);
    // Free flags are everyone's; the won Envoy ring and the retired ships are sold for nothing.
    for (const id of ['flag-vanguard', 'ring-envoy', 'ship-shark'] as const) expect(skinGemPrice(id), id).toBeNull();
  });

  it('the gems a new commander keeps after the second dock do not buy a planet look (owner 2026-12-24)', () => {
    const left = STARTING_GEMS - (nextDockPrice(1) ?? 0);
    for (const item of COSMETICS.filter((c) => c.category === 'PLANET')) expect(skinGemPrice(item.id) ?? Infinity, item.id).toBeGreaterThan(left);
  });

  it('asks less for the four together than for the four apart', () => {
    expect(skinGemPrice('bundle')).toBeLessThan(4 * (skinGemPrice('planet-lava') ?? 0));
  });
});
