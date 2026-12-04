import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  NEUTRAL_REST_MS,
  deployMask,
  neutralFleet,
  neutralKm,
  neutralLoot,
  neutralProbeReport,
  neutralSeed,
  storageCapacity,
  templateBase,
  type ArmyShip,
  type BaseDoc,
} from '@astera/rules/base2d';
import { missions, neutralPlanetState, planets, v2Bases, v2NeutralBases, v2Raids } from '../src/db/schema.js';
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

/** Pick `count` legal drop points on the deployable ring around the base. */
function legalDrops(planetId: string, tier: 1 | 2 | 3, ships: { ship: ArmyShip['ship']; count: number }[]) {
  const layout = templateBase(neutralKm(tier), neutralSeed(planetId));
  const mask = deployMask(layout);
  const spots: { x: number; y: number }[] = [];
  for (let y = 1; y < 41; y += 2) {
    for (let x = 1; x < 41; x += 2) {
      if (mask[y * 42 + x] === 0) spots.push({ x: x + 0.5, y: y + 0.5 });
    }
  }
  const drops: { tick: number; ship: ArmyShip['ship']; x: number; y: number }[] = [];
  let idx = 0;
  for (const { ship, count } of ships) {
    for (let i = 0; i < count; i++) {
      const spot = spots[idx % spots.length]!;
      drops.push({ tick: idx * 2, ship, x: spot.x, y: spot.y });
      idx++;
    }
  }
  return drops;
}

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

    // Galaxy exposes neutralBase { km: 3, restUntil: null } before raid.
    const galaxyBefore = (await atk.call('GET', '/api/galaxy')).json<{ planets: { id: string; neutralBase?: { km: number; restUntil: string | null } }[] }>();
    const worldBefore = galaxyBefore.planets.find((p) => p.id === neutralId);
    expect(worldBefore?.neutralBase).toEqual({ km: 3, restUntil: null });

    const launched = await launch(atk, { SHIELD: 12, BOMBER: 16, SNIPER: 16 });
    expect(launched.statusCode, launched.body).toBe(200);
    await arrive(launched.json<{ arriveAt: string }>().arriveAt);

    const [inOrbit] = await raidsOf(atk);
    expect(inOrbit).toMatchObject({ role: 'ATTACKER', status: 'ORBIT_READY', planetId: neutralId, opponent: NEUTRAL_NAME, neutral: true, busy: false });

    const scouted = await atk.call('POST', `/api/v2/raids/${inOrbit!.id}/scout`);
    expect(scouted.statusCode, scouted.body).toBe(200);
    const scout = scoutSchema.parse(scouted.json());
    expect(scout.base.silenced).toBe(false);
    expect(scout.base.loot).toEqual(neutralLoot(templateBase(3, neutralSeed(neutralId)), 3, 5).total);

    const drops = legalDrops(neutralId, 1, [{ ship: 'SHIELD', count: 12 }, { ship: 'BOMBER', count: 16 }, { ship: 'SNIPER', count: 16 }]);
    const committed = await atk.call('POST', `/api/v2/raids/${inOrbit!.id}/commit`, { drops: drops.slice(0, 4) });
    expect(committed.statusCode, committed.body).toBe(200);
    const battle = battleSchema.parse(committed.json());
    expect(battle.base.silenced).toBe(false);
    expect(battle.base.boosts).toBeUndefined();
    expect(battle.base.garrisons).toEqual(neutralFleet(3, neutralSeed(neutralId)));

    // Attacker's own shield is untouched by committing against a neutral base.
    expect((await t.row(atk)).shieldUntil?.getTime()).toBe(shieldUntil.getTime());

    t.later(10 * SEC);
    const beforeLand = await t.view(atk);
    const finished = await atk.call('POST', `/api/v2/raids/${inOrbit!.id}/finish`, { drops: drops.slice(4) });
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
    expect(galaxyAfter.planets.find((p) => p.id === neutralId)?.neutralBase).toEqual({ km: 3, restUntil: nb!.restUntil!.toISOString() });
  });

  it('rest closes the neutral world for 12 h and turns back a second fleet waiting or flying', async () => {
    const flier = await t.commander('Flier');
    await flier.call('GET', '/api/v2/base');
    await t.db.update(planets).set({ x: 5000, y: 0, z: 0 }).where(eq(planets.id, (await t.row(flier)).planetId));
    await t.setHome(flier, { doc: withKmAndLab(5), army: [{ ship: 'SHIELD', level: 4, hpLost: 0 }], resources: { ALLOY: 10_000, CRYSTAL: 10_000, DEUTERIUM: 10_000 } });

    const a = await launch(atk, { SHIELD: 12, BOMBER: 16, SNIPER: 16 });
    const b = await launch(other, { SHIELD: 1 });
    const c = await launch(flier, { SHIELD: 1 });
    expect(a.statusCode, a.body).toBe(200);
    expect(b.statusCode, b.body).toBe(200);
    expect(c.statusCode, c.body).toBe(200);
    const aAt = Date.parse(a.json<{ arriveAt: string }>().arriveAt);
    const bAt = Date.parse(b.json<{ arriveAt: string }>().arriveAt);
    await arrive(new Date(Math.max(aAt, bAt)).toISOString());

    const [raidA] = await raidsOf(atk);
    const drops = legalDrops(neutralId, 1, [{ ship: 'SHIELD', count: 12 }, { ship: 'BOMBER', count: 16 }, { ship: 'SNIPER', count: 16 }]);
    await atk.call('POST', `/api/v2/raids/${raidA!.id}/scout`);
    await atk.call('POST', `/api/v2/raids/${raidA!.id}/commit`, { drops: drops.slice(0, 4) });
    t.later(10 * SEC);
    const done = raidSchema.parse((await atk.call('POST', `/api/v2/raids/${raidA!.id}/finish`, { drops: drops.slice(4) })).json());
    expect(done.result!.stars!).toBeGreaterThanOrEqual(1);

    // Waiting second fleet was turned home with RESTING, and in-flight third fleet was recalled.
    const [turned] = await t.db.select().from(v2Raids).where(eq(v2Raids.attackerAccountId, other.id));
    expect(turned).toMatchObject({ status: 'TURNED', result: { aborted: 'RESTING' } });
    const [recalled] = await t.db.select().from(missions).where(and(eq(missions.kind, 'attack'), eq(missions.status, 'in_flight')));
    expect(recalled?.recalledAt).not.toBeNull();

    // Let other's turned-back return flight land so other has no committed fleet on this target.
    const [otherHome] = await t.db.select().from(missions)
      .where(and(eq(missions.kind, 'return'), eq(missions.status, 'in_flight'), eq(missions.targetPlanetId, (await t.row(other)).planetId)));
    expect(otherHome).toBeDefined();
    t.clock.set(otherHome!.arriveAt);
    await t.tick();
    expect((await t.view(other)).doc.army).toHaveLength(STRONG_ARMY.length);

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
    const [drop] = legalDrops(neutralId, 1, [{ ship: 'SNIPER', count: 1 }]);
    await atk.call('POST', `/api/v2/raids/${raid!.id}/scout`);
    await atk.call('POST', `/api/v2/raids/${raid!.id}/commit`, { drops: [drop!] });
    t.later(1 * SEC);
    const done = raidSchema.parse((await atk.call('POST', `/api/v2/raids/${raid!.id}/finish`, { drops: [], endTick: 1 })).json());
    expect(done.result!.stars).toBe(0);

    const [nb] = await t.db.select().from(v2NeutralBases).where(eq(v2NeutralBases.planetId, neutralId));
    expect(nb?.restUntil).toBeNull();
    expect(nb?.underAttackRaidId).toBeNull();
    expect(nb?.raidsWon).toBe(0);

    const next = await launch(other, { SHIELD: 1 });
    expect(next.statusCode, next.body).toBe(200);
  });

  it('two attackers pressing Saldir concurrently: exactly one wins the lock and the other gets TARGET_BUSY', async () => {
    const a = await launch(atk, { SHIELD: 2 });
    const b = await launch(other, { SHIELD: 2 });
    const aAt = Date.parse(a.json<{ arriveAt: string }>().arriveAt);
    const bAt = Date.parse(b.json<{ arriveAt: string }>().arriveAt);
    await arrive(new Date(Math.max(aAt, bAt)).toISOString());

    const [raidA] = await raidsOf(atk);
    const [raidB] = await raidsOf(other);
    const [resA, resB] = await Promise.all([
      atk.call('POST', `/api/v2/raids/${raidA!.id}/scout`),
      other.call('POST', `/api/v2/raids/${raidB!.id}/scout`),
    ]);
    const codes = [resA.statusCode, resB.statusCode].sort();
    expect(codes).toEqual([200, 409]);
    const loser = resA.statusCode === 409 ? resA : resB;
    expect(loser.json()).toMatchObject({ error: 'TARGET_BUSY' });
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
    expect(report?.base).toEqual(neutralProbeReport(3, neutralSeed(neutralId), 5));

    // Death Star and Radiation Bomb against a neutral world in a base season remain refused (NOT_A_TARGET).
    const ds = await atk.call('POST', '/api/death-star/launch', { originPlanetId: originId, targetPlanetId: neutralId });
    expect(ds.statusCode).toBe(409);
    expect(ds.json()).toMatchObject({ error: 'NOT_A_TARGET' });
    const bomb = await t.app.inject({
      method: 'POST',
      url: '/api/radiation-bombs/launch',
      headers: { ...atk.headers, 'idempotency-key': randomUUID() },
      payload: { originPlanetId: originId, level: 1, target: { kind: 'PLANET', id: neutralId } },
    });
    expect(bomb.statusCode).toBe(409);
    expect(bomb.json()).toMatchObject({ error: 'NOT_A_TARGET' });
  });
});
