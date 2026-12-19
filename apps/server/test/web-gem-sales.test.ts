import { createHmac, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STARTING_GEMS } from '@astera/rules/base2d';
import { buildApp } from '../src/app.js';
import { TokenService } from '../src/auth/tokens.js';
import { FixedClock } from '../src/clock.js';
import { polarSkinOrders, shopierCheckouts, shopierOrders, v2Bases } from '../src/db/schema.js';
import { processPolarEvent } from '../src/services/polarSales.js';
import { revokeShopierOrder } from '../src/services/shopierSales.js';
import { makeAccount, testDb, testEnv, truncateAll } from './helpers.js';

const POLAR_GEMS_500_ID = '11111111-1111-4111-8111-111111111500';
const POLAR_IDS = {
  POLAR_PRODUCT_LAVA: 'f372f658-e927-4051-b758-e5fa10d09f5f',
  POLAR_PRODUCT_ICE: 'fc685168-53ef-4309-bff8-1dc87c6eeb5a',
  POLAR_PRODUCT_TOXIC: '96a964b1-105f-4592-a236-4b118b512359',
  POLAR_PRODUCT_DESERT: '519098ee-2d23-4494-b07e-d11eda7a4b8b',
  POLAR_PRODUCT_TURKEY: '375d09b0-3c33-4800-ba8b-8582eefa5d1f',
  POLAR_PRODUCT_GERMANY: 'f557093b-eba9-499c-9788-a41c35eb3ad9',
  POLAR_PRODUCT_FRANCE: '468d0d5e-1b7b-42cc-9a50-8951292f177e',
  POLAR_PRODUCT_SPAIN: '2851d8bb-6017-4fc3-a3b3-3eae0ea85314',
  POLAR_PRODUCT_JAPAN: '0ec62d42-711e-4f7b-90ed-ef92d07a8bdb',
  POLAR_PRODUCT_BUNDLE: '9840aaf4-7e11-4aba-8234-6ab4f9379dcb',
};

const SHOPIER_WEBHOOK_TOKEN = 'shopier-gem-webhook-secret';

afterAll(async () => { const { close } = await testDb(); await close(); });

