import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BASE_INTERCEPTOR, BASE_WEAPONS, V2_STRATEGIC_WEAPONS_ENABLED, shipMaxHp, type ArmyShip, type BaseDoc } from '@astera/rules/base2d';
import { hpRadiationSources, missions, notifications, planets, radiationBombFlights, satellites, strategicAssets, strategicInterceptions, v2Bases, v2Raids } from '../src/db/schema.js';
import { abandonDeathStarBuild } from '../src/services/strategic.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 G7b (owner 2026-12-03). The Weapons Workshop makes the old game's two strategic weapons. Over a base the Death
 * Star is an EMP: for 15 minutes a battle that opens there is fought against silent guns and an open barrier. The
 * radiation bomb wounds every ship at home and kills none. A shield stops both, and launching one spends your own.
 */
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const HULLS: ArmyShip[] = [{ ship: 'SHIELD', level: 1, hpLost: 0 }, { ship: 'SNIPER', level: 1, hpLost: 0 }];
const RICH = { ALLOY: 5_000_000, CRYSTAL: 5_000_000, DEUTERIUM: 20_000 };
const withWorkshop = (level: number) => (doc: BaseDoc): BaseDoc => ({ ...doc,
  econ: { ...doc.econ, buildings: [...doc.econ.buildings.filter((b) => b.type !== 'WEAPONS_WORKSHOP').map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: 9 } : b),
    ...(level > 0 ? [{ id: 'ww', type: 'WEAPONS_WORKSHOP' as const, level }] : [])] },
  placed: { ...doc.placed, ...(level > 0 ? { ww: { x: 30, y: 4 } } : {}) } });
const launchedSchema = z.object({ arriveAt: z.string() }).passthrough();

