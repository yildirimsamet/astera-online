import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  neutralFleet, neutralLoot, neutralProbeReport, neutralRestMs, neutralSeed, scoutLayout, templateBase, type ArmyShip, type BaseDoc, type BaseNeutralTier,
} from '@astera/rules/base2d';
import { missions, neutralPlanetState, planets, units, v2Bases, v2NeutralBases, v2Raids } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * THE FIRST RAID (owner 2026-12-26). A KM 1 abandoned base for KM 1 and KM 2 commanders, and a flight of one minute there
 * and one back until three battles are fought, so a new commander lives the whole loop in the first session.
 */
const SEC = 1000;
const MIN = 60 * SEC;
/** What the tutorial leaves a new commander with. */
const FLEET = { SWARM: 3, BULWARK: 1, SNIPER: 1 };
const ARMY: ArmyShip[] = Object.entries(FLEET).flatMap(([ship, n]) => Array.from({ length: n }, () => ({ ship: ship as ArmyShip['ship'], level: 1, hpLost: 0 })));
const atKm = (km: number) => (doc: BaseDoc): BaseDoc => ({
  ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b)) },
});
const raidsSchema = z.array(z.object({ id: z.string(), missionId: z.string(), status: z.string(), planetId: z.string() }));

describe('the first raids on a base server', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<typeof t.commander>>;
  let me: Commander;
  let rival: Commander;
  let small: string;
  let next: string;

  const world = async (tier: BaseNeutralTier, x: number) => {
    const [home] = await t.db.select({ seasonId: planets.seasonId }).from(planets).where(eq(planets.id, (await t.row(me)).planetId));
    const id = randomUUID();
    await t.db.insert(planets).values({ id, seasonId: home!.seasonId, kind: 'NEUTRAL', controllerPlayerId: null, name: `Post ${String(x)}`, slotIndex: 9000 + x, x, y: 0, z: 0, lastTickAt: t.clock.now() });
    await t.db.insert(neutralPlanetState).values({ planetId: id, tier, profileSeed: 1, economyAnchorAt: t.clock.now() });
    return id;
  };

  beforeEach(async () => {
    t = await v2App();
    [me, rival] = [await t.commander('Rookie'), await t.commander('Rival')];
    for (const [i, who] of [me, rival].entries()) {
      await who.call('GET', '/api/v2/base');
      await t.db.update(planets).set({ x: i * 1800, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
      await t.setHome(who, { doc: atKm(1), army: ARMY, resources: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 100 } });
    }
    [small, next] = [await world(0, 1700), await world(1, 1750)];
  });
  afterEach(async () => { await t.close(); });

  const launch = (target: string, over: object = {}, who = me) => who.call('POST', '/api/fleet/launch', { targetPlanetId: target, fleet: FLEET, ...over });
  /** Out: its mission, and how long one way takes. */
  const out = async (target: string, over: object = {}) => {
    const answer = await launch(target, over);
    expect(answer.statusCode, answer.body).toBe(200);
    const { missionId } = answer.json<{ missionId: string }>();
    const [mission] = await t.db.select().from(missions).where(eq(missions.id, missionId));
    return { mission: mission!, minutes: (mission!.arriveAt.getTime() - mission!.departAt.getTime()) / MIN };
  };
  const to = async (at: Date) => { t.clock.set(at); await t.tick(); };
  const orbit = async () => raidsSchema.parse((await me.call('GET', '/api/v2/raids')).json())[0]!;
  /** Fight the raid in orbit to its end and see the fleet home. */
  const fight = async () => {
    const raid = await orbit();
    expect((await me.call('POST', `/api/v2/raids/${raid.id}/scout`)).statusCode).toBe(200);
    expect((await me.call('POST', `/api/v2/raids/${raid.id}/commit`, { plan: await t.plan(raid.id) })).statusCode).toBe(200);
    t.later(10 * SEC);
    const done = await me.call('POST', `/api/v2/raids/${raid.id}/finish`, { commands: [] });
    expect(done.statusCode, done.body).toBe(200);
    return done.json<{ result: { stars: number; loot: Record<string, number>; homeAt: string } }>().result;
  };
  /** Battles already fought, without fighting them: resolved long ago, so no other rule of the day counts them. */
  const fought = async (n: number, status: 'RESOLVED' | 'TURNED' = 'RESOLVED') => {
    const { planetId, accountId } = await t.row(me);
    const [home] = await t.db.select().from(planets).where(eq(planets.id, planetId));
    const at = new Date(t.clock.now().getTime() - 72 * 60 * MIN);
    for (let i = 0; i < n; i++) {
      const missionId = randomUUID();
      await t.db.insert(missions).values({ id: missionId, fuelPaid: 0, seasonId: home!.seasonId, kind: 'attack', status: 'resolved', ownerPlayerId: home!.controllerPlayerId!, originPlanetId: planetId, targetPlanetId: next, fleet: FLEET, distance: 1, departAt: at, arriveAt: at });
      await t.db.insert(v2Raids).values({ missionId, attackerAccountId: accountId, defenderAccountId: null, status, seed: 1, fleet: ARMY, arrivesAt: at, orbitExpiresAt: at, resolvedAt: at, result: status === 'TURNED' ? { aborted: 'RECALLED' } : { stars: 1 } });
    }
  };

  /** Owner 2026-12-31: "onboarding harici filolar 1dk da gitmemeli". */
  it('flies as long as its distance asks once the base is past its first steps, though no battle was fought', async () => {
    await t.setHome(me, { doc: atKm(3), army: ARMY, resources: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 100 } });
    await t.db.update(v2Bases).set({ km: 3 }).where(eq(v2Bases.accountId, me.id));
    expect((await t.view(me)).quickRaids).toBe(0);
    expect((await out(next)).minutes).toBeGreaterThan(1);
  });

  it('goes out in a minute, fights a KM 1 base, comes home in a minute with the rocket full, and the base rests two hours', async () => {
    const shield = new Date(t.clock.now().getTime() + 20 * 60 * MIN);
    await t.db.update(v2Bases).set({ shieldUntil: shield }).where(eq(v2Bases.accountId, me.id));
    expect((await t.view(me)).quickRaids).toBe(3);
    const seed = neutralSeed(small);

    const { mission, minutes } = await out(small);
    expect(minutes).toBe(1);
    // The fuel is the distance's: nothing about it is quick.
    expect(mission.fuelPaid).toBeGreaterThan(0);
    await to(mission.arriveAt);
    const raid = await orbit();
    expect(raid).toMatchObject({ status: 'ORBIT_READY', planetId: small });
    const scout = (await me.call('POST', `/api/v2/raids/${raid.id}/scout`)).json<{ base: { loot: unknown } }>();
    const layout = templateBase(1, seed);
    expect(scout.base.loot).toEqual(neutralLoot(layout, 1, 1).total);
    const battle = (await me.call('POST', `/api/v2/raids/${raid.id}/commit`, { plan: await t.plan(raid.id) })).json<{ base: { layout: unknown; garrisons: unknown } }>();
    expect(battle.base.layout).toEqual(layout);
    expect(battle.base.garrisons).toEqual(neutralFleet(1, seed));
    t.later(10 * SEC);
    const { result } = (await me.call('POST', `/api/v2/raids/${raid.id}/finish`, { commands: [] })).json<{ result: { stars: number; loot: Record<string, number>; homeAt: string } }>();
    expect(result.stars).toBeGreaterThanOrEqual(1);
    expect(result.loot).toEqual({ ALLOY: 1000, CRYSTAL: 1000, DEUTERIUM: 20 });
    expect(Date.parse(result.homeAt) - t.clock.now().getTime()).toBe(MIN);

    const [base] = await t.db.select().from(v2NeutralBases).where(eq(v2NeutralBases.planetId, small));
    expect(base!.restUntil!.getTime() - t.clock.now().getTime()).toBe(2 * 60 * MIN);
    const before = (await t.view(me)).doc.econ.resources;
    await to(new Date(result.homeAt));
    const after = await t.view(me);
    expect(after.doc.econ.resources.ALLOY).toBeGreaterThan(before.ALLOY);
    // The ones that lived through the battle are home.
    expect(after.doc.army.length).toBeGreaterThan(0);
    expect(after.quickRaids).toBe(2);
    // A new commander's shield is not shortened by it.
    expect((await t.row(me)).shieldUntil).toEqual(shield);
  });

  it('a bigger abandoned base rests twelve hours still', async () => {
    await t.setHome(me, { doc: atKm(5), army: Array.from({ length: 30 }, () => ({ ship: 'SNIPER' as const, level: 4, hpLost: 0 })) });
    const { mission } = await out(next, { fleet: { SNIPER: 30 } });
    await to(mission.arriveAt);
    expect((await fight()).stars).toBeGreaterThanOrEqual(1);
    const [base] = await t.db.select().from(v2NeutralBases).where(eq(v2NeutralBases.planetId, next));
    expect(base!.restUntil!.getTime() - t.clock.now().getTime()).toBe(neutralRestMs(1));
    expect(neutralRestMs(1)).toBe(12 * 60 * MIN);
  });

  it('is counted by the server: battles fought use them up, a fleet that turned back does not', async () => {
    await fought(2);
    await fought(4, 'TURNED');
    expect((await t.view(me)).quickRaids).toBe(1);
    expect((await out(next)).minutes).toBe(1);
  });

  it('flies the usual time once three battles are fought', async () => {
    await fought(3);
    expect((await t.view(me)).quickRaids).toBe(0);
    expect((await out(small)).minutes).toBeGreaterThan(3);
  });

  it('every answer about the base carries the count, so an order does not lose it', async () => {
    await fought(1);
    const answer = await me.call('POST', '/api/v2/base/tutorial', { collected: true });
    expect(answer.statusCode, answer.body).toBe(200);
    expect(answer.json()).toMatchObject({ quickRaids: 2 });
  });

  it('a slower or a faster speed, and a player\'s base, keep the usual time', async () => {
    expect((await out(small, { pace: 1.5 })).minutes).toBeGreaterThan(3);
    await t.db.delete(missions);
    await t.db.delete(units);
    await t.setHome(me, { army: ARMY });
    expect((await out((await t.row(rival)).planetId)).minutes).toBeGreaterThan(3);
  });

  it('recalled on its quick flight, the fleet is home as fast as it had flown and no right is used', async () => {
    const { mission } = await out(small);
    t.later(20 * SEC);
    const back = await me.call('POST', `/api/fleet/${mission.id}/recall`);
    expect(back.statusCode, back.body).toBe(200);
    const [turned] = await t.db.select().from(missions).where(eq(missions.id, mission.id));
    expect(turned!.arriveAt.getTime() - t.clock.now().getTime()).toBe(20 * SEC);
    await to(turned!.arriveAt);
    const view = await t.view(me);
    expect(view.quickRaids).toBe(3);
    expect(view.doc.army).toHaveLength(ARMY.length);
  });

  it('refuses a KM 3 commander at a KM 1 base and spends nothing; the next tier takes them', async () => {
    await t.setHome(me, { doc: atKm(3) });
    const before = await t.view(me);
    const refused = await launch(small);
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: 'TARGET_LOW' });
    expect(await t.db.select().from(missions).where(and(eq(missions.kind, 'attack'), inArray(missions.status, ['in_flight'])))).toHaveLength(0);
    const after = await t.view(me);
    expect(after.doc.econ.resources).toEqual(before.doc.econ.resources);
    expect(after.doc.army).toEqual(before.doc.army);
    expect((await launch(next)).statusCode).toBe(200);
  });

  it('a commander who reaches KM 3 while the fleet flies still fights there', async () => {
    await t.setHome(me, { doc: atKm(2) });
    const { mission } = await out(small);
    await t.setHome(me, { doc: atKm(3) });
    await to(mission.arriveAt);
    expect((await fight()).stars).toBeGreaterThanOrEqual(1);
  });

  it('a raid over a KM 1 base leaves the commander a look at that base, not at a KM 2 one', async () => {
    const { mission } = await out(small);
    await to(mission.arriveAt);
    await fight();
    const layout = templateBase(1, neutralSeed(small));
    const intel = (await me.call('GET', '/api/intel')).json<{ probeReports: { targetPlanetId: string; base?: { km: number; raid?: true; loot: unknown } }[] }>();
    expect(intel.probeReports.find((r) => r.targetPlanetId === small)?.base).toMatchObject({ km: 1, raid: true, loot: neutralLoot(layout, 1, 1).total });
    const seen = await me.call('GET', `/api/v2/scout/${small}`);
    expect(seen.statusCode, seen.body).toBe(200);
    expect(seen.json()).toMatchObject({ km: 1, raid: true });
    expect(seen.json<{ layout: unknown }>().layout).toEqual(JSON.parse(JSON.stringify(scoutLayout(layout))));
  });

  it('a probe reads the KM 1 base as one', async () => {
    await t.setHome(me, { resources: { ALLOY: 1000, CRYSTAL: 1000, DEUTERIUM: 100 } });
    const probed = await me.call('POST', '/api/intel/probe', { originPlanetId: (await t.row(me)).planetId, targetPlanetId: small });
    expect(probed.statusCode, probed.body).toBe(200);
    await to(new Date(Date.parse(probed.json<{ arriveAt: string }>().arriveAt) + SEC));
    await to(new Date(t.clock.now().getTime() + 60 * MIN));
    const intel = (await me.call('GET', '/api/intel')).json<{ probeReports: { targetPlanetId: string; base?: { km: number; loot: unknown } }[] }>();
    const { km, loot } = neutralProbeReport(1, neutralSeed(small), 1);
    expect(intel.probeReports.find((r) => r.targetPlanetId === small)?.base).toMatchObject({ km, loot });
    const view = await me.call('GET', `/api/v2/scout/${small}`);
    expect(view.json<{ km: number; layout: { id: string }[] }>()).toMatchObject({ km: 1, layout: scoutLayout(templateBase(1, neutralSeed(small))).map(({ id }) => ({ id })) });
  });
});
