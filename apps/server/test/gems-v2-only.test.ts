import { pino } from 'pino';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import { polarPricingForIp } from '../src/services/polar.js';
import { TokenService } from '../src/auth/tokens.js';
import { FixedClock } from '../src/clock.js';
import { players, v2Bases } from '../src/db/schema.js';
import { makeAccount, testDb, testEnv, truncateAll } from './helpers.js';

const WEBHOOK_SECRET = 'rc-webhook-secret-that-is-at-least-32-chars';

afterAll(async () => { const { close } = await testDb(); await close(); });

/**
 * Review 2026-12-19: gems live on a v2 base. A server still running the v1 galaxy neither sells gem packs (web or
 * app) nor credits a store's gem purchase, which would seat a second, v2 commander for a player of the v1 galaxy.
 * A store's purchase is refused, not dropped, so the store delivers it again once the server runs v2.
 */
describe('gem packs are sold only by a v2 server', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let app: ReturnType<typeof buildApp>['app'];
  let close: () => Promise<void>;
  let accountId: string;
  let auth: { authorization: string };

  beforeEach(async () => {
    ({ db } = await testDb());
    await truncateAll(db);
    accountId = (await makeAccount(db, 'V1Buyer')).id;
    auth = { authorization: `Bearer ${await new TokenService('test-secret-that-is-long-enough', 15, 30).issueAccess(accountId)}` };
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('{}', { status: 500 }))));
    const built = buildApp({
      env: testEnv({
        ASTERA_ENGINE_MODE: 'v1',
        REVENUECAT_ENABLED: 'true', REVENUECAT_WEBHOOK_SECRET: WEBHOOK_SECRET, REVENUECAT_SECRET_API_KEY: 'sk_test_key',
        SHOPIER_CHECKOUT_ENABLED: 'true', SHOPIER_ACCESS_TOKEN: 'shopier_pat', SHOPIER_WEBHOOK_TOKENS: 'tok',
        SHOPIER_PRICES: JSON.stringify({ 'gems-500': 19999, 'planet-lava': 9900 }), SHOPIER_IMAGE_BASE_URL: 'https://asteraonline.space/assets/images/shopier',
      }),
      db, clock: new FixedClock(new Date('2026-12-19T12:00:00.000Z')), logger: pino({ level: 'silent' }),
    });
    app = built.app;
    close = built.close;
    await app.ready();
  });
  afterEach(async () => { vi.unstubAllGlobals(); await close(); });

  it('offers no gem pack in the app store or on Shopier, and refuses a Shopier gem checkout', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/store/config' })).json()).toMatchObject({ gems: [] });
    const shop = await app.inject({ method: 'GET', url: '/api/skins/shopier-shop' });
    expect(Object.keys(shop.json<{ prices: Record<string, number> }>().prices)).toEqual(['planet-lava']);
    const start = await app.inject({ method: 'POST', url: '/api/skins/shopier-checkout', headers: auth, payload: { itemId: 'gems-500' } });
    expect(start.statusCode).toBe(404);
  });

  it('refuses a store\'s gem purchase without seating a v2 commander, so the store retries it later', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/revenuecat/webhook', headers: { authorization: `Bearer ${WEBHOOK_SECRET}` }, payload: {
      api_version: '1.0', event: { id: 'evt-v1', type: 'NON_RENEWING_PURCHASE', app_user_id: accountId, product_id: 'astera_gems_500',
        transaction_id: 'GPA.V1.1', environment: 'PRODUCTION' } } });
    expect(res.statusCode).toBe(503);
    expect(await db.select().from(v2Bases)).toHaveLength(0);
    expect(await db.select().from(players)).toHaveLength(0);
  });

  it('takes back no gems and seats no v2 commander on v1 when an undelivered gem CANCELLATION arrives', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/revenuecat/webhook', headers: { authorization: `Bearer ${WEBHOOK_SECRET}` }, payload: {
      api_version: '1.0', event: { id: 'evt-v1-cancel', type: 'CANCELLATION', app_user_id: accountId, product_id: 'astera_gems_500',
        transaction_id: 'GPA.V1.CANCEL', environment: 'PRODUCTION' } } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'IGNORED', reason: 'NOT_DELIVERED' });
    expect(await db.select().from(v2Bases)).toHaveLength(0);
    expect(await db.select().from(players)).toHaveLength(0);
  });

  it('prices no Polar gem pack, only on a v2 server', async () => {
    const products = JSON.stringify({ 'gems-500': { productId: '11111111-1111-4111-8111-111111111500', eurAmount: 599 } });
    const v1 = await polarPricingForIp('127.0.0.1', testEnv({ ASTERA_ENGINE_MODE: 'v1', POLAR_COSMETIC_PRODUCTS: products }));
    const v2 = await polarPricingForIp('127.0.0.1', testEnv({ ASTERA_ENGINE_MODE: 'v2', POLAR_COSMETIC_PRODUCTS: products }));
    expect(v1.prices['gems-500']).toBeUndefined();
    expect(v2.prices['gems-500']).toBeDefined();
  });
});
