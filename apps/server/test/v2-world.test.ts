import { and, eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { shipMaxHp, storageCapacity, trainSeconds, type ArmyShip } from '@astera/rules/base2d';
import { buildings, missions, planets, players, scheduledEvents, seasons, shards, units, v2Bases } from '../src/db/schema.js';
import { EventWorker } from '../src/worker/loop.js';
import { baseViewSchema } from '../../web/src/api/v2Schemas.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * THE BASE STANDS ON A WORLD OF THE GALAXY (owner 2026-12-03: "eski galaksiye bağla", notebook §11 G1).
 * A commander's base is the third screen of a capital on the round galaxy. What the galaxy needs is kept in
 * the galaxy's own tables and nowhere else: resources on the planet, ships in `units`; the Command Center's
 * level is the world's Core. The base document keeps what only the base knows.
 */
describe('v2 base on a galaxy world', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  beforeEach(async () => { t = await v2App(); });
  afterEach(async () => { await t.close(); });

  const base = async (who: Commander) => {
    const r = await who.call('GET', '/api/v2/base');
    expect(r.statusCode, r.body).toBe(200);
    return baseViewSchema.parse(r.json());
  };
  const worldOf = async (who: Commander) => (await t.db.select({ planet: planets, player: players, season: seasons, shard: shards, doc: v2Bases.doc })
    .from(v2Bases).innerJoin(planets, eq(planets.id, v2Bases.planetId)).innerJoin(players, eq(players.id, planets.controllerPlayerId))
    .innerJoin(seasons, eq(seasons.id, planets.seasonId)).innerJoin(shards, eq(shards.id, seasons.shardId))
    .where(eq(v2Bases.accountId, who.id)))[0]!;
  const homeUnits = async (who: Commander) => {
    const { planet } = await worldOf(who);
    const rows = await t.db.select().from(units).where(and(eq(units.planetId, planet.id), eq(units.location, 'home')));
    return Object.fromEntries(rows.filter((r) => r.count > 0).map((r) => [r.hull, r.count]));
  };
  const tick = async () => {
    await new EventWorker(t.db, t.clock, { pollMs: 1000, batch: 50, staleMinutes: 5, engineMode: 'v2' }, pino({ level: 'silent' })).tick();
  };

  it('founds the base on a capital of the round galaxy, in a season that does not end', async () => {
    const a = await t.commander('Ada');
    const b = await t.commander('Bora');
    const view = await base(a);
    await base(b);
    const one = await worldOf(a);
    const two = await worldOf(b);
    expect(view.planetId).toBe(one.planet.id);
    expect(one.planet).toMatchObject({ kind: 'CAPITAL', seasonId: one.season.id });
    expect(one.player.accountId).toBe(a.id);
    expect(one.season.status).toBe('live');
    expect(one.season.endsAt.getUTCFullYear() - t.clock.now().getUTCFullYear()).toBeGreaterThan(50);
    expect(two.season.id).toBe(one.season.id);
    const r = Math.hypot(one.planet.x, one.planet.y, one.planet.z);
    expect(r).toBeGreaterThan(1000);
    expect(r).toBeLessThanOrEqual(4501);
    expect(Math.hypot(one.planet.x - two.planet.x, one.planet.y - two.planet.y, one.planet.z - two.planet.z)).toBeGreaterThan(400);
    expect(await t.db.select().from(seasons)).toHaveLength(1);
  });

  it('opens the next galaxy when every seat is taken', async () => {
    const a = await t.commander('Ada');
    await base(a);
    await t.db.update(shards).set({ playerCap: 1 });
    const b = await t.commander('Bora');
    await base(b);
    const [one, two] = [await worldOf(a), await worldOf(b)];
    expect([one.shard.ordinal, two.shard.ordinal]).toEqual([1, 2]);
    expect(two.season.id).not.toBe(one.season.id);
  });

  it('keeps resources on the planet only: what is spent leaves it, what lands there is the base’s', async () => {
    const me = await t.commander('Ada');
    expect((await base(me)).doc.econ.resources).toEqual({ ALLOY: 750, CRYSTAL: 2_500, DEUTERIUM: 50 });   // starting crystal (c014a771)
    const { planet, doc } = await worldOf(me);
    expect([planet.alloy, planet.crystal, planet.deuterium]).toEqual([750, 2_500, 50]);
    expect(doc.econ.resources).toEqual({ ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 });
    const r = await me.call('POST', '/api/v2/base/place', { type: 'SHIPYARD', x: 8, y: 8 });
    expect(r.statusCode, r.body).toBe(200);
    const after = baseViewSchema.parse(r.json());
    const left = (await worldOf(me)).planet;
    expect([left.alloy, left.crystal]).toEqual([after.doc.econ.resources.ALLOY, after.doc.econ.resources.CRYSTAL]);
    expect(left.alloy + left.crystal).toBeLessThan(750 + 2_500);
    await t.db.update(planets).set({ alloy: left.alloy + 12.5, deuterium: 7 }).where(eq(planets.id, planet.id));
    expect((await base(me)).doc.econ.resources).toEqual({ ALLOY: left.alloy + 12, CRYSTAL: left.crystal, DEUTERIUM: 7 });
  });

  it('holds millions exactly', async () => {
    const me = await t.commander('Ada');
    await base(me);
    const { planet } = await worldOf(me);
    await t.db.update(planets).set({ alloy: 33_554_435, crystal: 33_554_433 }).where(eq(planets.id, planet.id));
    expect((await base(me)).doc.econ.resources).toMatchObject({ ALLOY: 33_554_435, CRYSTAL: 33_554_433 });
  });

  const yard = async (who: Commander, army: ArmyShip[] = [], crystal = 5000) => {
    await base(who);
    await t.setHome(who, {
      doc: (doc) => ({ ...doc,
        econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'sy', type: 'SHIPYARD', level: 1 }, { id: 'fh', type: 'FLEET_HANGAR', level: 1 }] },
        placed: { ...doc.placed, sy: { x: 9, y: 4 }, fh: { x: 12, y: 30 } } }),
      army, resources: { CRYSTAL: crystal },
    });
  };

  it('keeps ships in `units` only: the base reads them, wounds and all', async () => {
    const me = await t.commander('Ada');
    const hurt = Math.round(shipMaxHp('SWARM', 1) / 3);
    await yard(me, [{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: hurt }, { ship: 'SNIPER', level: 1, hpLost: 0 }]);
    expect(await homeUnits(me)).toEqual({ SWARM: 2, SNIPER: 1 });
    expect((await worldOf(me)).doc.army).toEqual([]);
    const army = (await base(me)).doc.army;
    expect(army).toHaveLength(3);
    expect(army.filter((s) => s.ship === 'SWARM').map((s) => s.hpLost).sort((a, b) => a - b)).toEqual([0, hurt]);
    const { planet } = await worldOf(me);
    await t.db.update(units).set({ count: 0, damage: [] }).where(and(eq(units.planetId, planet.id), eq(units.hull, 'SWARM')));
    expect((await base(me)).doc.army).toEqual([{ ship: 'SNIPER', level: 1, hpLost: 0 }]);
  });

  it('a trained ship stands in the galaxy the moment it is ready', async () => {
    const me = await t.commander('Ada');
    await yard(me);
    const each = trainSeconds('SWARM', (await base(me)).doc) * 1000;   // the onboarding's pace at KM 1 (owner 2026-12-21)
    const r = await me.call('POST', '/api/v2/shipyard/train', { ship: 'SWARM', count: 2 });
    expect(r.statusCode, r.body).toBe(200);
    expect(await homeUnits(me)).toEqual({});
    t.later(each);
    expect((await base(me)).doc.army).toHaveLength(1);
    await tick();
    expect(await homeUnits(me)).toEqual({ SWARM: 1 });
    t.later(each);
    await tick();
    expect(await homeUnits(me)).toEqual({ SWARM: 2 });
    expect((await base(me)).doc.army).toHaveLength(2);
    expect(await t.db.select().from(scheduledEvents).where(and(eq(scheduledEvents.kind, 'base_due'), eq(scheduledEvents.status, 'pending')))).toHaveLength(0);
  });

  it('a base has one due moment booked, and an order that moves it moves the booking', async () => {
    const me = await t.commander('Ada');
    await yard(me);
    const each = trainSeconds('SWARM', (await base(me)).doc) * 1000;
    await me.call('POST', '/api/v2/shipyard/train', { ship: 'SWARM', count: 1 });
    await me.call('POST', '/api/v2/shipyard/train', { ship: 'SWARM', count: 1 });
    const booked = async () => (await t.db.select().from(scheduledEvents).where(and(eq(scheduledEvents.kind, 'base_due'), eq(scheduledEvents.status, 'pending')))).map((e) => e.resolveAt.getTime());
    expect(await booked()).toEqual([t.clock.now().getTime() + each]);
    await me.call('DELETE', '/api/v2/shipyard/queue/0');
    await me.call('DELETE', '/api/v2/shipyard/queue/0');
    expect(await booked()).toEqual([]);
  });

  it('a ship that is away still holds its place in the hangars', async () => {
    const me = await t.commander('Ada');
    // One hangar holds 30 (A1, 2026-12-14): seven Swarms of 4 leave no room for an eighth (owner 2026-12-22).
    await yard(me, Array.from({ length: 7 }, () => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 })), 50_000);
    expect((await me.call('POST', '/api/v2/shipyard/train', { ship: 'SWARM', count: 1 })).json()).toMatchObject({ error: 'NO_ROOM' });
    const { planet, player } = await worldOf(me);
    await t.db.update(units).set({ count: 5 }).where(and(eq(units.planetId, planet.id), eq(units.hull, 'SWARM')));
    const [flight] = await t.db.insert(missions).values({ seasonId: planet.seasonId, kind: 'attack', ownerPlayerId: player.id, originPlanetId: planet.id, targetPlanetId: planet.id,
      fleet: { SWARM: 2 }, distance: 1, fuelPaid: 0, departAt: t.clock.now(), arriveAt: new Date(t.clock.now().getTime() + 60_000) }).returning();
    await t.db.insert(units).values({ planetId: planet.id, ownerPlayerId: player.id, hull: 'SWARM', location: flight!.id, count: 2 });
    const view = await base(me);
    expect(view.doc.army).toHaveLength(5);
    expect(view.doc.away).toEqual({ SWARM: 2 });
    expect((await me.call('POST', '/api/v2/shipyard/train', { ship: 'SWARM', count: 1 })).json()).toMatchObject({ error: 'NO_ROOM' });
  });

  it('the Command Center is the world’s Core', async () => {
    const me = await t.commander('Ada');
    await base(me);
    const { planet } = await worldOf(me);
    const core = async () => (await t.db.select().from(buildings).where(and(eq(buildings.planetId, planet.id), eq(buildings.type, 'CORE'))))[0]?.level;
    expect(await core()).toBe(1);
    await t.setHome(me, { doc: (doc) => ({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, upgradeEndsAt: t.clock.now().getTime() + 60_000 } : b)) } }) });
    t.later(60_000);
    await tick();
    expect(await core()).toBe(2);
  });

  /** Owner 2026-12-03: "evren → galaksi → üs". Signed in, the old galaxy opens on the commander's own world. */
  it('signing in seats a new commander in the galaxy, so the old screens open on their own world', async () => {
    const me = await t.commander('Ada');
    const [first, second] = await Promise.all([me.call('GET', '/api/auth/me'), me.call('GET', '/api/auth/me')]);
    expect(first.statusCode, first.body).toBe(200);
    const placed = first.json<{ placement: { shard: string; planetName: string } | null; starterEligible: boolean }>();
    expect(placed.placement?.planetName).toBe((await worldOf(me)).planet.name);
    expect(placed.starterEligible).toBe(false);
    expect(second.json<{ placement: unknown }>().placement).toEqual(placed.placement);
    expect(await t.db.select().from(v2Bases)).toHaveLength(1);
  });

  it('the world’s view shows the base’s stock against the base’s storages, its ships and nothing made by works it does not have', async () => {
    const me = await t.commander('Ada');
    const view = await base(me);
    await t.setHome(me, { army: [{ ship: 'SWARM', level: 1, hpLost: 0 }] });
    const seen = (await me.call('GET', '/api/planet')).json<{ planet: Record<string, unknown>; fleet: Record<string, number> }>();
    const cap = storageCapacity(view.doc.econ);
    expect(seen.planet).toMatchObject({ alloy: 750, crystal: 2_500, deuterium: 50, alloyCap: cap.ALLOY, crystalCap: cap.CRYSTAL, deuteriumCap: cap.DEUTERIUM,
      alloyPerHour: 0, crystalPerHour: 0, deuteriumPerHour: 0, vaultFloor: 0 });
    expect(seen.fleet).toMatchObject({ SWARM: 1 });
  });
});
