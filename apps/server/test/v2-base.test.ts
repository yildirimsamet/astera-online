import { eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stockOf } from '@astera/rules/base2d';
import { buildApp } from '../src/app.js';
import { v2Bases } from '../src/db/schema.js';
import { baseViewSchema } from '../../web/src/api/v2Schemas.js';
import { testDb, testEnv } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 STEP 3.3 (plan §6.2, notebook §10.2f). `GET /api/v2/base`: the first read builds a new
 * commander's base (CoC's start) in the least crowded sector; every read shows it settled to now.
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
    expect(view).toMatchObject({ km: 1, trophies: 0, shieldUntil: null, guardUntil: null, sector: { x: 0, y: 0 }, version: 0 });
    expect(view.doc.econ.resources).toEqual({ ALLOY: 750, CRYSTAL: 750, DEUTERIUM: 0 });
    t.later(3_600_000);
    const again = baseViewSchema.parse((await me.call('GET', '/api/v2/base')).json());
    const refinery = again.doc.econ.buildings.find((b) => b.type === 'ALLOY_REFINERY');
    expect(refinery && stockOf(refinery)).toBe(200);
    expect(await t.db.select().from(v2Bases)).toHaveLength(1);
  });

  it('makes one base however many first reads race', async () => {
    const me = await t.commander('Racer');
    const replies = await Promise.all(Array.from({ length: 6 }, () => me.call('GET', '/api/v2/base')));
    expect(replies.map((r) => r.statusCode)).toEqual([200, 200, 200, 200, 200, 200]);
    expect(await t.db.select().from(v2Bases).where(eq(v2Bases.accountId, me.id))).toHaveLength(1);
  });

  it('puts each new base in the least crowded sector, lowest first on a tie', async () => {
    const sectors = [];
    for (const name of ['A', 'B', 'C']) sectors.push(baseViewSchema.parse((await (await t.commander(name)).call('GET', '/api/v2/base')).json()).sector);
    expect(sectors).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }]);
  });

  it('needs a signed-in commander', async () => {
    expect((await t.app.inject({ method: 'GET', url: '/api/v2/base' })).statusCode).toBe(401);
  });

  it('does not exist on a v1 server', async () => {
    const { db } = await testDb();
    const v1 = buildApp({ db, clock: t.clock, env: testEnv(), logger: pino({ level: 'silent' }) });
    await v1.app.ready();
    expect((await v1.app.inject({ method: 'GET', url: '/api/v2/base' })).statusCode).toBe(404);
    await v1.close();
  });
});
