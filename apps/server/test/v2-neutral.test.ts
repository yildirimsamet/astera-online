import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MULTI_WORLD } from '@astera/rules';
import {
  NEUTRAL_REST_MS,
  V2_STRATEGIC_WEAPONS_ENABLED,
  neutralFleet,
  neutralLoot,
  neutralProbeReport,
  neutralSeed,
  scoutLayout,
  storageCapacity,
  templateBase,
  type ArmyShip,
  type BaseDoc,
} from '@astera/rules/base2d';
import { accounts, buildings, missions, neutralPlanetState, planets, players, scheduledEvents, seasons, units, v2Bases, v2NeutralBases, v2Raids } from '../src/db/schema.js';
import { ensureV2Neutrals, openV2Neutrals } from '../src/services/v2/neutral.js';
import { galaxySchema } from '../../web/src/api/schemas.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * G4: Neutral worlds in a base season are deterministic PvE ready bases.
 * Flight -> orbit -> scout -> live battle -> loot home; >= 1 star puts the world to rest for 12 h
 * and turns other fleets back; 0 stars leaves it open at once; no trophies or shield changes;
 * replay works; concurrent "Saldir" locks so only the first wins; weapons are refused.
 */
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;

const raidSchema = z.object({
  id: z.string(),
  missionId: z.string(),
  role: z.enum(['ATTACKER', 'DEFENDER']),
  status: z.enum(['ORBIT_READY', 'SCOUTING', 'ACTIVE', 'RESOLVED', 'TURNED']),
  planetId: z.string(),
  opponent: z.string(),
  neutral: z.boolean().optional(),
  busy: z.boolean(),
  aborted: z.string().nullable(),
  result: z.object({
    stars: z.number().optional(),
    percent: z.number().optional(),
    loot: z.object({ ALLOY: z.number(), CRYSTAL: z.number(), DEUTERIUM: z.number() }).optional(),
    trophies: z.number().optional(),
    defenderTrophies: z.number().optional(),
    survivors: z.array(z.object({ ship: z.string(), level: z.number(), hpLost: z.number() })).optional(),
    homeAt: z.string().optional(),
  }).nullable(),
}).passthrough();

const scoutSchema = raidSchema.extend({
  base: z.object({
    layout: z.array(z.object({ id: z.string(), kind: z.string(), type: z.string(), x: z.number(), y: z.number(), level: z.number() }).passthrough()),
    loot: z.object({ ALLOY: z.number(), CRYSTAL: z.number(), DEUTERIUM: z.number() }),
    silenced: z.boolean(),
  }),
});

const battleSchema = raidSchema.extend({
  seed: z.number(),
  base: z.object({
    layout: z.array(z.object({ kind: z.string() }).passthrough()),
    garrisons: z.array(z.object({ buildingId: z.string(), ships: z.array(z.object({ ship: z.string(), level: z.number(), hpLost: z.number() })) })),
    silenced: z.boolean(),
    boosts: z.unknown().optional(),
  }),
});

const replaySchema = z.object({
  engineVersion: z.string(),
  replayable: z.boolean(),
  status: z.string(),
  targetName: z.string().optional(),
  neutral: z.boolean().optional(),
  seed: z.number().optional(),
  layout: z.array(z.object({ kind: z.string() }).passthrough()).optional(),
  commands: z.array(z.object({ tick: z.number() }).passthrough()).optional(),
}).passthrough();

const STRONG_ARMY: ArmyShip[] = [
  ...Array.from({ length: 12 }, () => ({ ship: 'SHIELD' as const, level: 4, hpLost: 0 })),
  ...Array.from({ length: 16 }, () => ({ ship: 'BOMBER' as const, level: 4, hpLost: 0 })),
  ...Array.from({ length: 16 }, () => ({ ship: 'SNIPER' as const, level: 4, hpLost: 0 })),
];

