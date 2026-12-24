import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BASE_RULESET_VERSION, missionFuel, probeSpeed, travelExact } from '@astera/rules';
import { applyWideHold, capTaken, cargoHold, lootTaken, speedUpGems, type ArmyShip, type BaseDoc } from '@astera/rules/base2d';
import { battleResult, fleetAfterBattle, runBattle, sampleKm5Base, sampleKm5Garrisons } from '@astera/rules/siege2d';
import { missions, planets, v2GemLedger, v2Raids } from '../src/db/schema.js';
import { baseViewSchema, battleViewSchema, replaySchema } from '../../web/src/api/v2Schemas.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

const SEC = 1000;
const MIN = 60 * SEC;

function km5Doc(base: BaseDoc): BaseDoc {
  const items = sampleKm5Base();
  const held = sampleKm5Garrisons();
  return {
    ...base,
    econ: { ...base.econ, buildings: items.filter((i) => i.kind !== 'OBSTACLE').map((i) => ({ id: i.id, type: i.type, level: i.level })) },
    placed: Object.fromEntries(items.map((i) => [i.id, { x: i.x, y: i.y }])),
    obstacles: [],
    army: held.find((g) => g.buildingId === 'fh1')!.ships,
    clanHangar: held.find((g) => g.buildingId === 'ch')!.ships,
  };
}

const ARMY: ArmyShip[] = [
  ...Array.from({ length: 4 }, () => ({ ship: 'SHIELD' as const, level: 2, hpLost: 0 })),
  ...Array.from({ length: 8 }, () => ({ ship: 'SNIPER' as const, level: 2, hpLost: 0 })),
  ...Array.from({ length: 3 }, () => ({ ship: 'BOMBER' as const, level: 2, hpLost: 0 })),
];

