import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BASE_ASTEROID_ORE_BY_LEVEL, BASE_RULESET_VERSION, asteroidActive, baseProspectorHold, prospectorReturnSpeed, prospectorSpeed, travelExact } from '@astera/rules';
import type { BaseDoc } from '@astera/rules/base2d';
import { asteroidSpawnHours, debrisFields, miningRuns, planets, players, units } from '../src/db/schema.js';
import { asteroidId } from '../src/services/asteroidField.js';
import { minutesSince } from '../src/clock.js';
import { loadMiningSnapshot } from '../src/services/mining.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 G7a (owner 2026-12-03): MINING STAYS AND IS BOUND TO THE BASE. Asteroids cross the base galaxy as they cross the
 * old one, seen by everyone (the telescope is closed), with no pirate lane (closed for now); what a craft digs lands
 * in the base's storages, which take what they have room for.
 */
const withDock = (km = 5, dockLevel = 3) => (doc: BaseDoc): BaseDoc => ({ ...doc,
  econ: { ...doc.econ, buildings: [...doc.econ.buildings.filter((b) => b.type !== 'MINING_DOCK').map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b), { id: 'md', type: 'MINING_DOCK', level: dockLevel }] },
  placed: { ...doc.placed, md: { x: 30, y: 4 } } });
const fieldSchema = z.object({
  asteroids: z.array(z.object({
    id: z.string(),
    level: z.number(),
    ore: z.number(),
    oreRemaining: z.number(),
    isotopeRich: z.boolean(),
    deuteriumShare: z.number().nullable(),
  }).passthrough()),
});

