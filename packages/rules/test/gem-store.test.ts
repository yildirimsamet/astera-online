import { describe, expect, it } from 'vitest';
import {
  BUNDLE_EUR_CENTS,
  BUNDLE_TRY_KURUS,
  COSMETICS,
  COSMETIC_EUR_CENTS,
  cosmeticEurCents,
  cosmeticTryKurus,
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

  it('prices the packs in lira (owner 2026-12-25) and at the euro web tier (2026-12-18)', () => {
    expect(GEM_PACKS.map((p) => [p.id, p.tryKurus, p.eurCents])).toEqual([
      ['gems-80', 2500, 119],
      ['gems-500', 12900, 599],
      ['gems-1200', 27900, 1199],
      ['gems-2500', 54900, 2399],
      ['gems-6500', 139900, 5999],
      ['gems-14000', 279900, 11999],
    ]);
  });

  it('maps every paid cosmetic, the elemental bundle, and all 6 gem packs to valid unique Play SKUs', () => {
    const paidCosmetics = COSMETICS.filter((c) => !c.free).map((c) => c.id);
    // 66 that are not free, less 3 retired ships (2026-12-19), the won Envoy ring (2026-12-23), and 4 Trophy Road exclusives = 58 + 1 bundle + 6 gem packs = 65 Play SKUs.
    expect(paidCosmetics.length).toBe(66);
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
    expect(COSMETICS.filter((c) => isRetiredCosmetic(c.id)).map((c) => c.id)).toEqual([
      'planet-zenith', 'ring-envoy', 'ring-admiral', 'engine-nova', 'flag-apex', 'ship-scorpion', 'ship-shark', 'ship-stingray',
    ]);
    for (const id of ['planet-zenith', 'ring-admiral', 'engine-nova', 'flag-apex', 'ship-scorpion', 'ship-shark', 'ship-stingray']) {
      expect(playSkuForStoreItem(id), id).toBeNull();
    }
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

  it('names the euro price of every kind of look (UFO 2.99 €, owner 2026-12-27)', () => {
    expect(COSMETIC_EUR_CENTS).toEqual({ PLANET: 299, RING: 199, ENGINE: 249, FLAG: 199, PROBE: 299, SHIP: 399, MINER: 299 });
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
    expect((['ship-red-dragon', 'ship-skull', 'probe-ufo'] as const).map(skinGemPrice)).toEqual([400, 400, 300]);
    // Free flags are everyone's; won Envoy/Trophy Road looks and retired ships are sold for nothing.
    for (const id of ['flag-vanguard', 'ring-envoy', 'planet-zenith', 'ring-admiral', 'engine-nova', 'flag-apex', 'ship-shark'] as const) expect(skinGemPrice(id), id).toBeNull();
  });

  it('the gems a new commander keeps after the second dock do not buy a planet look (owner 2026-12-24)', () => {
    const left = STARTING_GEMS - (nextDockPrice(1) ?? 0);
    for (const item of COSMETICS.filter((c) => c.category === 'PLANET')) expect(skinGemPrice(item.id) ?? Infinity, item.id).toBeGreaterThan(left);
  });

  it('asks less for the four together than for the four apart', () => {
    expect(skinGemPrice('bundle')).toBeLessThan(4 * (skinGemPrice('planet-lava') ?? 0));
  });
});

/**
 * Owner 2026-12-25: Turkey pays less than abroad, the same in the app and on the web. The 79 ₺ pack of 500 gems bought looks
 * sold at 99 ₺, so the packs rose; the looks kept their lira.
 */
describe('what a look costs in lira', () => {
  const sold = COSMETICS.flatMap((c) => {
    const gems = skinGemPrice(c.id);
    return gems === null ? [] : [{ id: c.id, gems, lira: cosmeticTryKurus(c.id), euro: cosmeticEurCents(c.id) }];
  });
  const set = { id: 'bundle', gems: skinGemPrice('bundle')!, lira: BUNDLE_TRY_KURUS, euro: BUNDLE_EUR_CENTS };
  const pack = (id: 'gems-500' | 'gems-1200') => gemPackById(id)!;

  it('names the owner\'s prices', () => {
    expect((['ring-aurora', 'flag-oni', 'engine-ion', 'planet-lava', 'planet-japan', 'ring-dragon', 'ship-skull', 'ship-red-dragon', 'probe-ufo'] as const).map(cosmeticTryKurus))
      .toEqual([4900, 4900, 6900, 9900, 9900, 9900, 12900, 12900, 9900]);
    for (const id of LEGEND_SKIN_IDS) expect(cosmeticTryKurus(id), id).toBe(11900);
    expect(BUNDLE_TRY_KURUS).toBe(27900);
  });

  it('gives one euro price one lira price and one gem price, and a dearer look is dearer in all three (owner 2026-12-27)', () => {
    const rungs = [...new Set([...sold, set].sort((a, b) => a.euro - b.euro).map(({ euro, lira, gems }) => `${String(euro)} ¢ = ${String(lira / 100)} ₺ = ${String(gems)} gems`))];
    expect(rungs).toEqual([
      '199 ¢ = 49 ₺ = 200 gems', '249 ¢ = 69 ₺ = 250 gems', '299 ¢ = 99 ₺ = 300 gems',
      '349 ¢ = 119 ₺ = 350 gems', '399 ¢ = 129 ₺ = 400 gems', '849 ¢ = 279 ₺ = 850 gems',
    ]);
  });

  it('asks well under the euro price for everything: a euro was 55 ₺ on 2026-12-25', () => {
    const packs = GEM_PACKS.map((p) => ({ id: p.id, lira: p.tryKurus, euro: p.eurCents }));
    for (const { id, lira, euro } of [...sold, set, ...packs]) expect(lira / euro, id).toBeLessThan(35);
  });

  it('never asks more for one look than the 500-gem pack, which buys any of them', () => {
    for (const { id, gems, lira } of sold) {
      expect(gems, id).toBeLessThanOrEqual(500);
      expect(lira, id).toBeLessThanOrEqual(pack('gems-500').tryKurus);
    }
  });

  it('keeps gems the cheaper way, by less than a third', () => {
    const { tryKurus, gems: held } = pack('gems-1200');
    for (const { id, gems, lira } of [...sold, set]) {
      const saved = 1 - (gems * tryKurus) / held / lira;
      expect(saved, id).toBeGreaterThan(0);
      expect(saved, id).toBeLessThan(1 / 3);
    }
  });

  it('gives more gems for the lira in every bigger pack', () => {
    const each = GEM_PACKS.map((p) => p.tryKurus / p.gems);
    expect(each).toEqual([...each].sort((a, b) => b - a));
  });
});
