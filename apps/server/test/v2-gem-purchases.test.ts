import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as BusModule from '../src/stream/bus.js';
import type { GemCreditReason } from '../src/services/v2/gems.js';

const personal = vi.hoisted((): { playerId: string; kind: string }[] => []);
vi.mock('../src/stream/bus.js', async (actual) => {
  const bus = await actual<typeof BusModule>();
  return { ...bus, publish: async (...args: Parameters<typeof bus.publish>) => { personal.push({ playerId: args[1], kind: args[2] }); await bus.publish(...args); } };
});
const { v2GemLedger } = await import('../src/db/schema.js');
const { creditAccountGems, reverseAccountGems } = await import('../src/services/v2/gems.js');
const { testDb } = await import('./helpers.js');
const { v2App } = await import('./v2helpers.js');

afterAll(async () => { await (await testDb()).close(); });

/**
 * PAID GEMS ARE CELEBRATED ONCE (owner 2026-12-23: "En önemli anlardan birisi"). The money moves outside the game, often in
 * another tab: the server keeps which purchases their commander has not been shown yet, whatever paid for them (EN-09, UI-08).
 */
describe('the purchases a commander has not been shown', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  let who: Awaited<ReturnType<typeof t.commander>>;
  beforeEach(async () => {
    t = await v2App();
    who = await t.commander('Buyer');
    await who.call('GET', '/api/v2/base');
    personal.length = 0;
  });
  afterEach(async () => { await t.close(); });

  const credit = (gems: number, reason: GemCreditReason, ref: string, to = who) =>
    t.db.transaction((tx) => creditAccountGems(tx, to.id, gems, reason, ref, t.clock.now()));
  const waiting = async (as = who) => (await as.call('GET', '/api/v2/gems/purchases')).json<{ purchases: { id: number; gems: number }[] }>().purchases;
  const see = (ids: unknown, as = who) => as.call('POST', '/api/v2/gems/purchases/seen', { ids });

  it('lists every paid pack, the oldest first, until it is seen; a second look changes nothing', async () => {
    expect(await waiting()).toEqual([]);
    await credit(500, 'SHOPIER', 'o1');
    await credit(2_500, 'POLAR', 'o2');
    await credit(80, 'IAP_REVENUECAT', 'o3');
    const all = await waiting();
    expect(all.map((p) => p.gems)).toEqual([500, 2_500, 80]);
    expect((await see([all[0]!.id, all[1]!.id])).statusCode).toBe(200);
    expect(await waiting()).toEqual([all[2]]);
    const seenAt = async () => (await t.db.select().from(v2GemLedger).where(eq(v2GemLedger.id, all[0]!.id)))[0]!.seenAt;
    const first = await seenAt();
    expect(first).not.toBeNull();
    t.later(60_000);
    expect((await see([all[0]!.id])).statusCode).toBe(200);
    expect(await seenAt()).toEqual(first);
  });

  it('gems nobody paid for are not a purchase, and the same order delivered twice is one', async () => {
    await credit(5, 'WELCOME_BOX', 'w1');
    await credit(10, 'MILESTONE_REWARD', 'm1');
    await credit(5, 'AD_REWARD', 'a1');
    await credit(100, 'ADMIN_GRANT', 'g1');
    expect(await waiting()).toEqual([]);
    await credit(500, 'SHOPIER', 'o1');
    await credit(500, 'SHOPIER', 'o1');
    expect(await waiting()).toHaveLength(1);
  });

  it('is one commander\'s own: another neither reads nor marks it', async () => {
    const other = await t.commander('Other');
    await other.call('GET', '/api/v2/base');
    await credit(500, 'SHOPIER', 'o1');
    const [mine] = await waiting();
    expect(await waiting(other)).toEqual([]);
    expect((await see([mine!.id], other)).statusCode).toBe(200);
    expect(await waiting()).toEqual([mine]);
  });

  it('a pack refunded before it was shown is not celebrated; the other one still is', async () => {
    await credit(500, 'POLAR', 'o1');
    await credit(1_200, 'POLAR', 'o2');
    await t.db.transaction((tx) => reverseAccountGems(tx, who.id, 500, 'POLAR_REFUND', 'o1', t.clock.now()));
    expect((await waiting()).map((p) => p.gems)).toEqual([1_200]);
  });

  it('tells the open game at once, for a purchase only', async () => {
    await credit(5, 'WELCOME_BOX', 'w1');
    expect(personal.filter((e) => e.kind === 'private:purchase')).toEqual([]);
    await credit(500, 'SHOPIER', 'o1');
    await credit(500, 'SHOPIER', 'o1');
    const { home } = await t.db.transaction(async (tx) => (await import('../src/services/v2/base.js')).ensureBaseInTx(tx, who.id, t.clock.now()));
    expect(personal.filter((e) => e.kind === 'private:purchase')).toEqual([{ playerId: home.playerId, kind: 'private:purchase' }]);
  });

  it('refuses a list it cannot read, and a caller without an account', async () => {
    for (const ids of [[], ['1'], [1.5], [-1], undefined, Array.from({ length: 51 }, (_, i) => i + 1)]) expect((await see(ids)).statusCode).toBe(400);
    expect((await t.app.inject({ method: 'GET', url: '/api/v2/gems/purchases' })).statusCode).toBe(401);
    expect((await t.app.inject({ method: 'POST', url: '/api/v2/gems/purchases/seen', payload: { ids: [1] } })).statusCode).toBe(401);
  });

  it('packs sold before this shipped are not celebrated late', async () => {
    await credit(2_500, 'SHOPIER', 'old');
    await credit(5, 'WELCOME_BOX', 'w1');
    const steps = readFileSync(resolve('drizzle/0287_v2_gem_purchases_seen.sql'), 'utf8').split('--> statement-breakpoint').map((s) => s.trim());
    const backfill = steps.filter((s) => /^(--.*\n)*UPDATE/u.test(s));
    expect(backfill).toHaveLength(1);
    await t.db.execute(sql.raw(backfill[0]!));
    expect(await waiting()).toEqual([]);
    const rows = await t.db.select().from(v2GemLedger).where(eq(v2GemLedger.accountId, who.id));
    expect(rows.find((r) => r.ref === 'w1')!.seenAt).toBeNull();
  });
});
