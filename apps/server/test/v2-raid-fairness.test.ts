import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PAIR_RAIDS, type ArmyShip } from '@astera/rules/base2d';
import { sampleKm5Base } from '@astera/rules/siege2d';
import { clanMemberships, clans, missions, neutralPlanetState, planets, v2Bases, v2Raids } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * WHO MAY BE RAIDED, AND HOW OFTEN (owner 2026-12-22). One commander fights one player at most three times in 24 hours;
 * clan mates do not raid each other; and a defender wins only the trophies the raider really lost.
 */
const SEC = 1000;
const HOUR = 3_600 * SEC;
const ARMY: ArmyShip[] = Array.from({ length: 6 }, () => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 }));

describe('v2 raids: the same player, a clan mate, a raider with no trophies', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;
  beforeEach(async () => {
    t = await v2App();
    [atk, def] = [await t.commander('Raider'), await t.commander('Keeper')];
    for (const [i, who] of [atk, def].entries()) {
      await who.call('GET', '/api/v2/base');
      await t.db.update(planets).set({ x: i * 900, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
      await t.setHome(who, { army: ARMY, resources: { DEUTERIUM: 100 } });
    }
  });
  afterEach(async () => { await t.close(); });

  const planetOf = async (who: Commander) => (await t.db.select().from(planets).where(eq(planets.id, (await t.row(who)).planetId)))[0]!;
  const launch = async (who: Commander, targetPlanetId: string) => who.call('POST', '/api/fleet/launch', { targetPlanetId, fleet: { SWARM: 1 } });
  const launchAt = async (who: Commander, target: Commander) => launch(who, (await t.row(target)).planetId);
  /** The fleet leaves and takes up orbit; the raid's id. */
  const orbit = async (who: Commander, target: Commander) => {
    const r = await launchAt(who, target);
    expect(r.statusCode, r.body).toBe(200);
    t.clock.set(new Date(r.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    const rows = await t.db.select().from(v2Raids);
    return rows.reduce((a, b) => (a.arrivesAt >= b.arrivesAt ? a : b));
  };
  /** The one real raid, unfought, copied as many times as a history needs: how each ended and when. */
  const history = async (ends: readonly { ago: number; status?: 'RESOLVED' | 'TURNED' }[]) => {
    const raid = await orbit(atk, def);
    expect((await atk.call('POST', `/api/v2/raids/${raid.id}/abort`)).statusCode).toBe(200);
    t.later(2 * HOUR);
    await t.tick();
    const [flight] = await t.db.select().from(missions).where(eq(missions.id, raid.missionId));
    const now = t.clock.now().getTime();
    for (const { ago, status = 'RESOLVED' } of ends) {
      const missionId = randomUUID();
      const at = new Date(now - ago);
      await t.db.insert(missions).values({ ...flight!, id: missionId });
      await t.db.insert(v2Raids).values({ ...raid, id: randomUUID(), missionId, status, arrivesAt: at, resolvedAt: at, result: status === 'TURNED' ? { aborted: 'RECALLED' } : { stars: 0, percent: 10 } });
    }
    return now;
  };
  const join = async (members: readonly Commander[]) => {
    const homes = await Promise.all(members.map(planetOf));
    const at = t.clock.now();
    const [clan] = await t.db.insert(clans).values({ seasonId: homes[0]!.seasonId, name: 'Fair', nameKey: 'fair', tag: 'FAI', createdAt: at }).returning();
    await t.db.insert(clanMemberships).values(homes.map((home, slot) => ({ seasonId: home.seasonId, clanId: clan!.id, playerId: home.controllerPlayerId!, slot,
      role: slot === 0 ? 'LEADER' as const : 'MEMBER' as const, joinedAt: at, matureAt: at, aidPolicyChangedAt: at })));
  };

  it('lets the third fight in a day go and refuses the fourth, saying when that player opens again', async () => {
    const now = await history([{ ago: 5 * HOUR }, { ago: 3 * HOUR }]);
    expect((await launchAt(atk, def)).statusCode).toBe(200);
    await t.db.update(v2Raids).set({ attackerAccountId: atk.id });
    // The third is fought too.
    const [flying] = await t.db.select().from(missions).where(eq(missions.status, 'in_flight'));
    await atk.call('POST', `/api/fleet/${flying!.id}/recall`);
    t.later(2 * HOUR);
    await t.tick();
    const [one] = await t.db.select().from(v2Raids).where(eq(v2Raids.status, 'RESOLVED'));
    const missionId = randomUUID();
    const [flight] = await t.db.select().from(missions).where(eq(missions.id, one!.missionId));
    await t.db.insert(missions).values({ ...flight!, id: missionId });
    await t.db.insert(v2Raids).values({ ...one!, id: randomUUID(), missionId, resolvedAt: t.clock.now() });

    const until = new Date(now - 5 * HOUR + PAIR_RAIDS.windowMs);
    const refused = await launchAt(atk, def);
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: 'TARGET_RAID_LIMIT', params: { until: until.toISOString() } });
    expect((await launchAt(def, atk)).statusCode, 'the other way round is another count').toBe(200);
    t.clock.set(until);
    await t.tick();
    const later = await launchAt(atk, def);
    expect(later.statusCode, later.body).toBe(200);
  });

  it('does not count a raid that turned home unfought, nor raids on neutral bases', async () => {
    await history([{ ago: HOUR, status: 'TURNED' }, { ago: 2 * HOUR, status: 'TURNED' }, { ago: 3 * HOUR, status: 'TURNED' }]);
    expect((await launchAt(atk, def)).statusCode).toBe(200);
  });

  it('a neutral base stays open after three fights there', async () => {
    const home = await planetOf(atk);
    const [n] = await t.db.insert(planets).values({ seasonId: home.seasonId, kind: 'NEUTRAL', controllerPlayerId: null, name: 'Neutral T1-99', slotIndex: 9991, x: -900, y: 0, z: 0, lastTickAt: t.clock.now() }).returning();
    await t.db.insert(neutralPlanetState).values({ planetId: n!.id, tier: 1, profileSeed: 1, economyAnchorAt: t.clock.now() });
    await history([{ ago: HOUR }, { ago: 2 * HOUR }, { ago: 3 * HOUR }]);
    await t.db.update(v2Raids).set({ defenderAccountId: null });
    expect((await launch(atk, n!.id)).statusCode).toBe(200);
  });

  it('keeps a day of fights with other players in the battle log, however many raids came after', async () => {
    await history([{ ago: 9 * HOUR }, { ago: 8 * HOUR }, { ago: 30 * HOUR }, ...Array.from({ length: 24 }, (_, i) => ({ ago: (i + 1) * 60 * SEC, status: 'TURNED' as const }))]);
    const log = z.array(z.object({ status: z.string() }).passthrough()).parse((await atk.call('GET', '/api/v2/raids/log')).json());
    expect(log.filter((r) => r.status === 'RESOLVED'), 'the two of the last day, not the older one').toHaveLength(2);
    expect(log.filter((r) => r.status === 'TURNED')).toHaveLength(20);
  });

  it('refuses a clan mate, and opens again once one of them has left', async () => {
    await join([atk, def]);
    expect((await launchAt(atk, def)).json()).toMatchObject({ error: 'TARGET_CLANMATE' });
    await t.db.update(clanMemberships).set({ leftAt: t.clock.now() }).where(eq(clanMemberships.playerId, (await planetOf(def)).controllerPlayerId!));
    expect((await launchAt(atk, def)).statusCode).toBe(200);
  });

  it('turns the fleet home unfought when the two joined one clan while it flew', async () => {
    const r = await launchAt(atk, def);
    await join([atk, def]);
    t.clock.set(new Date(r.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    expect((await t.db.select().from(v2Raids))[0]).toMatchObject({ status: 'TURNED', result: { aborted: 'CLANMATE' } });
    expect((await atk.call('GET', '/api/v2/raids/log')).json()).toMatchObject([{ aborted: 'CLANMATE' }]);
  });

  it('starts no battle when they joined one clan with the fleet already in orbit', async () => {
    const raid = await orbit(atk, def);
    await join([atk, def]);
    expect((await atk.call('POST', `/api/v2/raids/${raid.id}/scout`)).json()).toMatchObject({ error: 'TARGET_CLANMATE' });
    expect((await t.row(def)).underAttackRaidId).toBeNull();
    expect((await atk.call('POST', `/api/v2/raids/${raid.id}/abort`)).json()).toMatchObject({ status: 'TURNED' });
  });

  /** A base that shoots back: one Swarm takes no star off it. */
  const fortify = async () => {
    const items = sampleKm5Base().filter((i) => i.kind !== 'OBSTACLE');
    await t.setHome(def, { doc: (doc) => ({ ...doc, econ: { ...doc.econ, buildings: items.map((i) => ({ id: i.id, type: i.type, level: i.level })) }, placed: Object.fromEntries(items.map((i) => [i.id, { x: i.x, y: i.y }])), obstacles: [] }) });
  };
  /** `atk` fights there for 31 s, one second past an early quit, and turns home with no star. */
  const leaveEarly = async () => {
    const raid = await orbit(atk, def);
    expect((await atk.call('POST', `/api/v2/raids/${raid.id}/scout`)).statusCode).toBe(200);
    const commit = await atk.call('POST', `/api/v2/raids/${raid.id}/commit`, { plan: await t.plan(raid.id) });
    expect(commit.statusCode, commit.body).toBe(200);
    t.later(29 * SEC);
    await atk.call('POST', `/api/v2/raids/${raid.id}/checkpoint`, { commands: [] });
    t.later(3 * SEC);
    const out = await atk.call('POST', `/api/v2/raids/${raid.id}/finish`, { commands: [], endTick: 31 * 30 });
    expect(out.json()).toMatchObject({ result: { stars: 0 } });
    t.later(2 * HOUR);
    await t.tick();
  };

  /** D6-5 (owner 2026-12-22): leaving after the 30th second costs nothing by itself, but it is still one of the day's three. */
  it('counts a starless fight left early as one of the three', async () => {
    await fortify();
    for (let n = 0; n < 3; n++) await leaveEarly();
    const raids = await t.db.select().from(v2Raids);
    expect(raids.map((r) => [r.status, r.result?.stars, r.result?.quit])).toEqual(Array.from({ length: 3 }, () => ['RESOLVED', 0, undefined]));
    expect((await launchAt(atk, def)).json()).toMatchObject({ error: 'TARGET_RAID_LIMIT' });
  });

  it('a raider with no trophies who loses gives the defender none; one with a few gives those', async () => {
    await fortify();
    const lose = async (trophies: number) => {
      await t.db.update(v2Bases).set({ trophies }).where(eq(v2Bases.accountId, atk.id));
      await t.db.update(v2Bases).set({ trophies: 200 }).where(eq(v2Bases.accountId, def.id));
      await leaveEarly();
      return { atk: (await t.row(atk)).trophies, def: (await t.row(def)).trophies };
    };
    expect(await lose(0)).toEqual({ atk: 0, def: 200 });
    expect(await lose(3)).toEqual({ atk: 0, def: 203 });
  });
});