const withKmAndLab = (km: number, workshopLevel = 0) => (doc: BaseDoc): BaseDoc => ({
  ...doc,
  research: { SHIELD: 4, BOMBER: 4, SNIPER: 4, SWARM: 4 },
  econ: {
    ...doc.econ,
    buildings: [
      ...doc.econ.buildings.filter((b) => b.type !== 'WEAPONS_WORKSHOP').map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b)),
      ...(workshopLevel > 0 ? [{ id: 'ww', type: 'WEAPONS_WORKSHOP' as const, level: workshopLevel }] : []),
    ],
  },
  placed: { ...doc.placed, ...(workshopLevel > 0 ? { ww: { x: 30, y: 4 } } : {}) },
});

describe('v2 neutral ready bases (PvE)', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let other: Commander;
  let neutralId: string;
  const NEUTRAL_NAME = 'Kestrel-4';

  beforeEach(async () => {
    t = await v2App();
    [atk, other] = [await t.commander('Raider'), await t.commander('Rival')];
    for (const [i, who] of [atk, other].entries()) {
      await who.call('GET', '/api/v2/base');
      await t.db.update(planets).set({ x: i * 500, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
      await t.setHome(who, { doc: withKmAndLab(5, 4), army: STRONG_ARMY, resources: { ALLOY: 10_000, CRYSTAL: 10_000, DEUTERIUM: 10_000 } });
    }
    const [atkPlanet] = await t.db.select({ seasonId: planets.seasonId }).from(planets).where(eq(planets.id, (await t.row(atk)).planetId));
    const [inserted] = await t.db.insert(planets).values({
      seasonId: atkPlanet!.seasonId,
      kind: 'NEUTRAL',
      controllerPlayerId: null,
      name: NEUTRAL_NAME,
      slotIndex: 9999,
      x: 1200,
      y: 0,
      z: 0,
      lastTickAt: t.clock.now(),
    }).returning();
    neutralId = inserted!.id;
    await t.db.insert(neutralPlanetState).values({
      planetId: neutralId,
      tier: 1,
      profileSeed: 12345,
      economyAnchorAt: t.clock.now(),
    });
  });

  afterEach(async () => { await t.close(); });

  const launch = (who: Commander, fleet: Record<string, number>) =>
    who.call('POST', '/api/fleet/launch', { targetPlanetId: neutralId, fleet });
  const arrive = async (arriveAt: string) => { t.clock.set(new Date(arriveAt)); await t.tick(); };
  const raidsOf = async (who: Commander) => z.array(raidSchema).parse((await who.call('GET', '/api/v2/raids')).json());

  it('runs full raid flow: launch -> arrive -> scout -> commit -> finish -> loot home, with no trophies or shield changes', async () => {
    const shieldUntil = new Date(t.clock.now().getTime() + 6 * HOUR);
    await t.db.update(v2Bases).set({ trophies: 320, shieldUntil }).where(eq(v2Bases.accountId, atk.id));

    // Galaxy exposes neutralBase { km: 2, restUntil: null } before raid.
    const galaxyBefore = (await atk.call('GET', '/api/galaxy')).json<{ planets: { id: string; neutralBase?: { km: number; restUntil: string | null } }[] }>();
    const worldBefore = galaxyBefore.planets.find((p) => p.id === neutralId);
    expect(worldBefore?.neutralBase).toEqual({ km: 2, restUntil: null });

    const launched = await launch(atk, { SHIELD: 12, BOMBER: 16, SNIPER: 16 });
    expect(launched.statusCode, launched.body).toBe(200);
    await arrive(launched.json<{ arriveAt: string }>().arriveAt);

    const [inOrbit] = await raidsOf(atk);
    expect(inOrbit).toMatchObject({ role: 'ATTACKER', status: 'ORBIT_READY', planetId: neutralId, opponent: NEUTRAL_NAME, neutral: true, busy: false });

    const scouted = await atk.call('POST', `/api/v2/raids/${inOrbit!.id}/scout`);
    expect(scouted.statusCode, scouted.body).toBe(200);
    const scout = scoutSchema.parse(scouted.json());
    expect(scout.base.silenced).toBe(false);
    expect(scout.base.loot).toEqual(neutralLoot(templateBase(2, neutralSeed(neutralId)), 2, 5).total);

    const committed = await atk.call('POST', `/api/v2/raids/${inOrbit!.id}/commit`, { plan: await t.plan(inOrbit!.id) });
    expect(committed.statusCode, committed.body).toBe(200);
    const battle = battleSchema.parse(committed.json());
    expect(battle.base.silenced).toBe(false);
    expect(battle.base.boosts).toBeUndefined();
    expect(battle.base.garrisons).toEqual(neutralFleet(2, neutralSeed(neutralId)));

    // Attacker's own shield is untouched by committing against a neutral base.
    expect((await t.row(atk)).shieldUntil?.getTime()).toBe(shieldUntil.getTime());

    t.later(10 * SEC);
    const beforeLand = await t.view(atk);
    const finished = await atk.call('POST', `/api/v2/raids/${inOrbit!.id}/finish`, { commands: [] });
    expect(finished.statusCode, finished.body).toBe(200);
    const resolved = raidSchema.parse(finished.json());
    expect(resolved.status).toBe('RESOLVED');
    expect(resolved.neutral).toBe(true);
    expect(resolved.result!.stars!).toBeGreaterThanOrEqual(1);
    expect(resolved.result!.trophies).toBe(0);
    expect(resolved.result!.defenderTrophies).toBe(0);
    expect(resolved.result!.loot!.ALLOY).toBeGreaterThan(0);

    // Trophies and shield unchanged after resolution.
    expect((await t.row(atk)).trophies).toBe(320);
    expect((await t.row(atk)).shieldUntil?.getTime()).toBe(shieldUntil.getTime());

    // Return flight carries loot home and lands it into attacker storage.
    const [home] = await t.db.select().from(missions).where(and(eq(missions.kind, 'return'), eq(missions.status, 'in_flight')));
    expect(home?.loot).toEqual({
      alloy: resolved.result!.loot!.ALLOY,
      crystal: resolved.result!.loot!.CRYSTAL,
      deuterium: resolved.result!.loot!.DEUTERIUM,
    });
    expect(resolved.result!.homeAt).toBe(home!.arriveAt.toISOString());

    t.clock.set(home!.arriveAt);
    await t.tick();
    const afterLand = await t.view(atk);
    const cap = storageCapacity(afterLand.doc.econ);
    expect(afterLand.doc.econ.resources.ALLOY).toBeGreaterThan(beforeLand.doc.econ.resources.ALLOY);
    expect(afterLand.doc.econ.resources.ALLOY).toBe(Math.min(cap.ALLOY, beforeLand.doc.econ.resources.ALLOY + resolved.result!.loot!.ALLOY));

    // Replay works for attacker and stays hidden from strangers.
    const replay = replaySchema.parse((await atk.call('GET', `/api/v2/raids/${inOrbit!.id}/replay`)).json());
    expect(replay).toMatchObject({ replayable: true, status: 'RESOLVED', targetName: NEUTRAL_NAME, neutral: true });
    expect((await other.call('GET', `/api/v2/raids/${inOrbit!.id}/replay`)).statusCode).toBe(404);

    // Battle log includes the neutral raid with world name and neutral flag.
    const log = z.array(raidSchema).parse((await atk.call('GET', '/api/v2/raids/log')).json());
    expect(log[0]).toMatchObject({ id: inOrbit!.id, opponent: NEUTRAL_NAME, neutral: true });

    // Galaxy shows restUntil ~12 h out and neutral state recorded raidsWon = 1.
    const [nb] = await t.db.select().from(v2NeutralBases).where(eq(v2NeutralBases.planetId, neutralId));
    expect(nb?.raidsWon).toBe(1);
    expect(nb?.restUntil).not.toBeNull();
    const galaxyAfter = (await atk.call('GET', '/api/galaxy')).json<{ planets: { id: string; neutralBase?: { km: number; restUntil: string | null } }[] }>();
    expect(galaxyAfter.planets.find((p) => p.id === neutralId)?.neutralBase).toEqual({ km: 2, restUntil: nb!.restUntil!.toISOString() });
  });

  it('rest closes the neutral world for 12 h; while one fleet is on its way nobody else may launch (owner 2026-12-08)', async () => {
    const a = await launch(atk, { SHIELD: 12, BOMBER: 16, SNIPER: 16 });
    expect(a.statusCode, a.body).toBe(200);
    expect((await launch(other, { SHIELD: 1 })).json()).toMatchObject({ error: 'TARGET_UNDER_ATTACK' });
    await arrive(a.json<{ arriveAt: string }>().arriveAt);

    const [raidA] = await raidsOf(atk);
    await atk.call('POST', `/api/v2/raids/${raidA!.id}/scout`);
    await atk.call('POST', `/api/v2/raids/${raidA!.id}/commit`, { plan: await t.plan(raidA!.id) });
    t.later(10 * SEC);
    const done = raidSchema.parse((await atk.call('POST', `/api/v2/raids/${raidA!.id}/finish`, { commands: [] })).json());
    expect(done.result!.stars!).toBeGreaterThanOrEqual(1);

    // New launches are refused while resting.
    const refused = await launch(other, { SHIELD: 1 });
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: 'TARGET_RESTING' });

    // After 12 h rest expires, launching is open again.
    t.later(NEUTRAL_REST_MS + 1000);
    const reopened = await launch(other, { SHIELD: 1 });
    expect(reopened.statusCode, reopened.body).toBe(200);
  });

  it('0 stars leaves the neutral world open at once with no rest', async () => {
    const launched = await launch(atk, { SNIPER: 1 });
    expect(launched.statusCode, launched.body).toBe(200);
    await arrive(launched.json<{ arriveAt: string }>().arriveAt);
    const [raid] = await raidsOf(atk);
    await atk.call('POST', `/api/v2/raids/${raid!.id}/scout`);
    await atk.call('POST', `/api/v2/raids/${raid!.id}/commit`, { plan: await t.plan(raid!.id) });
    t.later(1 * SEC);
    const done = raidSchema.parse((await atk.call('POST', `/api/v2/raids/${raid!.id}/finish`, { commands: [], endTick: 1 })).json());
    expect(done.result!.stars).toBe(0);

    const [nb] = await t.db.select().from(v2NeutralBases).where(eq(v2NeutralBases.planetId, neutralId));
    expect(nb?.restUntil).toBeNull();
    expect(nb?.underAttackRaidId).toBeNull();
    expect(nb?.raidsWon).toBe(0);

    const next = await launch(other, { SHIELD: 1 });
    expect(next.statusCode, next.body).toBe(200);
    // Owner 2026-12-08: giving up in the first 30 s upsets the fleet for an hour, at home again too.
    t.later(20 * MIN);
    await t.tick();
    expect((await launch(atk, { SNIPER: 1 })).json()).toMatchObject({ error: 'FLEET_UPSET' });
  });

  it('pays every haul of a day in full, however many came before it: in the scout and the probe (owner 2026-12-27)', async () => {
    const orbit = async () => {
      const launched = await launch(atk, { SNIPER: 1 });
      expect(launched.statusCode, launched.body).toBe(200);
      await arrive(launched.json<{ arriveAt: string }>().arriveAt);
      return (await raidsOf(atk))[0]!;
    };
    const layout = templateBase(2, neutralSeed(neutralId));
    const first = await orbit();
    expect((await atk.call('POST', `/api/v2/raids/${first.id}/abort`)).statusCode).toBe(200);
    t.later(2 * HOUR);
    await t.tick();
    const [flight] = await t.db.select().from(missions).where(eq(missions.id, first.missionId));
    const [turned] = await t.db.select().from(v2Raids).where(eq(v2Raids.id, first.id));
    const haul = async (hoursAgo: number, alloy: number) => {
      const missionId = randomUUID();
      const at = new Date(t.clock.now().getTime() - hoursAgo * HOUR);
      await t.db.insert(missions).values({ ...flight!, id: missionId });
      await t.db.insert(v2Raids).values({ ...turned!, id: randomUUID(), missionId, status: 'RESOLVED', arrivesAt: at, resolvedAt: at,
        result: { stars: 0, percent: 40, survivors: [], loot: { ALLOY: alloy, CRYSTAL: 0, DEUTERIUM: 0 } } });
    };
    for (const hoursAgo of [1, 2, 3, 4, 5]) await haul(hoursAgo, 900);
    const offer = async (id: string) => scoutSchema.parse((await atk.call('POST', `/api/v2/raids/${id}/scout`)).json()).base.loot;
    const probed = await atk.call('POST', '/api/intel/probe', { originPlanetId: (await t.row(atk)).planetId, targetPlanetId: neutralId });
    t.clock.set(new Date(Date.parse(probed.json<{ arriveAt: string }>().arriveAt) + SEC));
    await t.tick();
    t.later(60 * MIN);
    await t.tick();
    const intel = (await atk.call('GET', '/api/intel')).json<{ probeReports: { targetPlanetId: string; base?: { loot: unknown } }[] }>();
    expect(intel.probeReports.find((r) => r.targetPlanetId === neutralId)?.base?.loot).toEqual(neutralLoot(layout, 2, 5).total);
    expect(await offer((await orbit()).id)).toEqual(neutralLoot(layout, 2, 5).total);

    // Another commander's day is their own.
    const theirs = await other.call('GET', '/api/v2/raids/log');
    expect(theirs.json()).toEqual([]);
    // The galaxy counts the day's fights with one player from the log: every one is in it, however long the log grows.
    for (let i = 0; i < 25; i++) await haul(0.1, 0);
    const log = z.array(raidSchema).parse((await atk.call('GET', '/api/v2/raids/log')).json());
    expect(log.filter((r) => r.neutral && (r.result?.loot?.ALLOY ?? 0) > 0)).toHaveLength(5);
  });

  it('two attackers launching at once: exactly one fleet leaves and the other gets TARGET_UNDER_ATTACK (owner 2026-12-08)', async () => {
    const [a, b] = await Promise.all([launch(atk, { SHIELD: 2 }), launch(other, { SHIELD: 2 })]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    expect((a.statusCode === 409 ? a : b).json()).toMatchObject({ error: 'TARGET_UNDER_ATTACK' });
  });

  it('probes return an unblurred ProbeReport of the template, and strategic weapons against neutrals are refused', async () => {
    const originId = (await t.row(atk)).planetId;
    const probed = await atk.call('POST', '/api/intel/probe', { originPlanetId: originId, targetPlanetId: neutralId });
    expect(probed.statusCode, probed.body).toBe(200);
    // Outbound probe reaches the target, then returns home to deliver the report.
    t.clock.set(new Date(Date.parse(probed.json<{ arriveAt: string }>().arriveAt) + SEC));
    await t.tick();
    t.later(60 * MIN);
    await t.tick();
    const intel = (await atk.call('GET', '/api/intel')).json<{ probeReports: { targetPlanetId: string; base?: unknown }[] }>();
    const report = intel.probeReports.find((r) => r.targetPlanetId === neutralId);
    // The fleet is read as a band per type (owner 2026-12-16); the rest is the template's, and its layout is kept.
    const { fleet, ...rest } = neutralProbeReport(2, neutralSeed(neutralId), 5);
    expect(report?.base).toMatchObject({ ...rest, scouted: true });
    const bands = z.object({ fleet: z.record(z.string(), z.object({ low: z.number(), high: z.number() })) }).parse(report?.base).fleet;
    expect(Object.keys(bands).sort()).toEqual(Object.keys(fleet).sort());
    for (const [ship, count] of Object.entries(fleet)) {
      expect(bands[ship]!.low).toBeLessThanOrEqual(count);
      expect(bands[ship]!.high).toBeGreaterThanOrEqual(count);
    }
    const scoutView = await atk.call('GET', `/api/v2/scout/${neutralId}`);
    expect(scoutView.statusCode, scoutView.body).toBe(200);
    expect(scoutView.json<{ layout: { id: string }[] }>().layout.map((i) => i.id))
      .toEqual(scoutLayout(templateBase(2, neutralSeed(neutralId))).map((i) => i.id));

    // Death Star and Radiation Bomb against a neutral world in a base season are refused.
    const expectedStatus = V2_STRATEGIC_WEAPONS_ENABLED ? 409 : 403;
    const expectedError = V2_STRATEGIC_WEAPONS_ENABLED ? 'NOT_A_TARGET' : 'STRATEGIC_DISABLED';
    const ds = await atk.call('POST', '/api/death-star/launch', { originPlanetId: originId, targetPlanetId: neutralId });
    expect(ds.statusCode).toBe(expectedStatus);
    expect(ds.json()).toMatchObject({ error: expectedError });
    const bomb = await t.app.inject({
      method: 'POST',
      url: '/api/radiation-bombs/launch',
      headers: { ...atk.headers, 'idempotency-key': randomUUID() },
      payload: { originPlanetId: originId, level: 1, target: { kind: 'PLANET', id: neutralId } },
    });
    expect(bomb.statusCode).toBe(expectedStatus);
    expect(bomb.json()).toMatchObject({ error: expectedError });
  });
});