describe('v2 mining', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let me: Commander;
  let planetId: string;
  let seasonId: string;

  beforeEach(async () => {
    t = await v2App();
    me = await t.commander('Miner');
    await me.call('GET', '/api/v2/base');
    planetId = (await t.row(me)).planetId;
    const [world] = await t.db.select().from(planets).where(eq(planets.id, planetId));
    if (!world) throw new Error('no world');
    seasonId = world.seasonId;
    await t.setHome(me, { doc: withDock(5, 2), resources: { ALLOY: 0, CRYSTAL: 0 } });
  });
  afterEach(async () => { await t.close(); });

  const rock = async () => {
    for (let i = 0; i < 200; i++) {
      await t.tick();
      const snapshot = await loadMiningSnapshot(t.db, seasonId, t.clock.now());
      const at = minutesSince(snapshot.startsAt, t.clock.now());
      const usable = snapshot.asteroids.find((a) => asteroidActive(a, at) && a.expiresAt - at > 45);
      if (usable) return asteroidId(snapshot.asteroidKey, usable.index);
      t.later(10 * 60_000);
      // Still playing: an hour counts who was here in it.
      expect((await me.call('GET', '/api/auth/me')).statusCode).toBe(200);
    }
    throw new Error('no asteroid crossed the galaxy');
  };

  it('rocks cross the base galaxy, seen by a commander with no telescope, with no pirate lane', async () => {
    const id = await rock();
    const body = fieldSchema.parse((await me.call('GET', '/api/mining')).json());
    expect(body.asteroids.map((a) => a.id)).toContain(id);
    const hours = await t.db.select().from(asteroidSpawnHours).where(eq(asteroidSpawnHours.seasonId, seasonId));
    expect(hours.length).toBeGreaterThan(0);
    expect(hours.every((h) => h.pirateLane === null)).toBe(true);
  });

  const dig = async () => {
    const sent = await me.call('POST', '/api/mining/launch', { asteroidId: await rock(), craft: 1 });
    expect(sent.statusCode, sent.body).toBe(200);
    for (let i = 0; i < 400; i++) {
      t.later(60_000);
      await t.tick();
      const [run] = await t.db.select().from(miningRuns).where(eq(miningRuns.planetId, planetId));
      if (run?.status === 'done') return run;
    }
    throw new Error('the craft never came home');
  };

  /** G8 is the base season's pace (owner 2026-12-11): the drill flies 3×, laden home at full speed. */
  it('flies the base season’s drill at G8 pace, out and laden home alike', async () => {
    const status = z.object({ craftSpeed: z.number() }).passthrough().parse((await me.call('GET', '/api/mining')).json());
    expect(status.craftSpeed).toBe(prospectorSpeed([], BASE_RULESET_VERSION));
    const sent = await me.call('POST', '/api/mining/launch', { asteroidId: await rock(), craft: 1 });
    expect(sent.statusCode, sent.body).toBe(200);
    const [run] = await t.db.select().from(miningRuns).where(eq(miningRuns.planetId, planetId));
    if (!run) throw new Error('no run');
    const [world] = await t.db.select().from(planets).where(eq(planets.id, planetId));
    if (!world) throw new Error('no world');
    const leg = Math.hypot(run.interceptX - world.x, run.interceptY - world.y, run.interceptZ - world.z);
    const outMinutes = (run.arriveAt.getTime() - run.departAt.getTime()) / 60_000;
    expect(outMinutes).toBeLessThan(travelExact(leg, prospectorSpeed([], 1)));
    for (let i = 0; i < 400; i++) {
      t.later(60_000);
      await t.tick();
      const [now] = await t.db.select().from(miningRuns).where(eq(miningRuns.id, run.id));
      if (now?.homeAt && now.status !== 'outbound') {
        const homeMinutes = (now.homeAt.getTime() - now.arriveAt.getTime()) / 60_000;
        expect(homeMinutes).toBeCloseTo(travelExact(leg, prospectorReturnSpeed([], true, BASE_RULESET_VERSION)), 1);
        return;
      }
    }
    throw new Error('the craft never turned home');
  });

  it('what is dug lands in the base’s storages, and the craft stand at home again', async () => {
    const run = await dig();
    expect(run.minedAlloy + run.minedCrystal).toBeGreaterThan(0);
    const { doc } = await t.view(me);
    expect(doc.econ.resources.ALLOY).toBe(Math.floor(run.minedAlloy));
    expect(doc.econ.resources.CRYSTAL).toBe(Math.floor(run.minedCrystal));
    const [world] = await t.db.select().from(planets).where(eq(planets.id, planetId));
    expect([world?.bufferAlloy, world?.bufferCrystal]).toEqual([0, 0]);
    const [home] = await t.db.select().from(units).where(and(eq(units.planetId, planetId), eq(units.hull, 'PROSPECTOR'), eq(units.location, 'home')));
    expect(home?.count).toBe(1);
  });

  it('a full storage takes nothing more and what stands in it is kept', async () => {
    await t.setHome(me, { resources: { ALLOY: 10_000_000, CRYSTAL: 10_000_000 } });
    await dig();
    const { doc } = await t.view(me);
    expect([doc.econ.resources.ALLOY, doc.econ.resources.CRYSTAL]).toEqual([10_000_000, 10_000_000]);
  });

  it('filters asteroids to each commander’s KM band, spawns fairly across populated bands with v2 ore, and mines isotope rocks without v1 research', async () => {
    // Add a KM 1 commander (Band 1) alongside `me` at KM 5 (Band 3), with Mining Dock lv 3 (hold 12,000).
    const rookie = await t.commander('Rookie');
    await rookie.call('GET', '/api/v2/base');
    await t.setHome(rookie, { doc: withDock(1, 1) });
    await t.setHome(me, { doc: withDock(5, 3), resources: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } });

    // Advance until a Band 1 rock and a Band 3 rock (one of them isotope-rich) are in the sky TOGETHER: the checks below
    // read the field at this moment, so a Band 1 rock seen hours earlier and gone since proves nothing.
    let lv1Id: string | null = null;
    let lv3Id: string | null = null;
    let lv3IsoId: string | null = null;
    for (let i = 0; i < 200 && (!lv1Id || !lv3Id || !lv3IsoId); i++) {
      await t.tick();
      const snapshot = await loadMiningSnapshot(t.db, seasonId, t.clock.now());
      const at = minutesSince(snapshot.startsAt, t.clock.now());
      lv1Id = lv3Id = lv3IsoId = null;
      for (const a of snapshot.asteroids) {
        if (!asteroidActive(a, at) || a.expiresAt - at <= 45) continue;
        if (a.level === 1 && !lv1Id) lv1Id = asteroidId(snapshot.asteroidKey, a.index);
        if (a.level === 3 && !lv3Id) lv3Id = asteroidId(snapshot.asteroidKey, a.index);
        if (a.level === 3 && a.isotopeRich && !lv3IsoId) lv3IsoId = asteroidId(snapshot.asteroidKey, a.index);
      }
      if (!lv1Id || !lv3Id || !lv3IsoId) {
        t.later(15 * 60_000);
        // Being seen keeps a commander in the hour's supply (presence stamps on /api/auth/me).
        for (const who of [me, rookie]) expect((await who.call('GET', '/api/auth/me')).statusCode).toBe(200);
      }
    }
    expect(lv1Id).not.toBeNull();
    expect(lv3Id).not.toBeNull();
    expect(lv3IsoId).not.toBeNull();

    // Verify stored hour weights only populate Band 1 and Band 3 (no wasted Band 2/4/5 rocks).
    const hours = await t.db.select().from(asteroidSpawnHours).where(eq(asteroidSpawnHours.seasonId, seasonId));
    const latest = hours.at(-1)!;
    expect(latest.levelWeights[1]).toBeCloseTo(0.5, 4);
    expect(latest.levelWeights[3]).toBeCloseTo(0.5, 4);
    expect([latest.levelWeights[2], latest.levelWeights[4], latest.levelWeights[5]]).toEqual([0, 0, 0]);
    expect(latest.generation?.oreByLevel).toEqual([...BASE_ASTEROID_ORE_BY_LEVEL]);

    // Rookie (KM 1 -> Band 1) sees ONLY Lv 1 rocks on both /api/mining and /api/mining/field.
    for (const url of ['/api/mining', '/api/mining/field']) {
      const rookieField = fieldSchema.parse((await rookie.call('GET', url)).json());
      expect(rookieField.asteroids.length).toBeGreaterThan(0);
      expect(rookieField.asteroids.every((a) => a.level === 1 && a.ore === BASE_ASTEROID_ORE_BY_LEVEL[1])).toBe(true);
    }

    // `me` (KM 5 -> Band 3) sees ONLY Lv 3 rocks and sees non-zero 4-decimal deuteriumShare on isotope rocks.
    const meField = fieldSchema.parse((await me.call('GET', '/api/mining/field')).json());
    expect(meField.asteroids.length).toBeGreaterThan(0);
    expect(meField.asteroids.every((a) => a.level === 3 && a.ore === BASE_ASTEROID_ORE_BY_LEVEL[3])).toBe(true);
    const isoView = meField.asteroids.find((a) => a.id === lv3IsoId);
    expect(isoView?.deuteriumShare).not.toBeNull();
    expect(isoView!.deuteriumShare!).toBeGreaterThanOrEqual(0.004);
    expect(isoView!.deuteriumShare!).toBeLessThanOrEqual(0.008);

    // Band enforcement: Rookie (KM 1) cannot launch at a Lv 3 rock.
    const crossBand = await rookie.call('POST', '/api/mining/launch', { asteroidId: lv3Id!, craft: 1 });
    expect(crossBand.statusCode, crossBand.body).toBe(404);
    expect(crossBand.json()).toMatchObject({ error: 'ASTEROID_UNAVAILABLE' });

    // Single-craft enforcement: craft: 2 is refused.
    const tooMany = await me.call('POST', '/api/mining/launch', { asteroidId: lv3IsoId!, craft: 2 });
    expect(tooMany.statusCode, tooMany.body).toBe(400);

    // Launch 1 Prospector at the Lv 3 isotope rock without v1 ISOTOPE_SPECTROMETRY research!
    const launched = await me.call('POST', '/api/mining/launch', { asteroidId: lv3IsoId!, craft: 1 });
    expect(launched.statusCode, launched.body).toBe(200);
    expect(launched.json()).toMatchObject({ capacity: baseProspectorHold(3) });

    // Wait for return: brings home 12,000 ore (leaving 18,800 on the 30,800 rock) including non-zero Deuterium!
    let done: typeof miningRuns.$inferSelect | undefined;
    for (let i = 0; i < 400; i++) {
      t.later(60_000);
      await t.tick();
      const [run] = await t.db.select().from(miningRuns).where(eq(miningRuns.planetId, planetId));
      if (run?.status === 'done') { done = run; break; }
    }
    expect(done).toBeDefined();
    expect(Math.round(done!.minedAlloy + done!.minedCrystal + done!.minedDeuterium)).toBe(baseProspectorHold(3));
    expect(done!.minedDeuterium).toBeGreaterThan(0);
  });

  it('keeps cross-band mining targets private in /api/galaxy/traffic, keeps debris harvest closed, and ignores inactive bases in spawn weights', async () => {
    const rookie = await t.commander('Rookie');
    await rookie.call('GET', '/api/v2/base');
    await t.setHome(rookie, { doc: withDock(1, 1) });
    await t.setHome(me, { doc: withDock(5, 3) });

    // Finding 5: mark Rookie inactive (>24 hours ago) before the next asteroid hour opens.
    // Active-only band weighting must give Band 3 weight 1 and Band 1 weight 0.
    const rookiePlanetId = (await t.row(rookie)).planetId;
    const [rookiePlanet] = await t.db.select({ playerId: planets.controllerPlayerId }).from(planets).where(eq(planets.id, rookiePlanetId));
    const [mePlanet] = await t.db.select({ playerId: planets.controllerPlayerId }).from(planets).where(eq(planets.id, planetId));
    t.later(2 * 60 * 60_000);
    await t.db.update(players)
      .set({ lastActiveAt: t.clock.now() })
      .where(eq(players.id, mePlanet!.playerId!));
    await t.db.update(players)
      .set({ lastActiveAt: new Date(t.clock.now().getTime() - 26 * 60 * 60_000) })
      .where(eq(players.id, rookiePlanet!.playerId!));
    await t.tick();
    await t.tick();
    const hours = await t.db.select().from(asteroidSpawnHours).where(eq(asteroidSpawnHours.seasonId, seasonId));
    const latest = hours.at(-1)!;
    expect(latest.levelWeights[3]).toBeCloseTo(1, 4);
    expect(latest.levelWeights[1]).toBe(0);

    // Finding 3: launch `me` (Band 3) at a Lv 3 rock and inspect Rookie's (Band 1) /api/galaxy/traffic.
    // Rookie must NOT see `arrivesAt` (the rock's public race clock) for a rock outside Band 1.
    const lv3Id = await rock();
    const launched = await me.call('POST', '/api/mining/launch', { asteroidId: lv3Id, craft: 1 });
    expect(launched.statusCode, launched.body).toBe(200);
    const runId = z.object({ runId: z.string() }).parse(launched.json()).runId;
    const traffic = z.object({ contacts: z.array(z.object({ id: z.string(), kind: z.string(), arrivesAt: z.string().optional() }).passthrough()) })
      .parse((await rookie.call('GET', '/api/galaxy/traffic')).json());
    const contact = traffic.contacts.find((c) => c.id === runId);
    if (contact) expect(contact.arrivesAt).toBeUndefined();

    // Finding 4 is moot: debris harvest is closed in v2.
    await t.db.update(units).set({ count: 2 }).where(and(eq(units.planetId, planetId), eq(units.hull, 'PROSPECTOR'), eq(units.location, 'home')));
    const [debris] = await t.db.insert(debrisFields).values({
      seasonId,
      planetId,
      x: 500,
      y: 0,
      z: 0,
      alloy: 5_000,
      crystal: 5_000,
      deuterium: 0,
      createdAt: t.clock.now(),
    }).returning();
    const harvestTwo = await me.call('POST', '/api/mining/harvest', { fieldId: debris!.id, craft: 2 });
    // Owner 2026-12-21: debris harvest stays closed in v2 (v2 raids leave no debris); the door answers so, whatever the craft.
    expect(harvestTwo.statusCode, harvestTwo.body).toBe(404);
    expect(harvestTwo.json()).toMatchObject({ error: 'NOT_IN_THIS_GAME' });
  });
});
