import { describe, expect, it } from 'vitest';
import { PLAY_STORE_PRODUCTS, type PlayStoreProduct } from '../packages/rules/src/index.js';
import { playBasePrice, playOneTimeProduct, type RegionPrices } from './play-iap-sync.js';

const product = (playSku: string): PlayStoreProduct => {
  const found = PLAY_STORE_PRODUCTS.find((p) => p.playSku === playSku);
  if (!found) throw new Error(`missing ${playSku}`);
  return found;
};

const converted: RegionPrices = {
  regionsVersion: '2025/03',
  regions: {
    TR: { currencyCode: 'TRY', units: '44', nanos: 990000000 },
    DE: { currencyCode: 'EUR', units: '1', nanos: 190000000 },
    US: { currencyCode: 'USD', units: '0', nanos: 990000000 },
  },
  usd: { currencyCode: 'USD', units: '0', nanos: 990000000 },
  eur: { currencyCode: 'EUR', units: '1', nanos: 190000000 },
};

describe('Google Play one-time products (owner prices 2026-12-18)', () => {
  it('bases gem packs on the Clash of Clans USD ladder and cosmetics on the web euro price', () => {
    expect(playBasePrice(product('astera_gems_80'))).toEqual({ currencyCode: 'USD', units: '0', nanos: 990000000 });
    expect(playBasePrice(product('astera_gems_14000'))).toEqual({ currencyCode: 'USD', units: '99', nanos: 990000000 });
    expect(playBasePrice(product('astera_cosmetic_engine_ion'))).toEqual({ currencyCode: 'EUR', units: '2', nanos: 490000000 });
    expect(playBasePrice(product('astera_cosmetic_bundle'))).toEqual({ currencyCode: 'EUR', units: '8', nanos: 490000000 });
  });

  it('overrides Turkey with the lira the owner set, keeps the converted price elsewhere', () => {
    const body = playOneTimeProduct(product('astera_gems_80'), converted);
    const option = body.purchaseOptions[0];
    const tr = option?.regionalPricingAndAvailabilityConfigs.find((c) => c.regionCode === 'TR');
    const de = option?.regionalPricingAndAvailabilityConfigs.find((c) => c.regionCode === 'DE');
    expect(tr?.price).toEqual({ currencyCode: 'TRY', units: '25', nanos: 0 });
    expect(de?.price).toEqual({ currencyCode: 'EUR', units: '1', nanos: 190000000 });
    expect(new Set(option?.regionalPricingAndAvailabilityConfigs.map((c) => c.availability))).toEqual(new Set(['AVAILABLE']));
    expect(body.regionsVersion).toEqual({ version: '2025/03' });

    const engine = playOneTimeProduct(product('astera_cosmetic_engine_ion'), converted);
    expect(engine.purchaseOptions[0]?.regionalPricingAndAvailabilityConfigs.find((c) => c.regionCode === 'TR')?.price)
      .toEqual({ currencyCode: 'TRY', units: '69', nanos: 0 });
    const bundle = playOneTimeProduct(product('astera_cosmetic_bundle'), converted);
    expect(bundle.purchaseOptions[0]?.regionalPricingAndAvailabilityConfigs.find((c) => c.regionCode === 'TR')?.price)
      .toEqual({ currencyCode: 'TRY', units: '279', nanos: 0 });
  });

  it('sells a legendary world at 3.49 €, 119 ₺ in Turkey, where the converted price was 229 ₺ (owner 2026-12-25)', () => {
    expect(playBasePrice(product('astera_cosmetic_planet_horizon'))).toEqual({ currencyCode: 'EUR', units: '3', nanos: 490000000 });
    const legend = playOneTimeProduct(product('astera_cosmetic_planet_horizon'), converted);
    expect(legend.purchaseOptions[0]?.regionalPricingAndAvailabilityConfigs.find((c) => c.regionCode === 'TR')?.price)
      .toEqual({ currencyCode: 'TRY', units: '119', nanos: 0 });
    // Google's payment sheet names it as the shop does.
    expect(legend.listings.map((l) => l.title)).toEqual(['Event Horizon Planet Skin', 'Olay Ufku Gezegen Görünümü']);
  });

  it('sells a legendary ring at 2.99 €, 99 ₺ in Turkey, under the name the shop gives it (owner 2026-12-25)', () => {
    expect(playBasePrice(product('astera_cosmetic_ring_dragon'))).toEqual({ currencyCode: 'EUR', units: '2', nanos: 990000000 });
    const legend = playOneTimeProduct(product('astera_cosmetic_ring_dragon'), converted);
    const turkey = (sku: string) => playOneTimeProduct(product(sku), converted).purchaseOptions[0]?.regionalPricingAndAvailabilityConfigs.find((c) => c.regionCode === 'TR')?.price;
    expect(turkey('astera_cosmetic_ring_dragon')).toEqual({ currencyCode: 'TRY', units: '99', nanos: 0 });
    expect(turkey('astera_cosmetic_ring_nebula')).toEqual({ currencyCode: 'TRY', units: '49', nanos: 0 });
    // Ships cost 3.99 € abroad, so more than a 2.99 € look in Turkey too; the UFO is a 2.99 € look (owner 2026-12-27).
    for (const sku of ['ship_skull', 'ship_red_dragon']) expect(turkey(`astera_cosmetic_${sku}`)).toEqual({ currencyCode: 'TRY', units: '129', nanos: 0 });
    expect(turkey('astera_cosmetic_probe_ufo')).toEqual({ currencyCode: 'TRY', units: '99', nanos: 0 });
    expect(playBasePrice(product('astera_cosmetic_probe_ufo'))).toEqual({ currencyCode: 'EUR', units: '2', nanos: 990000000 });
    expect(turkey('astera_cosmetic_planet_japan')).toEqual({ currencyCode: 'TRY', units: '99', nanos: 0 });
    expect(legend.listings.map((l) => l.title)).toEqual(["Dragon's Watch Planet Ring", 'Ejder Nöbeti Gezegen Halkası']);
  });

  it('uses one legacy-compatible buy option so RevenueCat and Billing see a plain in-app product', () => {
    const body = playOneTimeProduct(product('astera_gems_500'), converted);
    expect(body.productId).toBe('astera_gems_500');
    expect(body.packageName).toBe('space.asteraonline.app');
    expect(body.purchaseOptions).toHaveLength(1);
    expect(body.purchaseOptions[0]?.buyOption).toEqual({ legacyCompatible: true, multiQuantityEnabled: false });
    expect(body.purchaseOptions[0]?.newRegionsConfig).toEqual({ usdPrice: converted.usd, eurPrice: converted.eur, availability: 'AVAILABLE' });
    expect(body.listings.map((l) => l.languageCode)).toEqual(['en-US', 'tr-TR']);
    expect(body.listings.find((l) => l.languageCode === 'tr-TR')?.title).toBe('500 Elmas');
    for (const listing of body.listings) {
      expect(listing.title.length).toBeLessThanOrEqual(55);
      expect(listing.description.length).toBeLessThanOrEqual(200);
    }
  });

  it('builds a body for every one of the 55 products', () => {
    for (const p of PLAY_STORE_PRODUCTS) {
      const body = playOneTimeProduct(p, converted);
      expect(body.productId).toBe(p.playSku);
      expect(body.purchaseOptions[0]?.regionalPricingAndAvailabilityConfigs.find((c) => c.regionCode === 'TR')?.price.currencyCode).toBe('TRY');
    }
  });
});
