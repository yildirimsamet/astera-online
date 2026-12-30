import type * as Sentry from '@sentry/node';
import { captureException } from '@sentry/node';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArmyShip, BaseDoc } from '@astera/rules/base2d';
import { neutralPlanetState, notifications, planets, probeReports, probeWorldMemories, scanEvents, v2Raids } from '../src/db/schema.js';
import * as base from '../src/services/v2/base.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

vi.mock('@sentry/node', async (original) => ({ ...await original<typeof Sentry>(), captureException: vi.fn() }));

afterAll(async () => { await (await testDb()).close(); });

/**
 * A RAID IS A LOOK (owner 2026-12-26): "saldırdıktan sonra bu tarih/snapshot güncellenmiyor. Aslında saldırı yaptığımda da
 * güncellenmeli (sanki sonda yollamışım gibi) sonuçta adamın gezegenine iniş yapıyorum görüyorum." A raid that saw the base
 * leaves the same record a probe brings home, taken when the raid ended; what a probe cannot see stays hidden.
 */
const SEC = 1000;
const MIN = 60 * SEC;
const swarm = (count: number): ArmyShip[] => Array.from({ length: count }, () => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 }));
const viewSchema = z.object({ planetId: z.string(), at: z.string(), km: z.number(), raid: z.literal(true).optional(),
  layout: z.array(z.object({ id: z.string(), kind: z.string(), type: z.string(), level: z.number() }).passthrough()) }).strict();
const bandSchema = z.object({ low: z.number(), high: z.number() });
const intelSchema = z.object({ probeReports: z.array(z.object({
  missionId: z.string(), targetPlanetId: z.string(), at: z.string(), detected: z.boolean(),
  stock: bandSchema, defence: bandSchema, fleetSize: bandSchema,
  base: z.object({ km: z.number(), loot: z.record(z.string(), z.number()), fleet: z.record(z.string(), z.unknown()), scouted: z.literal(true), raid: z.literal(true).optional() }).passthrough(),
}).passthrough()) });

/** A Bastion 2, a mine and a hidden Arc Pylon next to the starter base. */
const fortified = (doc: BaseDoc): BaseDoc => ({ ...doc,
  econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'bs', type: 'BASTION', level: 2 }, { id: 'arc', type: 'ARC_PYLON', level: 1 }, { id: 'mine', type: 'PLASMA_MINE', level: 1 }] },
  placed: { ...doc.placed, bs: { x: 30, y: 14 }, arc: { x: 30, y: 20 }, mine: { x: 34, y: 14 } } });

