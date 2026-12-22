import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MODULES, speedUpGems, type ArmyShip, type BaseDoc } from '@astera/rules/base2d';
import { formationPlaces, sampleKm5Base, sampleKm5Garrisons } from '@astera/rules/siege2d';
import { missions, neutralPlanetState, planets, v2Raids } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * FAZ 3 — THE MODULE WORKSHOP ON THE SERVER (docs/filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md §4, C1).
 * The workshop's orders go through the base's one door (`mutateBase`). A raid freezes the raider's parts when the
 * fleet reaches orbit; the defender's parts are locked at the scout but stay hidden until the battle opens.
 */
const SEC = 1000;
const raidSchema = z.object({ id: z.string() }).passthrough();
type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;

/** A KM 3 base with a Module Workshop standing. */
const withWorkshop = (doc: BaseDoc): BaseDoc => ({
  ...doc,
  econ: { ...doc.econ, buildings: [...doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 3 } : b)), { id: 'mw', type: 'MODULE_WORKSHOP', level: 1 }] },
});

describe('v2 module workshop orders', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  let me: Commander;
  beforeEach(async () => {
    t = await v2App();
    me = await t.commander('Smith');
    await me.call('GET', '/api/v2/base');
  });
  afterEach(async () => { await t.close(); });

  it('a part levels in the workshop, finishes on the clock or for gems, and a loadout is checked', async () => {
    expect((await me.call('POST', '/api/v2/modules/start', { module: 'FRACTURE_AMP' })).json()).toMatchObject({ error: 'NO_WORKSHOP' });
    await t.setHome(me, { doc: (doc) => ({ ...withWorkshop(doc), econ: { ...withWorkshop(doc).econ, gems: 10_000 } }), resources: { ALLOY: 100_000, CRYSTAL: 100_000 } });

    const started = await me.call('POST', '/api/v2/modules/start', { module: 'FRACTURE_AMP' });
    expect(started.statusCode, started.body).toBe(200);
    const spec = MODULES.FRACTURE_AMP.prices[0]!;
    expect(started.json<{ doc: BaseDoc }>().doc.moduleQueue).toEqual({ module: 'FRACTURE_AMP', toLevel: 1, endsAt: t.clock.now().getTime() + spec.seconds * 1000 });
    expect((await me.call('POST', '/api/v2/modules/start', { module: 'DEATH_SHRAPNEL' })).json()).toMatchObject({ error: 'BUSY' });

    t.later(60 * SEC);
    const gemsBefore = (await t.view(me)).doc.econ.gems;
    const finished = await me.call('POST', '/api/v2/modules/finish');
    expect(finished.statusCode, finished.body).toBe(200);
    const after = finished.json<{ doc: BaseDoc }>().doc;
    expect(after.modules?.FRACTURE_AMP).toBe(1);
    expect(after.moduleQueue ?? null).toBeNull();
    expect(after.econ.gems).toBe(gemsBefore - speedUpGems(spec.seconds - 60));

    const set = await me.call('POST', '/api/v2/modules/loadout', { ship: 'SNIPER', modules: ['FRACTURE_AMP'] });
    expect(set.statusCode, set.body).toBe(200);
    expect(set.json<{ doc: BaseDoc }>().doc.loadouts).toEqual({ SNIPER: ['FRACTURE_AMP'] });
    expect((await me.call('POST', '/api/v2/modules/loadout', { ship: 'SNIPER', modules: ['FRACTURE_AMP', 'POWER_CORE'] })).json()).toMatchObject({ error: 'TOO_MANY', params: { slots: 1 } });
    expect((await me.call('POST', '/api/v2/modules/loadout', { ship: 'REPAIR', modules: ['FRACTURE_AMP'] })).json()).toMatchObject({ error: 'REQUIRES' });
    expect((await me.call('POST', '/api/v2/modules/start', { module: 'LASER_EYES' })).statusCode).toBe(400);
    expect((await me.call('POST', '/api/v2/modules/loadout', { ship: 'SNIPER', modules: 'POWER_CORE' })).statusCode).toBe(400);
  });
});

