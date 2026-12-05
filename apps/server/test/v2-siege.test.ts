import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { capTaken, cargoHold, deployMask, lootTaken, storageCapacity, type ArmyShip, type BaseDoc, type LayoutItem } from '@astera/rules/base2d';
import { createSiege, queueDrops, sampleKm5Base, sampleKm5Garrisons, siegeResult, splitCommands, stepSiege, validateDrops } from '@astera/rules/siege2d';
import { missions, planets, v2Raids } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 STEP 3.7 (plan §4.3 edge rules 4, 5, 7; EN-21). Scout (no traps, no hidden pylon, no held
 * ships), commit with the first drop (the base's secrets open), checkpoints, finish — and the
 * server fights the siege again from the stored inputs and settles it: loot, trophies, shield,
 * the defender's lost and wounded ships, the survivors flying home. A force-quit resolves itself.
 */
const SEC = 1000;
const MIN = 60 * SEC;
const ship = z.object({ ship: z.string(), level: z.number(), hpLost: z.number() });
const raidSchema = z.object({ id: z.string(), status: z.string(), aborted: z.string().nullable() }).passthrough();
const scoutSchema = raidSchema.extend({
  base: z.object({ layout: z.array(z.object({ id: z.string(), kind: z.string(), type: z.string(), x: z.number(), y: z.number(), level: z.number() }).passthrough()),
    loot: z.object({ ALLOY: z.number(), CRYSTAL: z.number(), DEUTERIUM: z.number() }) }),
});
const battleSchema = raidSchema.extend({
  seed: z.number(),
  base: z.object({ layout: z.array(z.object({ kind: z.string() }).passthrough()), garrisons: z.array(z.object({ buildingId: z.string(), ships: z.array(ship) })) }),
});
const resultSchema = raidSchema.extend({
  result: z.object({ stars: z.number(), percent: z.number(), loot: z.object({ ALLOY: z.number(), CRYSTAL: z.number(), DEUTERIUM: z.number() }),
    trophies: z.number(), survivors: z.array(ship) }).passthrough(),
});

/** The sample KM 5 base as a document, rich, with its fleet at home and clan ships. */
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

describe('v2 live raid: scout, commit, finish, resolve', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;
  let raidId: string;
  const post = (who: Commander, path: string, body?: object) => who.call('POST', `/api/v2/raids/${raidId}/${path}`, body);

  beforeEach(async () => {
    t = await v2App();
    atk = await t.commander('Raider');
    def = await t.commander('Keeper');
    await atk.call('GET', '/api/v2/base');
    await def.call('GET', '/api/v2/base');
    await t.setHome(def, { doc: km5Doc, resources: { ALLOY: 150_000, CRYSTAL: 150_000 } });
    await t.setHome(atk, { doc: (doc) => ({ ...doc, research: { SHIELD: 2, SNIPER: 2, BOMBER: 2 } }), army: ARMY, resources: { DEUTERIUM: 100 } });
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, (await t.row(atk)).planetId));
    await t.db.update(planets).set({ x: 900, y: 0, z: 0 }).where(eq(planets.id, (await t.row(def)).planetId));
    const launched = await atk.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(def)).planetId, fleet: { SHIELD: 4, SNIPER: 8, BOMBER: 3 } });
    expect(launched.statusCode, launched.body).toBe(200);
    t.clock.set(new Date(launched.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    raidId = z.array(raidSchema).parse((await atk.call('GET', '/api/v2/raids')).json())[0]!.id;
  });
  afterEach(async () => { await t.close(); });

  const stored = async () => (await t.db.select().from(v2Raids).where(eq(v2Raids.id, raidId)))[0]!;
  const homeward = async () => (await t.db.select().from(missions).where(and(eq(missions.kind, 'return'), eq(missions.status, 'in_flight'))))[0];
  const SHIELDS = [0, 1, 2, 3].map((i) => ({ tick: i * 3, ship: 'SHIELD', x: 1, y: 17 + i * 2 }));
  const SNIPERS = Array.from({ length: 8 }, (_, i) => ({ tick: 90 + i * 3, ship: 'SNIPER', x: 12 + i * 2, y: 40.5 }));
  const BOMBERS = [0, 1, 2].map((i) => ({ tick: 150 + i * 3, ship: 'BOMBER', x: 40.5, y: 18 + i * 2 }));

  it('scouting shows the base without traps, the hidden pylon or held ships, and locks the defender', async () => {
    const r = await post(atk, 'scout');
    expect(r.statusCode, r.body).toBe(200);
    const scout = scoutSchema.parse(r.json());
    expect(scout.status).toBe('SCOUTING');
    expect(scout.base.layout.some((i) => i.kind === 'TRAP')).toBe(false);
    expect(scout.base.layout.some((i) => i.type === 'ARC_PYLON')).toBe(false);
    expect(scout.base.layout.find((i) => i.id === 'cc')).toMatchObject({ type: 'COMMAND_CENTER', level: 5 });
    expect(JSON.stringify(scout)).not.toContain('garrison');
    expect(scout.base.loot.ALLOY).toBeGreaterThan(0);
    expect((await def.call('POST', '/api/v2/base/collect', { id: 'r1' })).json()).toMatchObject({ error: 'UNDER_ATTACK' });
    expect((await post(atk, 'scout')).json()).toMatchObject({ error: 'NOT_IN_ORBIT' });
  });

  it('a scout with no drop for 45 s turns the fleet home and frees the defender', async () => {
    await post(atk, 'scout');
    t.later(45 * SEC);
    expect((await atk.call('GET', '/api/v2/raids')).json()).toEqual([]);
    expect((await stored()).status).toBe('TURNED');
    expect((await t.row(def)).underAttackRaidId).toBeNull();
  });

  it('the first drop commits: bad drops are refused, a good one opens the traps and held ships', async () => {
    await post(atk, 'scout');
    expect((await post(atk, 'commit', { drops: [{ tick: 0, ship: 'SHIELD', x: 21, y: 21 }] })).json()).toMatchObject({ error: 'BAD_DROPS', params: { code: 'RED_ZONE', index: 0 } });
    expect((await post(atk, 'commit', { drops: [{ tick: 200, ship: 'SHIELD', x: 1, y: 17 }] })).json()).toMatchObject({ error: 'BAD_DROPS', params: { code: 'FUTURE' } });
    expect((await post(atk, 'commit', { drops: [] })).statusCode).toBe(400);
    const r = await post(atk, 'commit', { drops: SHIELDS });
    expect(r.statusCode, r.body).toBe(200);
    const battle = battleSchema.parse(r.json());
    expect(battle.status).toBe('ACTIVE');
    expect(battle.base.layout.some((i) => i.kind === 'TRAP')).toBe(true);
    expect(battle.base.garrisons.map((g) => g.buildingId).sort()).toEqual(['ch', 'fh1', 'fh2']);
    const loot = r.json<{ base: { loot: { perBuilding: Record<string, Record<string, number>>; total: Record<string, number> } } }>().base.loot;
    const sum = Object.values(loot.perBuilding).reduce((n, a) => n + (a.ALLOY ?? 0), 0);
    expect(sum, 'what each building holds, to count the loot as it breaks').toBe(loot.total.ALLOY);
    expect(sum).toBeGreaterThan(0);
  });

  it('checkpoints add drops in order and not ahead of the clock; finish resolves exactly as a replay of the stored inputs', async () => {
    await post(atk, 'scout');
    await post(atk, 'commit', { drops: SHIELDS });
    t.later(4 * SEC);
    expect((await post(atk, 'checkpoint', { drops: SNIPERS })).statusCode).toBe(200);
    expect((await post(atk, 'checkpoint', { drops: [{ tick: 10, ship: 'BOMBER', x: 40.5, y: 18 }] })).json()).toMatchObject({ error: 'BAD_DROPS', params: { code: 'OUT_OF_ORDER' } });
    t.later(2 * SEC);
    const before = { atk: await t.view(atk), def: await t.view(def) };
    const done = await post(atk, 'finish', { drops: BOMBERS });
    expect(done.statusCode, done.body).toBe(200);
    const out = resultSchema.parse(done.json());
    expect(out.status).toBe('RESOLVED');

    const raid = await stored();
    const layout: LayoutItem[] = raid.snapshot!.layout;
    const v = validateDrops(splitCommands(raid.commands).ships, raid.fleet, deployMask(layout));
    if (!v.ok) throw new Error(v.code);
    const s = createSiege({ layout, seed: raid.seed, reserve: raid.fleet.length, garrisons: raid.snapshot!.garrisons });
    queueDrops(s, v.drops);
    while (!s.finished) stepSiege(s);
    const replay = siegeResult(s);
    expect(out.result).toMatchObject({ stars: replay.stars, percent: replay.percent });

    const after = { atk: await t.view(atk), def: await t.view(def) };
    expect((await t.row(def)).underAttackRaidId).toBeNull();
    expect(after.atk.trophies - before.atk.trophies).toBe(out.result.trophies);
    expect(before.def.doc.econ.resources.ALLOY - after.def.doc.econ.resources.ALLOY).toBeGreaterThanOrEqual(0);
    if (replay.percent >= 50 || replay.commandCenterDestroyed) expect(after.def.shieldUntil).not.toBeNull();
    const held = (d: BaseDoc) => d.army.length + d.clanHangar.length;
    expect(held(after.def.doc)).toBe(replay.defenders.filter((x) => x.alive).length + (held(before.def.doc) - replay.defenders.length));

    const home = (await homeward())!;
    expect(Object.values(home.fleet).reduce((n, c) => n + c, 0)).toBe(out.result.survivors.length);
    // Owner 2026-12-04 (K1): the result says when the fleet is home with what it took.
    expect(out.result.homeAt).toBe(home.arriveAt.toISOString());
    expect(home.loot).toEqual({ alloy: out.result.loot.ALLOY, crystal: out.result.loot.CRYSTAL, deuterium: out.result.loot.DEUTERIUM });
    t.clock.set(home.arriveAt);
    await t.tick();
    const landed = await t.view(atk);
    expect(landed.doc.army).toHaveLength(out.result.survivors.length);
    // The storages take what they have room for (a KM 1 base has little).
    const cap = storageCapacity(landed.doc.econ);
    expect(landed.doc.econ.resources.ALLOY).toBe(Math.min(cap.ALLOY, before.atk.doc.econ.resources.ALLOY + out.result.loot.ALLOY));
  });

  it('a commander who vanishes mid-battle is resolved 30 s after the last word, by the worker', async () => {
    await post(atk, 'scout');
    await post(atk, 'commit', { drops: SHIELDS });
    t.later(29 * SEC);
    await t.tick();
    expect((await stored()).status).toBe('ACTIVE');
    t.later(1 * SEC);
    await t.tick();
    expect((await stored()).status).toBe('RESOLVED');
    expect((await post(atk, 'checkpoint', { drops: SNIPERS })).json()).toMatchObject({ error: 'NOT_ACTIVE' });
  });

  /** A base that the battle leaves under a shield or a guard: nobody else may land on it, so the sky over it clears. */
  it('a fought base clears its sky: a fleet waiting over it and one still flying at it turn home, nothing lost', async () => {
    const [waiter, flier] = [await t.commander('Waiter'), await t.commander('Flier')];
    const home: Record<string, number> = {};
    for (const [who, x] of [[waiter, 1300], [flier, 4500]] as const) {
      await who.call('GET', '/api/v2/base');
      await t.db.update(planets).set({ x, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
      await t.setHome(who, { army: [{ ship: 'SWARM', level: 1, hpLost: 0 }], resources: { DEUTERIUM: 100 } });
      const r = await who.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(def)).planetId, fleet: { SWARM: 1 } });
      expect(r.statusCode, r.body).toBe(200);
      home[who.id] = Date.parse(r.json<{ arriveAt: string }>().arriveAt);
    }
    t.clock.set(new Date(home[waiter.id]!));
    await t.tick();
    expect(z.array(raidSchema).parse((await waiter.call('GET', '/api/v2/raids')).json())).toHaveLength(1);
    // A base with nothing to fight back: the raid razes it.
    await t.setHome(def, { doc: (doc) => ({ ...doc, army: [], clanHangar: [], econ: { ...doc.econ, buildings: doc.econ.buildings.filter((b) => b.type === 'COMMAND_CENTER' || b.type === 'ALLOY_STORAGE') } }) });
    await post(atk, 'scout');
    await post(atk, 'commit', { drops: SHIELDS });
    t.later(10 * SEC);
    await post(atk, 'finish', { drops: [...SNIPERS, ...BOMBERS] });
    expect((await t.view(def)).shieldUntil).not.toBeNull();
    const [turned] = await t.db.select().from(v2Raids).where(eq(v2Raids.attackerAccountId, waiter.id));
    expect(turned).toMatchObject({ status: 'TURNED', result: { aborted: 'SHIELDED' } });
    const [recalled] = await t.db.select().from(missions).where(and(eq(missions.kind, 'attack'), eq(missions.status, 'in_flight')));
    expect(recalled?.recalledAt).not.toBeNull();
    t.later(20 * MIN);
    await t.tick();
    for (const who of [waiter, flier]) expect((await t.view(who)).doc.army).toHaveLength(1);
  });

  /** Owner 2026-12-03: every ship at home that can fight rises; the dead wait as wrecks for the Repair Yard. */
  it('the fleet at home takes off against the raid, and the dead leave wrecks the dock rebuilds', async () => {
    await t.setHome(def, { army: [...Array.from({ length: 6 }, () => ({ ship: 'SNIPER' as const, level: 1, hpLost: 0 })), { ship: 'SHIELD', level: 1, hpLost: 0 }] });
    await post(atk, 'scout');
    const raid0 = await stored();
    const hangars = raid0.snapshot!.garrisons.filter((g) => g.buildingId !== 'ch');
    expect(hangars.flatMap((g) => g.ships)).toHaveLength(7);
    await post(atk, 'commit', { drops: SHIELDS });
    t.later(10 * SEC);
    await post(atk, 'finish', { drops: [...SNIPERS, ...BOMBERS] });
    const raid = await stored();
    const s = createSiege({ layout: raid.snapshot!.layout, seed: raid.seed, reserve: raid.fleet.length, garrisons: raid.snapshot!.garrisons });
    const checked = validateDrops(splitCommands(raid.commands).ships, raid.fleet, deployMask(raid.snapshot!.layout));
    if (!checked.ok) throw new Error(checked.code);
    queueDrops(s, checked.drops);
    while (!s.finished) stepSiege(s);
    const after = (await t.view(def)).doc;
    const sent = raid.snapshot!.garrisons.flatMap((g) => (g.buildingId === 'ch' ? [] : g.ships)).length;
    const dead = Object.values(after.wrecks ?? {}).reduce((n, c) => n + c, 0);
    expect(after.army.length + dead).toBe(sent);
    expect(dead).toBeGreaterThan(0);
    const lost = (Object.entries(after.wrecks ?? {}) as [ArmyShip['ship'], number][]).find(([, n]) => n > 0)!;
    const rebuilt = await def.call('POST', '/api/v2/dock/rebuild', { ship: lost[0], count: 1 });
    expect(rebuilt.statusCode, rebuilt.body).toBe(200);
    expect((await t.view(def)).doc.rebuild).toHaveLength(1);
  });

  /** Owner 2026-12-04 (L10): what comes home is what the cargo rocket holds; the rest stays with the defender. */
  describe('the cargo rocket\'s hold', () => {
    const fightAll = async () => {
      await post(atk, 'scout');
      await post(atk, 'commit', { drops: SHIELDS });
      t.later(4 * SEC);
      await post(atk, 'checkpoint', { drops: SNIPERS });
      t.later(2 * SEC);
      const before = await t.view(def);
      const out = resultSchema.parse((await post(atk, 'finish', { drops: BOMBERS })).json());
      const raid = await stored();
      const v = validateDrops(splitCommands(raid.commands).ships, raid.fleet, deployMask(raid.snapshot!.layout));
      if (!v.ok) throw new Error(v.code);
      const s = createSiege({ layout: raid.snapshot!.layout, seed: raid.seed, reserve: raid.fleet.length, garrisons: raid.snapshot!.garrisons });
      queueDrops(s, v.drops);
      while (!s.finished) stepSiege(s);
      return { out, before, after: await t.view(def), taken: lootTaken(raid.snapshot!.loot, siegeResult(s).destroyed) };
    };
    const padAt = (level: number) => (doc: BaseDoc): BaseDoc =>
      ({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'LAUNCH_PAD' ? { ...b, level } : b)) } });

    it('a haul over the hold pays the hold, and the defender loses only that', async () => {
      // The pad lies in ruins by the time the battle ends: its rocket holds nothing (cargoHold(0)).
      await t.setHome(atk, { doc: padAt(0) });
      const { out, before, after, taken } = await fightAll();
      const hold = cargoHold(0);
      expect(taken.total.ALLOY, 'this raid takes more than the rocket holds').toBeGreaterThan(hold.ALLOY);
      expect(out.result.loot).toEqual(capTaken(taken, hold).total);
      expect(out.result.loot).toEqual({ ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 });
      expect(after.doc.econ.resources.ALLOY).toBeGreaterThanOrEqual(before.doc.econ.resources.ALLOY);
      expect(after.doc.econ.resources.CRYSTAL).toBeGreaterThanOrEqual(before.doc.econ.resources.CRYSTAL);
    });

    it('the scout and the battle view say what the rocket holds, so the live count stops there', async () => {
      const scout = (await post(atk, 'scout')).json<{ base: { hold?: unknown } }>();
      expect(scout.base.hold).toEqual(cargoHold(1));
      const battle = (await post(atk, 'commit', { drops: SHIELDS })).json<{ base: { hold?: unknown } }>();
      expect(battle.base.hold).toEqual(cargoHold(1));
    });

    it('a haul under the hold comes home whole', async () => {
      await t.setHome(atk, { doc: padAt(10) });
      const { out, taken } = await fightAll();
      expect(taken.total.ALLOY).toBeLessThanOrEqual(cargoHold(10).ALLOY);
      expect(out.result.loot).toEqual(taken.total);
    });
  });

  it('two racing finishes settle once', async () => {
    await post(atk, 'scout');
    await post(atk, 'commit', { drops: SHIELDS });
    t.later(10 * SEC);
    const [a, b] = await Promise.all([post(atk, 'finish', { drops: [] }), post(atk, 'finish', { drops: [] })]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
  });

  it('surrender at a tick: the server stops the battle there', async () => {
    await post(atk, 'scout');
    await post(atk, 'commit', { drops: SHIELDS });
    t.later(5 * SEC);
    const out = resultSchema.parse((await post(atk, 'finish', { drops: [], endTick: 120 })).json());
    expect(out.result).toMatchObject({ ticks: 120 });
  });

  it('both sides can fetch the replay once the battle is live; it re-fights to the stored result; a stranger cannot; an old engine gives only the summary', async () => {
    const replaySchema = z.object({ engineVersion: z.string(), replayable: z.boolean(), seed: z.number().optional(),
      layout: z.array(z.object({ kind: z.string() }).passthrough()).optional(), commands: z.array(z.object({ tick: z.number() }).passthrough()).optional() }).passthrough();
    await post(atk, 'scout');
    expect((await atk.call('GET', `/api/v2/raids/${raidId}/replay`)).json()).toMatchObject({ error: 'NOT_STARTED' });
    await post(atk, 'commit', { drops: SHIELDS });
    const live = replaySchema.parse((await def.call('GET', `/api/v2/raids/${raidId}/replay`)).json());
    expect(live).toMatchObject({ engineVersion: 'v2.3', replayable: true, status: 'ACTIVE' });
    expect(live.commands).toHaveLength(4);
    t.later(5 * SEC);
    await post(atk, 'finish', { drops: [] });
    const a = replaySchema.parse((await atk.call('GET', `/api/v2/raids/${raidId}/replay`)).json());
    const d = replaySchema.parse((await def.call('GET', `/api/v2/raids/${raidId}/replay`)).json());
    expect(d).toEqual(a);
    const stranger = await t.commander('Stranger');
    expect((await stranger.call('GET', `/api/v2/raids/${raidId}/replay`)).statusCode).toBe(404);
    await t.db.update(v2Raids).set({ engineVersion: 'v2.0' }).where(eq(v2Raids.id, raidId));
    const old = replaySchema.parse((await atk.call('GET', `/api/v2/raids/${raidId}/replay`)).json());
    expect(old).toMatchObject({ replayable: false, engineVersion: 'v2.0' });
    expect(old.commands).toBeUndefined();
  });

  it('the battle log lists fought raids both ways, newest first, with the other side and the outcome', async () => {
    const logSchema = z.array(raidSchema.extend({ role: z.string(), opponent: z.string(), resolvedAt: z.string() }));
    await post(atk, 'scout');
    await post(atk, 'commit', { drops: SHIELDS });
    t.later(5 * SEC);
    await post(atk, 'finish', { drops: [] });
    t.later(10 * MIN);
    await atk.call('GET', '/api/v2/raids');
    const mine = logSchema.parse((await atk.call('GET', '/api/v2/raids/log')).json());
    const theirs = logSchema.parse((await def.call('GET', '/api/v2/raids/log')).json());
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ id: raidId, role: 'ATTACKER', status: 'RESOLVED' });
    expect(mine[0]!.opponent).toContain('Keeper');
    expect(theirs[0]).toMatchObject({ id: raidId, role: 'DEFENDER' });
    expect(theirs[0]!.opponent).toContain('Raider');
    expect(theirs[0]!.result).toEqual(mine[0]!.result);
    expect(JSON.stringify(theirs[0])).not.toContain('"fleet"');
    const stranger = await t.commander('Stranger');
    expect((await stranger.call('GET', '/api/v2/raids/log')).json()).toEqual([]);
  });
});