describe('a raid is a look at the base', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;
  let defPlanet: string;

  beforeEach(async () => {
    vi.mocked(captureException).mockClear();
    t = await v2App();
    atk = await t.commander('Raider');
    def = await t.commander('Keeper');
    for (const who of [atk, def]) await who.call('GET', '/api/v2/base');
    await t.setHome(atk, { army: swarm(8), resources: { ALLOY: 50_000, CRYSTAL: 50_000, DEUTERIUM: 400 } });
    await t.setHome(def, { army: swarm(3), doc: fortified });
    defPlanet = (await t.row(def)).planetId;
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, (await t.row(atk)).planetId));
    await t.db.update(planets).set({ x: 1_000, y: 0, z: 0 }).where(eq(planets.id, defPlanet));
  });
  afterEach(async () => { vi.restoreAllMocks(); await t.close(); });

  const probe = async (): Promise<string> => {
    const sent = await atk.call('POST', '/api/intel/probe', { targetPlanetId: defPlanet });
    expect(sent.statusCode, sent.body).toBe(200);
    const { missionId, arriveAt } = sent.json<{ missionId: string; arriveAt: string }>();
    t.clock.set(new Date(new Date(arriveAt).getTime() + SEC));
    await t.tick();
    t.later(60 * MIN);
    await t.tick();
    return missionId;
  };
  /** A fleet out to `planetId`, in orbit over it; its raid. */
  const arrive = async (planetId = defPlanet) => {
    const sent = await atk.call('POST', '/api/fleet/launch', { targetPlanetId: planetId, fleet: { SWARM: 8 } });
    expect(sent.statusCode, sent.body).toBe(200);
    t.clock.set(new Date(sent.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    const [raid] = await t.db.select().from(v2Raids).where(eq(v2Raids.status, 'ORBIT_READY'));
    return raid!;
  };
  const order = async (raidId: string, path: string, body?: object) => {
    const r = await atk.call('POST', `/api/v2/raids/${raidId}/${path}`, body);
    expect(r.statusCode, `${path} ${r.body}`).toBe(200);
  };
  /** The battle fought to the end; the raid as it was settled. */
  const fight = async (planetId = defPlanet) => {
    const { id } = await arrive(planetId);
    await order(id, 'scout');
    await order(id, 'commit', { plan: await t.plan(id) });
    t.later(5 * SEC);
    await order(id, 'finish', { commands: [] });
    const [raid] = await t.db.select().from(v2Raids).where(eq(v2Raids.id, id));
    expect(raid!.status).toBe('RESOLVED');
    return raid!;
  };
  const scout = async (who = atk, planetId = defPlanet) => who.call('GET', `/api/v2/scout/${planetId}`);
  const reports = async () => intelSchema.parse((await atk.call('GET', '/api/intel')).json()).probeReports;
  const memory = async () => (await t.db.select().from(probeWorldMemories).where(eq(probeWorldMemories.targetPlanetId, defPlanet)))[0];

  it('moves an old probe view on to the base as it stood when the battle ended', async () => {
    await probe();
    await t.setHome(def, { doc: (doc) => ({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.id === 'bs' ? { ...b, level: 5 } : b)) } }) });
    expect(viewSchema.parse((await scout()).json()).layout.find((i) => i.id === 'bs')).toMatchObject({ level: 2 });

    const raid = await fight();
    const view = viewSchema.parse((await scout()).json());
    expect(view.at).toBe(raid.resolvedAt!.toISOString());
    expect(view.raid, 'the view says a raid saw it, not a probe').toBe(true);
    expect(view.layout.find((i) => i.id === 'bs')).toMatchObject({ level: 5 });
    // What a probe cannot see is not shown for a raid either.
    expect(view.layout.map((i) => i.id)).not.toEqual(expect.arrayContaining(['mine']));
    expect(view.layout.map((i) => i.id)).not.toEqual(expect.arrayContaining(['arc']));
  });

  it('opens a base no probe has ever seen, for the raider only', async () => {
    expect((await scout()).statusCode).toBe(404);
    await fight();
    expect((await scout()).statusCode).toBe(200);
    expect((await def.call('GET', `/api/v2/scout/${(await t.row(atk)).planetId}`)).json()).toMatchObject({ error: 'NO_SCOUT' });
  });

  it('is on the Intel list at once: the ships left at home counted, not guessed, and the loot still there', async () => {
    const raid = await fight();
    const [report, ...rest] = await reports();
    expect(rest).toEqual([]);
    expect(report).toMatchObject({ missionId: raid.missionId, targetPlanetId: defPlanet, at: raid.resolvedAt!.toISOString(), detected: false, base: { raid: true, scouted: true } });
    const left = (await t.view(def)).doc.army.length;
    expect(report!.base.fleet).toEqual(left === 0 ? {} : { SWARM: left });
    // Its bands are closed: the raider counted what a probe estimates.
    expect(report!.fleetSize).toEqual({ low: left, high: left });
    expect(report!.stock.low).toBe(report!.stock.high);
    expect(report!.defence.low).toBe(report!.defence.high);
  });

  it('is what the galaxy remembers of the world', async () => {
    const raid = await fight();
    const [report] = await t.db.select().from(probeReports);
    expect(await memory()).toMatchObject({ source: 'BATTLE', seenAt: raid.resolvedAt, reportId: report!.id, silhouette: { base: { raid: true } } });
  });

  it('is no probe: the defender’s radar log and the raider’s notifications hear of none', async () => {
    await fight();
    expect(await t.db.select().from(scanEvents)).toEqual([]);
    expect(await t.db.select().from(notifications).where(eq(notifications.kind, 'probe_report'))).toEqual([]);
  });

  it('a later probe is the newer look again, with its own words', async () => {
    await fight();
    t.later(60 * MIN);
    await t.tick();
    await probe();
    const view = viewSchema.parse((await scout()).json());
    expect(view.raid).toBeUndefined();
    expect((await reports()).map((r) => r.base.raid ?? false)).toEqual([false, true]);
  });

  it('counts for a fleet that scouted the base and turned home unfought, recalled or out of time', async () => {
    const first = await arrive();
    await order(first.id, 'scout');
    t.later(20 * SEC);
    await order(first.id, 'abort');
    const [recalled] = await t.db.select().from(v2Raids).where(eq(v2Raids.id, first.id));
    expect(viewSchema.parse((await scout()).json())).toMatchObject({ at: recalled!.resolvedAt!.toISOString(), raid: true });

    t.later(60 * MIN);
    await t.tick();
    // A look nobody follows ends in an attack while auto attack is on (`v2-auto-attack.test.ts`); without it the fleet flies home.
    await t.setHome(atk, { doc: (doc) => ({ ...doc, autoAttack: false }) });
    const second = await arrive();
    await order(second.id, 'scout');
    t.later(10 * MIN);
    await t.tick();
    const [expired] = await t.db.select().from(v2Raids).where(eq(v2Raids.id, second.id));
    expect(expired!.status).toBe('TURNED');
    expect(viewSchema.parse((await scout()).json()).at).toBe(expired!.resolvedAt!.toISOString());
  });

  it('does not count for a fleet that turned back before it looked', async () => {
    const { id } = await arrive();
    await order(id, 'abort');
    expect((await scout()).statusCode).toBe(404);
    expect(await reports()).toEqual([]);
  });

  it('counts over a neutral base too', async () => {
    const [home] = await t.db.select().from(planets).where(eq(planets.id, (await t.row(atk)).planetId));
    const [neutral] = await t.db.insert(planets).values({
      seasonId: home!.seasonId, kind: 'NEUTRAL', controllerPlayerId: null, name: 'Kestrel-4', slotIndex: 9999, x: 0, y: 1_000, z: 0, lastTickAt: t.clock.now(),
    }).returning();
    await t.db.insert(neutralPlanetState).values({ planetId: neutral!.id, tier: 1, profileSeed: 12345, economyAnchorAt: t.clock.now() });
    const raid = await fight(neutral!.id);
    expect(viewSchema.parse((await scout(atk, neutral!.id)).json())).toMatchObject({ at: raid.resolvedAt!.toISOString(), raid: true });
  });

  it('never holds a battle up: a look that fails is reported and the battle still settles', async () => {
    vi.spyOn(base, 'probeBase').mockRejectedValue(new Error('no look today'));
    const raid = await fight();
    expect(raid.result?.homeAt).toBeDefined();
    expect((await t.row(def)).underAttackRaidId).toBeNull();
    expect((await scout()).statusCode).toBe(404);
    expect(captureException).toHaveBeenCalledWith(expect.objectContaining({ message: 'no look today' }), { extra: { raidId: raid.id } });
  });
});
