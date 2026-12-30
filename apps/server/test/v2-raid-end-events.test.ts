import { eq } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmyShip, BaseDoc } from '@astera/rules/base2d';
import { sampleKm5Base, sampleKm5Garrisons } from '@astera/rules/siege2d';
import { missions, planets } from '../src/db/schema.js';
import { ORBIT_MS } from '@astera/rules/base2d';
import { testDb, TEST_DATABASE_URL } from './helpers.js';
import { v2App } from './v2helpers.js';

/**
 * BOTH SIDES HEAR THAT A RAID IS OVER (state review 2026-12-23, MP-07). A raid told the defender when it came and was scouted,
 * never when it ended: their loot, shield and siren stood wrong until the next poll. Whoever a raid touched is told on every
 * way it ends: fought, left alone, called off, expired, or sent home by another raider's win.
 */
type App = Awaited<ReturnType<typeof v2App>>;
type Commander = Awaited<ReturnType<App['commander']>>;
const km5 = (base: BaseDoc): BaseDoc => {
  const items = sampleKm5Base();
  return {
    ...base, econ: { ...base.econ, buildings: items.filter((i) => i.kind !== 'OBSTACLE').map((i) => ({ id: i.id, type: i.type, level: i.level })) },
    placed: Object.fromEntries(items.map((i) => [i.id, { x: i.x, y: i.y }])), obstacles: [],
    army: sampleKm5Garrisons().find((g) => g.buildingId === 'fh1')!.ships, clanHangar: [],
  };
};
const ships = (ship: ArmyShip['ship'], n: number): ArmyShip[] => Array.from({ length: n }, () => ({ ship, level: 2, hpLost: 0 }));
const ARMY = [...ships('SHIELD', 4), ...ships('SNIPER', 8), ...ships('BOMBER', 3)];
const FLEET = { SHIELD: 4, SNIPER: 8, BOMBER: 3 };

const listener = postgres(TEST_DATABASE_URL, { max: 1 });
let heard: { playerId?: string; kind: string }[] = [];
let t: App;
let names = new Map<string, string>();
beforeEach(async () => { t = await v2App(); names = new Map(); });
afterEach(async () => { await t.close(); });
afterAll(async () => { await listener.end(); await (await testDb()).close(); });
await listener.listen('astera_events', (payload) => { heard.push(JSON.parse(payload) as (typeof heard)[number]); });

/** Who heard `raid` since the last call. */
const told = async () => {
  await new Promise((r) => { setTimeout(r, 120); });
  const out = heard.flatMap((e) => (e.kind === 'raid' && e.playerId ? [names.get(e.playerId) ?? '?'] : [])).sort();
  heard = [];
  return out;
};
const at = async (name: string, x: number, defends = false): Promise<Commander> => {
  const who = await t.commander(name);
  await who.call('GET', '/api/v2/base');
  await t.setHome(who, defends ? { doc: km5, resources: { ALLOY: 150_000, CRYSTAL: 150_000 } }
    : { doc: (d) => ({ ...d, research: { SHIELD: 2, SNIPER: 2, BOMBER: 2 } }), army: ARMY, resources: { ALLOY: 1500, CRYSTAL: 1500, DEUTERIUM: 100 } });
  const { planetId } = await t.row(who);
  const [world] = await t.db.update(planets).set({ x, y: 0, z: 0 }).where(eq(planets.id, planetId)).returning();
  names.set(world!.controllerPlayerId!, name);
  return who;
};
const launch = async (raider: Commander, target: Commander) => {
  const sent = await raider.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(target)).planetId, fleet: FLEET });
  expect(sent.statusCode, sent.body).toBe(200);
  return new Date(sent.json<{ arriveAt: string }>().arriveAt);
};
const orbit = async (raider: Commander, target: Commander) => {
  t.clock.set(await launch(raider, target));
  await t.tick();
  return raidOf(raider);
};
const raidOf = async (raider: Commander) => (await raider.call('GET', '/api/v2/raids')).json<{ id: string }[]>()[0]!.id;
const order = async (raider: Commander, id: string, what: string, body?: object) => {
  const done = await raider.call('POST', `/api/v2/raids/${id}/${what}`, body);
  expect(done.statusCode, done.body).toBe(200);
};
const fight = async (raider: Commander, id: string) => {
  await order(raider, id, 'scout');
  await order(raider, id, 'commit', { plan: await t.plan(id) });
};

describe('a raid that ends', () => {
  it('fought to its end: both sides are told', async () => {
    const [raider, keeper] = [await at('Raider', 0), await at('Keeper', 900, true)];
    const id = await orbit(raider, keeper);
    await fight(raider, id);
    t.later(10_000);
    await told();
    await order(raider, id, 'finish', { commands: [] });
    expect(await told()).toEqual(['Keeper', 'Raider']);
  });

  it('left alone mid-battle: the worker settles it and both sides are told', async () => {
    const [raider, keeper] = [await at('Raider', 0), await at('Keeper', 900, true)];
    await fight(raider, await orbit(raider, keeper));
    await told();
    t.later(20 * 60_000);
    await t.tick();
    expect(await told()).toEqual(['Keeper', 'Raider']);
  });

  it('called off from orbit, or gone home when its wait is over: both sides are told', async () => {
    const [raider, keeper] = [await at('Raider', 0), await at('Keeper', 900, true)];
    const id = await orbit(raider, keeper);
    await told();
    await order(raider, id, 'abort');
    expect(await told()).toEqual(['Keeper', 'Raider']);
    const [home] = await t.db.select().from(missions).where(eq(missions.kind, 'return'));
    t.clock.set(home!.arriveAt);
    await t.tick();
    await t.setHome(raider, { doc: (doc) => ({ ...doc, autoAttack: false }) });
    await orbit(raider, keeper);
    await told();
    t.later(ORBIT_MS + 1_000);
    await t.tick();
    expect(await told()).toEqual(['Keeper', 'Raider']);
  });

  it('a win that shields the base tells the raider still flying at it, whose fleet turns home', async () => {
    const [raider, keeper, flying, decoy] = [await at('Raider', 0), await at('Keeper', 900, true), await at('Flying', 9_000), await at('Decoy', 8_100, true)];
    const id = await orbit(raider, keeper);
    await launch(flying, decoy);
    // Only one raider may fly at a base now; a second one is from before that rule, or slipped past it.
    await t.db.update(missions).set({ targetPlanetId: (await t.row(keeper)).planetId }).where(eq(missions.targetPlanetId, (await t.row(decoy)).planetId));
    await fight(raider, id);
    t.later(25_000);
    await told();
    await order(raider, id, 'finish', { commands: [] });
    expect((await t.row(keeper)).shieldUntil).not.toBeNull();
    expect(await told()).toEqual(['Flying', 'Keeper', 'Raider']);
  });
});
