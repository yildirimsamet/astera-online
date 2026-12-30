import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EARLY_QUIT, capTaken, cargoHold, lootTaken, storageCapacity, trophyOffer, type ArmyShip, type BaseDoc } from '@astera/rules/base2d';
import { BATTLE_ENGINE, battleResult, formationPlaces, runBattle, sampleKm5Base, sampleKm5Garrisons } from '@astera/rules/siege2d';
import { accounts, cosmeticEntitlements, missions, planets, v2Raids } from '../src/db/schema.js';
import { galaxyTraffic } from '../src/services/traffic.js';
import { V2_ENGINE_VERSION } from '../src/services/v2/siege.js';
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
  base: z.object({ layout: z.array(z.object({ kind: z.string() }).passthrough()), garrisons: z.array(z.object({ buildingId: z.string(), ships: z.array(ship) })), formation: z.string() }),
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
  /** The meydan plan (owner 2026-12-06): the south side, the fleet in the standard formation. */
  const PLAN = async () => ({ side: 'S', places: formationPlaces((await stored()).fleet, 'STANDARD', 'ATTACK') });
  const commit = async () => post(atk, 'commit', { plan: await PLAN() });
  /** Orders at the alloy stores (they hold the loot). */
  const ORDERS = [{ tick: 90, ships: [0, 1, 2, 3, 4, 5], building: 'as1' }];
  const LATER = [{ tick: 150, ships: [6, 7, 8, 9, 10], building: 'as2' }];
  /** The server's battle again, from what it stored. */
  const refight = async (endTick: number | null = null) => {
    const raid = await stored();
    const b = runBattle({ layout: raid.snapshot!.layout, seed: raid.seed, fleet: raid.fleet, held: raid.snapshot!.garrisons,
      formation: raid.snapshot!.formation ?? 'STANDARD', silenced: raid.snapshot!.silenced ?? false }, raid.commands, endTick);
    return battleResult(b);
  };

  it('a page still on an older battle engine must update before it scouts, comes back or attacks: it would show another battle than the one settled', async () => {
    const page = (path: string, headers: Record<string, string>, payload: object = {}) =>
      t.app.inject({ method: 'POST', url: `/api/v2/raids/${raidId}/${path}`, headers: { ...atk.headers, 'x-astera-web': 'a'.repeat(40), ...headers }, payload });
    // A page from before it named its engine, and one that names another.
    for (const old of [{}, { 'x-astera-engine': 'v4.2' }] as Record<string, string>[]) {
      for (const path of ['scout', 'resume', 'commit']) {
        const r = await page(path, old, path === 'commit' ? { plan: await PLAN() } : {});
        expect(r.statusCode, path).toBe(426);
        expect(r.json()).toMatchObject({ error: 'UPDATE_REQUIRED' });
      }
    }
    expect((await stored()).status).toBe('ORBIT_READY');
    expect((await page('scout', { 'x-astera-engine': BATTLE_ENGINE })).statusCode).toBe(200);
    expect((await page('commit', { 'x-astera-engine': BATTLE_ENGINE }, { plan: await PLAN() })).statusCode).toBe(200);
  });

  it('scouting shows the base without traps or the hidden pylon, the home fleet and its formation (not who holds which ship), and locks the defender', async () => {
    const r = await post(atk, 'scout');
    expect(r.statusCode, r.body).toBe(200);
    const scout = scoutSchema.parse(r.json());
    expect(scout.status).toBe('SCOUTING');
    expect(scout.base.layout.some((i) => i.kind === 'TRAP')).toBe(false);
    expect(scout.base.layout.some((i) => i.type === 'ARC_PYLON')).toBe(false);
    expect(scout.base.layout.find((i) => i.id === 'cc')).toMatchObject({ type: 'COMMAND_CENTER', level: 5 });
    expect(JSON.stringify(scout)).not.toContain('garrison');
    // Owner 2026-12-08: "İlk aşamada bir alan seçince rakibin formasyonu görünsün" — the home fleet and its line-up.
    const held = (await stored()).snapshot!.garrisons.flatMap((g) => g.ships);
    expect(held.length).toBeGreaterThan(0);
    expect(r.json<{ base: { defence: unknown } }>().base.defence).toEqual({ fleet: held, formation: 'STANDARD' });
    expect(scout.base.loot.ALLOY).toBeGreaterThan(0);
    expect((await def.call('POST', '/api/v2/base/collect', { id: 'r1' })).json()).toMatchObject({ error: 'UNDER_ATTACK' });
    expect((await post(atk, 'scout')).json()).toMatchObject({ error: 'NOT_IN_ORBIT' });
  });

  it('a scout with no plan for 165 s (60 to choose the field, 90 to line up, 15 grace; owner 2026-12-09) turns the fleet home when it may not attack on its own', async () => {
    await t.setHome(atk, { doc: (doc) => ({ ...doc, autoAttack: false }) });
    await post(atk, 'scout');
    t.later(164 * SEC);
    expect((await atk.call('GET', '/api/v2/raids')).json()).toMatchObject([{ status: 'SCOUTING' }]);
    t.later(1 * SEC);
    expect((await atk.call('GET', '/api/v2/raids')).json()).toEqual([]);
    expect((await stored()).status).toBe('TURNED');
    expect((await t.row(def)).underAttackRaidId).toBeNull();
  });

  it('the plan commits: a bad plan is refused, a good one opens the traps, held ships and their formation', async () => {
    await post(atk, 'scout');
    const plan = await PLAN();
    expect((await post(atk, 'commit', { plan: { ...plan, places: plan.places.slice(1) } })).json()).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'BAD_PLAN', index: 0 } });
    expect((await post(atk, 'commit', { plan: { ...plan, places: plan.places.map((p, i) => (i === 0 ? { x: p.x, y: 1 } : p)) } })).json()).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'BAD_PLAN' } });
    expect((await post(atk, 'commit', { plan: { ...plan, places: plan.places.map(() => plan.places[0]!) } })).json(), 'stacked on one spot (R2 S3)').toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'BAD_PLAN' } });
    expect((await post(atk, 'commit', { plan: { ...plan, side: 'Q' } })).statusCode).toBe(400);
    expect((await post(atk, 'commit', {})).statusCode).toBe(400);
    const r = await post(atk, 'commit', { plan });
    expect(r.statusCode, r.body).toBe(200);
    const battle = battleSchema.parse(r.json());
    expect(battle.status).toBe('ACTIVE');
    expect(battle.base.layout.some((i) => i.kind === 'TRAP')).toBe(true);
    expect(battle.base.garrisons.map((g) => g.buildingId).sort()).toEqual(['ch', 'fh1', 'fh2']);
    expect(battle.base.formation).toBe('STANDARD');
    const loot = r.json<{ base: { loot: { perBuilding: Record<string, Record<string, number>>; total: Record<string, number> } } }>().base.loot;
    const sum = Object.values(loot.perBuilding).reduce((n, a) => n + (a.ALLOY ?? 0), 0);
    expect(sum, 'what each building holds, to count the loot as it breaks').toBe(loot.total.ALLOY);
    expect(sum).toBeGreaterThan(0);
  });

  it('checkpoints add orders in order and not ahead of the clock; finish resolves exactly as a replay of the stored inputs', async () => {
    await post(atk, 'scout');
    await commit();
    t.later(4 * SEC);
    expect((await post(atk, 'checkpoint', { commands: ORDERS })).statusCode).toBe(200);
    expect((await post(atk, 'checkpoint', { commands: [{ tick: 10, ships: [5], building: 'cc' }] })).json()).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'OUT_OF_ORDER' } });
    expect((await post(atk, 'checkpoint', { commands: [{ tick: 900, ships: [5], building: 'cc' }] })).json()).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'FUTURE' } });
    expect((await post(atk, 'checkpoint', { commands: [{ tick: 100, ships: [99], building: 'cc' }] })).json()).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'BAD_ORDER' } });
    // A focus order on the field (owner 2026-12-15): known ships at known home-fleet ships, else refused.
    expect((await post(atk, 'checkpoint', { commands: [{ tick: 100, ships: [0], foes: [99] }] })).json()).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'BAD_FOCUS' } });
    expect((await post(atk, 'checkpoint', { commands: [{ tick: 100, ships: [0], foes: [0] }] })).statusCode).toBe(200);
    t.later(2 * SEC);
    const before = { atk: await t.view(atk), def: await t.view(def) };
    const done = await post(atk, 'finish', { commands: LATER });
    expect(done.statusCode, done.body).toBe(200);
    const out = resultSchema.parse(done.json());
    expect(out.status).toBe('RESOLVED');

    const replay = await refight();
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

  /** Owner 2026-12-29: with the whole fleet lost and nothing taken, the rocket was home at once. It flies back like any other. */
  it('a raid that lost every ship and took nothing still sends its rocket home: on the timers, in the galaxy and before the next launch', async () => {
    const [out] = await t.db.select().from(missions).where(eq(missions.kind, 'attack'));
    await t.db.update(v2Raids).set({ fleet: [{ ship: 'SWARM', level: 1, hpLost: 0 }] });
    await post(atk, 'scout');
    expect((await commit()).statusCode).toBe(200);
    t.later(31 * SEC);
    await t.tick();
    const fought = await stored();
    expect(fought).toMatchObject({ status: 'RESOLVED', result: { survivors: [], loot: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } } });

    const home = await homeward();
    expect(home).toMatchObject({ fleet: {}, battleCapsules: null, parentMissionId: out!.id });
    expect(home!.arriveAt.getTime() - home!.departAt.getTime(), 'as long as the way out').toBe(out!.arriveAt.getTime() - out!.departAt.getTime());
    expect(fought.result?.homeAt, 'the end screen counts down to it').toBe(home!.arriveAt.toISOString());

    const timers = async () => (await atk.call('GET', '/api/session/pending')).json<{ pending: { id?: string }[] }>().pending.filter((p) => p.id === home!.id);
    expect(await timers()).toMatchObject([{ kind: 'fleet', leg: 'return', fleet: {}, arriveAt: home!.arriveAt.toISOString() }]);
    t.later(2 * SEC);
    const keeper = (await t.row(def)).planetId;
    const seen = await galaxyTraffic(t.db, home!.seasonId, keeper, t.clock.now());
    expect(seen.find((c) => c.id === home!.id), 'as another commander sees it').toMatchObject({ kind: 'fleet', capsule: true, fleet: {} });

    await t.setHome(atk, { army: ARMY, resources: { DEUTERIUM: 100 } });
    const third = await t.commander('Third');
    await third.call('GET', '/api/v2/base');
    await t.setHome(third, {});
    await t.db.update(planets).set({ x: 0, y: 900, z: 0 }).where(eq(planets.id, (await t.row(third)).planetId));
    const again = async () => (await atk.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(third)).planetId, fleet: { SNIPER: 1 } })).json<{ error?: string }>().error;
    expect(await again()).toBe('CAPSULE_AWAY');
    t.clock.set(home!.arriveAt);
    await t.tick();
    expect(await timers()).toEqual([]);
    expect(await again()).toBeUndefined();
  });

  it('nothing older than the last word heard (5 s of slack) is taken: no rewriting the battle with hindsight (R2 S2)', async () => {
    await post(atk, 'scout');
    await commit();
    t.later(14 * SEC);
    expect((await post(atk, 'checkpoint', { commands: [] })).statusCode).toBe(200);
    const late = [{ tick: 200, ships: [5], building: 'cc' }];
    expect((await post(atk, 'checkpoint', { commands: late })).json()).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'LATE' } });
    expect((await post(atk, 'finish', { commands: late })).json()).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'LATE' } });
    expect((await post(atk, 'checkpoint', { commands: [{ tick: 280, ships: [5], building: 'cc' }] })).statusCode, 'within the slack').toBe(200);
  });

  it('a commander who vanishes mid-battle is resolved 30 s after the last word, by the worker', async () => {
    await post(atk, 'scout');
    await commit();
    t.later(29 * SEC);
    await t.tick();
    expect((await stored()).status).toBe('ACTIVE');
    t.later(1 * SEC);
    await t.tick();
    expect((await stored()).status).toBe('RESOLVED');
    expect((await post(atk, 'checkpoint', { commands: ORDERS })).json()).toMatchObject({ error: 'NOT_ACTIVE' });
  });

  describe('a dropped or refreshed page comes back (A)', () => {
    it('to its scout: the same base and home fleet, and how long it has scouted; nothing restarts', async () => {
      const scout = (await post(atk, 'scout')).json<{ base: unknown }>();
      const scoutedAt = (await stored()).scoutedAt;
      t.later(40 * SEC);
      const back = await post(atk, 'resume');
      expect(back.statusCode, back.body).toBe(200);
      expect(back.json()).toMatchObject({ status: 'SCOUTING', scoutMs: 40 * SEC, base: scout.base });
      expect((await stored()).scoutedAt).toEqual(scoutedAt);
    });

    it('to its battle: the whole base, every order so far and how long it has run; coming back counts as a word heard', async () => {
      await post(atk, 'scout');
      const fought = battleSchema.parse((await commit()).json());
      t.later(5 * SEC);
      expect((await post(atk, 'checkpoint', { commands: ORDERS })).statusCode).toBe(200);
      t.later(20 * SEC);
      const back = await post(atk, 'resume');
      expect(back.statusCode, back.body).toBe(200);
      expect(back.json()).toMatchObject({ status: 'ACTIVE', seed: fought.seed, base: fought.base, battleMs: 25 * SEC, commands: [await PLAN(), ...ORDERS] });
      t.later(20 * SEC);
      await t.tick();
      expect((await stored()).status, '20 s after coming back, not 45 s after the last checkpoint').toBe('ACTIVE');
    });

    it('not to a battle that is over, and not to someone else\'s', async () => {
      await post(atk, 'scout');
      await commit();
      expect((await post(def, 'resume')).statusCode).toBe(404);
      t.later(31 * SEC);
      await t.tick();
      expect((await post(atk, 'resume')).json()).toMatchObject({ error: 'NOT_ACTIVE' });
    });
  });

  /** A base that the battle leaves under a shield or a guard: nobody else may land on it, so the sky over it clears. */
  /** Owner 2026-12-08: one attacker at a time; once the raid is over the defender's shield keeps the next one off. */
  it('a base under attack takes no second fleet, and its shield refuses the next after the raid', async () => {
    const other = await t.commander('Other');
    await other.call('GET', '/api/v2/base');
    await t.setHome(other, { army: [{ ship: 'SWARM', level: 1, hpLost: 0 }], resources: { DEUTERIUM: 100 } });
    const launchOther = async () => (await other.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(def)).planetId, fleet: { SWARM: 1 } })).json<unknown>();
    expect(await launchOther()).toMatchObject({ error: 'TARGET_UNDER_ATTACK' });
    // A base with nothing to fight back: the raid razes it.
    await t.setHome(def, { doc: (doc) => ({ ...doc, army: [], clanHangar: [], econ: { ...doc.econ, buildings: doc.econ.buildings.filter((b) => b.type === 'COMMAND_CENTER' || b.type === 'ALLOY_STORAGE') } }) });
    await post(atk, 'scout');
    await commit();
    t.later(10 * SEC);
    await post(atk, 'finish', { commands: [] });
    expect((await t.view(def)).shieldUntil).not.toBeNull();
    expect(await launchOther()).toMatchObject({ error: 'TARGET_SHIELDED' });
  });

  /** Owner 2026-12-03: every ship at home that can fight rises; the dead wait as wrecks for the Repair Yard. */
  it('the fleet at home takes off against the raid, and the dead leave wrecks the dock rebuilds', async () => {
    await t.setHome(def, { army: [...Array.from({ length: 6 }, () => ({ ship: 'SNIPER' as const, level: 1, hpLost: 0 })), { ship: 'SHIELD', level: 1, hpLost: 0 }] });
    await post(atk, 'scout');
    const raid0 = await stored();
    const hangars = raid0.snapshot!.garrisons.filter((g) => g.buildingId !== 'ch');
    expect(hangars.flatMap((g) => g.ships)).toHaveLength(7);
    await commit();
    t.later(10 * SEC);
    await post(atk, 'finish', { commands: [] });
    const raid = await stored();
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
      await commit();
      t.later(4 * SEC);
      await post(atk, 'checkpoint', { commands: ORDERS });
      t.later(2 * SEC);
      const before = await t.view(def);
      const out = resultSchema.parse((await post(atk, 'finish', { commands: LATER })).json());
      const raid = await stored();
      return { out, before, after: await t.view(def), taken: lootTaken(raid.snapshot!.loot, (await refight()).destroyed) };
    };
    const padAt = (level: number) => (doc: BaseDoc): BaseDoc =>
      ({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'LAUNCH_PAD' ? { ...b, level } : b)) } });

    it('a haul over the hold pays the hold, and the defender loses only that', async () => {
      // The pad lies in ruins by the time the battle ends: its rocket holds nothing (cargoHold(0)). The defender's guns are
      // taken away so the raid surely takes alloy: this is about the hold, not the fight (Faz 5 made the guns stronger).
      await t.setHome(atk, { doc: padAt(0) });
      const guns = new Set(['BASTION', 'HARPOON', 'MORTAR', 'THORN', 'ARC_PYLON']);
      await t.setHome(def, { doc: (doc) => ({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.filter((b) => !guns.has(b.type)) } }) });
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
      const battle = (await commit()).json<{ base: { hold?: unknown } }>();
      expect(battle.base.hold).toEqual(cargoHold(1));
    });

    it('a haul under the hold comes home whole', async () => {
      await t.setHome(atk, { doc: padAt(10) });
      const { out, taken } = await fightAll();
      expect(taken.total.ALLOY).toBeLessThanOrEqual(cargoHold(10).ALLOY);
      expect(out.result.loot).toEqual(taken.total);
    });
  });

  /**
   * OWNER 2026-12-11: IN A BATTLE THE DEFENDER CAN DO NOTHING. From the scout on (siege and battle) no new build, no move,
   * no spending from the galaxy either; a build already running finishes. The raider fights the base it saw.
   */
  describe('the battle lock (owner 2026-12-11)', () => {
    const defPlanet = async () => (await t.row(def)).planetId;
    const galaxySpends = async () => [
      await def.call('POST', `/api/planets/${await defPlanet()}/radiation-bombs/build`, { level: 1 }),
      await def.call('POST', `/api/planets/${await defPlanet()}/interceptor/build`, {}),
      await def.call('POST', `/api/planets/${await defPlanet()}/death-star/build`, {}),
    ];

    it('from the scout on, the defender spends nothing from the galaxy either', async () => {
      const atkPlanet = (await t.row(atk)).planetId;
      // In orbit (before the scout) the defender may still spend from the galaxy (e.g. launch a probe).
      await t.db.update(planets).set({ alloy: 2_000_000, crystal: 2_000_000, deuterium: 20_000 }).where(eq(planets.id, await defPlanet()));
      const inOrbit = await def.call('POST', '/api/intel/probe', { originPlanetId: await defPlanet(), targetPlanetId: atkPlanet });
      expect(inOrbit.statusCode, inOrbit.body).toBe(200);
      const [paid] = await t.db.select().from(planets).where(eq(planets.id, await defPlanet()));
      await post(atk, 'scout');
      for (const r of [...await galaxySpends(), await def.call('POST', '/api/intel/probe', { originPlanetId: await defPlanet(), targetPlanetId: atkPlanet })]) {
        expect(r.json(), r.body).toMatchObject({ error: 'UNDER_ATTACK' });
      }
      await commit();
      for (const r of [...await galaxySpends(), await def.call('POST', '/api/intel/probe', { originPlanetId: await defPlanet(), targetPlanetId: atkPlanet })]) {
        expect(r.json(), r.body).toMatchObject({ error: 'UNDER_ATTACK' });
      }
      const [world] = await t.db.select().from(planets).where(eq(planets.id, await defPlanet()));
      expect(world).toMatchObject({ alloy: paid!.alloy, crystal: paid!.crystal, deuterium: paid!.deuterium });
    });

    it('the loot paid is never more than the defender really lost', async () => {
      await post(atk, 'scout');
      await commit();
      // The stores emptied behind the lock's back (a write no lock catches): the raider must not be paid from nothing.
      await t.db.update(planets).set({ alloy: 0, crystal: 0 }).where(eq(planets.id, await defPlanet()));
      t.later(4 * SEC);
      await post(atk, 'checkpoint', { commands: ORDERS });
      t.later(2 * SEC);
      const out = resultSchema.parse((await post(atk, 'finish', { commands: LATER })).json());
      const frozen = (await stored()).snapshot!.loot.total;
      // Only what the collectors made since is still there to take; the frozen table's pool share is gone.
      expect(frozen.ALLOY).toBeGreaterThan(500);
      expect(out.result.loot.ALLOY).toBeLessThan(frozen.ALLOY / 10);
      expect(out.result.loot.CRYSTAL).toBeLessThan(frozen.CRYSTAL / 10);
    });
  });

  it('two racing finishes settle once', async () => {
    await post(atk, 'scout');
    await commit();
    t.later(10 * SEC);
    const [a, b] = await Promise.all([post(atk, 'finish', { commands: [] }), post(atk, 'finish', { commands: [] })]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
  });

  it('surrender at a tick: the server stops the battle there', async () => {
    await post(atk, 'scout');
    await commit();
    t.later(5 * SEC);
    const out = resultSchema.parse((await post(atk, 'finish', { commands: [], endTick: 120 })).json());
    expect(out.result).toMatchObject({ ticks: 120 });
  });

  /**
   * Owner 2026-12-08: "savaşı başlatıp hemen teslim olursa, evet ceza verelim ... 1 saat savaşamama cooldown'ı ... eksi kupa
   * ... o saldırdıgı kişeye ise 4 saat saldıramasın", but not when the battle is truly lost (a dropout, the clock).
   */
  describe('an early quit', () => {
    const BANS = ['FLEET_UPSET', 'TARGET_QUIT'];
    const launchAt = async (who: Commander) => {
      await t.setHome(atk, { army: ARMY, resources: { DEUTERIUM: 100 } });
      return atk.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(who)).planetId, fleet: { SHIELD: 1 } });
    };
    const refusal = async (who: Commander) => (await launchAt(who)).json<{ error?: string }>().error;
    /** Fights for `ms`, still talking to the server (a word every 20 s; 30 s of silence is a dropout). */
    const fightFor = async (ms: number, endTick?: number) => {
      await post(atk, 'scout');
      await commit();
      for (let left = ms; left > 0; left -= 20 * SEC) {
        t.later(Math.min(left, 20 * SEC));
        if (left > 20 * SEC) expect((await post(atk, 'checkpoint', { commands: [] })).statusCode).toBe(200);
      }
      return resultSchema.parse((await post(atk, 'finish', { commands: [], ...(endTick === undefined ? {} : { endTick }) })).json());
    };

    it('costs the loss trophies, gives the defender none, upsets the fleet for 1 h and keeps that player off limits for 4 h', async () => {
      const third = await t.commander('Third');
      await third.call('GET', '/api/v2/base');
      await t.setHome(third, { doc: km5Doc });
      await t.db.update(planets).set({ x: 1800, y: 0, z: 0 }).where(eq(planets.id, (await t.row(third)).planetId));
      const before = { atk: await t.view(atk), def: await t.view(def) };
      const out = await fightFor(5 * SEC, 120);
      const quitAt = t.clock.now().getTime();
      expect(out.result).toMatchObject({ stars: 0, quit: true, defenderTrophies: 0 });
      const offer = trophyOffer(before.atk.trophies, before.def.trophies);
      expect((await t.view(atk)).trophies).toBe(Math.max(0, before.atk.trophies - offer.loss));
      expect((await t.view(def)).trophies, 'no trophies for a fight that never was').toBe(before.def.trophies);
      const home = (await homeward())!;
      expect(home.fuelPaid, 'the return fuel is never given back (owner 2026-12-08)').toBe(0);
      expect(home.loot?.deuterium ?? 0, 'nothing but the loot rides home').toBe(out.result.loot.DEUTERIUM);

      const upset = { error: 'FLEET_UPSET', params: { until: new Date(quitAt + EARLY_QUIT.upsetMs).toISOString() } };
      expect((await launchAt(third)).json()).toMatchObject(upset);
      t.later(20 * MIN);
      await t.tick();
      expect((await launchAt(def)).json(), 'home again, still upset').toMatchObject(upset);
      t.clock.set(new Date(quitAt + EARLY_QUIT.upsetMs + SEC));
      const elsewhere = await launchAt(third);
      expect(elsewhere.statusCode, elsewhere.body).toBe(200);
      expect((await launchAt(def)).json()).toMatchObject({ error: 'TARGET_QUIT', params: { until: new Date(quitAt + EARLY_QUIT.targetMs).toISOString() } });
      t.clock.set(new Date(quitAt + EARLY_QUIT.targetMs + SEC));
      expect(BANS).not.toContain(await refusal(def));
    });

    it('ending the battle after its first 30 s is an ordinary loss: no bans', async () => {
      const out = await fightFor(31 * SEC, EARLY_QUIT.ticks + 30);
      expect(out.result.quit).toBeUndefined();
      expect(BANS).not.toContain(await refusal(def));
    });

    it('a battle lost to a dropped connection is not a quit', async () => {
      await post(atk, 'scout');
      await commit();
      t.later(30 * SEC);
      await t.tick();
      const raid = await stored();
      expect(raid.status).toBe('RESOLVED');
      expect(raid.result?.quit).toBeUndefined();
      expect(BANS).not.toContain(await refusal(def));
    });
  });

  /** Owner 2026-12-16: "Rakip oyuncularda skinli halini görecek" — each side's ships wear their own commander's skins. */
  it('the scout, the battle and the replay carry each side\'s ship skins, never a skin its commander does not own', async () => {
    const dress = async (who: Commander, owned: boolean) => {
      if (owned) await t.db.insert(cosmeticEntitlements).values({ accountId: who.id, cosmeticId: 'ship-red-dragon', source: 'MANUAL', orderRef: `dragon-${who.id}` });
      await t.db.update(accounts).set({ cosmeticEquipment: { SHIP: { SNIPER: 'ship-red-dragon' } } }).where(eq(accounts.id, who.id));
    };
    await dress(atk, true);
    await dress(def, false);
    const skinned = { ATTACK: { SNIPER: 'ship-red-dragon' }, DEFENSE: {} };
    expect((await post(atk, 'scout')).json()).toMatchObject({ skins: skinned });
    expect((await commit()).json()).toMatchObject({ skins: skinned });
    await t.db.insert(cosmeticEntitlements).values({ accountId: def.id, cosmeticId: 'ship-red-dragon', source: 'MANUAL', orderRef: 'dragon-def' });
    const both = { ATTACK: { SNIPER: 'ship-red-dragon' }, DEFENSE: { SNIPER: 'ship-red-dragon' } };
    expect((await post(atk, 'resume')).json()).toMatchObject({ skins: both });
    expect((await def.call('GET', `/api/v2/raids/${raidId}/replay`)).json()).toMatchObject({ skins: both });
  });

  it('both sides can fetch the replay once the battle is live; it re-fights to the stored result; a stranger cannot; an old engine gives only the summary', async () => {
    const replaySchema = z.object({ engineVersion: z.string(), replayable: z.boolean(), seed: z.number().optional(),
      layout: z.array(z.object({ kind: z.string() }).passthrough()).optional(), commands: z.array(z.object({ tick: z.number() }).passthrough()).optional() }).passthrough();
    await post(atk, 'scout');
    expect((await atk.call('GET', `/api/v2/raids/${raidId}/replay`)).json()).toMatchObject({ error: 'NOT_STARTED' });
    await commit();
    const live = replaySchema.parse((await def.call('GET', `/api/v2/raids/${raidId}/replay`)).json());
    expect(live).toMatchObject({ engineVersion: V2_ENGINE_VERSION, replayable: true, status: 'ACTIVE', formation: 'STANDARD' });
    expect(live.commands).toHaveLength(1);
    t.later(5 * SEC);
    await post(atk, 'finish', { commands: [] });
    const a = replaySchema.parse((await atk.call('GET', `/api/v2/raids/${raidId}/replay`)).json());
    const d = replaySchema.parse((await def.call('GET', `/api/v2/raids/${raidId}/replay`)).json());
    // The same battle for both, but the rocket's room, the raider's own (owner 2026-12-29).
    const { hold, ...told } = z.object({ hold: z.unknown() }).passthrough().parse(a.result);
    expect(hold).toBeDefined();
    expect(d).toEqual({ ...a, result: told });
    const stranger = await t.commander('Stranger');
    expect((await stranger.call('GET', `/api/v2/raids/${raidId}/replay`)).statusCode).toBe(404);
    await t.db.update(v2Raids).set({ engineVersion: 'v2.0' }).where(eq(v2Raids.id, raidId));
    const old = replaySchema.parse((await atk.call('GET', `/api/v2/raids/${raidId}/replay`)).json());
    expect(old).toMatchObject({ replayable: false, engineVersion: 'v2.0' });
    expect(old.commands).toBeUndefined();
  });

  it('a page still on an older battle engine is given only the summary of a replay: it would show another battle than the one settled', async () => {
    await post(atk, 'scout');
    await commit();
    await post(atk, 'finish', { commands: [] });
    const page = async (headers: Record<string, string>) =>
      (await t.app.inject({ method: 'GET', url: `/api/v2/raids/${raidId}/replay`, headers: { ...atk.headers, 'x-astera-web': 'a'.repeat(40), ...headers } })).json<Record<string, unknown>>();
    const { result } = await stored();
    // A page from before replays named their engine, and one that names another.
    for (const old of [{}, { 'x-astera-engine': 'v4.2' }] as Record<string, string>[]) {
      const told = await page(old);
      expect(told).toMatchObject({ replayable: false, status: 'RESOLVED', targetName: 'Keeper', result: { stars: result!.stars, percent: result!.percent } });
      for (const input of ['seed', 'layout', 'garrisons', 'fleet', 'commands']) expect(told).not.toHaveProperty(input);
    }
    expect(await page({ 'x-astera-engine': BATTLE_ENGINE })).toMatchObject({ replayable: true, commands: [{ side: 'S' }] });
  });

  it('the battle log lists fought raids both ways, newest first, with the other side and the outcome', async () => {
    const logSchema = z.array(raidSchema.extend({ role: z.string(), opponent: z.string(), resolvedAt: z.string() }));
    await post(atk, 'scout');
    await commit();
    t.later(5 * SEC);
    await post(atk, 'finish', { commands: [] });
    t.later(10 * MIN);
    await atk.call('GET', '/api/v2/raids');
    const mine = logSchema.parse((await atk.call('GET', '/api/v2/raids/log')).json());
    const theirs = logSchema.parse((await def.call('GET', '/api/v2/raids/log')).json());
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ id: raidId, role: 'ATTACKER', status: 'RESOLVED' });
    expect(mine[0]!.opponent).toContain('Keeper');
    expect(theirs[0]).toMatchObject({ id: raidId, role: 'DEFENDER' });
    expect(theirs[0]!.opponent).toContain('Raider');
    const { hold, ...told } = z.object({ hold: z.unknown() }).passthrough().parse(mine[0]!.result);
    expect(hold).toBeDefined();
    expect(theirs[0]!.result, 'the same battle, without the raider\'s rocket').toEqual(told);
    expect(JSON.stringify(theirs[0])).not.toContain('"fleet"');
    // Whose base it was, for the way there, and what the raid cost the raider (owner 2026-12-22, D12-5).
    const raid = (await t.db.select().from(v2Raids).where(eq(v2Raids.id, raidId)))[0]!;
    expect(mine[0]!.opponentPlanetId).toBe((await t.row(def)).planetId);
    expect(theirs[0]!.opponentPlanetId).toBe((await t.row(atk)).planetId);
    const down = raid.fleet.length - raid.result!.survivors!.length;
    expect(Object.values(z.record(z.number()).parse(mine[0]!.lost)).reduce((n, c) => n + c, 0)).toBe(down);
    expect(theirs[0]).not.toHaveProperty('lost');
    const stranger = await t.commander('Stranger');
    expect((await stranger.call('GET', '/api/v2/raids/log')).json()).toEqual([]);
  });
});