describe('v2 research tree & finish research over the API', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;

  beforeEach(async () => {
    t = await v2App();
    atk = await t.commander('Raider');
    def = await t.commander('Keeper');
    await atk.call('GET', '/api/v2/base');
    await def.call('GET', '/api/v2/base');
  });
  afterEach(async () => { await t.close(); });

  it('starts a tree level, finishes it by time or with gems (recording FINISH_RESEARCH in the gem ledger)', async () => {
    await t.setHome(atk, {
      resources: { ALLOY: 200_000, CRYSTAL: 200_000 },
      doc: (doc) => ({
        ...doc,
        econ: {
          ...doc.econ,
          gems: 1_000,
          buildings: [...doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 4 } : b)),
            { id: 'lab', type: 'RESEARCH_LAB', level: 2 }],
        },
        placed: { ...doc.placed, lab: { x: 10, y: 4 } },
      }),
    });

    // A branch node is locked until the trunk holds 4 levels; a bad node id is refused at the boundary
    expect((await atk.call('POST', '/api/v2/lab/node', { node: 'THRUSTERS' })).json()).toMatchObject({ error: 'BRANCH_LOCKED' });
    expect((await atk.call('POST', '/api/v2/lab/node', { node: 'RICH_HEARTHS' })).statusCode).toBe(400);

    // Start level 1
    const startedRes = await atk.call('POST', '/api/v2/lab/node', { node: 'ORE_YIELD' });
    expect(startedRes.statusCode, startedRes.body).toBe(200);
    const started = baseViewSchema.parse(startedRes.json());
    expect(started.doc.researching).toMatchObject({ node: 'ORE_YIELD', toLevel: 1 });

    // Finish level 1 with gems
    const expectedPrice = speedUpGems(2 * 3600);
    const finishedRes = await atk.call('POST', '/api/v2/lab/finish');
    expect(finishedRes.statusCode, finishedRes.body).toBe(200);
    const finished = baseViewSchema.parse(finishedRes.json());
    expect(finished.doc.researching).toBeNull();
    expect(finished.doc.tree).toEqual({ ORE_YIELD: 1 });
    expect(finished.doc.econ.gems).toBe(1_000 - expectedPrice);

    const ledger = await t.db.select().from(v2GemLedger).where(eq(v2GemLedger.accountId, atk.id));
    expect(ledger).toContainEqual(expect.objectContaining({ reason: 'FINISH_RESEARCH', delta: -expectedPrice, balance: 1_000 - expectedPrice }));

    // Refusal when nothing is researching
    expect((await atk.call('POST', '/api/v2/lab/finish')).json()).toMatchObject({ error: 'NOT_RESEARCHING' });

    // Start level 2 and let time finish it
    const step2 = await atk.call('POST', '/api/v2/lab/node', { node: 'ORE_YIELD' });
    expect(step2.statusCode, step2.body).toBe(200);
    t.later(6 * 60 * MIN);
    await t.tick();
    const after = baseViewSchema.parse((await atk.call('GET', '/api/v2/base')).json());
    expect(after.doc.tree).toEqual({ ORE_YIELD: 2 });
    expect(after.doc.researching).toBeNull();
  });

  /** The raider's guns, plate and capsule research; the base's own, its home fleet's among them (owner 2026-12-24). */
  const BOOSTS = { shipDmg: 4, shipHp: 7, fieldMend: 5, homeDmg: 9, homeHp: 10, buildingHp: 7, wallHp: 8, turretDmg: 4, shieldPct: 20 };

  it('battle snapshot carries the base and fleet boosts to battle view, replay and server resolution; WIDE_HOLD pays loot on top', async () => {
    await t.setHome(def, {
      doc: (doc) => ({ ...km5Doc(doc), tree: { HARD_BUILDINGS: 2, BARRIER_POWER: 1, TURRET_FIRE: 1, FORTRESS_SHIELD: 1, SHIP_GUNS: 3, HULL_PLATE: 4 } }),
      resources: { ALLOY: 150_000, CRYSTAL: 150_000 },
    });
    await t.setHome(atk, {
      doc: (doc) => ({ ...doc, research: { SHIELD: 2, SNIPER: 2, BOMBER: 2 }, tree: { THRUSTERS: 1, FUEL_CYCLE: 1, WIDE_HOLD: 2, FIELD_REPAIR: 3, SHIP_GUNS: 1, HULL_PLATE: 2 } }),
      army: ARMY,
      resources: { DEUTERIUM: 200 },
    });
    const atkPlanet = (await t.row(atk)).planetId;
    const defPlanet = (await t.row(def)).planetId;
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, atkPlanet));
    await t.db.update(planets).set({ x: 900, y: 0, z: 0 }).where(eq(planets.id, defPlanet));

    const plainFuel = missionFuel({ SHIELD: 4, SNIPER: 8, BOMBER: 3 }, 900, 2, 'HOSTILE', 1);
    const launched = await atk.call('POST', '/api/fleet/launch', { targetPlanetId: defPlanet, fleet: { SHIELD: 4, SNIPER: 8, BOMBER: 3 } });
    expect(launched.statusCode, launched.body).toBe(200);
    const [outMission] = await t.db.select().from(missions).where(eq(missions.originPlanetId, atkPlanet));
    expect(outMission?.fuelPaid).toBe(Math.ceil((plainFuel * 92) / 100));

    t.clock.set(new Date(launched.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    const raidId = z.array(z.object({ id: z.string() }).passthrough()).parse((await atk.call('GET', '/api/v2/raids')).json())[0]!.id;

    await atk.call('POST', `/api/v2/raids/${raidId}/scout`);
    const commitRes = await atk.call('POST', `/api/v2/raids/${raidId}/commit`, { plan: await t.plan(raidId) });
    expect(commitRes.statusCode, commitRes.body).toBe(200);
    const battle = battleViewSchema.parse(commitRes.json());
    expect(battle.base.boosts).toEqual(BOOSTS);

    const beforeDef = await t.view(def);
    t.later(10 * SEC);
    const doneRes = await atk.call('POST', `/api/v2/raids/${raidId}/finish`, { commands: [{ tick: 90, ships: [0], building: 'cc' }] });
    expect(doneRes.statusCode, doneRes.body).toBe(200);
    const done = doneRes.json<{ result: { survivors: unknown; loot: { ALLOY: number; CRYSTAL: number; DEUTERIUM: number } } }>();

    const [raid] = await t.db.select().from(v2Raids).where(eq(v2Raids.id, raidId));
    expect(raid?.snapshot?.boosts).toEqual(BOOSTS);
    const replay = replaySchema.parse((await atk.call('GET', `/api/v2/raids/${raidId}/replay`)).json());
    expect(replay.boosts).toEqual(BOOSTS);

    // Re-run with boosts to verify exact loot & WIDE_HOLD bonus
    const b = runBattle({ layout: raid!.snapshot!.layout, seed: raid!.seed, fleet: raid!.fleet, held: raid!.snapshot!.garrisons,
      formation: raid!.snapshot!.formation ?? 'STANDARD', boosts: raid!.snapshot!.boosts! }, raid!.commands, null);
    const taken = lootTaken(raid!.snapshot!.loot, battleResult(b).destroyed);
    // What the rocket holds comes home (owner 2026-12-04, L10), +10 % on top for WIDE_HOLD.
    const pad = Math.max(0, ...(await t.view(atk)).doc.econ.buildings.filter((x) => x.type === 'LAUNCH_PAD').map((x) => x.level));
    const expectedPayout = applyWideHold(capTaken(taken, cargoHold(pad)).total, { WIDE_HOLD: 2 });
    expect(done.result.loot).toEqual(expectedPayout);
    // FIELD_REPAIR brings no lost ship back (owner 2026-12-24): the survivors are the battle's own.
    const fought = battleResult(b);
    expect(fought.ships.some((o) => !o.alive)).toBe(true);
    expect(done.result).toMatchObject({ survivors: fleetAfterBattle(raid!.fleet, fought) });
    expect(fleetAfterBattle(raid!.fleet, fought)).toHaveLength(fought.ships.filter((o) => o.alive).length);

    // Defender loses only `taken`, not the WIDE_HOLD bonus
    const afterDef = await t.view(def);
    expect(beforeDef.doc.econ.resources.ALLOY - afterDef.doc.econ.resources.ALLOY).toBeLessThanOrEqual(taken.total.ALLOY);
    const [ret] = await t.db.select().from(missions).where(and(eq(missions.kind, 'return'), eq(missions.status, 'in_flight')));
    expect(ret?.loot).toEqual({ alloy: expectedPayout.ALLOY, crystal: expectedPayout.CRYSTAL, deuterium: expectedPayout.DEUTERIUM });
  });

  it('a raid committed before v4.4 has a snapshot without the new fields: it still loads and settles, by what it stored', async () => {
    await t.setHome(def, { doc: (doc) => ({ ...km5Doc(doc), tree: { SHIP_GUNS: 3, HULL_PLATE: 4 } }), resources: { ALLOY: 150_000, CRYSTAL: 150_000 } });
    await t.setHome(atk, { doc: (doc) => ({ ...doc, research: { SHIELD: 2, SNIPER: 2, BOMBER: 2 }, tree: { FIELD_REPAIR: 3, SHIP_GUNS: 1 } }), army: ARMY, resources: { DEUTERIUM: 200 } });
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, (await t.row(atk)).planetId));
    const defPlanet = (await t.row(def)).planetId;
    await t.db.update(planets).set({ x: 900, y: 0, z: 0 }).where(eq(planets.id, defPlanet));
    const launched = await atk.call('POST', '/api/fleet/launch', { targetPlanetId: defPlanet, fleet: { SHIELD: 4, SNIPER: 8, BOMBER: 3 } });
    expect(launched.statusCode, launched.body).toBe(200);
    t.clock.set(new Date(launched.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    const raidId = z.array(z.object({ id: z.string() }).passthrough()).parse((await atk.call('GET', '/api/v2/raids')).json())[0]!.id;
    await atk.call('POST', `/api/v2/raids/${raidId}/scout`);
    expect((await atk.call('POST', `/api/v2/raids/${raidId}/commit`, { plan: await t.plan(raidId) })).statusCode).toBe(200);
    const [stored] = await t.db.select().from(v2Raids).where(eq(v2Raids.id, raidId));
    const old = { ...stored!.snapshot!, boosts: { shipDmg: 4 } };
    await t.db.update(v2Raids).set({ snapshot: old, engineVersion: 'v4.3' }).where(eq(v2Raids.id, raidId));

    t.later(10 * SEC);
    const done = await atk.call('POST', `/api/v2/raids/${raidId}/finish`, { commands: [] });
    expect(done.statusCode, done.body).toBe(200);
    const [raid] = await t.db.select().from(v2Raids).where(eq(v2Raids.id, raidId));
    expect(raid?.status).toBe('RESOLVED');
    const fought = battleResult(runBattle({ layout: old.layout, seed: raid!.seed, fleet: raid!.fleet, held: old.garrisons, formation: old.formation ?? 'STANDARD', boosts: { shipDmg: 4 } }, raid!.commands, null));
    expect(done.json<{ result: unknown }>().result).toMatchObject({ survivors: fleetAfterBattle(raid!.fleet, fought) });
    expect(replaySchema.parse((await atk.call('GET', `/api/v2/raids/${raidId}/replay`)).json()).replayable).toBe(false);
  });

  it('FAST_PROBE flies faster by its level; the report is never blurred and counts no traps', async () => {
    const defPlanet = (await t.row(def)).planetId;
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, (await t.row(atk)).planetId));
    await t.db.update(planets).set({ x: 2_000, y: 0, z: 0 }).where(eq(planets.id, defPlanet));
    await t.setHome(atk, { resources: { ALLOY: 5_000, CRYSTAL: 5_000 } });
    await t.setHome(def, {
      army: Array.from({ length: 12 }, () => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 })),
      resources: { ALLOY: 40_000, CRYSTAL: 30_000 },
      doc: (doc) => ({
        ...doc,
        econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 't1', type: 'PLASMA_MINE', level: 1 }, { id: 'w1', type: 'ENERGY_WALL', level: 1 }] },
        placed: { ...doc.placed, t1: { x: 30, y: 12 }, w1: { x: 30, y: 14 } },
      }),
    });

    const first = await atk.call('POST', '/api/intel/probe', { targetPlanetId: defPlanet });
    expect(first.statusCode, first.body).toBe(200);
    const plainFlight = first.json<{ flightMinutes: number; arriveAt: string }>();
    expect(plainFlight.flightMinutes).toBeCloseTo(travelExact(2_000, probeSpeed(BASE_RULESET_VERSION)), 5);
    t.clock.set(new Date(Date.parse(plainFlight.arriveAt) + SEC));
    await t.tick();
    // The trip home flies at the base season's probe pace too.
    const [homeLeg] = await t.db.select().from(missions)
      .where(and(eq(missions.originPlanetId, defPlanet), eq(missions.kind, 'probe')));
    expect(homeLeg, 'the probe turned home').toBeDefined();
    expect((homeLeg!.arriveAt.getTime() - homeLeg!.departAt.getTime()) / MIN).toBeCloseTo(travelExact(2_000, probeSpeed(BASE_RULESET_VERSION)), 3);
    t.later(60 * MIN);
    await t.tick();
    const report = (await atk.call('GET', '/api/intel')).json<{ probeReports: { base?: { blurred?: boolean; fleet: Record<string, { low: number; high: number }>; traps?: number } }[] }>().probeReports[0]?.base;
    expect(report?.blurred).toBeUndefined();
    // The fleet at home is a band per type (owner 2026-12-16), holding the true 12.
    expect(Object.keys(report?.fleet ?? {})).toEqual(['SWARM']);
    expect(report?.fleet.SWARM?.low).toBeLessThanOrEqual(12);
    expect(report?.fleet.SWARM?.high).toBeGreaterThanOrEqual(12);
    expect(report?.traps).toBeUndefined();

    await t.setHome(atk, { doc: (doc) => ({ ...doc, tree: { FAST_PROBE: 3 } }), resources: { ALLOY: 5_000, CRYSTAL: 5_000 } });
    const second = await atk.call('POST', '/api/intel/probe', { targetPlanetId: defPlanet });
    expect(second.statusCode, second.body).toBe(200);
    expect(second.json<{ flightMinutes: number }>().flightMinutes).toBeCloseTo(travelExact(2_000, probeSpeed(BASE_RULESET_VERSION) * 1.35), 5);
  });
});
