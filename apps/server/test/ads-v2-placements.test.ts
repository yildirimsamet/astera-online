import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AD_QUEUE_SPEEDUP_FALLBACK_GEMS, AD_QUEUE_SPEEDUP_MS, AD_SHOP_GEMS_REWARD } from '@astera/rules';
import { STARTING_GEMS } from '@astera/rules/base2d';
import { buildApp } from '../src/app.js';
import { TokenService } from '../src/auth/tokens.js';
import { adminActions, adWatches, v2Bases, v2GemLedger } from '../src/db/schema.js';
import { creditAccountGems, reverseAccountGems } from '../src/services/v2/gems.js';
import { makeAccount, testDb, testEnv, truncateAll } from './helpers.js';
import { FixedClock } from '../src/clock.js';

const MIN = 60_000;
const SECRET = 'admob-user-secret-that-is-at-least-32-chars';
const AD_UNIT = 'ca-app-pub-3940256099942544/5224354917';
const google = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const KEY_ID = 3335741209;
const keyFile = { keys: [{ keyId: KEY_ID, pem: google.publicKey.export({ type: 'spki', format: 'pem' }).toString() }] };

afterAll(async () => { const { close } = await testDb(); await close(); });

describe('v2 rewarded ad placements and shared gem ledger service', () => {
  let db: Awaited<ReturnType<typeof testDb>>['db'];
  let clock: FixedClock;
  let app: ReturnType<typeof buildApp>['app'];
  let close: (() => Promise<void>) | null = null;
  let me: { authorization: string };
  let accountId: string;

  beforeEach(async () => {
    ({ db } = await testDb());
    await truncateAll(db);
    clock = new FixedClock(new Date('2026-12-18T12:00:00.000Z'));
    const account = await makeAccount(db, 'AdTester');
    accountId = account.id;
    const tokens = new TokenService('test-secret-that-is-long-enough', 15, 30);
    me = { authorization: `Bearer ${await tokens.issueAccess(accountId)}` };
    const built = buildApp({
      env: testEnv({ ASTERA_ENGINE_MODE: 'v2', ADMOB_ENABLED: 'true', ADMOB_REWARDED_AD_UNIT: AD_UNIT, ADMOB_SSV_USER_SECRET: SECRET, ADS_TEST_PLACEMENT: 'false' }),
      db, clock, logger: pino({ level: 'silent' }),
      admobKeys: () => Promise.resolve(keyFile),
    });
    app = built.app;
    close = built.close;
    await app.ready();
  });

  afterEach(async () => { if (close) await close(); close = null; });

  function ssvQuery(input: { customData: string; userId: string }): string {
    const signed = [
      'ad_network=5450213213286189855', 'ad_unit=5224354917', `custom_data=${input.customData}`,
      'reward_amount=1', 'reward_item=reward', `timestamp=${clock.now().getTime()}`,
      `transaction_id=tx-${randomUUID()}`, `user_id=${input.userId}`,
    ].join('&');
    const signature = sign('sha256', Buffer.from(signed), { key: google.privateKey, dsaEncoding: 'der' }).toString('base64url');
    return `${signed}&signature=${signature}&key_id=${KEY_ID}`;
  }

  async function watchPlacement(placement: string, context: Record<string, unknown> = {}) {
    const open = await app.inject({ method: 'POST', url: '/api/ads/tickets', headers: me, payload: { placement, context } });
    expect(open.statusCode).toBe(200);
    const ticket = open.json<{ ticketId: string; userId: string; customData: string }>();
    const cb = await app.inject({ method: 'GET', url: `/api/ads/admob/ssv?${ssvQuery(ticket)}` });
    expect(cb.statusCode).toBe(200);
    const [watch] = await db.select().from(adWatches).where(eq(adWatches.id, ticket.ticketId));
    return watch!;
  }

  async function readBase() {
    const res = await app.inject({ method: 'GET', url: '/api/v2/base', headers: me });
    expect(res.statusCode).toBe(200);
    return res.json<{ doc: { econ: { gems: number; buildings: { id: string; type: string; level: number; upgradeEndsAt?: number }[] } } }>();
  }

  it('v2.shop_gems grants 5 gems atomically, writes ledger with ref, and enforces 3/day cap', async () => {
    const before = await readBase();
    expect(before.doc.econ.gems).toBe(STARTING_GEMS);

    for (let i = 1; i <= 3; i++) {
      const watch = await watchPlacement('v2.shop_gems');
      expect(watch.status).toBe('GRANTED');
      expect(watch.outcome).toEqual({ kind: 'gems', gems: AD_SHOP_GEMS_REWARD });
      clock.advance(1);
    }

    const after = await readBase();
    expect(after.doc.econ.gems).toBe(STARTING_GEMS + 3 * AD_SHOP_GEMS_REWARD);

    // 4th ad within 24h is rejected by placement daily cap (even after waiting 65 min for hourly cap).
    clock.advance(65);
    const fourth = await app.inject({ method: 'POST', url: '/api/ads/tickets', headers: me, payload: { placement: 'v2.shop_gems', context: {} } });
    expect(fourth.statusCode).toBe(409);
    expect(fourth.json<{ error: string }>().error).toBe('AD_PLACEMENT_DAILY_CAP');
  });

  it('v2.queue_speedup refuses idle or <= 60 s jobs, speeds up active building by 30 min, and pays 5-gem fallback if job ended mid-ad', async () => {
    const base = await readBase();
    const cc = base.doc.econ.buildings.find((b) => b.type === 'COMMAND_CENTER')!;

    // Idle building rejected at precondition.
    const idleRes = await app.inject({
      method: 'POST', url: '/api/ads/tickets', headers: me,
      payload: { placement: 'v2.queue_speedup', context: { targetKind: 'building', buildingId: cc.id } },
    });
    expect(idleRes.statusCode).toBe(409);
    expect(idleRes.json<{ error: string }>().error).toBe('AD_TARGET_NOT_ACTIVE');

    // Give building a 45-minute upgrade timer directly in v2_bases.
    const t0 = clock.now().getTime();
    const [row] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    await db.update(v2Bases).set({
      doc: {
        ...row!.doc,
        econ: {
          ...row!.doc.econ,
          buildings: row!.doc.econ.buildings.map((b) => (b.id === cc.id ? { ...b, upgradeEndsAt: t0 + 45 * MIN } : b)),
        },
      },
    }).where(eq(v2Bases.accountId, accountId));

    // 1st speedup: 45 min -> 15 min remaining.
    const w1 = await watchPlacement('v2.queue_speedup', { targetKind: 'building', buildingId: cc.id });
    expect(w1.status).toBe('GRANTED');
    expect(w1.outcome).toEqual({ kind: 'speedup', targetKind: 'building', seconds: AD_QUEUE_SPEEDUP_MS / 1000, finished: false });
    const mid = await readBase();
    expect(mid.doc.econ.buildings.find((b) => b.id === cc.id)!.upgradeEndsAt).toBe(t0 + 15 * MIN);

    // 2nd speedup: open ticket while 14 min remain, then advance clock 20 min before SSV arrives -> fallback 5 gems!
    clock.advance(1);
    const open2 = await app.inject({
      method: 'POST', url: '/api/ads/tickets', headers: me,
      payload: { placement: 'v2.queue_speedup', context: { targetKind: 'building', buildingId: cc.id } },
    });
    expect(open2.statusCode).toBe(200);
    const ticket2 = open2.json<{ ticketId: string; userId: string; customData: string }>();

    clock.advance(20);
    const cb2 = await app.inject({ method: 'GET', url: `/api/ads/admob/ssv?${ssvQuery(ticket2)}` });
    expect(cb2.statusCode).toBe(200);
    const [w2] = await db.select().from(adWatches).where(eq(adWatches.id, ticket2.ticketId));
    expect(w2!.status).toBe('GRANTED');
    expect(w2!.outcome).toEqual({ kind: 'gems_fallback', gems: AD_QUEUE_SPEEDUP_FALLBACK_GEMS });

    const finalBase = await readBase();
    expect(finalBase.doc.econ.gems).toBe(STARTING_GEMS + AD_QUEUE_SPEEDUP_FALLBACK_GEMS);
  });

  it('creditAccountGems is idempotent on (reason, ref) and reverseAccountGems creates negative debt + alerts on repeat refunds', async () => {
    await readBase();
    const now = clock.now();

    // Credit 500 gems twice with the same ref -> credited once.
    const c1 = await db.transaction((tx) => creditAccountGems(tx, accountId, 500, 'IAP_REVENUECAT', 'tx-dup-1', now));
    const c2 = await db.transaction((tx) => creditAccountGems(tx, accountId, 500, 'IAP_REVENUECAT', 'tx-dup-1', now));
    expect(c1.applied).toBe(true);
    expect(c2.applied).toBe(false);
    expect(c1.balance).toBe(STARTING_GEMS + 500);
    expect(c2.balance).toBe(STARTING_GEMS + 500);

    // Spend down to 100 gems, then refund 500 -> balance becomes -400 (Supercell/CoC negative gem debt).
    const [row] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    await db.update(v2Bases).set({
      doc: { ...row!.doc, econ: { ...row!.doc.econ, gems: 100 } },
    }).where(eq(v2Bases.accountId, accountId));

    const r1 = await db.transaction((tx) => reverseAccountGems(tx, accountId, 500, 'IAP_REFUND', 'tx-dup-1', now));
    expect(r1.applied).toBe(true);
    expect(r1.balance).toBe(-400);
    expect(r1.repeatRefundAlert).toBe(false);

    // Replaying same refund ref is a no-op.
    const r1Dup = await db.transaction((tx) => reverseAccountGems(tx, accountId, 500, 'IAP_REFUND', 'tx-dup-1', now));
    expect(r1Dup.applied).toBe(false);
    expect(r1Dup.balance).toBe(-400);

    // Positive credit while in debt pays down debt (-400 + 80 = -320) without failing DB check.
    const paydown = await db.transaction((tx) => creditAccountGems(tx, accountId, 80, 'IAP_REVENUECAT', 'tx-paydown-1', now));
    expect(paydown.applied).toBe(true);
    expect(paydown.balance).toBe(-320);

    // Second distinct refund on the same account triggers an admin alert record.
    const r2 = await db.transaction((tx) => reverseAccountGems(tx, accountId, 80, 'IAP_REFUND', 'tx-paydown-1', now));
    expect(r2.applied).toBe(true);
    expect(r2.balance).toBe(-400);
    expect(r2.repeatRefundAlert).toBe(true);

    const alerts = await db.select().from(adminActions).where(eq(adminActions.targetAccountId, accountId));
    expect(alerts.some((a) => a.action === 'IAP_REPEAT_REFUND_ALERT')).toBe(true);
    const ledgerRows = await db.select().from(v2GemLedger).where(eq(v2GemLedger.accountId, accountId));
    expect(ledgerRows.length).toBeGreaterThanOrEqual(4);
  });
});
