import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmyShip, BaseDoc } from '@astera/rules/base2d';
import { planets } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * THE BASE AS THE PROBE SAW IT (owner 2026-12-16): "Sonda yolladığım bir gezegenin üssünü yolladığım andaki snapshot'ına
 * göre görebilmeliyim ve gezegeni incele yapabilmeliyim (CoC gibi). Filo gözükmemeli. Filo bilgisi sonda raporunda olduğu
 * gibi kalmalı, tahmini çalışmalı… Daha önce hiç sonda yollamamışsam incelenmemeli. Hangi tarih ve saatte sonda yolladığım
 * halinin snapshot'ı olduğu gösterilmeli." Traps and the hidden Arc Pylon stay hidden (owner the same day).
 */
const ARMY: ArmyShip[] = Array.from({ length: 4 }, () => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 }));
const MIN = 60_000;
const item = z.object({ id: z.string(), kind: z.string(), type: z.string(), x: z.number(), y: z.number(), level: z.number() }).passthrough();
const scoutSchema = z.object({ planetId: z.string(), at: z.string(), km: z.number(), layout: z.array(item), commander: z.object({ hull: z.string(), level: z.number() }).strict().optional() }).strict();
const band = z.object({ low: z.number(), high: z.number() });

/** The defender's base: a Bastion 2, a wall, a mine and a hidden Arc Pylon next to the starter base. */
const fortified = (doc: BaseDoc): BaseDoc => ({ ...doc,
  econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'bs', type: 'BASTION', level: 2 }, { id: 'arc', type: 'ARC_PYLON', level: 1 },
    { id: 'w1', type: 'ENERGY_WALL', level: 3 }, { id: 'mine', type: 'PLASMA_MINE', level: 1 }] },
  placed: { ...doc.placed, bs: { x: 30, y: 14 }, arc: { x: 30, y: 20 }, w1: { x: 29, y: 13 }, mine: { x: 34, y: 14 } } });

