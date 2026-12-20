import { and, eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BASE_RULESET_VERSION, BRAND_RECALL } from '@astera/rules';
import { accountRewards, honorSeasons, monuments, planets, players, scheduledEvents, seasonCycles, seasons, shards } from '../src/db/schema.js';
import { buildApp } from '../src/app.js';
import { FixedClock } from '../src/clock.js';
import { V1_ONLY_WRITES } from '../src/routes/engineGate.js';
import { wipeAllServers } from '../src/services/servers.js';
import { seatCommander } from '../src/services/v2/seat.js';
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

  it('closes the v1 economy, clan war/support/aid, vacation, closed events, daily quests and brand recall writes', () => {
    const closed = new Set(V1_ONLY_WRITES.map((route) => `${route.method} ${route.url}`));
    for (const route of [
      'POST /api/planet/upgrade', 'POST /api/planets/:planetId/upgrade', 'POST /api/planet/build', 'POST /api/planets/:planetId/build',
      'POST /api/planet/research', 'POST /api/planets/:planetId/research', 'POST /api/planet/collect', 'POST /api/planets/:planetId/collect',
      'POST /api/planets/:planetId/build-orders/:orderId/cancel', 'POST /api/planets/:planetId/research-orders/:orderId/cancel',
      'POST /api/planets/:planetId/defence-posture', 'POST /api/fleet/settle', 'POST /api/fleet/transfer',
      'POST /api/servers/:code/join', 'POST /api/starter/enlist',
      'POST /api/clan/war/target', 'POST /api/clan/war/contributions/quote', 'POST /api/clan/war/contributions',
      'POST /api/clan/war/contributions/:contributionId/recall', 'POST /api/clan/war/start', 'POST /api/clan/war/cancel',
      'POST /api/clan/support/quote', 'POST /api/clan/support', 'POST /api/clan/support/:waveId/recall', 'POST /api/clan/support/:waveId/send-back',
      'POST /api/clan/aid/quote', 'POST /api/clan/aid-policy', 'POST /api/clan/aid/launch',
      'POST /api/vacation', 'POST /api/vacation/end',
      'POST /api/monuments/:monumentId/quote', 'POST /api/monuments/:monumentId/send', 'POST /api/monuments/:monumentId/probe',
      'POST /api/monuments/waves/:waveId/recall/quote', 'POST /api/monuments/waves/:waveId/recall',
      'POST /api/pirates/raid', 'POST /api/pirates/raids/:raidId/recall',
      'POST /api/trade/launch', 'POST /api/trade/runs/:runId/recall',
      'POST /api/intergalactic-convoy/launch',
      'POST /api/unknown-signals/:signalId/dispatch', 'POST /api/unknown-signals/:signalId/recall', 'POST /api/dev/unknown-signal',
      'POST /api/newcomer-scenario/start', 'POST /api/newcomer-scenario/complete', 'POST /api/newcomer-scenario/dismiss',
      'POST /api/daily-quests/claim', 'POST /api/session/brand-recall',
    ]) expect(closed, route).toContain(route);
  });

  it('returns closed/empty views for daily quests, brand recall and v1 season features in v2, and never enrolls brand recall on v2 signup', async () => {
    const dq = await me.call('GET', '/api/daily-quests');
    expect(dq.statusCode, dq.body).toBe(200);
    expect(dq.json()).toMatchObject({ quests: [], claimable: 0 });

    const br = await me.call('GET', '/api/session/brand-recall');
    expect(br.statusCode, br.body).toBe(200);
    expect(br.json()).toMatchObject({ eligible: false, completed: false });

    const enrolled = await t.db.select().from(accountRewards).where(and(
      eq(accountRewards.accountId, me.id),
      eq(accountRewards.rewardId, BRAND_RECALL.rewardId),
    ));
    expect(enrolled).toHaveLength(0);

    const season = await me.call('GET', '/api/season');
    expect(season.statusCode, season.body).toBe(200);
    expect(season.json()).toMatchObject({ features: { moons: false, synthesis: false } });
  });

  it('never seats a v2 commander into a live v1 season and picks max(ordinal)+1 without colliding', async () => {
    const now = t.clock.now();
    // Wipe the v2 galaxy created in beforeEach? Better: insert a fresh DB fixture with an existing v1 shard (ordinal 1)
    // and seat a brand new account after closing the existing v2 season.
    const [existingV2Season] = await t.db.select().from(seasons);
    await t.db.update(seasons).set({ status: 'frozen' }).where(eq(seasons.id, existingV2Season!.id));
    const [cycle] = await t.db.select().from(seasonCycles).limit(1);
    const [v1Shard] = await t.db.insert(shards).values({
      code: 'EU-99', name: 'Old v1', ordinal: 99, role: 'MAIN', playerCap: 1000,
    }).returning();
    const [v1Season] = await t.db.insert(seasons).values({
      shardId: v1Shard!.id, cycleId: cycle!.id, seed: 42, status: 'live',
      startsAt: now, endsAt: new Date(now.getTime() + 86_400_000), tempoStartsAt: now, rulesetVersion: 22,
    }).returning();

    const newcomer = await t.commander('FreshV2');
    const seatedPlanetId = await t.db.transaction((tx) => seatCommander(tx, newcomer.id, now));
    const [p] = await t.db.select({ seasonId: planets.seasonId }).from(planets).where(eq(planets.id, seatedPlanetId));
    expect(p?.seasonId).not.toBe(v1Season!.id);
    const [newSeason] = await t.db.select({ rulesetVersion: seasons.rulesetVersion, shardId: seasons.shardId })
      .from(seasons).where(eq(seasons.id, p!.seasonId));
    expect(newSeason?.rulesetVersion).toBeGreaterThanOrEqual(BASE_RULESET_VERSION);
    const [newShard] = await t.db.select({ ordinal: shards.ordinal }).from(shards).where(eq(shards.id, newSeason!.shardId));
    expect(newShard?.ordinal).toBe(100);
  });

  it('keeps the arena disabled in v2 mode (including hangar/ship routes) even when ARENA_ENABLED is true', async () => {
    const { db } = await testDb();
    const arena = buildApp({
      db, clock: new FixedClock(new Date('2026-12-20T00:00:00.000Z')),
      env: testEnv({ ROLE: 'arena', ASTERA_ENGINE_MODE: 'v2', ARENA_ENABLED: 'true' }),
      logger: pino({ level: 'silent' }),
    });
    await arena.app.ready();
    try {
      const health = await arena.app.inject({ method: 'GET', url: '/arena/health' });
      expect(health.statusCode).toBe(200);
      expect(health.json()).toMatchObject({ enabled: false });
      const access = await arena.app.inject({ method: 'GET', url: '/arena/access', headers: { authorization: 'Bearer bogus' } });
      expect(access.statusCode).toBe(200);
      expect(access.json()).toMatchObject({ allowed: false });
      for (const [method, path] of [
        ['GET', '/arena/hangar'], ['POST', '/arena/ship'], ['POST', '/arena/upgrade'],
        ['POST', '/arena/repair'], ['POST', '/arena/ability'], ['POST', '/arena/loadout'],
      ] as const) {
        const res = await arena.app.inject({ method, url: path, headers: { authorization: 'Bearer bogus' }, payload: {} });
        expect(res.statusCode, `${method} ${path}`).toBe(404);
      }
    } finally { await arena.close(); }
  });

  it('never reuses an expired v1 season_cycle on v1->v2 cutover and wipes cleanly into a perpetual v2 EU-1 galaxy', async () => {
    const now = t.clock.now();
    // Simulate a legacy expired v1 cycle #1 (endsAt in the past, ruleset 22) before running cutover wipe under engineMode: 'v2'.
    const expiredEnd = new Date(now.getTime() - 7 * 86_400_000);
    await t.db.update(seasonCycles).set({ startsAt: new Date(expiredEnd.getTime() - 21 * 86_400_000), endsAt: expiredEnd });
    await t.db.update(seasons).set({ rulesetVersion: 22, endsAt: expiredEnd, status: 'frozen' });

    const wiped = await wipeAllServers(t.db, t.clock, { engineMode: 'v2' });
    expect(wiped.serversOpened).toEqual(['EU-1']);

    const liveSeasons = await t.db.select().from(seasons).where(eq(seasons.status, 'live'));
    expect(liveSeasons).toHaveLength(1);
    const v2Season = liveSeasons[0]!;
    expect(v2Season.rulesetVersion).toBeGreaterThanOrEqual(BASE_RULESET_VERSION);
    // Perpetual cycle: endsAt must be > 50 years in the future, NEVER the expired v1 cycle's endsAt!
    expect(v2Season.endsAt.getTime()).toBeGreaterThan(now.getTime() + 50 * 365 * 86_400_000);
    // Zero v1 monuments, Honor seasons, or season_end/rollover events
    expect(await t.db.select().from(monuments).where(eq(monuments.seasonId, v2Season.id))).toHaveLength(0);
    expect(await t.db.select().from(honorSeasons).where(eq(honorSeasons.seasonId, v2Season.id))).toHaveLength(0);
    const evs = await t.db.select({ kind: scheduledEvents.kind }).from(scheduledEvents).where(eq(scheduledEvents.seasonId, v2Season.id));
    expect(evs.map((e) => e.kind)).toEqual(['asteroid_hour']);
    // 26 dynamic neutrals opened immediately
    const neutrals = await t.db.select().from(planets).where(and(eq(planets.seasonId, v2Season.id), eq(planets.kind, 'NEUTRAL')));
    expect(neutrals).toHaveLength(26);
    // Existing account can immediately seat cleanly into the new v2 galaxy without 23505 collision
    const meRes = await me.call('GET', '/api/auth/me');
    expect(meRes.statusCode, meRes.body).toBe(200);
    expect((await me.call('GET', '/api/v2/base')).statusCode).toBe(200);
  });

  it('reports engineMode: v2 and starterGalaxy: false on /api/auth/capabilities so newcomers bypass the v1 Academy', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/auth/capabilities' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ engineMode: 'v2', starterGalaxy: false });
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
