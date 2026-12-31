import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BASE_RULESET_VERSION, PROBE_DEFENCE, detectChance, probeAccuracy, probeCatchChance, probeCatchRoll, probeCostFor, radarContactRange } from '@astera/rules';
import type { ArmyShip, BaseDoc } from '@astera/rules/base2d';
import { missions, planets, probeBatteries, probeReports, scanEvents, scheduledEvents } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 G6 (owner 2026-12-03): the radar and the probe battery are base buildings, levelled there. The Radar Station's
 * level is the world's radar (no Uplink in a base season); the Probe Battery's is the world's battery, full when built.
 */
const ARMY: ArmyShip[] = Array.from({ length: 4 }, () => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 }));
const pendingSchema = z.object({ pending: z.array(z.object({ kind: z.string() }).passthrough()) });
const galaxySchema = z.object({ sensors: z.array(z.object({ planetId: z.string(), detect: z.number() }).passthrough()) });

const withSensors = (radar: number, battery: number) => (doc: BaseDoc): BaseDoc => ({ ...doc,
  econ: { ...doc.econ, buildings: [...doc.econ.buildings.filter((b) => b.type !== 'RADAR_STATION' && b.type !== 'PROBE_BATTERY')
    .map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: 7 } : b),
  { id: 'rs', type: 'RADAR_STATION', level: radar }, { id: 'pb', type: 'PROBE_BATTERY', level: battery }] },
  placed: { ...doc.placed, rs: { x: 30, y: 4 }, pb: { x: 30, y: 9 } } });

const withYard = (level: number) => (doc: BaseDoc): BaseDoc => ({ ...doc,
  econ: { ...doc.econ, buildings: [...doc.econ.buildings.filter((b) => b.type !== 'SHIPYARD').map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: 7 } : b),
    { id: 'sy', type: 'SHIPYARD', level }] }, placed: { ...doc.placed, sy: { x: 30, y: 4 } } });