describe('v2 scout view: the base as the probe saw it', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;
  let other: Commander;
  let defPlanet: string;

  beforeEach(async () => {
    t = await v2App();
    atk = await t.commander('Raider');
    def = await t.commander('Keeper');
    other = await t.commander('Bystander');
    for (const who of [atk, def, other]) await who.call('GET', '/api/v2/base');
    await t.setHome(atk, { army: ARMY, resources: { ALLOY: 50_000, CRYSTAL: 50_000, DEUTERIUM: 200 } });
    await t.setHome(def, { army: [...ARMY, { ship: 'SHIELD', level: 1, hpLost: 0 }], doc: fortified });
    defPlanet = (await t.row(def)).planetId;
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, (await t.row(atk)).planetId));
    await t.db.update(planets).set({ x: 2_000, y: 0, z: 0 }).where(eq(planets.id, defPlanet));
  });
  afterEach(async () => { await t.close(); });

  /** A probe out and home again; its mission id. */
  const probe = async (): Promise<string> => {
    const sent = await atk.call('POST', '/api/intel/probe', { targetPlanetId: defPlanet });
    expect(sent.statusCode, sent.body).toBe(200);
    const { missionId, arriveAt } = sent.json<{ missionId: string; arriveAt: string }>();
    t.clock.set(new Date(new Date(arriveAt).getTime() + 1_000));
    await t.tick();
    t.later(60 * MIN);
    await t.tick();
    return missionId;
  };
  const scout = (who: Commander, query = '') => who.call('GET', `/api/v2/scout/${defPlanet}${query}`);

  it('shows the base as it stood when the probe arrived: buildings and walls at their levels, no traps, no hidden gun, no fleet', async () => {
    const arrivedAt = t.clock.now();
    await probe();
    const res = await scout(atk);
    expect(res.statusCode, res.body).toBe(200);
    const view = scoutSchema.parse(res.json());
    expect(view.planetId).toBe(defPlanet);
    expect(new Date(view.at).getTime()).toBeGreaterThan(arrivedAt.getTime());
    expect(view.km).toBe(1);
    const ids = view.layout.map((i) => i.id);
    expect(view.layout.find((i) => i.id === 'bs')).toMatchObject({ type: 'BASTION', x: 30, y: 14, level: 2 });
    expect(view.layout.find((i) => i.id === 'w1')).toMatchObject({ kind: 'WALL', level: 3 });
    expect(ids).toContain('cc');
    expect(ids).not.toContain('mine');
    expect(ids).not.toContain('arc');
  });

  it('stays the probe’s moment: a later change to the base does not reach it until a new probe', async () => {
    await probe();
    await t.setHome(def, { doc: (doc) => ({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.id === 'bs' ? { ...b, level: 5 } : b)) }, placed: { ...doc.placed, bs: { x: 4, y: 4 } } }) });
    expect(scoutSchema.parse((await scout(atk)).json()).layout.find((i) => i.id === 'bs')).toMatchObject({ x: 30, y: 14, level: 2 });

    t.later(10 * MIN);
    const second = await probe();
    expect(scoutSchema.parse((await scout(atk)).json()).layout.find((i) => i.id === 'bs')).toMatchObject({ x: 4, y: 4, level: 5 });
    expect(scoutSchema.parse((await scout(atk, `?mission=${second}`)).json()).layout.find((i) => i.id === 'bs')).toMatchObject({ level: 5 });
  });

  it('the Commander Ship on its pad is seen with its level, and only while it is home (phase 14 D2)', async () => {
    const pad = (doc: BaseDoc): BaseDoc => ({ ...fortified(doc),
      econ: { ...fortified(doc).econ, buildings: [...fortified(doc).econ.buildings, { id: 'cpad', type: 'COMMAND_PAD', level: 1 }] },
      placed: { ...fortified(doc).placed, cpad: { x: 4, y: 30 } }, commander: { hull: 'HISAR', level: 4, xp: 12 } });
    await probe();
    expect(scoutSchema.parse((await scout(atk)).json())).not.toHaveProperty('commander');
    await t.setHome(def, { doc: pad });
    t.later(10 * MIN);
    await probe();
    // Its XP is its owner's own business.
    expect(scoutSchema.parse((await scout(atk)).json()).commander).toEqual({ hull: 'HISAR', level: 4 });
  });

  it('an older probe opens its own moment', async () => {
    const first = await probe();
    await t.setHome(def, { doc: (doc) => ({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.id === 'bs' ? { ...b, level: 5 } : b)) } }) });
    t.later(10 * MIN);
    await probe();
    expect(scoutSchema.parse((await scout(atk, `?mission=${first}`)).json()).layout.find((i) => i.id === 'bs')).toMatchObject({ level: 2 });
  });

  it('opens nothing before a probe has come home, and nothing for another commander', async () => {
    expect((await scout(atk)).json()).toMatchObject({ error: 'NO_SCOUT' });
    const sent = await atk.call('POST', '/api/intel/probe', { targetPlanetId: defPlanet });
    t.clock.set(new Date(new Date(sent.json<{ arriveAt: string }>().arriveAt).getTime() + 1_000));
    await t.tick();
    // At the target, not home yet: the report is not delivered, so neither is the view.
    expect((await scout(atk)).statusCode).toBe(404);
    t.later(60 * MIN);
    await t.tick();
    expect((await scout(atk)).statusCode).toBe(200);
    expect((await scout(other)).json()).toMatchObject({ error: 'NO_SCOUT' });
    expect((await scout(other, `?mission=${sent.json<{ missionId: string }>().missionId}`)).statusCode).toBe(404);
  });

  it('refuses a malformed planet or mission id', async () => {
    expect((await atk.call('GET', '/api/v2/scout/not-a-uuid')).statusCode).toBe(400);
    expect((await scout(atk, '?mission=nope')).statusCode).toBe(400);
  });

  it('the report reads the fleet at home as a band per ship type, and says its layout was kept', async () => {
    await probe();
    const intel = z.object({ probeReports: z.array(z.object({ base: z.object({ fleet: z.record(z.string(), band), scouted: z.literal(true) }).passthrough() }).passthrough()) })
      .parse((await atk.call('GET', '/api/intel')).json());
    const fleet = intel.probeReports[0]!.base.fleet;
    expect(Object.keys(fleet).sort()).toEqual(['SHIELD', 'SWARM']);
    expect(fleet.SWARM!.low).toBeLessThanOrEqual(4);
    expect(fleet.SWARM!.high).toBeGreaterThanOrEqual(4);
    expect(fleet.SHIELD!.low).toBeLessThanOrEqual(1);
    expect(fleet.SHIELD!.high).toBeGreaterThanOrEqual(1);
    // The layout is not carried in every report of the intel list.
    expect(JSON.stringify(intel)).not.toContain('"layout"');
  });
});