describe('Web gem pack sales (Polar & Shopier consumable repeat purchases + negative debt refunds)', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let clock: FixedClock;
  let app: ReturnType<typeof buildApp>['app'];
  let close: (() => Promise<void>) | null = null;
  let accountId: string;
  let auth: { authorization: string };
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    ({ db } = await testDb());
    await truncateAll(db);
    clock = new FixedClock(new Date('2026-12-18T12:00:00.000Z'));
    const account = await makeAccount(db, 'WebBuyer');
    accountId = account.id;
    const tokens = new TokenService('test-secret-that-is-long-enough', 15, 30);
    auth = { authorization: `Bearer ${await tokens.issueAccess(accountId)}` };

    let counter = 0;
    fetchMock = vi.fn((input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('polar.sh/v1/checkouts')) {
        counter += 1;
        return Promise.resolve(new Response(JSON.stringify({
          id: randomUUID(),
          url: `https://buy.polar.sh/checkout-${counter}`,
          expires_at: new Date(clock.now().getTime() + 3_600_000).toISOString(),
          currency: 'eur',
          total_amount: 599,
        }), { status: 200, headers: { 'content-type': 'application/json' } }));
      }
      if (url.includes('api.shopier.com/v1/products')) {
        counter += 1;
        return Promise.resolve(new Response(JSON.stringify({
          id: `${10000 + counter}`,
          url: `https://www.shopier.com/ShowProductNew/products.php?id=${counter}`,
        }), { status: 200, headers: { 'content-type': 'application/json' } }));
      }
      if (url.includes('api.shopier.com/v1/orders')) {
        return Promise.resolve(new Response('{}', { status: 200 }));
      }
      return Promise.resolve(new Response('not found', { status: 404 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const built = buildApp({
      env: testEnv({
        ASTERA_ENGINE_MODE: 'v2',
        POLAR_CHECKOUT_ENABLED: 'true',
        POLAR_ACCESS_TOKEN: 'polar_test_token',
        POLAR_WEBHOOK_SECRET: 'polar_wh_secret',
        POLAR_COSMETIC_PRODUCTS: JSON.stringify({
          'gems-500': { productId: POLAR_GEMS_500_ID, eurAmount: 599, tryAmount: 19999 },
        }),
        ...POLAR_IDS,
        SHOPIER_CHECKOUT_ENABLED: 'true',
        SHOPIER_ACCESS_TOKEN: 'shopier_pat',
        SHOPIER_WEBHOOK_TOKENS: SHOPIER_WEBHOOK_TOKEN,
        SHOPIER_PRICES: JSON.stringify({ 'gems-500': 19999 }),
        SHOPIER_IMAGE_BASE_URL: 'https://asteraonline.space/assets/images/shopier',
      }),
      db,
      clock,
      logger: pino({ level: 'silent' }),
    });
    app = built.app;
    close = built.close;
    await app.ready();
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    if (close) await close();
    close = null;
  });

  it('Polar allows buying the same gem pack twice, credits gems via webhook, and reverses into negative debt on refund', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v2/base', headers: auth })).statusCode).toBe(200);

    // 1st Polar purchase of gems-500.
    const start1 = await app.inject({ method: 'POST', url: '/api/skins/polar-purchase', headers: auth, payload: { itemId: 'gems-500' } });
    expect(start1.statusCode).toBe(200);
    const [intent1] = await db.select().from(polarSkinOrders).where(eq(polarSkinOrders.accountId, accountId));
    const orderId1 = randomUUID();
    await processPolarEvent(db, 'wh-polar-gem-1', {
      type: 'order.paid',
      data: {
        id: orderId1,
        checkout_id: intent1!.checkoutId!,
        product_id: POLAR_GEMS_500_ID,
        paid: true,
        metadata: { astera_order_id: intent1!.id },
        customer: { external_id: accountId },
      },
    });

    // 2nd Polar purchase of the SAME gems-500 pack MUST succeed (consumable, not blocked by SKIN_ALREADY_OWNED!).
    const start2 = await app.inject({ method: 'POST', url: '/api/skins/polar-purchase', headers: auth, payload: { itemId: 'gems-500' } });
    expect(start2.statusCode).toBe(200);
    const intents = await db.select().from(polarSkinOrders).where(eq(polarSkinOrders.accountId, accountId));
    const intent2 = intents.find((r) => r.id !== intent1!.id)!;
    const orderId2 = randomUUID();
    await processPolarEvent(db, 'wh-polar-gem-2', {
      type: 'order.paid',
      data: {
        id: orderId2,
        checkout_id: intent2.checkoutId!,
        product_id: POLAR_GEMS_500_ID,
        paid: true,
        metadata: { astera_order_id: intent2.id },
        customer: { external_id: accountId },
      },
    });

    const [afterBuy] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    expect(afterBuy!.doc.econ.gems).toBe(STARTING_GEMS + 1000);

    // Spend gems down to 100, then refund order 1 -> balance becomes -400.
    await db.update(v2Bases).set({ doc: { ...afterBuy!.doc, econ: { ...afterBuy!.doc.econ, gems: 100 } } }).where(eq(v2Bases.accountId, accountId));
    await processPolarEvent(db, 'wh-polar-gem-ref-1', {
      type: 'order.refunded',
      data: {
        id: orderId1,
        checkout_id: intent1!.checkoutId!,
        product_id: POLAR_GEMS_500_ID,
        status: 'refunded',
        metadata: { astera_order_id: intent1!.id },
        customer: { external_id: accountId },
      },
    });

    const [afterRefund] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    expect(afterRefund!.doc.econ.gems).toBe(-400);
  });

  it('Shopier allows buying the same gem pack twice, credits gems on order.created, and reverses on refund.updated', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v2/base', headers: auth })).statusCode).toBe(200);

    const start1 = await app.inject({ method: 'POST', url: '/api/skins/shopier-checkout', headers: auth, payload: { itemId: 'gems-500' } });
    expect(start1.statusCode).toBe(200);
    const [co1] = await db.select().from(shopierCheckouts).where(eq(shopierCheckouts.accountId, accountId));

    const signShopier = (body: string) => createHmac('sha256', SHOPIER_WEBHOOK_TOKEN).update(body).digest('hex');

    const orderPayload1 = JSON.stringify({
      id: '900001',
      status: 'unfulfilled',
      paymentStatus: 'paid',
      currency: 'TRY',
      totals: { total: '199.99' },
      lineItems: [{ productId: co1!.productId!, quantity: 1 }],
    });
    const wh1 = await app.inject({
      method: 'POST',
      url: '/api/shopier/webhook',
      headers: {
        'content-type': 'application/json',
        'shopier-event': 'order.created',
        'shopier-webhook-id': 'sh-wh-1',
        'shopier-signature': signShopier(orderPayload1),
      },
      payload: orderPayload1,
    });
    expect(wh1.statusCode).toBe(200);

    // Buy a second gems-500 pack on Shopier (must not be blocked).
    const start2 = await app.inject({ method: 'POST', url: '/api/skins/shopier-checkout', headers: auth, payload: { itemId: 'gems-500' } });
    expect(start2.statusCode).toBe(200);

    const [midBase] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    expect(midBase!.doc.econ.gems).toBe(STARTING_GEMS + 500);

    // Spend gems down to 50, then refund order 900001 -> -450 debt.
    await db.update(v2Bases).set({ doc: { ...midBase!.doc, econ: { ...midBase!.doc.econ, gems: 50 } } }).where(eq(v2Bases.accountId, accountId));
    const refundPayload = JSON.stringify({ type: 'full', status: 'succeeded', orderId: '900001' });
    const whRef = await app.inject({
      method: 'POST',
      url: '/api/shopier/webhook',
      headers: {
        'content-type': 'application/json',
        'shopier-event': 'refund.updated',
        'shopier-webhook-id': 'sh-wh-ref-1',
        'shopier-signature': signShopier(refundPayload),
      },
      payload: refundPayload,
    });
    expect(whRef.statusCode).toBe(200);

    const [afterBase] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    expect(afterBase!.doc.econ.gems).toBe(-450);
  });

  const gems = async () => (await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId)))[0]!.doc.econ.gems;
  const signShopier = (body: string) => createHmac('sha256', SHOPIER_WEBHOOK_TOKEN).update(body).digest('hex');
  const shopier = (event: string, id: string, body: string) => app.inject({ method: 'POST', url: '/api/shopier/webhook', payload: body,
    headers: { 'content-type': 'application/json', 'shopier-event': event, 'shopier-webhook-id': id, 'shopier-signature': signShopier(body) } });
  const shopierOrder = async (id: string, total: string) => {
    expect((await app.inject({ method: 'POST', url: '/api/skins/shopier-checkout', headers: auth, payload: { itemId: 'gems-500' } })).statusCode).toBe(200);
    const [co] = await db.select().from(shopierCheckouts).where(eq(shopierCheckouts.accountId, accountId));
    return shopier('order.created', `sh-${id}`, JSON.stringify({ id, status: 'unfulfilled', paymentStatus: 'paid', currency: 'TRY',
      totals: { total }, lineItems: [{ productId: co!.productId!, quantity: 1 }] }));
  };

  it('Polar: a refund that arrives before its payment takes back nothing, and the payment then gives nothing', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v2/base', headers: auth })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/skins/polar-purchase', headers: auth, payload: { itemId: 'gems-500' } })).statusCode).toBe(200);
    const [intent] = await db.select().from(polarSkinOrders).where(eq(polarSkinOrders.accountId, accountId));
    const order = { id: randomUUID(), checkout_id: intent!.checkoutId!, product_id: POLAR_GEMS_500_ID,
      metadata: { astera_order_id: intent!.id }, customer: { external_id: accountId } };
    await processPolarEvent(db, 'wh-early-refund', { type: 'order.refunded', data: { ...order, status: 'refunded' } });
    expect(await gems()).toBe(STARTING_GEMS);
    await processPolarEvent(db, 'wh-late-paid', { type: 'order.paid', data: { ...order, paid: true } });
    expect(await gems()).toBe(STARTING_GEMS);
    const [after] = await db.select().from(polarSkinOrders).where(eq(polarSkinOrders.id, intent!.id));
    expect(after!.status).toBe('REVOKED');
  });

  it('Shopier: refunding an order that was never delivered takes no gems', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v2/base', headers: auth })).statusCode).toBe(200);
    expect((await shopierOrder('900101', '1.00')).statusCode).toBe(200);
    const [queued] = await db.select().from(shopierOrders).where(eq(shopierOrders.orderId, '900101'));
    expect(queued!.status).toBe('UNMATCHED');
    expect(await gems()).toBe(STARTING_GEMS);
    expect((await shopier('refund.updated', 'sh-ref-undelivered', JSON.stringify({ type: 'full', status: 'succeeded', orderId: '900101' }))).statusCode).toBe(200);
    expect(await gems()).toBe(STARTING_GEMS);
  });

  it('Shopier: the operator\'s chargeback revoke takes the pack\'s gems back, and a later refund takes nothing more', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v2/base', headers: auth })).statusCode).toBe(200);
    await shopierOrder('900102', '199.99');
    expect(await gems()).toBe(STARTING_GEMS + 500);
    await revokeShopierOrder(db, '900102');
    expect(await gems()).toBe(STARTING_GEMS);
    await shopier('refund.updated', 'sh-ref-after-revoke', JSON.stringify({ type: 'full', status: 'succeeded', orderId: '900102' }));
    expect(await gems()).toBe(STARTING_GEMS);
  });
});
