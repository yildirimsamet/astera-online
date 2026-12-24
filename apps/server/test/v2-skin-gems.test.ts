import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type * as BusModule from '../src/stream/bus.js';
import { COSMETIC_IDS, type CosmeticId } from '@astera/rules';

const shard = vi.hoisted((): { seasonId: string; kind: string }[] => []);
const personal = vi.hoisted((): { playerId: string; kind: string }[] => []);
vi.mock('../src/stream/bus.js', async (actual) => {
  const bus = await actual<typeof BusModule>();
  return { ...bus, publish: async (...args: Parameters<typeof bus.publish>) => { personal.push({ playerId: args[1], kind: args[2] }); await bus.publish(...args); }, publishShard: async (...args: Parameters<typeof bus.publishShard>) => { shard.push({ seasonId: args[1], kind: args[2] }); await bus.publishShard(...args); } };
});
const { accounts, cosmeticEntitlements, planets, polarSkinOrders, shopierCheckouts, shopierOrders, v2Bases, v2GemLedger } = await import('../src/db/schema.js');
const { CHANNEL } = await import('../src/stream/bus.js');
const { processPolarEvent } = await import('../src/services/polarSales.js');
const { processRevenueCatWebhook, syncRevenueCatSubscriber } = await import('../src/services/revenuecat.js');
const { processShopierEvent } = await import('../src/services/shopierSales.js');
const { creditAccountGems, reverseAccountGems } = await import('../src/services/v2/gems.js');
const { legacyProgress } = await import('../src/services/legacy.js');
const { TEST_DATABASE_URL, testDb, testEnv } = await import('./helpers.js');
const { v2App } = await import('./v2helpers.js');

afterAll(async () => { await (await testDb()).close(); });

const FOUR = ['planet-lava', 'planet-ice', 'planet-toxic', 'planet-desert'] as const;

/**
 * A LOOK BOUGHT WITH GEMS (owner 2026-12-24). The server owns the price; the balance, the ledger line and the look move
 * together or not at all, and a look is never paid for twice (EN-03, EN-09).
 */