describe('v2 radar station and probe battery', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;
  let defPlanet: string;

  beforeEach(async () => {
    t = await v2App();
    atk = await t.commander('Raider');
    def = await t.commander('Keeper');
    await atk.call('GET', '/api/v2/base');
    await def.call('GET', '/api/v2/base');
    await t.setHome(atk, { army: ARMY, resources: { DEUTERIUM: 200 } });
    defPlanet = (await t.row(def)).planetId;
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, (await t.row(atk)).planetId));
    await t.db.update(planets).set({ x: 2_000, y: 0, z: 0 }).where(eq(planets.id, defPlanet));
  });
  afterEach(async () => { await t.close(); });

  /** The probe in flight takes an id whose roll falls between the two chances. */
  const rollBetween = async (missionId: string, low: number, high: number) => {
    let id = randomUUID();
    while (probeCatchRoll(id) < low || probeCatchRoll(id) >= high) id = randomUUID();
    await t.db.update(missions).set({ id }).where(eq(missions.id, missionId));
    await t.db.update(scheduledEvents).set({ refId: id }).where(eq(scheduledEvents.refId, missionId));
  };
  const sensor = async () => galaxySchema.parse((await def.call('GET', '/api/galaxy')).json()).sensors.find((s) => s.planetId === defPlanet);
  const battery = async () => (await t.db.select().from(probeBatteries).where(eq(probeBatteries.planetId, defPlanet)))[0];

  it('the Radar Station’s level is the world’s radar, with no uplink', async () => {
    expect((await sensor())?.detect).toBe(0);
    await t.setHome(def, { doc: withSensors(3, 0) });
    expect((await sensor())?.detect).toBe(radarContactRange(3));
    await t.setHome(def, { doc: withSensors(5, 0) });
    expect((await sensor())?.detect).toBe(radarContactRange(5));
  });

  it('the Probe Battery stands at its level, full; a level up adds its new charges', async () => {
    await t.setHome(def, { doc: withSensors(3, 0) });
    expect(await battery()).toBeUndefined();
    await t.setHome(def, { doc: withSensors(3, 1) });
    expect(await battery()).toMatchObject({ level: 1, charges: PROBE_DEFENCE.levels[0].capacity });
    await t.setHome(def, { doc: withSensors(4, 2) });
    expect(await battery()).toMatchObject({ level: 2, charges: PROBE_DEFENCE.levels[1].capacity });
  });

  /** Owner 2026-12-11: the battery works in v2. Its shot is a `probe_defence` event, which the v2 worker must take. */
  it('the Probe Battery shoots at a probe on its approach: a charge is spent and the event resolves', async () => {
    await t.setHome(atk, { army: ARMY, resources: { ALLOY: 5_000, CRYSTAL: 5_000, DEUTERIUM: 200 } });
    await t.setHome(def, { doc: withSensors(3, 4) });
    const full = (await battery())?.charges;
    expect(full).toBeGreaterThan(0);
    const sent = await atk.call('POST', '/api/intel/probe', { targetPlanetId: defPlanet });
    expect(sent.statusCode, sent.body).toBe(200);
    // One it catches: one in ten slips past.
    await rollBetween(z.object({ missionId: z.string() }).parse(sent.json()).missionId, 0, probeCatchChance(3, 0, 4));
    const shot = (await t.db.select().from(scheduledEvents).where(eq(scheduledEvents.kind, 'probe_defence')))[0];
    expect(shot, 'the shot is scheduled').toBeDefined();
    t.clock.set(new Date(shot!.resolveAt.getTime() + 1_000));
    await t.tick();
    const [after] = await t.db.select().from(scheduledEvents).where(and(eq(scheduledEvents.id, shot!.id)));
    expect(after?.status).toBe('done');
    expect((await battery())?.charges).toBe(full! - 1);
  });

  /**
   * Owner 2026-12-27: batteries hit almost every probe. The sender's Shipyard was read from the old game's buildings, where
   * a base has none, so every probe flew as if from Shipyard 0. Its base is where the level stands.
   */
  it('a better Shipyard at the sender\'s base slips more probes past the battery, and reads the base more closely', async () => {
    const yard = 7, radar = 3, level = 1;
    await t.setHome(atk, { army: ARMY, resources: { ALLOY: 5_000, CRYSTAL: 5_000, DEUTERIUM: 200 }, doc: withYard(yard) });
    await t.setHome(def, { doc: withSensors(radar, level) });
    const full = (await battery())!.charges;
    const sent = await atk.call('POST', '/api/intel/probe', { targetPlanetId: defPlanet });
    const { missionId, arriveAt } = z.object({ missionId: z.string(), arriveAt: z.string() }).parse(sent.json());
    // A roll a Shipyard 7 gets past and a Shipyard 0 would not: the one between the two chances.
    await rollBetween(missionId, probeCatchChance(radar, yard, level), probeCatchChance(radar, 0, level));
    t.clock.set(new Date(Date.parse(arriveAt) + 1_000));
    await t.tick();
    expect((await battery())?.charges).toBe(full);
    const [report] = await t.db.select().from(probeReports).where(eq(probeReports.targetPlanetId, defPlanet));
    expect(report?.accuracy).toBeCloseTo(probeAccuracy(yard, 0), 5);
  });

  /** Owner 2026-12-27: counting the sender's Shipyard here too left a base without a battery noticing one probe in twenty. */
  it('a base with no battery notices a probe by its Radar alone, whatever Shipyard sent it', async () => {
    const yard = 7, radar = 3;
    await t.setHome(atk, { army: ARMY, resources: { ALLOY: 5_000, CRYSTAL: 5_000, DEUTERIUM: 200 }, doc: withYard(yard) });
    await t.setHome(def, { doc: withSensors(radar, 0) });
    const sent = await atk.call('POST', '/api/intel/probe', { targetPlanetId: defPlanet });
    const { missionId, arriveAt } = z.object({ missionId: z.string(), arriveAt: z.string() }).parse(sent.json());
    await rollBetween(missionId, detectChance(radar, yard), detectChance(radar, 0));
    t.clock.set(new Date(Date.parse(arriveAt) + 1_000));
    await t.tick();
    expect((await t.db.select().from(scanEvents).where(eq(scanEvents.targetPlanetId, defPlanet))).map((s) => s.detected)).toEqual([true]);
  });

  it('a base with a radar is warned of a fleet coming for it', async () => {
    await t.setHome(def, { doc: withSensors(3, 0) });
    const launched = await atk.call('POST', '/api/fleet/launch', { targetPlanetId: defPlanet, fleet: { SWARM: 4 } });
    expect(launched.statusCode, launched.body).toBe(200);
    const pending = pendingSchema.parse((await def.call('GET', '/api/session/pending')).json()).pending;
    expect(pending.filter((p) => p.kind === 'incoming')).toHaveLength(1);
  });

  it('a probe at a base reads it as a base: the loot it would find, the guns, the fleet at home', async () => {
    await t.setHome(atk, { army: ARMY, resources: { ALLOY: 5_000, CRYSTAL: 5_000, DEUTERIUM: 200 } });
    await t.setHome(def, { army: [{ ship: 'SHIELD', level: 1, hpLost: 0 }], resources: { ALLOY: 40_000, CRYSTAL: 30_000 },
      doc: (doc) => ({ ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'bs', type: 'BASTION', level: 2 }] }, placed: { ...doc.placed, bs: { x: 30, y: 14 } } }) });
    const sent = await atk.call('POST', '/api/intel/probe', { targetPlanetId: defPlanet });
    expect(sent.statusCode, sent.body).toBe(200);
    // It reports when it is home again (the old probe's rule).
    t.clock.set(new Date(new Date(sent.json<{ arriveAt: string }>().arriveAt).getTime() + 1_000));
    await t.tick();
    t.later(60 * 60_000);
    await t.tick();
    const intel = z.object({ probeReports: z.array(z.object({ base: z.object({
      km: z.number(), loot: z.record(z.string(), z.number()), guns: z.array(z.object({ type: z.string(), level: z.number(), count: z.number() })),
      fleet: z.record(z.string(), z.object({ low: z.number(), high: z.number() })) }).optional() }).passthrough()) })
      .parse((await atk.call('GET', '/api/intel')).json());
    expect(intel.probeReports).toHaveLength(1);
    const base = intel.probeReports[0]?.base;
    expect(base?.guns).toContainEqual({ type: 'BASTION', level: 2, count: 1 });
    // Owner 2026-12-16: the fleet is read as a band per type, as the other readings ("tahmini çalışmalı").
    expect(Object.keys(base?.fleet ?? {})).toEqual(['SHIELD']);
    expect(base?.fleet.SHIELD?.low).toBeLessThanOrEqual(1);
    expect(base?.fleet.SHIELD?.high).toBeGreaterThanOrEqual(1);
    expect(base?.loot.ALLOY).toBeGreaterThan(0);
  });

  it('scales probe cost with the Command Center level in GET /api/intel and POST /api/intel/probe', async () => {
    const atkPlanet = (await t.row(atk)).planetId;
    const intelCost = async () => z.object({ probeCost: z.object({ alloy: z.number(), crystal: z.number(), deuterium: z.number() }) })
      .parse((await atk.call('GET', '/api/intel')).json()).probeCost;

    // KM 1: base cost 65 / 40
    expect(await intelCost()).toEqual(probeCostFor(BASE_RULESET_VERSION, 1));

    // Raise Command Center to KM 6: cost becomes 1500 / 1000
    await t.setHome(atk, {
      doc: (doc) => ({
        ...doc,
        econ: {
          ...doc.econ,
          buildings: doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 6 } : b)),
        },
      }),
      resources: { ALLOY: 500, CRYSTAL: 500 },
    });
    const km6Cost = probeCostFor(BASE_RULESET_VERSION, 6);
    expect(km6Cost).toEqual({ alloy: 1_500, crystal: 1_000, deuterium: 0 });
    expect(await intelCost()).toEqual(km6Cost);

    // 500/500 was enough for v1 (65/40) but must be refused at KM 6 (1500/1000).
    const short = await atk.call('POST', '/api/intel/probe', { targetPlanetId: defPlanet });
    expect(short.statusCode, short.body).toBe(400);
    expect(short.json()).toMatchObject({ error: 'INSUFFICIENT_RESOURCES' });

    // Fund 5000/5000 and verify exact KM 6 cost is deducted.
    await t.setHome(atk, { resources: { ALLOY: 5_000, CRYSTAL: 5_000 } });
    const [before] = await t.db.select().from(planets).where(eq(planets.id, atkPlanet));
    const sent = await atk.call('POST', '/api/intel/probe', { targetPlanetId: defPlanet });
    expect(sent.statusCode, sent.body).toBe(200);
    const [after] = await t.db.select().from(planets).where(eq(planets.id, atkPlanet));
    expect(before!.alloy - after!.alloy).toBe(km6Cost.alloy);
    expect(before!.crystal - after!.crystal).toBe(km6Cost.crystal);
  });
});
