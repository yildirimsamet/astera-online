import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EXTRA_COSMETIC_IDS, GEM_PACKS, LEGEND_SKIN_IDS, cosmeticById, cosmeticEurCents, isGemPackId, isLegendRing, isLegendSkin } from '@astera/rules';
import { loadEnv } from '../src/env.js';
import { polarPricingForIp } from '../src/services/polar.js';

const base = { DATABASE_URL: 'postgres://test', JWT_SECRET: 'test-secret-that-is-long-enough' };
const root = resolve(import.meta.dirname, '../../..');
const paid = [...EXTRA_COSMETIC_IDS, ...LEGEND_SKIN_IDS].flatMap(id => {
  const item = cosmeticById(id);
  // The third invited friend brings the Envoy ring; it was never for sale (owner 2026-12-23).
  return item && !item.free && id !== 'ring-envoy' ? [{ ...item, id }] : [];
});
const catalogue = async (environment: 'sandbox' | 'production') => loadEnv({
  ...base, POLAR_COSMETIC_PRODUCTS: await readFile(resolve(root, `config/polar-cosmetics.${environment}.json`), 'utf8'),
}).POLAR_COSMETIC_PRODUCTS;

afterEach(() => { vi.unstubAllGlobals(); });

describe('approved Polar cosmetic launch catalogue', () => {
  it.each(['sandbox', 'production'] as const)('prices every paid cosmetic exactly once in %s and excludes included flags', async environment => {
    const products = Object.fromEntries(Object.entries(await catalogue(environment)).filter(([id]) => !isGemPackId(id)));
    // The legendary rings are open on live only; the sandbox has no products for them yet.
    const sold = paid.filter(item => environment === 'production' || !isLegendRing(item.id));
    expect(Object.keys(products).sort()).toEqual(sold.map(item => item.id).sort());
    expect(new Set(Object.values(products).map(item => item.productId)).size).toBe(sold.length);
    for (const item of sold) {
      const expected = isLegendSkin(item.id) ? { eurAmount: 349 }
        : isLegendRing(item.id) ? { eurAmount: 299, tryAmount: 9900 }
        : item.category === 'SHIP' || item.category === 'PROBE'
        ? { eurAmount: 399, tryAmount: 9900 }
        : item.category === 'ENGINE' ? { eurAmount: 249, tryAmount: 6900 }
          : { eurAmount: 199, tryAmount: 4900 };
      expect(products[item.id]).toMatchObject(expected);
      // 3.49 € for everyone, Turkey included (owner 2026-12-25).
      if (isLegendSkin(item.id)) expect(products[item.id]?.tryAmount, item.id).toBeUndefined();
      // The gem price is worked out from this table (owner 2026-12-24): the two must name the same money.
      expect(products[item.id]?.eurAmount, item.id).toBe(cosmeticEurCents(item.id));
    }
    for (const id of ['flag-vanguard', 'flag-orbit', 'flag-bastion', 'flag-meridian'] as const) expect(products[id]).toBeUndefined();
  });

  it('sells the six gem packs live in euro only: Turkey buys gems through Shopier (owner 2026-12-18)', async () => {
    const products = await catalogue('production');
    for (const pack of GEM_PACKS) {
      expect(products[pack.id], pack.id).toMatchObject({ eurAmount: pack.eurCents });
      expect(products[pack.id]?.tryAmount, pack.id).toBeUndefined();
    }
    expect(new Set(Object.values(products).map(item => item.productId)).size).toBe(Object.keys(products).length);
  });

  it.each(['flag-vanguard', 'flag-orbit', 'flag-bastion', 'flag-meridian'])('rejects a paid provider mapping for included standard %s', id => {
    expect(() => loadEnv({ ...base, POLAR_COSMETIC_PRODUCTS: JSON.stringify({
      [id]: { productId: '17734747-6204-4a58-bec2-ff49c52e1aa1', eurAmount: 199, tryAmount: 4900 },
    }) })).toThrow(/Free cosmetics cannot have a price/);
  });

  it('never reuses a sandbox product in the live catalogue', async () => {
    const sandbox = await catalogue('sandbox');
    const production = await catalogue('production');
    const sandboxIds = new Set(Object.values(sandbox).map(item => item.productId));
    for (const item of Object.values(production)) expect(sandboxIds.has(item.productId)).toBe(false);
  });

  it.each([
    ['sandbox', '.env.example'], ['production', '.env.production.example'],
  ] as const)('ships the verified %s mapping in %s without secrets', async (environment, template) => {
    const values = parseEnv(await readFile(resolve(root, template), 'utf8'));
    const config = loadEnv({ ...values, ...base });
    expect(config.POLAR_COSMETIC_PRODUCTS).toEqual(await catalogue(environment));
    expect(config.POLAR_CHECKOUT_ENABLED).toBe(false);
    expect(config.POLAR_ACCESS_TOKEN).toBe('');
    expect(config.POLAR_WEBHOOK_SECRET).toBe('');
  });

  it('quotes the approved regional prices for every paid cosmetic without converting the visitor currency', async () => {
    const env = loadEnv({ ...base, POLAR_COSMETIC_PRODUCTS: JSON.stringify(await catalogue('production')) });
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ country: 'TR' })))));
    const turkey = await polarPricingForIp('198.51.100.241', env);
    const abroad = await polarPricingForIp('127.0.0.1', env);
    for (const item of paid) {
      const entry = env.POLAR_COSMETIC_PRODUCTS[item.id];
      expect(turkey.prices[item.id]).toMatchObject(isLegendSkin(item.id) ? { currencyCode: 'EUR', amount: 349 } : { currencyCode: 'TRY', amount: entry?.tryAmount });
      expect(abroad.prices[item.id]).toMatchObject({ currencyCode: 'EUR', amount: entry?.eurAmount });
    }
    expect(turkey.prices['flag-vanguard']).toBeUndefined();
    expect(turkey.prices['planet-lava']).toMatchObject({ currencyCode: 'TRY', amount: 9900 });
    expect(abroad.prices.bundle).toMatchObject({ currencyCode: 'EUR', amount: 849 });
  });

  it('forwards the cosmetic mapping through the shared production API and worker environment', async () => {
    const compose = await readFile(resolve(root, 'docker-compose.prod.yml'), 'utf8');
    expect(compose).toMatch(/^\s+POLAR_COSMETIC_PRODUCTS:.*\$\{POLAR_COSMETIC_PRODUCTS/m);
    expect(compose).toContain('<<: *api-environment');
  });

  it.each(['', '   '])('treats an unconfigured compose value as an empty optional catalogue (%j)', value => {
    expect(loadEnv({ ...base, POLAR_COSMETIC_PRODUCTS: value }).POLAR_COSMETIC_PRODUCTS).toEqual({});
  });
});