describe('v2 strategic weapons hidden (owner 2026-12-13)', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;
  beforeEach(async () => {
    t = await v2App();
    [atk, def] = [await t.commander('Raider'), await t.commander('Keeper')];
    for (const [i, who] of [atk, def].entries()) {
      await who.call('GET', '/api/v2/base');
      await t.db.update(planets).set({ x: i * 1000, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
      await t.setHome(who, { doc: withWorkshop(4), army: HULLS, resources: RICH });
    }
  });
  afterEach(async () => { await t.close(); });

  const home = async (who: Commander) => (await t.row(who)).planetId;

  it('refuses building and launching Death Stars, Radiation Bombs, and Interceptors in v2 and reports radiationBombsAvailable false', async () => {
    const atkHome = await home(atk);
    const defHome = await home(def);
    const view = await atk.call('GET', `/api/planets/${atkHome}`);
    expect(view.statusCode, view.body).toBe(200);
    expect(view.json()).toMatchObject({ radiationBombsAvailable: false });

    const dsBuild = await atk.call('POST', `/api/planets/${atkHome}/death-star/build`, {});
    expect(dsBuild.statusCode, dsBuild.body).toBe(403);
    expect(dsBuild.json()).toMatchObject({ error: 'STRATEGIC_DISABLED' });

    const bombBuild = await atk.call('POST', `/api/planets/${atkHome}/radiation-bombs/build`, { level: 1 });
    expect(bombBuild.statusCode, bombBuild.body).toBe(403);
    expect(bombBuild.json()).toMatchObject({ error: 'STRATEGIC_DISABLED' });

    const rampBuild = await atk.call('POST', `/api/planets/${atkHome}/interceptor/build`, {});
    expect(rampBuild.statusCode, rampBuild.body).toBe(403);
    expect(rampBuild.json()).toMatchObject({ error: 'STRATEGIC_DISABLED' });

    const dsLaunch = await atk.call('POST', '/api/death-star/launch', { originPlanetId: atkHome, targetPlanetId: defHome });
    expect(dsLaunch.statusCode, dsLaunch.body).toBe(403);
    expect(dsLaunch.json()).toMatchObject({ error: 'STRATEGIC_DISABLED' });

    const bombLaunch = await t.app.inject({
      method: 'POST',
      url: '/api/radiation-bombs/launch',
      headers: { ...atk.headers, 'idempotency-key': randomUUID() },
      payload: { originPlanetId: atkHome, level: 1, target: { kind: 'PLANET', id: defHome } },
    });
    expect(bombLaunch.statusCode, bombLaunch.body).toBe(403);
    expect(bombLaunch.json()).toMatchObject({ error: 'STRATEGIC_DISABLED' });
  });
});

describe.runIf(V2_STRATEGIC_WEAPONS_ENABLED)('v2 weapons workshop', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;
  beforeEach(async () => {
    t = await v2App();
    [atk, def] = [await t.commander('Raider'), await t.commander('Keeper')];
    for (const [i, who] of [atk, def].entries()) {
      await who.call('GET', '/api/v2/base');
      await t.db.update(planets).set({ x: i * 1000, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
      await t.setHome(who, { doc: withWorkshop(4), army: HULLS, resources: RICH });
    }
  });
  afterEach(async () => { await t.close(); });

  const home = async (who: Commander) => (await t.row(who)).planetId;
  const world = async (who: Commander) => (await t.db.select().from(planets).where(eq(planets.id, await home(who))))[0]!;
  const build = async (who: Commander, weapon: 'ds' | 1 | 2 | 3) => weapon === 'ds'
    ? who.call('POST', `/api/planets/${await home(who)}/death-star/build`, {})
    : who.call('POST', `/api/planets/${await home(who)}/radiation-bombs/build`, { level: weapon });
  const launch = async (weapon: 'ds' | 1 | 2 | 3) => weapon === 'ds'
    ? atk.call('POST', '/api/death-star/launch', { originPlanetId: await home(atk), targetPlanetId: await home(def) })
    : t.app.inject({ method: 'POST', url: '/api/radiation-bombs/launch', headers: { ...atk.headers, 'idempotency-key': randomUUID() },
        payload: { originPlanetId: await home(atk), level: weapon, target: { kind: 'PLANET', id: await home(def) } } });
  const assets = async (who: Commander) => t.db.select().from(strategicAssets).where(eq(strategicAssets.planetId, await home(who)));
  /** Build one, wait for it, and send it. */
  const send = async (weapon: 'ds' | 1 | 2 | 3) => {
    const built = await build(atk, weapon);
    expect(built.statusCode, built.body).toBe(200);
    t.clock.set((await assets(atk)).at(-1)!.readyAt!);
    await t.tick();
    const r = await launch(weapon);
    expect(r.statusCode, r.body).toBe(200);
    return new Date(launchedSchema.parse(r.json()).arriveAt);
  };
  const land = async (at: Date) => { t.clock.set(at); await t.tick(); await t.tick(); };
  const shield = async (who: Commander, ms: number) => { await t.db.update(v2Bases).set({ shieldUntil: new Date(t.clock.now().getTime() + ms) }).where(eq(v2Bases.accountId, who.id)); };

  it('makes what its level allows, at the base’s own price and time, and no more than it may hold', async () => {
    await t.setHome(atk, { doc: withWorkshop(0) });
    expect((await build(atk, 1)).json()).toMatchObject({ error: 'RADIATION_BOMB_LOCKED' });
    expect((await build(atk, 'ds')).json()).toMatchObject({ error: 'DEATH_STAR_LOCKED' });
    await t.setHome(atk, { doc: withWorkshop(2) });
    expect((await build(atk, 3)).json()).toMatchObject({ error: 'RADIATION_BOMB_LOCKED' });
    expect((await build(atk, 'ds')).json()).toMatchObject({ error: 'DEATH_STAR_LOCKED' });
    const before = await world(atk);
    const made = await build(atk, 2);
    expect(made.statusCode, made.body).toBe(200);
    const after = await world(atk);
    expect(before.alloy - after.alloy).toBe(BASE_WEAPONS.RADIATION_BOMB_L2.cost.alloy);
    expect(before.deuterium - after.deuterium).toBe(BASE_WEAPONS.RADIATION_BOMB_L2.cost.deuterium);
    expect((await assets(atk))[0]!.readyAt!.getTime() - t.clock.now().getTime()).toBe(BASE_WEAPONS.RADIATION_BOMB_L2.seconds * SEC);
    expect((await build(atk, 2)).json()).toMatchObject({ error: 'RADIATION_BOMB_EXISTS' });
    await t.setHome(atk, { doc: withWorkshop(3), resources: RICH });
    expect((await build(atk, 'ds')).statusCode).toBe(200);
    expect((await build(atk, 'ds')).json()).toMatchObject({ error: 'DEATH_STAR_EXISTS' });
    await t.setHome(atk, { doc: withWorkshop(4), resources: RICH });
    expect((await build(atk, 'ds')).statusCode).toBe(200);
  });

  it('gives back what was paid when a build fails for good', async () => {
    const before = await world(atk);
    await build(atk, 'ds');
    await abandonDeathStarBuild(t.db, (await assets(atk))[0]!.id, t.clock);
    expect((await world(atk)).alloy).toBe(before.alloy);
    expect((await world(atk)).deuterium).toBe(before.deuterium);
  });

  it('a Death Star over a base: guns and barrier silent for fifteen minutes, and the battle that opens then knows it', async () => {
    const at = await send('ds');
    await land(at);
    expect((await world(def)).empUntil?.getTime()).toBe(at.getTime() + 15 * MIN);
    expect((await t.view(def)).doc.army).toHaveLength(2);
    expect(Date.parse((await t.view(def)).empUntil!)).toBe(at.getTime() + 15 * MIN);
    await t.setHome(atk, { resources: { DEUTERIUM: 5000 } });
    const fly = await atk.call('POST', '/api/fleet/launch', { targetPlanetId: await home(def), fleet: { SNIPER: 1 } });
    expect(fly.statusCode, fly.body).toBe(200);
    const arrives = new Date(launchedSchema.parse(fly.json()).arriveAt);
    await t.db.update(planets).set({ empUntil: new Date(arrives.getTime() + MIN) }).where(eq(planets.id, await home(def)));
    await land(arrives);
    const [raid] = await t.db.select().from(v2Raids);
    const scout = await atk.call('POST', `/api/v2/raids/${raid!.id}/scout`);
    expect(scout.statusCode, scout.body).toBe(200);
    expect(scout.json()).toMatchObject({ base: { silenced: true } });
    const commit = await atk.call('POST', `/api/v2/raids/${raid!.id}/commit`, { plan: await t.plan(raid!.id) });
    expect(commit.statusCode, commit.body).toBe(200);
    expect(commit.json()).toMatchObject({ base: { silenced: true } });
    expect((await atk.call('GET', `/api/v2/raids/${raid!.id}/replay`)).json()).toMatchObject({ silenced: true });
    t.later(4 * MIN);
    await t.tick();
    expect((await t.db.select().from(v2Raids))[0]!.status).toBe('RESOLVED');
  });

  it('a battle opened when the silence is over is an ordinary one', async () => {
    const fly = await atk.call('POST', '/api/fleet/launch', { targetPlanetId: await home(def), fleet: { SNIPER: 1 } });
    const arrives = new Date(launchedSchema.parse(fly.json()).arriveAt);
    await t.db.update(planets).set({ empUntil: new Date(arrives.getTime() - SEC) }).where(eq(planets.id, await home(def)));
    await land(arrives);
    const [raid] = await t.db.select().from(v2Raids);
    expect((await atk.call('POST', `/api/v2/raids/${raid!.id}/scout`)).json<{ base: { silenced?: boolean } }>().base.silenced ?? false).toBe(false);
  });

  it('a radiation bomb wounds every ship at home, kills none and leaves nothing behind it', async () => {
    const at = await send(2);
    await land(at);
    const army = (await t.view(def)).doc.army;
    expect(army.map((s) => s.ship).sort()).toEqual(['SHIELD', 'SNIPER']);
    for (const s of army) expect(s.hpLost).toBe(Math.round(shipMaxHp(s.ship, s.level) * 0.35));
    expect(await t.db.select().from(hpRadiationSources)).toEqual([]);
    const told = await t.db.select().from(notifications).where(eq(notifications.kind, 'radiation_bomb_result'));
    expect(told).toHaveLength(2);
    expect(told.map((n) => n.payload)).toEqual(expect.arrayContaining([expect.objectContaining({ outcome: 'HIT', wounded: 2 })]));
    expect((await assets(atk)).map((a) => a.status)).toEqual(['CONSUMED']);
  });

  it('a shield stops both at launch, and one that came up meanwhile leaves them without effect', async () => {
    await build(atk, 'ds');
    await build(atk, 1);
    t.later(13 * HOUR);
    await t.tick();
    await shield(def, HOUR);
    expect((await launch('ds')).json()).toMatchObject({ error: 'TARGET_SHIELDED' });
    expect((await launch(1)).json()).toMatchObject({ error: 'TARGET_SHIELDED' });
    await shield(def, -SEC);
    const ds = await launch('ds');
    expect(ds.statusCode, ds.body).toBe(200);
    const bomb = await launch(1);
    expect(bomb.statusCode, bomb.body).toBe(200);
    await shield(def, 24 * HOUR);
    for (const r of [ds, bomb]) await land(new Date(Math.max(t.clock.now().getTime(), Date.parse(launchedSchema.parse(r.json()).arriveAt))));
    expect((await world(def)).empUntil).toBeNull();
    expect((await t.view(def)).doc.army.every((s) => s.hpLost === 0)).toBe(true);
    expect(await t.db.select().from(missions).where(and(eq(missions.kind, 'death_star'), eq(missions.status, 'in_flight')))).toEqual([]);
  });

  it('refuses a base far below, spends the launcher’s own shield, and leaves no base that is fought over', async () => {
    await build(atk, 1);
    t.later(13 * HOUR);
    await t.tick();
    await t.db.update(v2Bases).set({ km: 1 }).where(eq(v2Bases.accountId, def.id));
    expect((await launch(1)).json()).toMatchObject({ error: 'TARGET_LOW' });
    await t.db.update(v2Bases).set({ km: 9 }).where(eq(v2Bases.accountId, def.id));
    await t.db.update(v2Bases).set({ underAttackRaidId: randomUUID() }).where(eq(v2Bases.accountId, atk.id));
    expect((await launch(1)).json()).toMatchObject({ error: 'UNDER_ATTACK' });
    await t.db.update(v2Bases).set({ underAttackRaidId: null }).where(eq(v2Bases.accountId, atk.id));
    await shield(atk, 12 * HOUR);
    const r = await launch(1);
    expect(r.statusCode, r.body).toBe(200);
    expect((await t.row(atk)).shieldUntil!.getTime()).toBeLessThan(t.clock.now().getTime() + 12 * HOUR);
  });

  it('warns a base with a radar', async () => {
    await t.setHome(def, { doc: (doc) => ({ ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'rs', type: 'RADAR_STATION', level: 3 }] }, placed: { ...doc.placed, rs: { x: 4, y: 4 } } }) });
    const at = await send('ds');
    t.clock.set(new Date(at.getTime() - 30 * SEC));
    for (let i = 0; i < 4; i++) await t.tick();
    expect(await t.db.select().from(notifications).where(eq(notifications.kind, 'strategic_incoming'))).toHaveLength(1);
  });

  /** G7c (owner 2026-12-03): the Interception Ramp, a defence building over the radar; its level is the charges held. */
  describe('the interception ramp', () => {
    const withRamp = (ramp: number, radar = 6) => (doc: BaseDoc): BaseDoc => ({ ...doc,
      econ: { ...doc.econ, buildings: [...doc.econ.buildings.filter((b) => b.type !== 'INTERCEPT_RAMP' && b.type !== 'RADAR_STATION').map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: 9 } : b),
        ...(radar > 0 ? [{ id: 'rs', type: 'RADAR_STATION' as const, level: radar }] : []), ...(ramp > 0 ? [{ id: 'ir', type: 'INTERCEPT_RAMP' as const, level: ramp }] : [])] },
      placed: { ...doc.placed, rs: { x: 4, y: 4 }, ir: { x: 10, y: 4 } } });
    const load = async (who: Commander) => who.call('POST', `/api/planets/${await home(who)}/interceptor/build`, {});
    const charges = async (who: Commander, status: string) => (await assets(who)).filter((a) => a.type === 'INTERCEPTOR' && a.status === status).length;
    /** One charge loaded and ready on the defender's base. */
    const armed = async () => {
      await t.setHome(def, { doc: withRamp(1), resources: RICH });
      const r = await load(def);
      expect(r.statusCode, r.body).toBe(200);
      t.later(BASE_INTERCEPTOR.seconds * SEC);
      await t.tick();
      expect(await charges(def, 'READY')).toBe(1);
    };

    it('holds what its level allows, at the base’s own price and time', async () => {
      expect((await load(def)).json()).toMatchObject({ error: 'INTERCEPTOR_LOCKED' });
      await t.setHome(def, { doc: withRamp(2), resources: RICH });
      const before = await world(def);
      const r = await load(def);
      expect(r.statusCode, r.body).toBe(200);
      const after = await world(def);
      expect(before.alloy - after.alloy).toBe(BASE_INTERCEPTOR.cost.alloy);
      expect(before.crystal - after.crystal).toBe(BASE_INTERCEPTOR.cost.crystal);
      expect(before.deuterium - after.deuterium).toBe(BASE_INTERCEPTOR.cost.deuterium);
      expect((await assets(def))[0]!.readyAt!.getTime() - t.clock.now().getTime()).toBe(BASE_INTERCEPTOR.seconds * SEC);
      expect((await load(def)).statusCode).toBe(200);
      expect((await load(def)).json()).toMatchObject({ error: 'INTERCEPTOR_LOADED' });
    });

    it('gives back what was paid when a charge fails for good', async () => {
      await t.setHome(def, { doc: withRamp(1), resources: RICH });
      const before = await world(def);
      await load(def);
      await abandonDeathStarBuild(t.db, (await assets(def))[0]!.id, t.clock);
      expect((await world(def)).alloy).toBe(before.alloy);
      expect((await world(def)).deuterium).toBe(before.deuterium);
    });

    it('shoots a Death Star down at the radar’s edge, and the base is never silenced', async () => {
      await armed();
      const at = await send('ds');
      for (let m = 30; m >= 0; m -= 0.5) { const when = at.getTime() - m * MIN; if (when > t.clock.now().getTime()) await land(new Date(when)); }
      expect((await t.db.select().from(strategicInterceptions)).map((i) => i.trigger)).toEqual(['RADAR']);
      expect(await charges(def, 'READY')).toBe(0);
      expect((await world(def)).empUntil).toBeNull();
      expect(await t.db.select().from(notifications).where(eq(notifications.kind, 'strategic_intercepted'))).toHaveLength(2);
    });

    it('shoots a bomb down too, and the fleet at home is whole', async () => {
      await armed();
      const at = await send(1);
      for (let m = 30; m >= 0; m -= 0.5) { const when = at.getTime() - m * MIN; if (when > t.clock.now().getTime()) await land(new Date(when)); }
      expect((await t.db.select().from(radiationBombFlights)).map((f) => [f.status, f.interception?.trigger])).toEqual([['INTERCEPTED', 'RADAR']]);
      expect((await t.view(def)).doc.army.every((s) => s.hpLost === 0)).toBe(true);
    });

    it('a charge with no radar over it does not fire', async () => {
      await armed();
      await t.db.delete(satellites).where(and(eq(satellites.planetId, await home(def)), eq(satellites.type, 'RADAR')));
      const at = await send('ds');
      for (let m = 30; m >= 0; m -= 0.5) { const when = at.getTime() - m * MIN; if (when > t.clock.now().getTime()) await land(new Date(when)); }
      expect(await charges(def, 'READY')).toBe(1);
      expect((await world(def)).empUntil).not.toBeNull();
    });

    it('a radar raised while the weapon is already inside its ring fires at once', async () => {
      await armed();
      await t.db.delete(satellites).where(and(eq(satellites.planetId, await home(def)), eq(satellites.type, 'RADAR')));
      await t.db.update(v2Bases).set({ doc: withRamp(1, 0)((await t.row(def)).doc) }).where(eq(v2Bases.accountId, def.id));
      const at = await send('ds');
      t.clock.set(new Date(at.getTime() - 20 * SEC));
      await t.tick();
      await t.setHome(def, { doc: withRamp(1) });
      await t.tick();
      await t.tick();
      expect(await charges(def, 'READY')).toBe(0);
      expect(await t.db.select().from(strategicInterceptions)).toHaveLength(1);
    });
  });
});