describe('buying a look with gems', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  let who: Awaited<ReturnType<typeof t.commander>>;
  beforeEach(async () => {
    t = await v2App();
    who = await t.commander('Collector');
    await who.call('GET', '/api/v2/base');
    shard.length = 0;
    personal.length = 0;
  });
  afterEach(async () => { await t.close(); });

  const holds = (gems: number) => t.setHome(who, { doc: (doc) => ({ ...doc, econ: { ...doc.econ, gems } }) });
  const buy = (itemId: string, price: number, as = who) => as.call('POST', '/api/v2/skins/buy', { itemId, price });
  const gems = async () => (await t.view(who)).doc.econ.gems;
  const looks = async () => (await t.db.select().from(cosmeticEntitlements)
    .where(and(eq(cosmeticEntitlements.accountId, who.id), isNull(cosmeticEntitlements.revokedAt)))
    .orderBy(asc(cosmeticEntitlements.cosmeticId)));
  const spent = () => t.db.select({ delta: v2GemLedger.delta, balance: v2GemLedger.balance }).from(v2GemLedger)
    .where(and(eq(v2GemLedger.accountId, who.id), eq(v2GemLedger.reason, 'SKIN')));
  const grant = (cosmeticId: CosmeticId) => t.db.insert(cosmeticEntitlements)
    .values({ accountId: who.id, cosmeticId, source: 'POLAR', orderRef: `order:${cosmeticId}` });
  const refused = async (res: ReturnType<typeof buy>, status: number, error: string) => {
    const answer = await res;
    expect([answer.statusCode, answer.json<{ error: string }>().error]).toEqual([status, error]);
  };
  /** Nothing moved: the same gems, no ledger line, no new look. */
  const untouched = async (balance: number, owned: readonly CosmeticId[] = []) => {
    expect(await gems()).toBe(balance);
    expect(await spent()).toEqual([]);
    expect((await looks()).map((l) => l.cosmeticId)).toEqual([...owned].sort());
  };

  it.each([['planet-lava', 300], ['ring-aurora', 200], ['engine-ion', 250], ['flag-kraken', 200], ['probe-ufo', 400], ['ship-red-dragon', 400]] as const)(
    '%s takes %i gems, one ledger line, and is owned for good', async (id, price) => {
      await holds(400);
      expect((await buy(id, price)).statusCode).toBe(200);
      expect(await gems()).toBe(400 - price);
      expect(await spent()).toEqual([{ delta: -price, balance: 400 - price }]);
      expect(await looks()).toMatchObject([{ cosmeticId: id, source: 'GEMS', revokedAt: null }]);
      const collection = (await t.app.inject({ method: 'GET', url: '/api/skins', headers: { ...who.headers, 'x-astera-cosmetics': COSMETIC_IDS.join(',') } })).json<{ ownedCosmeticIds: string[] }>();
      expect(collection.ownedCosmeticIds).toContain(id);
    });

  it('the whole balance may be spent, and one gem less is refused with nothing moved', async () => {
    await holds(299);
    await refused(buy('planet-lava', 300), 409, 'NOT_ENOUGH_GEMS');
    await untouched(299);
    await holds(300);
    expect((await buy('planet-lava', 300)).statusCode).toBe(200);
    expect(await gems()).toBe(0);
  });

  it('a balance a refund took below zero buys nothing', async () => {
    await t.db.transaction((tx) => creditAccountGems(tx, who.id, 500, 'POLAR', 'o1', t.clock.now()));
    await holds(100);
    await t.db.transaction((tx) => reverseAccountGems(tx, who.id, 500, 'POLAR_REFUND', 'o1', t.clock.now()));
    await refused(buy('ring-aurora', 200), 409, 'NOT_ENOUGH_GEMS');
    await untouched(-400);
  });

  /**
   * A REFUNDED PACK TAKES BACK WHAT ITS GEMS BOUGHT (owner 2026-12-24): while the balance is below zero, looks bought with
   * gems go back at the price paid, the newest first, until the debt is closed.
   */
  describe('a refund that leaves a debt', () => {
    const pack = (amount: number) => t.db.transaction((tx) => creditAccountGems(tx, who.id, amount, 'POLAR', 'pack', t.clock.now()));
    const refund = (amount: number) => t.db.transaction((tx) => reverseAccountGems(tx, who.id, amount, 'POLAR_REFUND', 'pack', t.clock.now()));
    const owned = async () => (await looks()).map((l) => l.cosmeticId);
    const takenBack = () => t.db.select({ delta: v2GemLedger.delta, balance: v2GemLedger.balance }).from(v2GemLedger)
      .where(and(eq(v2GemLedger.accountId, who.id), eq(v2GemLedger.reason, 'SKIN_TAKEN_BACK'))).orderBy(asc(v2GemLedger.id));
    const bought = async (...items: (readonly [string, number])[]) => { for (const [id, price] of items) expect((await buy(id, price)).statusCode).toBe(200); };

    it('pack, looks, refund: nobody keeps them', async () => {
      await holds(0);
      await pack(500);
      await bought(['planet-lava', 300], ['ring-aurora', 200]);
      personal.length = 0;
      expect(await refund(500)).toMatchObject({ applied: true, balance: 0 });
      expect(await owned()).toEqual([]);
      expect(await gems()).toBe(0);
      expect(await takenBack()).toEqual([{ delta: 200, balance: -300 }, { delta: 300, balance: 0 }]);
      expect(personal.map((p) => p.kind)).toContain('private:cosmetics');
    });

    it('takes the newest first, stops once the debt is closed, and gives what is over', async () => {
      await holds(500);
      await pack(500);
      await bought(['planet-lava', 300], ['engine-ion', 250], ['ring-aurora', 200]);
      await refund(500);
      expect(await owned()).toEqual(['planet-lava']);
      expect(await gems()).toBe(200);
    });

    it('takes nothing while the balance covers the refund', async () => {
      await holds(300);
      await pack(500);
      await bought(['planet-lava', 300]);
      personal.length = 0;
      await refund(500);
      expect(await owned()).toEqual(['planet-lava']);
      expect(await gems()).toBe(0);
      expect(await takenBack()).toEqual([]);
      expect(personal.map((p) => p.kind)).not.toContain('private:cosmetics');
    });

    it('leaves looks paid with money, and the rest of the debt stays', async () => {
      await holds(0);
      await grant('planet-ice');
      await pack(500);
      await bought(['planet-lava', 300]);
      await holds(0);
      await refund(500);
      expect(await owned()).toEqual(['planet-ice']);
      expect(await gems()).toBe(-200);
    });

    it('the four bought together go back together, at what they cost', async () => {
      await holds(0);
      await pack(1_200);
      await bought(['bundle', 850]);
      await refund(1_200);
      expect(await owned()).toEqual([]);
      expect(await gems()).toBe(0);
      expect(await takenBack()).toEqual([{ delta: 850, balance: 0 }]);
    });

    it('gives back the price paid that day, not the price of today', async () => {
      await holds(0);
      await pack(500);
      await bought(['planet-lava', 300]);
      await holds(0);
      await t.db.update(v2GemLedger).set({ delta: -450 }).where(and(eq(v2GemLedger.accountId, who.id), eq(v2GemLedger.reason, 'SKIN')));
      await refund(500);
      expect(await gems()).toBe(-50);
    });

    it('the same refund told twice takes once; a look taken back is sold again, and a second debt takes that one', async () => {
      await holds(0);
      await pack(300);
      await bought(['planet-lava', 300]);
      await refund(300);
      expect(await refund(300)).toMatchObject({ applied: false, balance: 0 });
      expect(await takenBack()).toHaveLength(1);
      await t.db.transaction((tx) => creditAccountGems(tx, who.id, 300, 'POLAR', 'pack2', t.clock.now()));
      await bought(['planet-lava', 300]);
      await t.db.transaction((tx) => reverseAccountGems(tx, who.id, 300, 'POLAR_REFUND', 'pack2', t.clock.now()));
      expect(await owned()).toEqual([]);
      expect(await gems()).toBe(0);
      expect(await takenBack()).toHaveLength(2);
    });

    it('a planet that wears it takes it off, and the medal count follows', async () => {
      await holds(0);
      await pack(300);
      await bought(['planet-lava', 300]);
      const { planetId } = await t.row(who);
      expect((await who.call('POST', `/api/skins/planets/${planetId}`, { skinId: 'planet-lava' })).statusCode).toBe(200);
      const medal = async () => (await legacyProgress(t.db, who.id, t.clock.now())).find((row) => row.metric === 'PAID_COSMETICS')?.progress;
      expect(await medal()).toBe(1);
      await refund(300);
      const [world] = await t.db.select({ skin: planets.equippedSkinId }).from(planets).where(eq(planets.id, planetId));
      expect(world!.skin).toBeNull();
      expect(await medal()).toBe(0);
    });
  });

  it('refuses a price that is not the one on the server, cheaper or dearer, and names the real one', async () => {
    await holds(1_000);
    for (const shown of [1, 295, 305]) {
      const answer = await buy('planet-lava', shown);
      expect(answer.statusCode).toBe(409);
      expect(answer.json()).toMatchObject({ error: 'SKIN_PRICE_CHANGED', params: { price: 300 } });
    }
    await untouched(1_000);
  });

  it('two presses at once charge once', async () => {
    await holds(1_000);
    const answers = await Promise.all(Array.from({ length: 6 }, () => buy('planet-ice', 300)));
    expect(answers.map((a) => a.statusCode).sort()).toEqual([200, 409, 409, 409, 409, 409]);
    expect(answers.filter((a) => a.statusCode === 409).map((a) => a.json<{ error: string }>().error)).toEqual(Array(5).fill('SKIN_ALREADY_OWNED'));
    expect(await gems()).toBe(700);
    expect(await spent()).toHaveLength(1);
    expect(await looks()).toHaveLength(1);
  });

  it('says the look is owned, not that gems are short, when a lost answer is tried again', async () => {
    await holds(300);
    expect((await buy('planet-lava', 300)).statusCode).toBe(200);
    await refused(buy('planet-lava', 300), 409, 'SKIN_ALREADY_OWNED');
    expect(await gems()).toBe(0);
  });

  it('two different looks at once cannot spend the same gems', async () => {
    await holds(350);
    const answers = await Promise.all([buy('planet-lava', 300), buy('planet-ice', 300)]);
    expect(answers.map((a) => a.statusCode).sort()).toEqual([200, 409]);
    expect(await gems()).toBe(50);
    expect(await looks()).toHaveLength(1);
  });

  it('a look bought with money is not sold again', async () => {
    await holds(1_000);
    await grant('planet-lava');
    await refused(buy('planet-lava', 300), 409, 'SKIN_ALREADY_OWNED');
    await untouched(1_000, ['planet-lava']);
  });

  it('a look a refund took back can be bought', async () => {
    await holds(1_000);
    await grant('planet-lava');
    await t.db.update(cosmeticEntitlements).set({ revokedAt: t.clock.now() }).where(eq(cosmeticEntitlements.accountId, who.id));
    expect((await buy('planet-lava', 300)).statusCode).toBe(200);
    expect(await looks()).toMatchObject([{ cosmeticId: 'planet-lava', source: 'GEMS' }]);
  });

  it('the four together cost 850 once', async () => {
    await holds(850);
    expect((await buy('bundle', 850)).statusCode).toBe(200);
    expect((await looks()).map((l) => l.cosmeticId)).toEqual([...FOUR].sort());
    expect(await spent()).toEqual([{ delta: -850, balance: 0 }]);
  });

  it('the four together are not sold to a commander who owns one of them, as in the money shop', async () => {
    await holds(1_000);
    await grant('planet-toxic');
    await refused(buy('bundle', 850), 409, 'SKIN_ALREADY_OWNED');
    await untouched(1_000, ['planet-toxic']);
  });

  it('sells neither a retired look, a won one, a free one, a gem pack nor an unknown one', async () => {
    await holds(1_000);
    await refused(buy('ship-shark', 400), 410, 'ITEM_RETIRED');
    await refused(buy('ring-envoy', 200), 410, 'ITEM_RETIRED');
    await refused(buy('flag-vanguard', 200), 409, 'SKIN_ALREADY_OWNED');
    for (const id of ['gems-500', 'planet-pluto', '']) expect((await buy(id, 300)).statusCode, id).toBe(400);
    for (const price of [-300, 0, 299.5]) expect((await buy('planet-lava', price)).statusCode, String(price)).toBe(400);
    await untouched(1_000);
  });

  it('needs a session, and spends only its own commander\'s gems', async () => {
    expect((await t.app.inject({ method: 'POST', url: '/api/v2/skins/buy', payload: { itemId: 'planet-lava', price: 300 } })).statusCode).toBe(401);
    const other = await t.commander('Other');
    await other.call('GET', '/api/v2/base');
    await holds(1_000);
    expect((await buy('planet-lava', 300, other)).statusCode).toBe(200);
    await untouched(1_000);
  });

  it('tells the galaxy as a money purchase does, and is worn the same way', async () => {
    await holds(1_000);
    expect((await buy('planet-lava', 300)).statusCode).toBe(200);
    expect(shard.map((s) => s.kind)).toContain('world');
    const [base] = await t.db.select({ planetId: v2Bases.planetId }).from(v2Bases).where(eq(v2Bases.accountId, who.id));
    expect((await who.call('POST', `/api/skins/planets/${base!.planetId}`, { skinId: 'planet-lava' })).statusCode).toBe(200);
  });

  it('counts for "Buy an appearance" in the Legacy, as a look bought with money', async () => {
    await holds(1_000);
    expect((await buy('planet-lava', 300)).statusCode).toBe(200);
    expect((await legacyProgress(t.db, who.id, t.clock.now())).find((row) => row.metric === 'PAID_COSMETICS')?.progress).toBe(1);
  });

  /** The review of 2026-12-24. */
  it('buys while a store is crediting the same account: neither waits for the other for ever', async () => {
    await holds(300);
    // A store's order locks the account and then the base; a look that locked them the other way round would deadlock.
    let press: ReturnType<typeof buy> | undefined;
    await t.db.transaction(async (tx) => {
      await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, who.id)).for('update');
      press = buy('planet-lava', 300);
      void press.then(() => undefined);
      await new Promise((done) => { setTimeout(done, 400); });
      await creditAccountGems(tx, who.id, 500, 'IAP_REVENUECAT', 'pack-1', t.clock.now());
    });
    expect((await press!).statusCode).toBe(200);
    expect(await gems()).toBe(500);
  });

  it('a refusal of any kind takes the look back and tells nobody', async () => {
    const heard: string[] = [];
    const ear = postgres(TEST_DATABASE_URL, { max: 1 });
    try {
      await ear.listen(CHANNEL, (message) => { heard.push(message); });
      await holds(100);
      await refused(buy('planet-lava', 300), 409, 'NOT_ENOUGH_GEMS');
      await untouched(100);
      await holds(1_000);
      await grant('planet-ice');
      await refused(buy('bundle', 850), 409, 'SKIN_ALREADY_OWNED');
      await untouched(1_000, ['planet-ice']);
      await t.db.update(v2Bases).set({ underAttackRaidId: randomUUID() }).where(eq(v2Bases.accountId, who.id));
      await refused(buy('planet-lava', 300), 409, 'UNDER_ATTACK');
      await t.db.update(v2Bases).set({ underAttackRaidId: null }).where(eq(v2Bases.accountId, who.id));
      await untouched(1_000, ['planet-ice']);
      const looksTold = () => heard.filter((m) => m.includes('"shard:world"') || m.includes('private:cosmetics'));
      // The grant did run before each refusal: its signals were sent into the transaction that was thrown away.
      expect(shard.filter((m) => m.kind === 'world').length).toBeGreaterThan(0);
      await new Promise((done) => { setTimeout(done, 200); });
      expect(looksTold()).toEqual([]);
      expect((await buy('planet-lava', 300)).statusCode).toBe(200);
      await vi.waitFor(() => { expect(looksTold()).toHaveLength(2); });
    } finally { await ear.end(); }
  });

  it("tells the buyer's other open games to read their looks again", async () => {
    await holds(1_000);
    expect((await buy('planet-lava', 300)).statusCode).toBe(200);
    const { controllerPlayerId } = (await t.db.select({ controllerPlayerId: planets.controllerPlayerId }).from(planets).where(eq(planets.id, (await t.row(who)).planetId)))[0]!;
    expect(personal).toContainEqual({ playerId: controllerPlayerId, kind: 'private:cosmetics' });
  });

  /** Money for the same look, already under way when the gems were spent: how each store delivers and takes back. */
  const stores = {
    REVENUECAT: () => {
      const send = (type: string, id: string) => processRevenueCatWebhook(t.db, testEnv({ ASTERA_ENGINE_MODE: 'v2' }), { api_version: '1.0', event: {
        id, type, app_user_id: who.id, product_id: 'astera_cosmetic_planet_lava', transaction_id: 'GPA.1', environment: 'PRODUCTION' } }, t.clock.now());
      return Promise.resolve({ paid: async () => { await send('NON_RENEWING_PURCHASE', 'rc-paid'); },
        refunded: async () => { await send('CANCELLATION', 'rc-cancel'); await send('EXPIRATION', 'rc-expired'); await send('TRANSFER', 'rc-transfer'); } });
    },
    POLAR: async () => {
      const [productId, checkoutId, orderId] = [randomUUID(), randomUUID(), randomUUID()];
      const [intent] = await t.db.insert(polarSkinOrders).values({ accountId: who.id, itemId: 'planet-lava', productId, checkoutId }).returning();
      const data = { id: orderId, checkout_id: checkoutId, product_id: productId, metadata: { astera_order_id: intent!.id }, customer: { external_id: who.id } };
      return { paid: () => processPolarEvent(t.db, randomUUID(), { type: 'order.paid', data: { ...data, paid: true } }),
        refunded: () => processPolarEvent(t.db, randomUUID(), { type: 'order.refunded', data: { ...data, status: 'refunded' } }) };
    },
    SHOPIER: async () => {
      await t.db.insert(shopierCheckouts).values({ accountId: who.id, itemId: 'planet-lava', productId: '60001', amount: 9900, status: 'OPEN', expiresAt: new Date('2027-01-01T00:00:00.000Z') });
      const env = testEnv();
      return { paid: () => processShopierEvent(t.db, env, randomUUID(), 'order.created', { id: '900001', status: 'unfulfilled', paymentStatus: 'paid', currency: 'TRY',
        totals: { subtotal: '99.00', shipping: '0.00', discount: '0.00', total: '99.00' }, note: '',
        lineItems: [{ productId: '60001', title: 'x', type: 'digital', quantity: 1, price: '99.00', total: '99.00' }] }),
      refunded: () => processShopierEvent(t.db, env, randomUUID(), 'refund.updated', { id: 'r1', orderId: '900001', status: 'succeeded', type: 'full' }) };
    },
  };
  it.each(['REVENUECAT', 'POLAR', 'SHOPIER'] as const)('a look paid for through %s counts for "Buy an appearance" in the Legacy, and a refund takes it back', async (store) => {
    const progress = async () => (await legacyProgress(t.db, who.id, t.clock.now())).find((row) => row.metric === 'PAID_COSMETICS')?.progress;
    const order = await stores[store]();
    await order.paid();
    expect(await progress()).toBe(1);
    await order.refunded();
    expect(await progress()).toBe(0);
  });

  // PADDLE stands for the double money purchase of today: the look came first from another store.
  it.each([['REVENUECAT', 'GEMS'], ['REVENUECAT', 'PADDLE'], ['POLAR', 'GEMS'], ['POLAR', 'PADDLE'], ['SHOPIER', 'GEMS'], ['SHOPIER', 'PADDLE']] as const)(
    '%s money that lands on a look owned from %s changes nothing, and its refund takes nothing', async (store, first) => {
      await holds(300);
      const order = await stores[store]();
      if (first === 'GEMS') expect((await buy('planet-lava', 300)).statusCode).toBe(200);
      else await t.db.insert(cosmeticEntitlements).values({ accountId: who.id, cosmeticId: 'planet-lava', source: first, orderRef: 'txn_1:planet-lava' });
      const { planetId } = await t.row(who);
      expect((await who.call('POST', `/api/skins/planets/${planetId}`, { skinId: 'planet-lava' })).statusCode).toBe(200);
      const balance = await gems();
      const same = async () => {
        expect(await looks()).toMatchObject([{ cosmeticId: 'planet-lava', source: first, revokedAt: null }]);
        const [world] = await t.db.select({ skin: planets.equippedSkinId }).from(planets).where(eq(planets.id, planetId));
        expect(world!.skin).toBe('planet-lava');
        expect(await gems()).toBe(balance);
      };
      await order.paid();
      await same();
      if (store === 'SHOPIER') expect(await t.db.select().from(shopierOrders)).toMatchObject([{ status: 'UNMATCHED', reason: 'ALREADY_OWNED' }]);
      await order.refunded();
      await same();
    });

  it('a restore of the app purchases leaves a look bought with gems as it is', async () => {
    await holds(300);
    expect((await buy('planet-lava', 300)).statusCode).toBe(200);
    const env = testEnv({ ASTERA_ENGINE_MODE: 'v2', REVENUECAT_ENABLED: 'true', REVENUECAT_WEBHOOK_SECRET: 'rc-webhook-secret-that-is-at-least-32-chars', REVENUECAT_SECRET_API_KEY: 'sk_test' });
    const store = { subscriber: { non_subscriptions: { astera_cosmetic_planet_lava: [{ id: 'x', store_transaction_id: 'GPA.9' }] } } };
    for (let i = 0; i < 2; i += 1) await syncRevenueCatSubscriber(t.db, env, who.id, t.clock.now(), () => Promise.resolve(new Response(JSON.stringify(store))));
    expect(await looks()).toMatchObject([{ cosmeticId: 'planet-lava', source: 'GEMS' }]);
    expect(await gems()).toBe(0);
  });

  it('a refunded order that is refunded again does not reach the look bought with gems after it', async () => {
    await holds(300);
    const order = await stores.REVENUECAT();
    await order.paid();
    await order.refunded();
    expect(await looks()).toEqual([]);
    expect((await buy('planet-lava', 300)).statusCode).toBe(200);
    await order.refunded();
    await processRevenueCatWebhook(t.db, testEnv({ ASTERA_ENGINE_MODE: 'v2' }), { api_version: '1.0', event: { id: 'rc-again', type: 'EXPIRATION',
      app_user_id: who.id, product_id: 'astera_cosmetic_planet_lava', transaction_id: 'GPA.1', environment: 'PRODUCTION' } }, t.clock.now());
    expect(await looks()).toMatchObject([{ cosmeticId: 'planet-lava', source: 'GEMS' }]);
  });
});