describe('v2 raid: parts frozen at orbit, the defender’s hidden until the battle (C1)', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  let atk: Commander;
  let def: Commander;
  let raidId: string;
  const post = (who: Commander, path: string, body?: object) => who.call('POST', `/api/v2/raids/${raidId}/${path}`, body);
  const stored = async () => (await t.db.select().from(v2Raids).where(eq(v2Raids.id, raidId)))[0]!;
  const ARMY: ArmyShip[] = [
    ...Array.from({ length: 4 }, () => ({ ship: 'SHIELD' as const, level: 1, hpLost: 0 })),
    ...Array.from({ length: 6 }, () => ({ ship: 'SNIPER' as const, level: 1, hpLost: 0 })),
  ];
  const fitted = (doc: BaseDoc): BaseDoc => ({ ...withWorkshop(doc), modules: { FRACTURE_AMP: 2 }, loadouts: { SNIPER: ['FRACTURE_AMP'], SHIELD: ['REINFORCED_HULL'] } });
  /** The sample KM 5 base with a workshop, its hangars holding a fitted home fleet. */
  const defenderDoc = (base: BaseDoc): BaseDoc => {
    const items = sampleKm5Base();
    const placed = Object.fromEntries(items.map((i) => [i.id, { x: i.x, y: i.y }]));
    const buildings = items.filter((i) => i.kind !== 'OBSTACLE').map((i) => ({ id: i.id, type: i.type, level: i.level })) as BaseDoc['econ']['buildings'];
    const held = sampleKm5Garrisons().find((g) => g.buildingId === 'ch')?.ships ?? [];
    return fitted({ ...base, placed, obstacles: [], clanHangar: held.map((s) => ({ ...s })), econ: { ...base.econ, buildings } });
  };

  beforeEach(async () => {
    t = await v2App();
    atk = await t.commander('Raider');
    def = await t.commander('Keeper');
    await atk.call('GET', '/api/v2/base');
    await def.call('GET', '/api/v2/base');
    await t.setHome(def, { doc: defenderDoc, army: ARMY, resources: { ALLOY: 150_000, CRYSTAL: 150_000 } });
    await t.setHome(atk, { doc: fitted, army: ARMY, resources: { DEUTERIUM: 100 } });
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, (await t.row(atk)).planetId));
    await t.db.update(planets).set({ x: 900, y: 0, z: 0 }).where(eq(planets.id, (await t.row(def)).planetId));
    const launched = await atk.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(def)).planetId, fleet: { SHIELD: 4, SNIPER: 6 } });
    expect(launched.statusCode, launched.body).toBe(200);
    t.clock.set(new Date(launched.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    raidId = z.array(raidSchema).parse((await atk.call('GET', '/api/v2/raids')).json())[0]!.id;
  });
  afterEach(async () => { await t.close(); });

  it('the raider’s parts are frozen when the fleet reaches orbit; a loadout changed later does not reach it', async () => {
    const frozen = (await stored()).fleet;
    expect(frozen.filter((s) => s.ship === 'SNIPER').every((s) => JSON.stringify(s.modules) === JSON.stringify([{ id: 'FRACTURE_AMP', level: 2 }]))).toBe(true);
    expect(frozen.filter((s) => s.ship === 'SHIELD').every((s) => JSON.stringify(s.modules) === JSON.stringify([{ id: 'REINFORCED_HULL', level: 1 }]))).toBe(true);
    const changed = await atk.call('POST', '/api/v2/modules/loadout', { ship: 'SNIPER', modules: [] });
    expect(changed.statusCode, changed.body).toBe(200);
    expect((await stored()).fleet).toEqual(frozen);
  });

  it('the scout locks the defender’s parts but shows the home fleet bare; the battle shows them', async () => {
    const scout = await post(atk, 'scout');
    expect(scout.statusCode, scout.body).toBe(200);
    const locked = (await stored()).snapshot!.garrisons.flatMap((g) => g.ships);
    expect(locked.some((s) => s.ship === 'SNIPER' && JSON.stringify(s.modules) === JSON.stringify([{ id: 'FRACTURE_AMP', level: 2 }]))).toBe(true);
    // The raider's own fleet carries its parts; the defender's side of the view carries none.
    expect(JSON.stringify(scout.json<{ base: unknown }>().base)).not.toContain('modules');
    expect(scout.json<{ base: { defence: { fleet: unknown[] } } }>().base.defence.fleet).toHaveLength(locked.length);

    expect((await def.call('POST', '/api/v2/modules/loadout', { ship: 'SNIPER', modules: [] })).json()).toMatchObject({ error: 'UNDER_ATTACK' });

    const raid = await stored();
    const battle = await post(atk, 'commit', { plan: { side: 'S', places: formationPlaces(raid.fleet, 'STANDARD', 'ATTACK') } });
    expect(battle.statusCode, battle.body).toBe(200);
    const garrisons = battle.json<{ base: { garrisons: { ships: { ship: string; modules?: unknown }[] }[] } }>().base.garrisons;
    expect(garrisons.flatMap((g) => g.ships).some((s) => s.ship === 'SNIPER' && JSON.stringify(s.modules) === JSON.stringify([{ id: 'FRACTURE_AMP', level: 2 }]))).toBe(true);
  });

  it('every ship comes home bare: no part sticks to either army', async () => {
    await post(atk, 'scout');
    const raid = await stored();
    await post(atk, 'commit', { plan: { side: 'S', places: formationPlaces(raid.fleet, 'STANDARD', 'ATTACK') } });
    t.later(10 * SEC);
    const done = await post(atk, 'finish', { commands: [] });
    expect(done.statusCode, done.body).toBe(200);
    expect((await t.view(def)).doc.army.every((s) => !('modules' in s))).toBe(true);
    const home = (await t.db.select().from(missions).where(and(eq(missions.kind, 'return'), eq(missions.status, 'in_flight'))))[0];
    if (home) {
      t.clock.set(home.arriveAt);
      await t.tick();
    }
    expect((await t.view(atk)).doc.army.every((s) => !('modules' in s))).toBe(true);
  });
});

