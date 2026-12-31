import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AD_QUEUE_SPEEDUP_FALLBACK_GEMS } from '@astera/rules';
import { collectorPerHour, OBSTACLE_GEMS, storageCapacity, type StoredResource } from '@astera/rules/base2d';
import { adWatches, missions, type v2Bases, v2GemLedger, v2Raids, type V2RaidResult } from '../src/db/schema.js';
import { AD_HANDLERS } from '../src/services/ads/adPlacements.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

type Amounts = Record<StoredResource, number>;
const res = (ALLOY: number, CRYSTAL = 0, DEUTERIUM = 0): Amounts => ({ ALLOY, CRYSTAL, DEUTERIUM });
const HOUR = 3_600_000;

/**
 * Owner 2026-12-19: two new watch-to-earn placements. The collector boost pays each working collector's
 * hour of output into storage; the comeback bonus pays +25 % of a won raid's loot to a commander robbed
 * of more than they won in the last 24 h, never past that net loss, from the system (no one else loses).
 * Owner 2026-12-31: every other raid that brought loot earns 15 % of it.
 */
describe('v2 collector boost and comeback bonus', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  beforeEach(async () => { t = await v2App(new Date('2026-12-19T12:00:00.000Z')); });
  afterEach(async () => { await t.close(); });

  const founded = async (name: string) => {
    const who = await t.commander(name);
    await who.call('GET', '/api/v2/base');
    return { who, row: await t.row(who) };
  };
  const seat = (accountId: string, watchId?: string) => ({ accountId, playerId: null, ...(watchId ? { watchId } : {}) });
  /** What a commander holds, as the game shows it (stored resources live with the home world). */
  const held = async (who: Parameters<typeof t.view>[0]): Promise<Amounts> => (await t.view(who)).doc.econ.resources;

  /** A resolved raid between two commanders `agoMs` before now, with its stars and loot. */
  const raid = async (attacker: { row: typeof v2Bases.$inferSelect }, defender: { row: typeof v2Bases.$inferSelect }, loot: Amounts, stars: number, agoMs = 0) => {
    const [home] = await t.db.execute<{ player_id: string; season_id: string }>(sql`select player_id, season_id from planets where id = ${attacker.row.planetId}`);
    const at = new Date(t.clock.now().getTime() - agoMs);
    const [mission] = await t.db.insert(missions).values({ seasonId: home!.season_id, kind: 'attack', ownerPlayerId: home!.player_id, originPlanetId: attacker.row.planetId,
      targetPlanetId: defender.row.planetId, fleet: { SWARM: 1 }, distance: 1, fuelPaid: 0, departAt: at, arriveAt: at }).returning();
    const result: V2RaidResult = { stars, percent: stars * 33, loot };
    const [row] = await t.db.insert(v2Raids).values({ missionId: mission!.id, attackerAccountId: attacker.row.accountId, defenderAccountId: defender.row.accountId,
      status: 'RESOLVED', seed: 1, arrivesAt: at, orbitExpiresAt: at, resolvedAt: at, fleet: [], result }).returning();
    return row!.id;
  };

  const run = <T,>(fn: Parameters<typeof t.db.transaction<T>>[0]) => t.db.transaction(fn);

  describe('collector boost', () => {
    it('puts each working collector\'s hour of output into storage', async () => {
      const me = await founded('Miner');
      // The starter base has no collector until the onboarding builds one (b8f261ea): give it a working refinery.
      await t.setHome(me.who, { resources: res(0, 0, 0), doc: (doc) => ({ ...doc,
        econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'ref1', type: 'ALLOY_REFINERY', level: 1 }] },
        placed: { ...doc.placed, ref1: { x: 24, y: 16 } } }) });
      const before = await held(me.who);
      const handler = AD_HANDLERS['v2.collector_boost'];
      expect(await run((tx) => handler.precondition(tx, seat(me.row.accountId), {}, t.clock.now()))).toBeNull();
      const out = await run((tx) => handler.grant(tx, seat(me.row.accountId), {}, t.clock.now()));
      const perHour = ((await t.row(me.who)).doc.econ.buildings.filter((b) => b.type === 'ALLOY_REFINERY')).reduce((s, b) => s + collectorPerHour(b.type, b.level), 0);
      expect(out).toMatchObject({ kind: 'granted', outcome: { kind: 'collector', gained: { ALLOY: perHour } } });
      expect((await held(me.who)).ALLOY).toBe(before.ALLOY + perHour);
    });

    it('is refused before the ad when storage has no room for anything', async () => {
      const me = await founded('Full');
      const cap = storageCapacity(me.row.doc.econ);
      await t.setHome(me.who, { resources: cap });
      expect(await run((tx) => AD_HANDLERS['v2.collector_boost'].precondition(tx, seat(me.row.accountId), {}, t.clock.now()))).toBe('AD_STORAGE_FULL');
    });

    it('pays the gem stand-in when storage filled while the ad played', async () => {
      const me = await founded('Late');
      await t.setHome(me.who, { resources: storageCapacity(me.row.doc.econ) });
      const out = await run((tx) => AD_HANDLERS['v2.collector_boost'].grant(tx, seat(me.row.accountId), {}, t.clock.now()));
      expect(out).toMatchObject({ kind: 'granted', outcome: { kind: 'gems_fallback', gems: AD_QUEUE_SPEEDUP_FALLBACK_GEMS } });
    });
  });

  /** Review 2026-12-19: a gem stand-in after a settle books a cleared debris's gems once, and the ledger adds up to the balance. */
  it('a gem stand-in books a finished debris clear once on the ledger', async () => {
    expect(OBSTACLE_GEMS[0]).toBeGreaterThan(0);
    const me = await founded('Clearer');
    await t.setHome(me.who, { resources: res(5000, 5000, 5000) });
    expect((await me.who.call('POST', '/api/v2/base/obstacles/ob1/clear')).statusCode).toBe(200);
    t.later(10_000);
    const row = await t.row(me.who);
    // A raid with nothing to pay: the comeback ad falls back to gems after settling the base.
    const out = await run((tx) => AD_HANDLERS['v2.comeback_bonus'].grant(tx, seat(row.accountId, '00000000-0000-4000-8000-000000000abc'),
      { raidId: '00000000-0000-4000-8000-000000000def' }, t.clock.now()));
    expect(out).toMatchObject({ outcome: { kind: 'gems_fallback' } });
    const lines = await t.db.select().from(v2GemLedger).where(eq(v2GemLedger.accountId, row.accountId));
    expect(lines.filter((l) => l.reason === 'OBSTACLE')).toHaveLength(1);
    const gems = (await t.view(me.who)).doc.econ.gems;
    expect(gems - row.doc.econ.gems).toBe(lines.filter((l) => l.at >= t.clock.now()).reduce((sum, l) => sum + l.delta, 0));
  });

  describe('comeback bonus', () => {
    it('pays a quarter of the won raid\'s loot into storage to a commander with a net loss', async () => {
      const [me, robber, victim] = [await founded('Robbed'), await founded('Robber'), await founded('Victim')];
      await t.setHome(me.who, { resources: res(0, 0, 0) });
      const victimBefore = await held(victim.who);
      await raid(robber, me, res(20000, 8000), 2, 2 * HOUR);
      const won = await raid(me, victim, res(4000, 2000), 1);
      const handler = AD_HANDLERS['v2.comeback_bonus'];
      expect(await run((tx) => handler.precondition(tx, seat(me.row.accountId), { raidId: won }, t.clock.now()))).toBeNull();
      const out = await run((tx) => handler.grant(tx, seat(me.row.accountId), { raidId: won }, t.clock.now()));
      expect(out).toMatchObject({ kind: 'granted', outcome: { kind: 'comeback', bonus: res(1000, 500) } });
      expect(await held(me.who)).toMatchObject({ ALLOY: 1000, CRYSTAL: 500 });
      expect(await held(victim.who)).toEqual(victimBefore);
    });

    it('quotes the bonus before the ad, and nothing for someone else\'s raid', async () => {
      const [me, robber, victim] = [await founded('Quote'), await founded('Thief'), await founded('Mark')];
      await t.setHome(me.who, { resources: res(0, 0, 0) });
      await raid(robber, me, res(20000), 2, HOUR);
      const won = await raid(me, victim, res(4000), 1);
      const quote = await me.who.call('GET', `/api/v2/raids/${won}/comeback`);
      expect(quote.statusCode).toBe(200);
      expect(quote.json()).toEqual({ bonus: res(1000), netLoss: res(16000), comeback: true });
      const theirs = await robber.who.call('GET', `/api/v2/raids/${won}/comeback`);
      expect(theirs.json()).toEqual({ bonus: res(0), netLoss: res(0), comeback: false });
    });

    it('is refused for a raid that brought nothing, and for one older than a day', async () => {
      const [me, victim] = [await founded('Plain'), await founded('Prey')];
      const handler = AD_HANDLERS['v2.comeback_bonus'];
      const lost = await raid(me, victim, res(0), 0);
      const old = await raid(me, victim, res(4000), 2, 25 * HOUR);
      const ask = (raidId: string) => run((tx) => handler.precondition(tx, seat(me.row.accountId), { raidId }, t.clock.now()));
      expect(await ask(lost)).toBe('AD_NO_COMEBACK');
      expect(await ask(old)).toBe('AD_NO_COMEBACK');
    });

    it('pays 15 % of what was won to a commander nobody robbed, stars or none', async () => {
      const [me, robber, victim] = [await founded('Winner'), await founded('Bandit'), await founded('Rich')];
      await t.setHome(me.who, { resources: res(0, 0, 0) });
      await raid(robber, me, res(5000), 2, 25 * HOUR);
      const won = await raid(me, victim, res(4000, 2000), 0);
      expect((await me.who.call('GET', `/api/v2/raids/${won}/comeback`)).json()).toEqual({ bonus: res(600, 300), netLoss: res(0), comeback: false });
      const out = await run((tx) => AD_HANDLERS['v2.comeback_bonus'].grant(tx, seat(me.row.accountId), { raidId: won }, t.clock.now()));
      expect(out).toMatchObject({ kind: 'granted', outcome: { kind: 'comeback', bonus: res(600, 300) } });
      expect(await held(me.who)).toMatchObject({ ALLOY: 600, CRYSTAL: 300 });
    });

    it('offers only what the stores can take beside the loot still flying home', async () => {
      const [me, victim] = [await founded('Tight'), await founded('Loaded')];
      const cap = storageCapacity(me.row.doc.econ);
      await t.setHome(me.who, { resources: res(cap.ALLOY - 4100, cap.CRYSTAL - 4000) });
      const won = await raid(me, victim, res(4000, 4000), 2);
      const homeAt = new Date(t.clock.now().getTime() + HOUR).toISOString();
      await t.db.update(v2Raids).set({ result: { stars: 2, percent: 66, loot: res(4000, 4000), homeAt } }).where(eq(v2Raids.id, won));
      expect((await me.who.call('GET', `/api/v2/raids/${won}/comeback`)).json()).toMatchObject({ bonus: res(100, 0) });
    });

    it('a raid earns one bonus, and the loot just won counts against the net loss', async () => {
      const [me, robber, victim] = [await founded('Twice'), await founded('Raider'), await founded('Target')];
      await t.setHome(me.who, { resources: res(0, 0, 0) });
      await raid(robber, me, res(20000), 2, HOUR);
      const won = await raid(me, victim, res(4000), 1);
      const handler = AD_HANDLERS['v2.comeback_bonus'];
      const [watch] = await t.db.insert(adWatches).values({ accountId: me.row.accountId, placement: 'v2.comeback_bonus', context: { raidId: won },
        status: 'VERIFIED', issuedAt: t.clock.now(), expiresAt: t.clock.now(), verifiedAt: t.clock.now(), transactionId: 'tx-once' }).returning();
      const out = await run((tx) => handler.grant(tx, seat(me.row.accountId, watch!.id), { raidId: won }, t.clock.now()));
      expect(out).toMatchObject({ outcome: { kind: 'comeback', bonus: res(1000) } });
      await t.db.update(adWatches).set({ status: 'GRANTED', grantedAt: t.clock.now(), outcome: out.kind === 'granted' ? out.outcome : null }).where(eq(adWatches.id, watch!.id));
      expect(await run((tx) => handler.precondition(tx, seat(me.row.accountId), { raidId: won }, t.clock.now()))).toBe('AD_NO_COMEBACK');
      // Robbed of 6000, won 8000 back: nothing left to make up, so the last raid earns the plain 15 %.
      const [other] = [await founded('Calm')];
      await t.setHome(other.who, { resources: res(0, 0, 0) });
      await raid(robber, other, res(6000), 2, HOUR);
      await raid(other, victim, res(4000), 1, HOUR);
      const last = await raid(other, victim, res(4000), 1);
      expect((await other.who.call('GET', `/api/v2/raids/${last}/comeback`)).json()).toEqual({ bonus: res(600), netLoss: res(0), comeback: false });
    });

    it('caps the bonus at what is left of the net loss after bonuses already paid', async () => {
      const [me, robber, victim] = [await founded('Capped'), await founded('Pirate'), await founded('Ship')];
      await t.setHome(me.who, { resources: res(0, 0, 0) });
      await raid(robber, me, res(5000), 2, HOUR);
      const won = await raid(me, victim, res(4000), 1);
      await t.db.insert(adWatches).values({ accountId: me.row.accountId, placement: 'v2.comeback_bonus', context: { raidId: 'earlier' },
        status: 'GRANTED', issuedAt: t.clock.now(), expiresAt: t.clock.now(), verifiedAt: t.clock.now(), grantedAt: t.clock.now(), transactionId: 'tx-earlier',
        outcome: { kind: 'comeback', bonus: res(200) } });
      const out = await run((tx) => AD_HANDLERS['v2.comeback_bonus'].grant(tx, seat(me.row.accountId), { raidId: won }, t.clock.now()));
      expect(out).toMatchObject({ outcome: { kind: 'comeback', bonus: res(800) } });
    });
  });
});
