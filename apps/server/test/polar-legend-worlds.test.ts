import { afterEach, describe, expect, it, vi } from 'vitest';
import { LEGEND_RING_IDS } from '@astera/rules';
import { loadEnv } from '../src/env.js';
import { polarPricingForIp, polarReady, productIdsFor } from '../src/services/polar.js';

const id = (n: number) => `17734747-6204-4a58-bec2-${String(n).padStart(12, '0')}`;
const open = {
  DATABASE_URL: 'postgres://test', JWT_SECRET: 'test-secret-that-is-long-enough',
  POLAR_CHECKOUT_ENABLED: 'true', POLAR_ACCESS_TOKEN: 'token', POLAR_WEBHOOK_SECRET: 'secret',
  ...Object.fromEntries(['LAVA', 'ICE', 'TOXIC', 'DESERT', 'TURKEY', 'GERMANY', 'FRANCE', 'SPAIN', 'JAPAN', 'BUNDLE'].map((name, i) => [`POLAR_PRODUCT_${name}`, id(i + 1)])),
};
const LEGENDS = ['planet-horizon', 'planet-helios', 'planet-voideye', 'planet-prism', 'planet-tempest', 'planet-sovereign', ...LEGEND_RING_IDS] as const;

afterEach(() => { vi.unstubAllGlobals(); });

/** Every fixed product must have an id or the whole web shop shuts: the legendary worlds and rings arrive as optional ones. */
describe('legendary looks on the web shop', () => {
  it('keeps the shop open, and quotes no money price, before they have a product', async () => {
    const env = loadEnv(open);
    expect(polarReady(env)).toBe(true);
    const { prices } = await polarPricingForIp('127.0.0.1', env);
    expect(prices['planet-lava']).toBeDefined();
    for (const legend of LEGENDS) {
      expect(productIdsFor(env)[legend], legend).toBeUndefined();
      expect(prices[legend], legend).toBeUndefined();
    }
  });

  it('sells one as soon as its product is configured', async () => {
    const env = loadEnv({ ...open, POLAR_COSMETIC_PRODUCTS: JSON.stringify({ 'planet-horizon': { productId: id(50), eurAmount: 349 } }) });
    expect(polarReady(env)).toBe(true);
    expect(productIdsFor(env)['planet-horizon']).toBe(id(50));
    const { prices } = await polarPricingForIp('127.0.0.1', env);
    expect(prices['planet-horizon']).toMatchObject({ currencyCode: 'EUR', amount: 349, formatted: '€3.49' });
    expect(prices['planet-helios']).toBeUndefined();
  });

  it('sells a legendary ring the same way', async () => {
    const env = loadEnv({ ...open, POLAR_COSMETIC_PRODUCTS: JSON.stringify({ 'ring-dragon': { productId: id(51), eurAmount: 299 } }) });
    const { prices } = await polarPricingForIp('127.0.0.1', env);
    expect(prices['ring-dragon']).toMatchObject({ currencyCode: 'EUR', amount: 299, formatted: '€2.99' });
    expect(prices['ring-whales']).toBeUndefined();
  });
});
