import { eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { planets, players } from '../src/db/schema.js';
import { buildApp } from '../src/app.js';
import { FixedClock } from '../src/clock.js';
import { V1_ONLY_WRITES } from '../src/routes/engineGate.js';
import { testDb, testEnv } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * THE OLD GAME'S WRITE DOORS ARE SHUT IN A v2 WORLD (review 2026-12-11: B-01, B-02, Y-03).
 *
 * A v2 base's resources live on its world's `planets` row. The v1 economy routes (collect, upgrade, shipyard,
 * research, instruments, satellites) wrote to that same row, so one call opened a second, unbounded economy next to
 * the base's; a paid ship order was never delivered, because its event is not a v2 worker job. The v1 join seated a
 * second commander for the account and broke `/api/auth/me` for good. Moon, synthesis, faults and the starter galaxy
 * are switched off in v2 (plan §5.2). What a v2 world still does through shared routes stays open: fleets, probes,
 * mining and the Weapons Workshop's strategic weapons.
 */
describe('v1 write routes in v2 mode', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let me: Commander;
  let planetId: string;

  beforeEach(async () => {
    t = await v2App();
    me = await t.commander('Keeper');
    expect((await me.call('GET', '/api/v2/base')).statusCode).toBe(200);
    planetId = (await t.row(me)).planetId;
    await t.setHome(me, { resources: { ALLOY: 9_000, CRYSTAL: 9_000, DEUTERIUM: 9_000 } });
  });
  afterEach(async () => { await t.close(); });

  const wallet = async () => {
    const [row] = await t.db.select({ alloy: planets.alloy, crystal: planets.crystal, deuterium: planets.deuterium })
      .from(planets).where(eq(planets.id, planetId));
    return row;
  };
  const url = (pattern: string) => pattern
    .replace(':planetId', planetId).replace(':code', 'EU-1').replace(/:[a-zA-Z]+/g, '00000000-0000-4000-8000-000000000000');

  it('answers every closed write with 404 NOT_IN_THIS_GAME and spends nothing', async () => {
    const before = await wallet();
    for (const route of V1_ONLY_WRITES) {
      const res = await me.call(route.method, url(route.url), { type: 'REFINERY', hull: 'SNIPER', quantity: 1, level: 1, project: 'X' });
      expect(res.statusCode, `${route.method} ${route.url}`).toBe(404);
      expect(res.json<{ error: string }>().error, `${route.method} ${route.url}`).toBe('NOT_IN_THIS_GAME');
    }
    expect(await wallet()).toEqual(before);
  });

  it('closes the v1 economy writes the review proved open (upgrade, ship order, research, collect, join)', () => {
    const closed = new Set(V1_ONLY_WRITES.map((route) => `${route.method} ${route.url}`));
    for (const route of [
      'POST /api/planet/upgrade', 'POST /api/planets/:planetId/upgrade', 'POST /api/planet/build', 'POST /api/planets/:planetId/build',
      'POST /api/planet/research', 'POST /api/planets/:planetId/research', 'POST /api/planet/collect', 'POST /api/planets/:planetId/collect',
      'POST /api/servers/:code/join', 'POST /api/starter/enlist',
    ]) expect(closed, route).toContain(route);
  });

  it('keeps the account whole after a join attempt: one commander, /me and the base answer', async () => {
    expect((await me.call('POST', '/api/servers/EU-1/join', {})).statusCode).toBe(404);
    expect((await me.call('GET', '/api/auth/me')).statusCode).toBe(200);
    expect((await me.call('GET', '/api/v2/base')).statusCode).toBe(200);
    expect(await t.db.select().from(players).where(eq(players.accountId, me.id))).toHaveLength(1);
  });

  it('leaves the shared doors a v2 world uses open: fleets, probes, mining, strategic weapons', async () => {
    for (const [method, pattern] of [
      ['POST', '/api/fleet/launch'], ['POST', '/api/intel/probe'], ['POST', '/api/mining/launch'],
      ['POST', '/api/planets/:planetId/radiation-bombs/build'], ['POST', '/api/planets/:planetId/death-star/build'],
      ['POST', '/api/planets/:planetId/interceptor/build'], ['POST', '/api/death-star/launch'],
    ] as const) {
      const res = await me.call(method, url(pattern), {});
      expect(res.statusCode, `${method} ${pattern}`).not.toBe(404);
    }
  });

  it('serves the reads the galaxy screen needs', async () => {
    expect((await me.call('GET', '/api/galaxy')).statusCode).not.toBe(404);
  });
});

describe('the same routes in v1 mode', () => {
  it('are untouched: they answer as before (sign in first), never NOT_IN_THIS_GAME', async () => {
    const { db } = await testDb();
    const built = buildApp({ db, clock: new FixedClock(new Date('2026-12-02T00:00:00.000Z')), env: testEnv(), logger: pino({ level: 'silent' }) });
    await built.app.ready();
    try {
      for (const route of V1_ONLY_WRITES) {
        const res = await built.app.inject({ method: route.method, url: route.url.replace(/:[a-zA-Z]+/g, '00000000-0000-4000-8000-000000000000'), payload: {} });
        expect(res.statusCode, `${route.method} ${route.url}`).not.toBe(404);
      }
    } finally { await built.close(); }
  });
});
