import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { skinGemPrice } from '@astera/rules';
import { STARTING_GEMS } from '@astera/rules/base2d';
import { buildApp } from '../src/app.js';
import { TokenService } from '../src/auth/tokens.js';
import { FixedClock } from '../src/clock.js';
import { adminActions, cosmeticEntitlements, revenuecatEvents, v2Bases } from '../src/db/schema.js';
import { buySkinWithGems } from '../src/services/v2/skinGems.js';
import { makeAccount, testDb, testEnv, truncateAll } from './helpers.js';

const WEBHOOK_SECRET = 'rc-webhook-secret-that-is-at-least-32-chars';
const REST_KEY = 'sk_test_revenuecat_secret_api_key';

afterAll(async () => { const { close } = await testDb(); await close(); });

describe('RevenueCat IAP webhooks, REST sync, and compose guards', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let clock: FixedClock;
  let app: ReturnType<typeof buildApp>['app'];
  let close: (() => Promise<void>) | null = null;
  let accountId: string;
  let auth: { authorization: string };
  let restSubscriberResponse: unknown;

  async function boot(over: Record<string, string> = {}) {
    if (close) await close();
    const built = buildApp({
      env: testEnv({
        ASTERA_ENGINE_MODE: 'v2',
        REVENUECAT_ENABLED: 'true',
        REVENUECAT_WEBHOOK_SECRET: WEBHOOK_SECRET,
        REVENUECAT_SECRET_API_KEY: REST_KEY,
        REVENUECAT_ACCEPT_SANDBOX: 'false',
        ...over,
      }),
      db,
      clock,
      logger: pino({ level: 'silent' }),
      revenuecatFetch: () => Promise.resolve(new Response(JSON.stringify(restSubscriberResponse), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })),
    });
    app = built.app;
    close = built.close;
    await app.ready();
  }

  beforeEach(async () => {
    ({ db } = await testDb());
    await truncateAll(db);
    clock = new FixedClock(new Date('2026-12-18T12:00:00.000Z'));
    const account = await makeAccount(db, 'Buyer');
    accountId = account.id;
    const tokens = new TokenService('test-secret-that-is-long-enough', 15, 30);
    auth = { authorization: `Bearer ${await tokens.issueAccess(accountId)}` };
    restSubscriberResponse = { subscriber: { non_subscriptions: {} } };
    await boot();
  });

  afterEach(async () => { if (close) await close(); close = null; });

  const postWebhook = (payload: Record<string, unknown>, authorization = `Bearer ${WEBHOOK_SECRET}`) =>
    app.inject({
      method: 'POST',
      url: '/api/revenuecat/webhook',
      headers: authorization ? { authorization } : {},
      payload,
    });

  const rcEvent = (overrides: Record<string, unknown> = {}) => ({
    api_version: '1.0',
    event: {
      id: `evt-${Math.random().toString(36).slice(2)}`,
      type: 'NON_RENEWING_PURCHASE',
      app_user_id: accountId,
      product_id: 'astera_gems_500',
      transaction_id: 'GPA.3301-1234-5678-00001',
      environment: 'PRODUCTION',
      currency: 'USD',
      price_in_purchased_currency: 4.99,
      price: 4.99,
      ...overrides,
    },
  });

  it('rejects unauthenticated or wrong-secret webhook calls with 401 and returns 503 when disabled', async () => {
    expect((await postWebhook(rcEvent(), '')).statusCode).toBe(401);
    expect((await postWebhook(rcEvent(), 'Bearer wrong-secret')).statusCode).toBe(401);

    await boot({ REVENUECAT_ENABLED: 'false', REVENUECAT_WEBHOOK_SECRET: '', REVENUECAT_SECRET_API_KEY: '' });
    expect((await postWebhook(rcEvent())).statusCode).toBe(503);
  });

  it('accepts RevenueCat events whose optional fields arrive as null (dashboard TEST, TRANSFER) and still rejects a malformed one', async () => {
    const test = await postWebhook(rcEvent({ type: 'TEST', product_id: null, transaction_id: null, original_transaction_id: null,
      app_user_id: null, original_app_user_id: null, currency: null, price: null, price_in_purchased_currency: null }));
    expect(test.statusCode).toBe(200);
    expect(test.json()).toMatchObject({ ok: true, status: 'IGNORED', reason: 'TEST' });

    const transfer = await postWebhook(rcEvent({ type: 'TRANSFER', product_id: null, transaction_id: null, original_transaction_id: null }));
    expect(transfer.statusCode).toBe(200);

    expect((await postWebhook({ api_version: '1.0', event: { type: 'TEST' } })).statusCode).toBe(400);
  });

  it('grants consumable gem packs idempotently across duplicate webhooks and concurrent races', async () => {
    // Open base first so starting gems = 500.
    expect((await app.inject({ method: 'GET', url: '/api/v2/base', headers: auth })).statusCode).toBe(200);

    const payload = rcEvent({ id: 'evt-gem-1', transaction_id: 'GPA.GEM.1', product_id: 'astera_gems_500' });
    const [r1, r2] = await Promise.all([postWebhook(payload), postWebhook(payload)]);
    expect(r1.statusCode).toBe(200);
    expect(r2.statusCode).toBe(200);

    // Different event_id for the same store transaction is also idempotent.
    const r3 = await postWebhook(rcEvent({ id: 'evt-gem-2', transaction_id: 'GPA.GEM.1', product_id: 'astera_gems_500' }));
    expect(r3.statusCode).toBe(200);

    const [base] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    expect(base!.doc.econ.gems).toBe(STARTING_GEMS + 500);
  });

  it('ignores SANDBOX purchases when REVENUECAT_ACCEPT_SANDBOX is false, and accepts when true', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v2/base', headers: auth })).statusCode).toBe(200);
    const sandbox = rcEvent({ id: 'evt-sbx-1', transaction_id: 'GPA.SBX.1', environment: 'SANDBOX' });
    const ignored = await postWebhook(sandbox);
    expect(ignored.statusCode).toBe(200);
    expect(ignored.json<{ status: string }>().status).toBe('IGNORED');

    const [before] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    expect(before!.doc.econ.gems).toBe(STARTING_GEMS);

    await boot({ REVENUECAT_ACCEPT_SANDBOX: 'true' });
    const accepted = await postWebhook(rcEvent({ id: 'evt-sbx-2', transaction_id: 'GPA.SBX.2', environment: 'SANDBOX' }));
    expect(accepted.statusCode).toBe(200);
    expect(accepted.json<{ status: string }>().status).toBe('PROCESSED');

    const [after] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    expect(after!.doc.econ.gems).toBe(STARTING_GEMS + 500);
  });

  it('grants individual cosmetics and the 4-skin elemental bundle, and revokes on CANCELLATION', async () => {
    // Buy single cosmetic + elemental bundle.
    const c1 = await postWebhook(rcEvent({ id: 'evt-cos-1', transaction_id: 'GPA.COS.1', product_id: 'astera_cosmetic_ship_red_dragon' }));
    expect(c1.statusCode).toBe(200);
    const c2 = await postWebhook(rcEvent({ id: 'evt-cos-2', transaction_id: 'GPA.COS.2', product_id: 'astera_cosmetic_bundle' }));
    expect(c2.statusCode).toBe(200);

    const owned = await db.select().from(cosmeticEntitlements).where(eq(cosmeticEntitlements.accountId, accountId));
    expect(owned.filter((r) => r.revokedAt === null).map((r) => r.cosmeticId).sort()).toEqual([
      'planet-desert', 'planet-ice', 'planet-lava', 'planet-toxic', 'ship-red-dragon',
    ]);

    // Refund the bundle -> all 4 elemental skins revoked, ship-red-dragon untouched.
    const rev = await postWebhook(rcEvent({
      id: 'evt-cos-rev', type: 'CANCELLATION', transaction_id: 'GPA.COS.2', product_id: 'astera_cosmetic_bundle',
    }));
    expect(rev.statusCode).toBe(200);
    const afterRev = await db.select().from(cosmeticEntitlements).where(eq(cosmeticEntitlements.accountId, accountId));
    expect(afterRev.filter((r) => r.revokedAt === null).map((r) => r.cosmeticId)).toEqual(['ship-red-dragon']);
  });

  it('reverses gems into negative debt on CANCELLATION after the gems were spent', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v2/base', headers: auth })).statusCode).toBe(200);
    await postWebhook(rcEvent({ id: 'evt-buy-500', transaction_id: 'GPA.REF.1', product_id: 'astera_gems_500' }));

    // Spend gems down to 100.
    const [row] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    await db.update(v2Bases).set({ doc: { ...row!.doc, econ: { ...row!.doc.econ, gems: 100 } } }).where(eq(v2Bases.accountId, accountId));

    const cancel = await postWebhook(rcEvent({
      id: 'evt-ref-500', type: 'CANCELLATION', transaction_id: 'GPA.REF.1', product_id: 'astera_gems_500',
    }));
    expect(cancel.statusCode).toBe(200);
    expect(cancel.json<{ status: string }>().status).toBe('REVERSED');

    const [after] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    expect(after!.doc.econ.gems).toBe(-400);
  });

  describe('the repeat refund alert counts looks and gems together (owner 2026-12-25)', () => {
    const buy = async (transaction_id: string, product_id: string) => {
      expect((await postWebhook(rcEvent({ transaction_id, product_id }))).json()).toMatchObject({ status: 'PROCESSED' });
    };
    const refund = async (transaction_id: string, product_id: string, type = 'CANCELLATION') => {
      expect((await postWebhook(rcEvent({ type, transaction_id, product_id }))).json()).toMatchObject({ status: 'REVERSED' });
    };
    const alerts = async () => (await db.select().from(adminActions).where(eq(adminActions.targetAccountId, accountId)))
      .filter((row) => row.action === 'IAP_REPEAT_REFUND_ALERT').map((row) => row.details);

    it('alerts when a gem pack is refunded after a look', async () => {
      await buy('GPA.LOOK.1', 'astera_cosmetic_planet_lava');
      await refund('GPA.LOOK.1', 'astera_cosmetic_planet_lava');
      expect(await alerts()).toEqual([]);
      await buy('GPA.GEMS.1', 'astera_gems_80');
      await refund('GPA.GEMS.1', 'astera_gems_80');
      expect(await alerts()).toEqual([expect.objectContaining({ reason: 'IAP_REFUND', ref: 'GPA.GEMS.1', refundCount: 2 })]);
    });

    it('alerts when a look is refunded after a gem pack', async () => {
      await buy('GPA.GEMS.1', 'astera_gems_80');
      await refund('GPA.GEMS.1', 'astera_gems_80');
      expect(await alerts()).toEqual([]);
      await buy('GPA.LOOK.1', 'astera_cosmetic_planet_lava');
      await refund('GPA.LOOK.1', 'astera_cosmetic_planet_lava');
      expect(await alerts()).toEqual([expect.objectContaining({ reason: 'IAP_REFUND', ref: 'GPA.LOOK.1', refundCount: 2 })]);
    });

    it('counts the four-look bundle as one refund, and a second event for the same order as none', async () => {
      await buy('GPA.SET.1', 'astera_cosmetic_bundle');
      await refund('GPA.SET.1', 'astera_cosmetic_bundle');
      await refund('GPA.SET.1', 'astera_cosmetic_bundle', 'EXPIRATION');
      expect(await alerts()).toEqual([]);
      await buy('GPA.LOOK.1', 'astera_cosmetic_ship_red_dragon');
      await refund('GPA.LOOK.1', 'astera_cosmetic_ship_red_dragon');
      await refund('GPA.LOOK.1', 'astera_cosmetic_ship_red_dragon', 'EXPIRATION');
      expect(await alerts()).toEqual([expect.objectContaining({ ref: 'GPA.LOOK.1', refundCount: 2 })]);
    });

    it('does not count a look bought with gems that a gem refund takes back', async () => {
      await buy('GPA.GEMS.1', 'astera_gems_500');
      const [row] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
      await buySkinWithGems(db, accountId, clock, 'planet-lava', skinGemPrice('planet-lava')!);
      await db.update(v2Bases).set({ doc: { ...row!.doc, econ: { ...row!.doc.econ, gems: 0 } } }).where(eq(v2Bases.accountId, accountId));
      await refund('GPA.GEMS.1', 'astera_gems_500');
      const [look] = await db.select().from(cosmeticEntitlements).where(eq(cosmeticEntitlements.accountId, accountId));
      expect(look).toMatchObject({ source: 'GEMS', cosmeticId: 'planet-lava' });
      expect(look!.revokedAt).not.toBeNull();
      expect(await alerts()).toEqual([]);
    });
  });

  it('takes back no gems for an undelivered CANCELLATION and ignores a late purchase for that cancelled order', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v2/base', headers: auth })).statusCode).toBe(200);
    const earlyCancel = await postWebhook(rcEvent({
      id: 'evt-early-cancel', type: 'CANCELLATION', transaction_id: 'GPA.EARLY.1', product_id: 'astera_gems_500',
    }));
    expect(earlyCancel.statusCode).toBe(200);
    expect(earlyCancel.json()).toMatchObject({ status: 'IGNORED', reason: 'NOT_DELIVERED' });

    const [afterCancel] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    expect(afterCancel!.doc.econ.gems).toBe(STARTING_GEMS);

    const lateBuy = await postWebhook(rcEvent({
      id: 'evt-late-buy', type: 'NON_RENEWING_PURCHASE', transaction_id: 'GPA.EARLY.1', product_id: 'astera_gems_500',
    }));
    expect(lateBuy.statusCode).toBe(200);
    expect(lateBuy.json()).toMatchObject({ status: 'IGNORED', reason: 'ALREADY_REVERSED' });

    const [afterLateBuy] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    expect(afterLateBuy!.doc.econ.gems).toBe(STARTING_GEMS);
  });

  it('ignores a late cosmetic purchase after an earlier CANCELLATION for the same order', async () => {
    const cancel = await postWebhook(rcEvent({
      id: 'evt-cos-early-cancel', type: 'CANCELLATION', transaction_id: 'GPA.COS.EARLY', product_id: 'astera_cosmetic_ship_red_dragon',
    }));
    expect(cancel.statusCode).toBe(200);
    const lateBuy = await postWebhook(rcEvent({
      id: 'evt-cos-late-buy', type: 'NON_RENEWING_PURCHASE', transaction_id: 'GPA.COS.EARLY', product_id: 'astera_cosmetic_ship_red_dragon',
    }));
    expect(lateBuy.statusCode).toBe(200);
    expect(lateBuy.json()).toMatchObject({ status: 'IGNORED', reason: 'ALREADY_REVERSED' });
    expect(await db.select().from(cosmeticEntitlements).where(eq(cosmeticEntitlements.accountId, accountId))).toHaveLength(0);
  });

  it('syncs verified subscriber purchases immediately via REST API without double-granting if webhook also arrives', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v2/base', headers: auth })).statusCode).toBe(200);
    restSubscriberResponse = {
      subscriber: {
        non_subscriptions: {
          astera_gems_1200: [{ id: 'rc-tx-1', store_transaction_id: 'GPA.SYNC.1', is_sandbox: false, purchase_date: '2026-12-18T12:00:00Z' }],
          astera_cosmetic_ring_aurora: [{ id: 'rc-tx-2', store_transaction_id: 'GPA.SYNC.2', is_sandbox: false, purchase_date: '2026-12-18T12:00:00Z' }],
          astera_gems_500: [{ id: 'rc-tx-sbx', store_transaction_id: 'GPA.SYNC.SBX', is_sandbox: true, purchase_date: '2026-12-18T12:00:00Z' }],
        },
      },
    };

    const synced = await app.inject({ method: 'POST', url: '/api/store/revenuecat/sync', headers: auth });
    expect(synced.statusCode).toBe(200);
    expect(synced.json()).toMatchObject({
      synced: 2,
      gems: STARTING_GEMS + 1200,
      ownedCosmeticIds: ['ring-aurora'],
    });

    // Late webhook for the same store_transaction_id must NOT double-grant.
    await postWebhook(rcEvent({ id: 'evt-late-1', transaction_id: 'GPA.SYNC.1', product_id: 'astera_gems_1200' }));
    const [base] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    expect(base!.doc.econ.gems).toBe(STARTING_GEMS + 1200);

    const events = await db.select().from(revenuecatEvents).where(eq(revenuecatEvents.accountId, accountId));
    expect(events.length).toBeGreaterThanOrEqual(2);
  });

  it('leaves a purchase without a store order id to the webhook, so the two never credit it under different ids', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/v2/base', headers: auth })).statusCode).toBe(200);
    await postWebhook(rcEvent({ id: 'evt-first', transaction_id: 'GPA.NOID.1', product_id: 'astera_gems_500' }));
    restSubscriberResponse = { subscriber: { non_subscriptions: {
      astera_gems_500: [{ id: 'rc-internal-1', is_sandbox: false, purchase_date: '2026-12-18T12:00:00Z' }],
    } } };
    const synced = await app.inject({ method: 'POST', url: '/api/store/revenuecat/sync', headers: auth });
    expect(synced.json()).toMatchObject({ synced: 0, gems: STARTING_GEMS + 500 });
  });

  it('locks REVENUECAT_ACCEPT_SANDBOX to false in docker-compose.prod.yml and exposes /api/store/config', async () => {
    const prodCompose = readFileSync(resolve(import.meta.dirname, '../../../docker-compose.prod.yml'), 'utf8');
    expect(prodCompose).toContain("REVENUECAT_ACCEPT_SANDBOX: 'false'");

    const cfg = await app.inject({ method: 'GET', url: '/api/store/config' });
    expect(cfg.statusCode).toBe(200);
    expect(cfg.json()).toMatchObject({ revenuecatEnabled: true });
  });
});