describe('v2 raid on a neutral base: the raider’s parts fly too (owner 2026-12-22)', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  beforeEach(async () => { t = await v2App(); });
  afterEach(async () => { await t.close(); });

  it('freezes the parts on the fleet at orbit, and the ships come home bare', async () => {
    const atk = await t.commander('Raider');
    await atk.call('GET', '/api/v2/base');
    await t.setHome(atk, {
      doc: (doc) => ({ ...withWorkshop(doc), modules: { POWER_CORE: 2 }, loadouts: { SNIPER: ['POWER_CORE'] } }),
      army: Array.from({ length: 6 }, () => ({ ship: 'SNIPER' as const, level: 1, hpLost: 0 })), resources: { DEUTERIUM: 1_000 },
    });
    const home = (await t.row(atk)).planetId;
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, home));
    const [world] = await t.db.select({ seasonId: planets.seasonId }).from(planets).where(eq(planets.id, home));
    const [neutral] = await t.db.insert(planets).values({
      seasonId: world!.seasonId, kind: 'NEUTRAL', controllerPlayerId: null, name: 'Kestrel-4', slotIndex: 9999, x: 900, y: 0, z: 0, lastTickAt: t.clock.now(),
    }).returning();
    await t.db.insert(neutralPlanetState).values({ planetId: neutral!.id, tier: 1, profileSeed: 12345, economyAnchorAt: t.clock.now() });

    const launched = await atk.call('POST', '/api/fleet/launch', { targetPlanetId: neutral!.id, fleet: { SNIPER: 6 } });
    expect(launched.statusCode, launched.body).toBe(200);
    t.clock.set(new Date(launched.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    const [raid] = await t.db.select().from(v2Raids);
    expect(raid!.fleet).toHaveLength(6);
    for (const ship of raid!.fleet) expect(ship.modules).toEqual([{ id: 'POWER_CORE', level: 2 }]);

    const turned = await atk.call('POST', `/api/v2/raids/${raid!.id}/abort`);
    expect(turned.statusCode, turned.body).toBe(200);
    const [back] = await t.db.select().from(missions).where(and(eq(missions.kind, 'return'), eq(missions.status, 'in_flight')));
    t.clock.set(back!.arriveAt);
    await t.tick();
    const army = (await t.view(atk)).doc.army;
    expect(army).toHaveLength(6);
    expect(army.every((s) => !('modules' in s))).toBe(true);
  });
});
