import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PROBE, missionFuel, travelExact } from '@astera/rules';
import { applyWideHold, deployMask, lootTaken, speedUpGems, type ArmyShip, type BaseDoc } from '@astera/rules/base2d';
import { createSiege, queueDrops, sampleKm5Base, sampleKm5Garrisons, siegeResult, splitCommands, stepSiege, validateDrops } from '@astera/rules/siege2d';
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

describe('v2 specialisation tech & finish research over the API', () => {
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

  it('starts tech research, finishes it by time or with gems (recording FINISH_RESEARCH in the gem ledger)', async () => {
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

    // Step 2 locked before step 1
    expect((await atk.call('POST', '/api/v2/lab/tech', { tech: 'DEEP_VAULTS' })).json()).toMatchObject({ error: 'STEP_LOCKED' });

    // Start step 1
    const startedRes = await atk.call('POST', '/api/v2/lab/tech', { tech: 'RICH_HEARTHS' });
    expect(startedRes.statusCode, startedRes.body).toBe(200);
    const started = baseViewSchema.parse(startedRes.json());
    expect(started.doc.researching).toMatchObject({ tech: 'RICH_HEARTHS' });

    // Finish step 1 with gems
    const expectedPrice = speedUpGems(2 * 3600);
    const finishedRes = await atk.call('POST', '/api/v2/lab/finish');
    expect(finishedRes.statusCode, finishedRes.body).toBe(200);
    const finished = baseViewSchema.parse(finishedRes.json());
    expect(finished.doc.researching).toBeNull();
    expect(finished.doc.techs).toContain('RICH_HEARTHS');
    expect(finished.doc.econ.gems).toBe(1_000 - expectedPrice);

    const ledger = await t.db.select().from(v2GemLedger).where(eq(v2GemLedger.accountId, atk.id));
    expect(ledger).toContainEqual(expect.objectContaining({ reason: 'FINISH_RESEARCH', delta: -expectedPrice, balance: 1_000 - expectedPrice }));

    // Refusal when nothing is researching
    expect((await atk.call('POST', '/api/v2/lab/finish')).json()).toMatchObject({ error: 'NOT_RESEARCHING' });

    // Start step 2 and let time finish it
    const step2 = await atk.call('POST', '/api/v2/lab/tech', { tech: 'DEEP_VAULTS' });
    expect(step2.statusCode, step2.body).toBe(200);
    t.later(8 * 60 * MIN);
    await t.tick();
    const after = baseViewSchema.parse((await atk.call('GET', '/api/v2/base')).json());
    expect(after.doc.techs).toEqual(['RICH_HEARTHS', 'DEEP_VAULTS']);
    expect(after.doc.researching).toBeNull();
  });

  it('battle snapshot carries defender boosts to battle view, replay and server resolution; WIDE_HOLD pays +10 % loot on top', async () => {
    await t.setHome(def, {
      doc: (doc) => ({ ...km5Doc(doc), techs: ['ARMOURED_GUNS', 'HARD_WALLS', 'SWIFT_TAKEOFF'] }),
      resources: { ALLOY: 150_000, CRYSTAL: 150_000 },
    });
    await t.setHome(atk, {
      doc: (doc) => ({ ...doc, research: { SHIELD: 2, SNIPER: 2, BOMBER: 2 }, techs: ['TUNED_ENGINES', 'FUEL_RECOVERY', 'WIDE_HOLD'] }),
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
    expect(outMission?.fuelPaid).toBe(Math.ceil((plainFuel * 80) / 100));

    t.clock.set(new Date(launched.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    const raidId = z.array(z.object({ id: z.string() }).passthrough()).parse((await atk.call('GET', '/api/v2/raids')).json())[0]!.id;

    await atk.call('POST', `/api/v2/raids/${raidId}/scout`);
    const shields = [0, 1, 2, 3].map((i) => ({ tick: i * 3, ship: 'SHIELD', x: 1, y: 17 + i * 2 }));
    const commitRes = await atk.call('POST', `/api/v2/raids/${raidId}/commit`, { drops: shields });
    expect(commitRes.statusCode, commitRes.body).toBe(200);
    const battle = battleViewSchema.parse(commitRes.json());
    expect(battle.base.boosts).toEqual({ gunHp: 1.1, wallHp: 1.15, takeoffTicks: 21 });

    const beforeDef = await t.view(def);
    t.later(10 * SEC);
    const snipers = Array.from({ length: 8 }, (_, i) => ({ tick: 90 + i * 3, ship: 'SNIPER', x: 12 + i * 2, y: 40.5 }));
    const doneRes = await atk.call('POST', `/api/v2/raids/${raidId}/finish`, { drops: snipers });
    expect(doneRes.statusCode, doneRes.body).toBe(200);
    const done = doneRes.json<{ result: { loot: { ALLOY: number; CRYSTAL: number; DEUTERIUM: number } } }>();

    const [raid] = await t.db.select().from(v2Raids).where(eq(v2Raids.id, raidId));
    expect(raid?.snapshot?.boosts).toEqual({ gunHp: 1.1, wallHp: 1.15, takeoffTicks: 21 });
    const replay = replaySchema.parse((await atk.call('GET', `/api/v2/raids/${raidId}/replay`)).json());
    expect(replay.boosts).toEqual({ gunHp: 1.1, wallHp: 1.15, takeoffTicks: 21 });

    // Re-run with boosts to verify exact loot & WIDE_HOLD bonus
    const v = validateDrops(splitCommands(raid!.commands).ships, raid!.fleet, deployMask(raid!.snapshot!.layout));
    if (!v.ok) throw new Error(v.code);
    const s = createSiege({ layout: raid!.snapshot!.layout, seed: raid!.seed, reserve: v.drops.length, garrisons: raid!.snapshot!.garrisons, boosts: raid!.snapshot!.boosts! });
    queueDrops(s, v.drops);
    while (!s.finished) stepSiege(s);
    const taken = lootTaken(raid!.snapshot!.loot, siegeResult(s).destroyed);
    const expectedPayout = applyWideHold(taken.total, ['WIDE_HOLD']);
    expect(done.result.loot).toEqual(expectedPayout);

    // Defender loses only `taken`, not the WIDE_HOLD bonus
    const afterDef = await t.view(def);
    expect(beforeDef.doc.econ.resources.ALLOY - afterDef.doc.econ.resources.ALLOY).toBeLessThanOrEqual(taken.total.ALLOY);
    const [ret] = await t.db.select().from(missions).where(and(eq(missions.kind, 'return'), eq(missions.status, 'in_flight')));
    expect(ret?.loot).toEqual({ alloy: expectedPayout.ALLOY, crystal: expectedPayout.CRYSTAL, deuterium: expectedPayout.DEUTERIUM });
  });

  it('FOG blurs probe reports, KEEN_EYE pierces FOG and reports traps & gates, and FAST_PROBE flies 50 % faster', async () => {
    const defPlanet = (await t.row(def)).planetId;
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, (await t.row(atk)).planetId));
    await t.db.update(planets).set({ x: 2_000, y: 0, z: 0 }).where(eq(planets.id, defPlanet));
    await t.setHome(atk, { resources: { ALLOY: 5_000, CRYSTAL: 5_000 } });
    await t.setHome(def, {
      army: Array.from({ length: 12 }, () => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 })),
      resources: { ALLOY: 40_000, CRYSTAL: 30_000 },
      doc: (doc) => ({
        ...doc,
        techs: ['FOG'],
        gates: ['w1'],
        econ: {
          ...doc.econ,
          buildings: [...doc.econ.buildings,
            { id: 't1', type: 'PLASMA_MINE', level: 1 },
            { id: 'w1', type: 'ENERGY_WALL', level: 1 }],
        },
        placed: { ...doc.placed, t1: { x: 30, y: 12 }, w1: { x: 30, y: 14 } },
      }),
    });

    // Probe without KEEN_EYE -> blurred
    const first = await atk.call('POST', '/api/intel/probe', { targetPlanetId: defPlanet });
    expect(first.statusCode, first.body).toBe(200);
    const plainFlight = first.json<{ flightMinutes: number; arriveAt: string }>();
    expect(plainFlight.flightMinutes).toBeCloseTo(travelExact(2_000, PROBE.speed), 5);
    t.clock.set(new Date(Date.parse(plainFlight.arriveAt) + SEC));
    await t.tick();
    t.later(60 * MIN);
    await t.tick();
    const blurredReport = (await atk.call('GET', '/api/intel')).json<{ probeReports: { base?: { blurred?: boolean; fleet: Record<string, number>; traps?: number } }[] }>().probeReports[0]?.base;
    expect(blurredReport?.blurred).toBe(true);
    expect(blurredReport?.fleet).toEqual({ SWARM: 10 });
    expect(blurredReport?.traps).toBeUndefined();

    // Now give attacker FAST_PROBE + KEEN_EYE -> 50 % faster, unblurred, with traps & gates
    await t.setHome(atk, { doc: (doc) => ({ ...doc, techs: ['FAST_PROBE', 'KEEN_EYE'] }), resources: { ALLOY: 5_000, CRYSTAL: 5_000 } });
    const second = await atk.call('POST', '/api/intel/probe', { targetPlanetId: defPlanet });
    expect(second.statusCode, second.body).toBe(200);
    const fastFlight = second.json<{ flightMinutes: number; arriveAt: string }>();
    expect(fastFlight.flightMinutes).toBeCloseTo(travelExact(2_000, PROBE.speed * 1.5), 5);
    t.clock.set(new Date(Date.parse(fastFlight.arriveAt) + SEC));
    await t.tick();
    t.later(60 * MIN);
    await t.tick();
    const keenReport = (await atk.call('GET', '/api/intel')).json<{ probeReports: { base?: { blurred?: boolean; fleet: Record<string, number>; traps?: number; gates?: number } }[] }>().probeReports[0]?.base;
    expect(keenReport?.blurred).toBeUndefined();
    expect(keenReport?.fleet).toEqual({ SWARM: 12 });
    expect(keenReport?.traps).toBe(1);
    expect(keenReport?.gates).toBe(1);
  });
});