describe('v2 dynamic neutral base seeding', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  beforeEach(async () => { t = await v2App(); });
  afterEach(async () => { await t.close(); });

  const tierCounts = async (seasonId: string) => {
    const rows = await t.db.select({ tier: neutralPlanetState.tier, slot: planets.slotIndex, id: planets.id })
      .from(planets)
      .innerJoin(neutralPlanetState, eq(neutralPlanetState.planetId, planets.id))
      .where(and(eq(planets.seasonId, seasonId), eq(planets.kind, 'NEUTRAL')));
    const counts = { 0: 0, 1: 0, 2: 0, 3: 0 };
    const slots = new Set<number>();
    for (const row of rows) {
      counts[row.tier as 0 | 1 | 2 | 3] += 1;
      slots.add(row.slot);
    }
    return { counts, total: rows.length, uniqueSlots: slots.size, ids: rows.map((r) => r.id) };
  };

  it('opens a fresh v2 galaxy with 41 neutral bases (15 KM 1 / 15 T1 / 8 T2 / 3 T3) and zero v1 units/buildings/reinforce events', async () => {
    const first = await t.commander('Pioneer');
    expect((await first.call('GET', '/api/v2/base')).statusCode).toBe(200);
    const [season] = await t.db.select().from(seasons).limit(1);
    const stats = await tierCounts(season!.id);
    expect(stats.counts).toEqual({ 0: 15, 1: 15, 2: 8, 3: 3 });
    expect(stats.total).toBe(41);
    expect(stats.uniqueSlots).toBe(41);

    // No v1 units, buildings or neutral_reinforce events are inserted for v2 neutral bases.
    const neutralEvents = await t.db.select().from(scheduledEvents).where(eq(scheduledEvents.kind, 'neutral_reinforce'));
    expect(neutralEvents).toHaveLength(0);
    const neutralUnits = await t.db.select().from(units);
    expect(neutralUnits).toHaveLength(0);
    const neutralBuildings = await t.db.select({ planetId: buildings.planetId }).from(buildings)
      .innerJoin(planets, eq(planets.id, buildings.planetId))
      .where(eq(planets.kind, 'NEUTRAL'));
    expect(neutralBuildings).toHaveLength(0);

    // Every seeded neutral is visible on /api/galaxy with its v2 neutralBase metadata (km 1 / 2 / 5 / 7).
    const galaxy = (await first.call('GET', '/api/galaxy')).json<{
      planets: { kind: string; neutralBase?: { km: number; restUntil: string | null } }[];
    }>();
    const mapNeutrals = galaxy.planets.filter((p) => p.kind === 'NEUTRAL');
    expect(mapNeutrals).toHaveLength(41);
    expect(mapNeutrals.filter((p) => p.neutralBase?.km === 1)).toHaveLength(15);
    expect(mapNeutrals.filter((p) => p.neutralBase?.km === 2)).toHaveLength(15);
    expect(mapNeutrals.filter((p) => p.neutralBase?.km === 5)).toHaveLength(8);
    expect(mapNeutrals.filter((p) => p.neutralBase?.km === 7)).toHaveLength(3);
  });

  /** An installed client knows tiers 1–3 only: a 0 anywhere in the answer and its galaxy never opens (owner 2026-12-26). */
  it('an installed client still opens a galaxy with KM 1 bases: tier 0 never leaves the server, the level is in neutralBase', async () => {
    const who = await t.commander('Pioneer');
    await who.call('GET', '/api/v2/base');
    const answer = await who.call('GET', '/api/galaxy');
    const small = galaxySchema.parse(answer.json()).planets.filter((p) => p.neutralBase?.km === 1);
    expect(small).toHaveLength(15);
    for (const world of small) {
      expect(world.controller).toEqual({ kind: 'NEUTRAL', tier: 1 });
      expect(world.neutral?.tier).toBe(1);
      expect(world.name).toMatch(/^Neutral T1-1\d\d$/);
      expect(world.owner).toBe('Neutral T1');
    }
    expect(answer.body).not.toMatch(/"tier":0|Neutral T0/);
  });

  /** The galaxy as it stood before the KM 1 bases, but for the first `keep` of them. */
  const removeSmallest = async (keep = 0) => {
    const small = await t.db.select({ id: neutralPlanetState.planetId }).from(neutralPlanetState)
      .innerJoin(planets, eq(planets.id, neutralPlanetState.planetId))
      .where(eq(neutralPlanetState.tier, 0)).orderBy(planets.slotIndex);
    const gone = small.slice(keep).map((row) => row.id);
    await t.db.delete(neutralPlanetState).where(inArray(neutralPlanetState.planetId, gone));
    await t.db.delete(planets).where(inArray(planets.id, gone));
  };

  /**
   * Releases are rolled: an API from before the KM 1 bases serves the same galaxy for minutes, and it cannot read one. So
   * seating never puts the first one into a running galaxy; the operator does, once every API is new (`season open-neutrals`).
   */
  describe('the first KM 1 bases of a running galaxy', () => {
    const seat = async (name: string) => {
      expect((await (await t.commander(name)).call('GET', '/api/v2/base')).statusCode).toBe(200);
    };
    /** 100 commanders after the next one sits down, which asks for 15 / 25 / 12 / 5. */
    const runningGalaxy = async (smallest: number) => {
      await seat('Pioneer');
      const [season] = await t.db.select().from(seasons).limit(1);
      await removeSmallest(smallest);
      await addFakePlayers(season!.id, 99);
      return season!.id;
    };

    it('a new galaxy opens all four sizes when its first commander is seated', async () => {
      await seat('Pioneer');
      const [season] = await t.db.select().from(seasons).limit(1);
      expect((await tierCounts(season!.id)).counts).toEqual({ 0: 15, 1: 15, 2: 8, 3: 3 });
    });

    it('seating in a running galaxy without one leaves them closed and still tops up the other three sizes', async () => {
      const seasonId = await runningGalaxy(0);
      await seat('Second');
      expect((await tierCounts(seasonId)).counts).toEqual({ 0: 0, 1: 25, 2: 12, 3: 5 });
    });

    it('seating in a running galaxy that has at least one tops up all four sizes', async () => {
      const seasonId = await runningGalaxy(1);
      await seat('Second');
      expect((await tierCounts(seasonId)).counts).toEqual({ 0: 15, 1: 25, 2: 12, 3: 5 });
    });

    it('the command opens them after seating has left them closed, and the next seating goes on from there', async () => {
      const seasonId = await runningGalaxy(0);
      await seat('Second');
      const small = { seasonId, opened: { 0: 15, 1: 0, 2: 0, 3: 0 } };
      expect(await openV2Neutrals(t.db, t.clock, false)).toEqual([small]);
      expect((await tierCounts(seasonId)).counts[0]).toBe(0);
      expect(await openV2Neutrals(t.db, t.clock, true)).toEqual([small]);
      expect((await tierCounts(seasonId)).counts).toEqual({ 0: 15, 1: 25, 2: 12, 3: 5 });
      await seat('Third');
      expect((await tierCounts(seasonId)).counts).toEqual({ 0: 16, 1: 26, 2: 13, 3: 6 });
    });
  });

  it('a galaxy of 36 bases gets 15 more and nothing else moves; asking again opens nothing', async () => {
    const who = await t.commander('Pioneer');
    await who.call('GET', '/api/v2/base');
    const [season] = await t.db.select().from(seasons).limit(1);
    await addFakePlayers(season!.id, 81);
    await t.db.transaction((tx) => ensureV2Neutrals(tx, season!, t.clock.now()));
    await removeSmallest();
    const worlds = () => t.db.select({ id: planets.id, name: planets.name, slot: planets.slotIndex, x: planets.x, tier: neutralPlanetState.tier }).from(planets)
      .innerJoin(neutralPlanetState, eq(neutralPlanetState.planetId, planets.id)).orderBy(planets.slotIndex);
    const before = await worlds();
    expect(before).toHaveLength(36);

    // The release's own command: a look first, then the bases, then nothing more to do.
    expect(await openV2Neutrals(t.db, t.clock, false)).toEqual([{ seasonId: season!.id, opened: { 0: 15, 1: 0, 2: 0, 3: 0 } }]);
    expect(await worlds()).toEqual(before);
    expect(await openV2Neutrals(t.db, t.clock, true)).toEqual([{ seasonId: season!.id, opened: { 0: 15, 1: 0, 2: 0, 3: 0 } }]);
    const after = await worlds();
    expect(after.filter((w) => w.tier !== 0)).toEqual(before);
    const added = after.filter((w) => w.tier === 0);
    expect(added.map((w) => w.name).sort()).toEqual(Array.from({ length: 15 }, (_, i) => `Neutral T1-${String(101 + i)}`));
    expect(added.every((w) => w.slot >= MULTI_WORLD.capitalSlots && w.slot < MULTI_WORLD.capitalSlots + MULTI_WORLD.botSlots)).toBe(true);
    expect(await openV2Neutrals(t.db, t.clock, true)).toEqual([{ seasonId: season!.id, opened: { 0: 0, 1: 0, 2: 0, 3: 0 } }]);
    expect(await worlds()).toEqual(after);
  });

  const addFakePlayers = async (seasonId: string, targetTotal: number) => {
    const now = t.clock.now();
    const existing = await t.db.select({ id: players.id }).from(players).where(eq(players.seasonId, seasonId));
    const missing = targetTotal - existing.length;
    if (missing <= 0) return;
    const newAccounts = await t.db.insert(accounts).values(Array.from({ length: missing }, (_, i) => {
      const name = `cmdr_${String(existing.length + i)}`;
      return { username: name, displayName: name, passwordHash: 'x' };
    })).returning({ id: accounts.id, displayName: accounts.displayName });
    await t.db.insert(players).values(newAccounts.map((a) => ({
      accountId: a.id, seasonId, name: a.displayName, joinedAt: now, lastSeenAt: now, lastActiveAt: now,
    })));
  };

  it('scales neutrals dynamically with player count (41 -> 57 -> 170 cap), idempotently and without slot collisions', async () => {
    const first = await t.commander('Pioneer');
    expect((await first.call('GET', '/api/v2/base')).statusCode).toBe(200);
    const [season] = await t.db.select().from(seasons).limit(1);
    const now = t.clock.now();

    // 100 players -> 15 KM 1 / 25 T1 / 12 T2 / 5 T3 = 57
    await addFakePlayers(season!.id, 100);
    const opened100 = await t.db.transaction((tx) => ensureV2Neutrals(tx, season!, now));
    expect(opened100).toEqual({ 0: 0, 1: 10, 2: 4, 3: 2 });
    const stats100 = await tierCounts(season!.id);
    expect(stats100.counts).toEqual({ 0: 15, 1: 25, 2: 12, 3: 5 });
    expect(stats100.uniqueSlots).toBe(57);

    // Calling again at the same player count is a no-op.
    expect(await t.db.transaction((tx) => ensureV2Neutrals(tx, season!, now))).toEqual({ 0: 0, 1: 0, 2: 0, 3: 0 });

    // 320 players -> capped at 40 KM 1 / 76 T1 / 38 T2 / 16 T3 = 170
    await addFakePlayers(season!.id, 320);
    await t.db.transaction((tx) => ensureV2Neutrals(tx, season!, now));
    const stats320 = await tierCounts(season!.id);
    expect(stats320.counts).toEqual({ 0: 40, 1: 76, 2: 38, 3: 16 });
    expect(stats320.total).toBe(170);
    expect(stats320.uniqueSlots).toBe(170);

    // Even beyond 500 players, never exceeds the 170 cap.
    await addFakePlayers(season!.id, 500);
    expect(await t.db.transaction((tx) => ensureV2Neutrals(tx, season!, now))).toEqual({ 0: 0, 1: 0, 2: 0, 3: 0 });
    expect((await tierCounts(season!.id)).total).toBe(170);
  });
});
