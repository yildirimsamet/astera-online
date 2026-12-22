import { eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { COMMUNITY_POLICY_VERSION } from '@astera/rules';
import { NEW_BASE_SHIELD_MS, stockOf } from '@astera/rules/base2d';
import { buildApp } from '../src/app.js';
import { v2Bases } from '../src/db/schema.js';
import { baseViewSchema } from '../../web/src/api/v2Schemas.js';
import { testDb, testEnv } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 STEP 3.3 (plan §6.2, notebook §10.2f). `GET /api/v2/base`: the first read builds a new
 * commander's base (CoC's start); every read shows it settled to now.
 */
describe('GET /api/v2/base', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  beforeEach(async () => { t = await v2App(); });
  afterEach(async () => { await t.close(); });

  it('builds a new base on the first read and shows the same one after, production settled to now', async () => {
    const me = await t.commander('Founder');
    const first = await me.call('GET', '/api/v2/base');
    expect(first.statusCode).toBe(200);
    const view = baseViewSchema.parse(first.json());
    // A new commander's first day is under a shield (owner 2026-12-22).
    expect(view).toMatchObject({ km: 1, trophies: 0, shieldUntil: new Date(t.clock.now().getTime() + NEW_BASE_SHIELD_MS).toISOString(), guardUntil: null, version: 0 });
    expect(view.doc.econ.resources).toEqual({ ALLOY: 750, CRYSTAL: 2500, DEUTERIUM: 50 });
    const placed = await me.call('POST', '/api/v2/base/place', {
      type: 'ALLOY_REFINERY', x: 24, y: 16,
    });
    expect(placed.statusCode).toBe(200);
    t.later(3_600_000 + 5_000);
    const again = baseViewSchema.parse((await me.call('GET', '/api/v2/base')).json());
    const refinery = again.doc.econ.buildings.find((b) => b.type === 'ALLOY_REFINERY');
    expect(refinery && stockOf(refinery)).toBeGreaterThanOrEqual(200);
    expect(await t.db.select().from(v2Bases)).toHaveLength(1);
  });

  it('makes one base however many first reads race', async () => {
    const me = await t.commander('Racer');
    const replies = await Promise.all(Array.from({ length: 6 }, () => me.call('GET', '/api/v2/base')));
    expect(replies.map((r) => r.statusCode)).toEqual([200, 200, 200, 200, 200, 200]);
    expect(await t.db.select().from(v2Bases).where(eq(v2Bases.accountId, me.id))).toHaveLength(1);
  });


  it('needs a signed-in commander', async () => {
    expect((await t.app.inject({ method: 'GET', url: '/api/v2/base' })).statusCode).toBe(401);
  });

  it('replays pre-register v2 sandbox commands on /api/onboarding/claim preserving exact coordinates, gem finishes, and fleet', async () => {
    const claimed = await t.app.inject({
      method: 'POST',
      url: '/api/onboarding/claim',
      payload: {
        username: 'SandboxHero',
        password: 'password123',
        communityPolicyVersion: COMMUNITY_POLICY_VERSION,
        communityPolicyLocale: 'tr',
        v2Commands: [
          { elapsedMs: 1_000, cmd: { kind: 'PLACE', type: 'BASTION', x: 10, y: 10 } },
          { elapsedMs: 2_000, cmd: { kind: 'FINISH', id: 'n1' } },
          { elapsedMs: 3_000, cmd: { kind: 'PLACE', type: 'SHIPYARD', x: 16, y: 10 } },
          { elapsedMs: 4_000, cmd: { kind: 'FINISH', id: 'n2' } },
          { elapsedMs: 5_000, cmd: { kind: 'PLACE', type: 'FLEET_HANGAR', x: 22, y: 10 } },
          { elapsedMs: 6_000, cmd: { kind: 'FINISH', id: 'n3' } },
          { elapsedMs: 7_000, cmd: { kind: 'TRAIN', ship: 'SWARM', count: 1 } },
        ],
      },
    });
    expect(claimed.statusCode).toBe(200);
    const { accessToken } = claimed.json<{ accessToken: string }>();

    const baseRes = await t.app.inject({
      method: 'GET',
      url: '/api/v2/base',
      headers: { authorization: `Bearer ${accessToken}` },
    });
    expect(baseRes.statusCode).toBe(200);
    const view = baseViewSchema.parse(baseRes.json());
    expect(view.doc.placed.n1).toEqual({ x: 10, y: 10 });
    expect(view.doc.placed.n2).toEqual({ x: 16, y: 10 });
    expect(view.doc.placed.n3).toEqual({ x: 22, y: 10 });
    expect(view.doc.econ.buildings.find((b) => b.id === 'n1')).toMatchObject({ type: 'BASTION', level: 1 });
    expect(view.doc.econ.buildings.find((b) => b.id === 'n2')).toMatchObject({ type: 'SHIPYARD', level: 1 });
    expect(view.doc.econ.buildings.find((b) => b.id === 'n3')).toMatchObject({ type: 'FLEET_HANGAR', level: 1 });
    expect(view.doc.econ.gems).toBe(497);
    expect(view.doc.army.length + view.doc.training.length).toBe(1);
  });

  it('does not exist on a v1 server', async () => {
    const { db } = await testDb();
    const v1 = buildApp({ db, clock: t.clock, env: testEnv(), logger: pino({ level: 'silent' }) });
    await v1.app.ready();
    expect((await v1.app.inject({ method: 'GET', url: '/api/v2/base' })).statusCode).toBe(404);
    await v1.close();
  });
});
