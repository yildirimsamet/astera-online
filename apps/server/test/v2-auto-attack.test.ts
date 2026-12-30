import type * as Sentry from '@sentry/node';
import { captureException } from '@sentry/node';
import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ORBIT_MS, applyWideHold, cargoHold, shieldAfterOwnAttack, type ArmyShip, type BaseDoc, type CapsuleCounts } from '@astera/rules/base2d';
import { BASE_SIDES, battleResult, formationPlaces, runBattle, sampleKm5Base, sampleKm5Garrisons, type BattleCommand } from '@astera/rules/siege2d';
import { baseViewSchema, raidListSchema, raidLogSchema, replaySchema } from '../../web/src/api/v2Schemas.js';
import { createDb } from '../src/db/client.js';
import { clanMemberships, clans, missions, planets, v2Bases, v2NeutralBases, v2Raids } from '../src/db/schema.js';
import { registerPushDevice, setPushTransport, type PushMessage } from '../src/services/notificationCenter.js';
import { autoFoughtMessage, raidOrbitMessage } from '../src/services/v2/raidPush.js';
import { SCOUT_MS } from '../src/services/v2/battleClock.js';
import { sweepV2Raids } from '../src/services/v2/raids.js';
import { galaxyTraffic } from '../src/services/traffic.js';
import { TEST_DATABASE_URL, testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

vi.mock('@sentry/node', async (original) => ({ ...await original<typeof Sentry>(), captureException: vi.fn() }));

afterAll(async () => { await (await testDb()).close(); });

/**
 * AUTO ATTACK (owner 2026-12-26, docs/v2-buyume/faz-04-otomatik-saldiri.md). A fleet nobody commands within its ten minutes
 * attacks on its own, in the ready line-up, without orders or capsules, unless its commander turned that off. The battle
 * lasts as long as it really lasts, its commander may join while it does, and the defender never learns that nobody led it.
 */
const SEC = 1000;
const TICK_MS = SEC / 30;
const HAND_MS = 225 * SEC;
const km5Doc = (base: BaseDoc): BaseDoc => {
  const items = sampleKm5Base();
  const held = sampleKm5Garrisons();
  return {
    ...base,
    econ: { ...base.econ, buildings: items.filter((i) => i.kind !== 'OBSTACLE').map((i) => ({ id: i.id, type: i.type, level: i.level })) },
    placed: Object.fromEntries(items.map((i) => [i.id, { x: i.x, y: i.y }])),
    obstacles: [],
    army: held.find((g) => g.buildingId === 'fh1')!.ships,
  };
};
const ships = (ship: ArmyShip['ship'], n: number): ArmyShip[] => Array.from({ length: n }, () => ({ ship, level: 2, hpLost: 0 }));
const ARMY = [...ships('SHIELD', 4), ...ships('SNIPER', 8), ...ships('BOMBER', 3)];

type App = Awaited<ReturnType<typeof v2App>>;
type Commander = Awaited<ReturnType<App['commander']>>;
let t: App;
let atk: Commander;
let def: Commander;
let sent: { tokens: string[]; message: PushMessage }[];
let arrived: Date;
let raidId: string;

const stored = async () => (await t.db.select().from(v2Raids).where(eq(v2Raids.id, raidId)))[0]!;
const post = (path: string, body?: object, who = atk) => who.call('POST', `/api/v2/raids/${raidId}/${path}`, body);
const autoAttack = async (on: boolean) => {
  const res = await atk.call('POST', '/api/v2/army/auto-attack', { on });
  expect(res.statusCode, res.body).toBe(200);
  return res;
};
const neutralWorld = async () => (await t.db.select({ id: planets.id }).from(planets).where(and(eq(planets.kind, 'NEUTRAL'), eq(planets.seasonId, (await season()))))
  .orderBy(planets.name).limit(1))[0]!.id;
const season = async () => (await t.db.select({ id: planets.seasonId }).from(planets).where(eq(planets.id, (await t.row(atk)).planetId)))[0]!.id;
/** Send the fleet and stop the clock where it takes up orbit. */
const fly = async (targetPlanetId: string, capsules?: CapsuleCounts) => {
  const res = await atk.call('POST', '/api/fleet/launch', { targetPlanetId, fleet: { SHIELD: 4, SNIPER: 8, BOMBER: 3 }, ...(capsules ? { capsules } : {}) });
  expect(res.statusCode, res.body).toBe(200);
  arrived = new Date(res.json<{ arriveAt: string }>().arriveAt);
};
const arrive = async () => {
  t.clock.set(arrived);
  await t.tick();
  raidId = (await t.db.select().from(v2Raids).where(eq(v2Raids.attackerAccountId, atk.id)))[0]!.id;
  // The server draws the seed: one that always gives the same battle here, and wins a star over the keeper.
  await t.db.update(v2Raids).set({ seed: 12 }).where(eq(v2Raids.id, raidId));
};
const overKeeper = async () => { await fly((await t.row(def)).planetId); await arrive(); };
const overNeutral = async () => { await fly(await neutralWorld()); await arrive(); };
/** The ten minutes are up. */
const waitOut = async () => { t.clock.set(new Date(arrived.getTime() + ORBIT_MS)); await t.tick(); };
/** The battle again from what is stored, as any replay fights it. */
const refight = async (commands?: readonly BattleCommand[]) => {
  const raid = await stored();
  const snap = raid.snapshot!;
  return battleResult(runBattle({ layout: snap.layout, seed: raid.seed, fleet: raid.fleet, held: snap.garrisons, formation: snap.formation ?? 'STANDARD',
    silenced: snap.silenced ?? false, ...(snap.boosts ? { boosts: snap.boosts } : {}) }, commands ?? raid.commands, null));
};

beforeEach(async () => {
  vi.mocked(captureException).mockClear();
  // Noon: a defender's push waits for the morning at night.
  t = await v2App(new Date('2026-12-02T12:00:00.000Z'));
  sent = [];
  setPushTransport({ send: (tokens, message) => { sent.push({ tokens, message }); return Promise.resolve({ invalid: [], accepted: tokens.length }); } });
  [atk, def] = [await t.commander('Raider'), await t.commander('Keeper')];
  for (const [i, who] of [atk, def].entries()) {
    await who.call('GET', '/api/v2/base');
    await t.db.update(planets).set({ x: i * 900, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
    await registerPushDevice(t.db, who.id, i === 0 ? 'atk-phone' : 'def-phone', 'android', 'tr', t.clock, 0);
  }
  await t.setHome(def, { doc: km5Doc, resources: { ALLOY: 150_000, CRYSTAL: 150_000 } });
  await t.setHome(atk, { doc: (doc) => ({ ...doc, research: { SHIELD: 2, SNIPER: 2, BOMBER: 2 } }), army: ARMY, resources: { DEUTERIUM: 500 } });
  await t.db.update(planets).set({ name: 'Vega' }).where(eq(planets.id, (await t.row(def)).planetId));
});
afterEach(async () => { setPushTransport(null); await t.close(); });

describe('the switch', () => {
  it('is on for a base that never set it; when the ten minutes are up the fleet attacks', async () => {
    expect((await t.row(atk)).doc).not.toHaveProperty('autoAttack');
    await overKeeper();
    expect((await t.row(atk)).doc.autoAttack, 'the launch writes down what the switch showed').toBe(true);
    t.clock.set(new Date(arrived.getTime() + ORBIT_MS - 1));
    await t.tick();
    expect((await stored()).status).toBe('ORBIT_READY');
    await waitOut();
    const now = t.clock.now();
    const raid = await stored();
    expect(raid).toMatchObject({ status: 'ACTIVE', auto: true, scoutedAt: now, committedAt: now, lastHeartbeatAt: null, resolvedAt: null, result: null });
    expect(raid.commands, 'the ready line-up on the seed\'s side, no order, no capsule').toEqual([
      { tick: 0, side: BASE_SIDES[raid.seed % 4], places: formationPlaces(raid.fleet, 'STANDARD', 'ATTACK') },
    ]);
    expect((await t.row(def)).underAttackRaidId).toBe(raidId);
  });

  it('off: the fleet flies home whole, as before', async () => {
    await autoAttack(false);
    await overKeeper();
    await waitOut();
    expect(await stored()).toMatchObject({ status: 'TURNED', auto: false, result: { aborted: 'EXPIRED' } });
  });

  it('a launch leaves it off where it was turned off', async () => {
    await autoAttack(false);
    await overKeeper();
    expect((await t.row(atk)).doc.autoAttack).toBe(false);
  });

  /** Release rehearsal 2026-12-29: a fleet the release before this one sent. Its commander saw no switch and was told it comes home. */
  describe('a fleet that left before there was a switch', () => {
    const sentBefore = async () => { await t.setHome(atk, { doc: ({ autoAttack: _none, ...doc }) => doc }); };
    it('flies home when the ten minutes are up, and its commander is told so', async () => {
      await fly((await t.row(def)).planetId);
      await sentBefore();
      await arrive();
      t.later(2 * SEC);
      await t.tick();
      expect(sent.filter((s) => s.tokens.includes('atk-phone')).map((s) => s.message.title)).toEqual(['Filon savaşa hazır']);
      await waitOut();
      expect(await stored()).toMatchObject({ status: 'TURNED', auto: false, result: { aborted: 'EXPIRED' } });
    });
    it('flies home from a look nobody followed with a plan', async () => {
      await overKeeper();
      await sentBefore();
      expect((await post('scout')).statusCode).toBe(200);
      t.later(SCOUT_MS);
      await t.tick();
      expect(await stored()).toMatchObject({ status: 'TURNED', auto: false });
    });
    it('attacks if its commander turns the switch on', async () => {
      await overKeeper();
      await sentBefore();
      await autoAttack(true);
      await waitOut();
      expect(await stored()).toMatchObject({ status: 'ACTIVE', auto: true });
    });
  });

  it.each([[true, 'ACTIVE'], [false, 'TURNED']] as const)('may be changed in flight and over the target; how it stands when the time is up counts (%s)', async (last, status) => {
    await fly((await t.row(def)).planetId);
    await autoAttack(last);
    await arrive();
    await autoAttack(!last);
    t.clock.set(new Date(arrived.getTime() + ORBIT_MS - SEC));
    await autoAttack(last);
    await waitOut();
    expect((await stored()).status).toBe(status);
  });

  it('is refused anything but yes or no', async () => {
    for (const body of [{}, { on: 'yes' }, { on: null }]) expect((await atk.call('POST', '/api/v2/army/auto-attack', body)).statusCode).toBe(400);
  });

  it('a base that carries the setting still opens in the client players have installed, whole', async () => {
    const answer = (await autoAttack(false)).json<{ doc: BaseDoc }>();
    expect(answer.doc.autoAttack).toBe(false);
    const read = baseViewSchema.safeParse(answer);
    expect(read.error).toBeUndefined();
    // The same base as without the field, as far as such a client can tell.
    const { autoAttack: _new, ...known } = answer.doc;
    expect(read.data?.doc).toMatchObject(baseViewSchema.parse({ ...answer, doc: known }).doc);
  });
});

describe('the battle it fights', () => {
  it('lasts as long as it really lasts: silence does not end it, nothing is written before its end, and then the stored battle is settled', async () => {
    await overKeeper();
    await waitOut();
    const started = t.clock.now().getTime();
    const fought = await refight();
    expect(fought.ticks).toBeGreaterThan(31 * 30);
    const end = started + Math.ceil(fought.ticks * TICK_MS);
    expect((await stored()).ttlAt!.getTime()).toBe(end);
    for (const ms of [started + 31 * SEC, end - 1]) {
      t.clock.set(new Date(ms));
      await t.tick();
      expect(await stored()).toMatchObject({ status: 'ACTIVE', result: null });
    }
    t.clock.set(new Date(end));
    await t.tick();
    const raid = await stored();
    expect(raid).toMatchObject({ status: 'RESOLVED', auto: true, result: { stars: fought.stars, percent: fought.percent, ticks: fought.ticks } });
    expect(raid.result?.quit).toBeUndefined();
    expect((await t.row(def)).underAttackRaidId).toBeNull();
    const [home] = await t.db.select().from(missions).where(and(eq(missions.kind, 'return'), eq(missions.parentMissionId, raid.missionId)));
    expect(home?.loot).toEqual({ alloy: raid.result!.loot!.ALLOY, crystal: raid.result!.loot!.CRYSTAL, deuterium: raid.result!.loot!.DEUTERIUM });
  });

  /** Its end screen draws the haul against the rocket's room, as the live battle's does (owner 2026-12-29). */
  it('tells its commander what the rocket had room for, Wide Hold included; the defender never hears it', async () => {
    await t.setHome(atk, { doc: (doc) => ({ ...doc, tree: { WIDE_HOLD: 2 } }) });
    await overKeeper();
    const pad = Math.max(...(await t.row(atk)).doc.econ.buildings.map((b) => (b.type === 'LAUNCH_PAD' ? b.level : 0)));
    await waitOut();
    t.clock.set((await stored()).ttlAt!);
    await t.tick();
    const entry = async (who: Commander) => raidLogSchema.parse((await who.call('GET', '/api/v2/raids/log')).json())[0]!.result!;
    const hold = applyWideHold(cargoHold(pad), { WIDE_HOLD: 2 });
    expect(hold.ALLOY, 'the skill counts').toBeGreaterThan(cargoHold(pad).ALLOY);
    expect((await entry(atk)).hold).toEqual(hold);
    for (const r of ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const) expect((await entry(atk)).loot![r]).toBeLessThanOrEqual(hold[r]);
    expect(await entry(def)).not.toHaveProperty('hold');
    expect((await def.call('GET', `/api/v2/raids/${raidId}/replay`)).json<{ result: object }>().result).not.toHaveProperty('hold');
  });

  it('carries its capsules home unused', async () => {
    await t.setHome(atk, { doc: (doc) => ({ ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'lab9', type: 'CAPSULE_LAB' as const, level: 3 }] }, capsules: { RAGE: 1 } }) });
    await fly((await t.row(def)).planetId, { RAGE: 1 });
    await arrive();
    await waitOut();
    t.clock.set((await stored()).ttlAt!);
    await t.tick();
    const raid = await stored();
    expect(raid.result?.capsulesUsed).toBeUndefined();
    const [home] = await t.db.select().from(missions).where(eq(missions.parentMissionId, raid.missionId));
    expect(home?.battleCapsules).toMatchObject({ RAGE: 1 });
  });

  it('a late worker starts it when it is back, not in the past', async () => {
    await overKeeper();
    const late = new Date(arrived.getTime() + ORBIT_MS + 3_600_000);
    t.clock.set(late);
    await t.tick();
    expect(await stored()).toMatchObject({ status: 'ACTIVE', committedAt: late, scoutedAt: late });
  });

  it('two processes that reach it at once start it once', async () => {
    await overKeeper();
    t.clock.set(new Date(arrived.getTime() + ORBIT_MS));
    const before = (await t.row(def)).version;
    // The worker is a process of its own: its own pool, its own connections.
    const rival = createDb(TEST_DATABASE_URL, { max: 4 });
    const passes = await Promise.allSettled([...Array.from({ length: 4 }, () => sweepV2Raids(t.db, t.clock)), sweepV2Raids(rival.db, t.clock),
      atk.call('GET', '/api/v2/raids'), def.call('GET', '/api/v2/base')]);
    expect(passes.filter((p) => p.status === 'rejected')).toEqual([]);
    await rival.close();
    const raid = await stored();
    expect(raid).toMatchObject({ status: 'ACTIVE', auto: true });
    expect(raid.commands).toHaveLength(1);
    expect((await t.row(def)).version, 'the defender was locked once').toBe(before + 1);
    expect(vi.mocked(captureException)).not.toHaveBeenCalled();
  });

  it('its end reached by two processes at once is settled once', async () => {
    await overKeeper();
    await waitOut();
    t.clock.set((await stored()).ttlAt!);
    await Promise.all(Array.from({ length: 4 }, () => sweepV2Raids(t.db, t.clock)));
    expect(await t.db.select().from(missions).where(eq(missions.kind, 'return'))).toHaveLength(1);
  });
});

describe('its commander comes back', () => {
  beforeEach(async () => { await overKeeper(); await waitOut(); t.later(20 * SEC); });

  it('joins where it stands, may give orders, and the result is the battle with them', async () => {
    const alone = await stored();
    const before = await refight();
    const joined = await post('resume');
    expect(joined.statusCode, joined.body).toBe(200);
    expect(joined.json()).toMatchObject({ status: 'ACTIVE', auto: true, battleMs: 20 * SEC, commands: alone.commands });
    expect(await stored()).toMatchObject({ lastHeartbeatAt: t.clock.now(), ttlAt: new Date(alone.committedAt!.getTime() + HAND_MS) });
    t.later(2 * SEC);
    const order = { tick: 22 * 30, ships: Array.from({ length: 15 }, (_, i) => i), building: 'as1' };
    expect((await post('checkpoint', { commands: [order] })).statusCode).toBe(200);
    t.later(2 * SEC);
    const done = await post('finish', { commands: [] });
    expect(done.statusCode, done.body).toBe(200);
    const raid = await stored();
    const after = await refight();
    expect(raid.commands).toEqual([...alone.commands, order]);
    expect(raid.result).toMatchObject({ stars: after.stars, percent: after.percent, ticks: after.ticks });
    expect(after, 'the order changed the battle').not.toEqual(before);
  });

  it('joins and leaves: 30 s later the rest is fought without them', async () => {
    await post('resume');
    t.later(29 * SEC);
    await t.tick();
    expect((await stored()).status).toBe('ACTIVE');
    t.later(SEC);
    await t.tick();
    const raid = await stored();
    expect(raid.status).toBe('RESOLVED');
    expect(raid.result).toMatchObject({ percent: (await refight()).percent });
  });

  it('nobody orders or ends it without joining: an order from its past would rewrite the battle', async () => {
    expect((await post('checkpoint', { commands: [{ tick: 1, ships: [0], building: 'cc' }] })).json()).toMatchObject({ error: 'NOT_ACTIVE' });
    expect((await post('finish', { commands: [], endTick: 1 })).json()).toMatchObject({ error: 'NOT_ACTIVE' });
    await post('resume');
    expect((await post('checkpoint', { commands: [{ tick: 1, ships: [0], building: 'cc' }] })).json()).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'LATE' } });
  });
});

/** A commander who looked and dropped out (coordinator 2026-12-26): the raid is not lost while the switch is on. */
describe('a look nobody follows with a plan', () => {
  const lock = async () => (await t.row(def)).underAttackRaidId;
  /** The base is looked at a minute after the arrival; the clock stops where the window runs out. */
  const lookAndDrop = async () => {
    await overKeeper();
    t.later(60 * SEC);
    expect((await post('scout')).statusCode).toBe(200);
    t.later(SCOUT_MS - 1);
    await t.tick();
    expect((await stored()).status).toBe('SCOUTING');
    t.later(1);
  };

  it('on: the fleet attacks from the look already taken, and the target is never free in between', async () => {
    await lookAndDrop();
    const looked = await stored();
    const before = await lock();
    const version = (await t.row(def)).version;
    await t.tick();
    const now = t.clock.now();
    const raid = await stored();
    expect(raid).toMatchObject({ status: 'ACTIVE', auto: true, scoutedAt: looked.scoutedAt, committedAt: now, lastHeartbeatAt: null, resolvedAt: null });
    expect(raid.snapshot, 'no second look').toEqual(looked.snapshot);
    expect(raid.commands).toEqual([{ tick: 0, side: BASE_SIDES[raid.seed % 4], places: formationPlaces(raid.fleet, 'STANDARD', 'ATTACK') }]);
    expect(raid.ttlAt!.getTime()).toBe(now.getTime() + Math.ceil((await refight()).ticks * TICK_MS));
    expect([before, await lock()]).toEqual([raidId, raidId]);
    expect((await t.row(def)).version, 'the defender is neither locked again nor told again').toBe(version);
    t.clock.set(raid.ttlAt!);
    await t.tick();
    expect(await stored()).toMatchObject({ status: 'RESOLVED', auto: true });
    expect((await t.row(def)).underAttackRaidId).toBeNull();
  });

  it('on: its commander, back in time, joins that battle', async () => {
    await lookAndDrop();
    t.later(5 * SEC);
    // The reads of a screen that comes back move the raid on by themselves.
    expect((await post('resume')).json()).toMatchObject({ status: 'ACTIVE', auto: true, battleMs: 0 });
    expect((await stored()).lastHeartbeatAt).toEqual(t.clock.now());
  });

  it('off: the fleet flies home, as before', async () => {
    await autoAttack(false);
    await lookAndDrop();
    const end = t.clock.now();
    await t.tick();
    expect(await stored()).toMatchObject({ status: 'TURNED', auto: false, result: { aborted: 'EXPIRED' }, resolvedAt: end });
    expect((await t.row(def)).underAttackRaidId).toBeNull();
  });

  it('called home by hand while it looks, it comes home', async () => {
    await overKeeper();
    await post('scout');
    t.later(30 * SEC);
    expect((await post('abort')).statusCode).toBe(200);
    t.later(SCOUT_MS);
    await t.tick();
    expect(await stored()).toMatchObject({ status: 'TURNED', auto: false, result: { aborted: 'RECALLED' } });
    expect((await t.row(def)).underAttackRaidId).toBeNull();
  });

  it('two processes that reach it at once start it once', async () => {
    await lookAndDrop();
    const rival = createDb(TEST_DATABASE_URL, { max: 4 });
    const passes = await Promise.allSettled([...Array.from({ length: 3 }, () => sweepV2Raids(t.db, t.clock)), sweepV2Raids(rival.db, t.clock), atk.call('GET', '/api/v2/raids')]);
    await rival.close();
    expect(passes.filter((p) => p.status === 'rejected')).toEqual([]);
    const raid = await stored();
    expect(raid).toMatchObject({ status: 'ACTIVE', auto: true, committedAt: t.clock.now() });
    expect(raid.commands).toHaveLength(1);
    expect(raid.ttlAt!.getTime()).toBe(t.clock.now().getTime() + Math.ceil((await refight()).ticks * TICK_MS));
    expect(await t.db.select().from(missions).where(eq(missions.kind, 'return'))).toEqual([]);
    expect(vi.mocked(captureException)).not.toHaveBeenCalled();
  });

  it('a battle that cannot be opened is reported; the fleet flies home and the base is free', async () => {
    await lookAndDrop();
    await t.db.update(v2Raids).set({ fleet: [{ ship: 'NOTHING' as ArmyShip['ship'], level: 1, hpLost: 0 }] }).where(eq(v2Raids.id, raidId));
    await t.tick();
    expect(await stored()).toMatchObject({ status: 'TURNED', auto: false, result: { aborted: 'EXPIRED' } });
    expect((await t.row(def)).underAttackRaidId).toBeNull();
    expect(captureException).toHaveBeenCalledTimes(1);
  });
});

describe('a target it cannot attack', () => {
  const homeWhole = async (aborted: string) => {
    const raid = await stored();
    expect(raid).toMatchObject({ status: 'TURNED', auto: false, result: { aborted } });
    const [home] = await t.db.select().from(missions).where(eq(missions.parentMissionId, raid.missionId));
    expect(home?.fleet).toEqual({ SHIELD: 4, SNIPER: 8, BOMBER: 3 });
  };

  it('a resting abandoned base: home, and the log says why', async () => {
    await overNeutral();
    const planetId = await neutralWorld();
    await t.db.update(v2NeutralBases).set({ restUntil: new Date(arrived.getTime() + 2 * ORBIT_MS) }).where(eq(v2NeutralBases.planetId, planetId));
    await waitOut();
    await homeWhole('RESTING');
    expect((await t.db.select().from(v2NeutralBases).where(eq(v2NeutralBases.planetId, planetId)))[0]!.underAttackRaidId).toBeNull();
  });

  it('a base that came under a shield', async () => {
    await overKeeper();
    await t.db.update(v2Bases).set({ shieldUntil: new Date(arrived.getTime() + 2 * ORBIT_MS) }).where(eq(v2Bases.accountId, def.id));
    await waitOut();
    await homeWhole('SHIELDED');
  });

  it('a commander who joined the clan meanwhile', async () => {
    await overKeeper();
    const at = t.clock.now();
    const homes = [];
    for (const who of [atk, def]) homes.push((await t.db.select().from(planets).where(eq(planets.id, (await t.row(who)).planetId)))[0]!);
    const [clan] = await t.db.insert(clans).values({ seasonId: homes[0]!.seasonId, name: 'Mates', nameKey: 'mates', tag: 'MAT', createdAt: at }).returning();
    await t.db.insert(clanMemberships).values(homes.map((home, slot) => ({ seasonId: home.seasonId, clanId: clan!.id, playerId: home.controllerPlayerId!, slot,
      role: slot === 0 ? 'LEADER' as const : 'MEMBER' as const, joinedAt: at, matureAt: at, aidPolicyChangedAt: at })));
    await waitOut();
    await homeWhole('CLANMATE');
    // A mate may look round the base; how its fleets are commanded is not among what they see.
    await t.setHome(def, { doc: (doc) => ({ ...doc, autoAttack: false }) });
    const seen = await atk.call('GET', `/api/v2/clan-base/${(await t.row(def)).planetId}`);
    expect(seen.statusCode, seen.body).toBe(200);
    expect(seen.body).not.toMatch(/auto/i);
    expect((await t.row(def)).underAttackRaidId).toBeNull();
  });

  it('a base somebody else is attacking: the clock stands still, and then it is this fleet\'s turn', async () => {
    await overKeeper();
    const third = await t.commander('Third');
    await third.call('GET', '/api/v2/base');
    await t.setHome(third, { doc: (doc) => ({ ...doc, autoAttack: true }) });
    const at = t.clock.now();
    const [flight] = await t.db.select().from(missions).where(eq(missions.id, (await stored()).missionId));
    const { id: _id, ...copy } = flight!;
    const [other] = await t.db.insert(missions).values({ ...copy, originPlanetId: (await t.row(third)).planetId }).returning();
    const [first] = await t.db.insert(v2Raids).values({ missionId: other!.id, attackerAccountId: third.id, defenderAccountId: def.id, status: 'ORBIT_READY', seed: 4, fleet: ships('SWARM', 1),
      arrivesAt: at, orbitExpiresAt: new Date(at.getTime() + ORBIT_MS - SEC) }).returning();
    t.clock.set(new Date(at.getTime() + ORBIT_MS - SEC));
    await t.tick();
    const theirs = async () => (await t.db.select().from(v2Raids).where(eq(v2Raids.id, first!.id)))[0]!;
    expect((await theirs()).status).toBe('ACTIVE');
    await waitOut();
    expect((await stored()).status, 'its time is up, but the base is busy').toBe('ORBIT_READY');
    t.clock.set((await theirs()).ttlAt!);
    await t.tick();
    expect((await theirs()).result).toMatchObject({ stars: 0 });
    t.later(SEC);
    await t.tick();
    expect(await stored()).toMatchObject({ status: 'ACTIVE', auto: true });
  });

  it('a battle that cannot be opened is reported, and the fleet is not held over the target', async () => {
    await overKeeper();
    await t.db.update(v2Raids).set({ fleet: [{ ship: 'NOTHING' as ArmyShip['ship'], level: 1, hpLost: 0 }] }).where(eq(v2Raids.id, raidId));
    await waitOut();
    expect((await stored()).status).toBe('TURNED');
    expect((await t.row(def)).underAttackRaidId).toBeNull();
    expect(captureException).toHaveBeenCalledTimes(1);
  });

  it('the fleet may be called home until the battle starts, not after', async () => {
    await overKeeper();
    t.clock.set(new Date(arrived.getTime() + ORBIT_MS - 1));
    const early = await stored();
    await waitOut();
    expect((await post('abort')).json()).toMatchObject({ error: 'TOO_LATE' });
    expect(early.status).toBe('ORBIT_READY');
  });
});

describe('the attacker\'s own shield', () => {
  const shieldFor = async (ms: number) => {
    const until = new Date(arrived.getTime() + ms);
    await t.db.update(v2Bases).set({ shieldUntil: until }).where(eq(v2Bases.accountId, atk.id));
    return until;
  };
  it('is cut over a player, as when they attack by hand', async () => {
    await overKeeper();
    const until = await shieldFor(20 * 3_600_000);
    await waitOut();
    expect((await t.row(atk)).shieldUntil!.getTime()).toBe(shieldAfterOwnAttack(until.getTime(), t.clock.now().getTime()));
    expect((await t.row(atk)).shieldUntil!.getTime()).toBeLessThan(until.getTime());
  });
  it('is kept over an abandoned base', async () => {
    await overNeutral();
    const until = await shieldFor(20 * 3_600_000);
    await waitOut();
    expect((await stored()).status).toBe('ACTIVE');
    expect((await t.row(atk)).shieldUntil).toEqual(until);
  });
});

describe('what each side is told', () => {
  it('the attacker reads that it was automatic; the defender reads nothing of it anywhere', async () => {
    await overKeeper();
    await waitOut();
    const keepers: string[] = [];
    const ask = async (who: Commander, url: string) => (await who.call('GET', url)).body;
    expect(raidListSchema.parse(JSON.parse(await ask(atk, '/api/v2/raids')))).toMatchObject([{ id: raidId, status: 'ACTIVE' }]);
    expect(JSON.parse(await ask(atk, '/api/v2/raids'))).toMatchObject([{ auto: true }]);
    keepers.push(await ask(def, '/api/v2/raids'), await ask(def, `/api/v2/raids/${raidId}/replay`), await ask(def, '/api/v2/base'));
    // The galaxy shows the fight as long as one led by hand would be shown: its real length would give it away.
    const [fight] = (await galaxyTraffic(t.db, await season(), (await t.row(def)).planetId, t.clock.now())).filter((c) => c.engagement);
    const { committedAt, ttlAt } = await stored();
    expect(fight?.engagement).toMatchObject({ arriveAt: committedAt, endsAt: new Date(committedAt!.getTime() + HAND_MS) });
    t.clock.set(ttlAt!);
    await t.tick();
    await t.tick();
    expect(raidLogSchema.parse(JSON.parse(await ask(atk, '/api/v2/raids/log')))).toHaveLength(1);
    expect(JSON.parse(await ask(atk, '/api/v2/raids/log'))).toMatchObject([{ auto: true }]);
    keepers.push(await ask(def, '/api/v2/raids/log'), await ask(def, `/api/v2/raids/${raidId}/replay`));
    for (const said of keepers) {
      expect(said).not.toMatch(/"auto/i);
      expect(said).not.toContain('"error"');
    }
    expect(replaySchema.parse(JSON.parse(keepers.at(-1)!)).replayable).toBe(true);
    expect(sent.filter((s) => s.tokens.includes('def-phone')).map((s) => s.message.title)).toEqual(['Raider üssüne saldırdı']);
  });

  it('a battle led by hand carries no mark', async () => {
    await overKeeper();
    await post('scout');
    expect((await post('commit', { plan: await t.plan(raidId) })).json()).not.toHaveProperty('auto');
    expect(await stored()).toMatchObject({ auto: false, lastHeartbeatAt: t.clock.now(), ttlAt: new Date(t.clock.now().getTime() + HAND_MS) });
  });
});

describe('the pushes', () => {
  const mine = () => sent.filter((s) => s.tokens.includes('atk-phone')).map((s) => [s.message.title, s.message.body]);
  const over = async () => { t.clock.set(new Date(arrived.getTime() + 2 * SEC)); await t.tick(); };
  const lastMinute = async () => { t.clock.set(new Date(arrived.getTime() + ORBIT_MS - 60 * SEC)); await t.tick(); };
  const toEnd = async () => { t.clock.set((await stored()).ttlAt!); await t.tick(); await t.tick(); };

  it('on: over the target it says what will happen, no last minute, and one word when it has fought', async () => {
    await overKeeper();
    await over();
    expect(mine()).toEqual([['Filon hedefte', 'Vega yörüngesinde. 10 dakika içinde komutayı almazsan kendisi saldırır.']]);
    await lastMinute();
    await waitOut();
    expect(mine()).toHaveLength(1);
    await toEnd();
    const { stars, loot } = (await stored()).result!;
    expect(stars).toBeGreaterThan(0);
    expect(loot!.ALLOY).toBeGreaterThan(0);
    expect(mine()).toHaveLength(2);
    expect(mine()[1]).toEqual([`Filon savaştı: ${String(stars)} yıldız`, 'Hedef: Vega. Ganimet yolda.']);
  });

  it('off: today\'s two, word for word, and none after', async () => {
    await autoAttack(false);
    await overKeeper();
    await over();
    await lastMinute();
    await waitOut();
    expect(mine()).toEqual([
      ['Filon savaşa hazır', 'Vega yörüngesinde. Saldırı emrini bekliyor.'],
      ['Son 1 dakika', 'Vega yörüngesindeki filon 1 dakika sonra eve dönüyor.'],
    ]);
  });

  it('nothing at the end for a commander who joined', async () => {
    await overKeeper();
    await waitOut();
    t.later(5 * SEC);
    await post('resume');
    sent.length = 0;
    t.later(31 * SEC);
    await t.tick();
    await t.tick();
    expect((await stored()).status).toBe('RESOLVED');
    expect(mine()).toEqual([]);
  });

  it('nothing at the end of a battle led by hand', async () => {
    await overKeeper();
    await post('scout');
    await post('commit', { plan: await t.plan(raidId) });
    t.later(31 * SEC);
    await t.tick();
    await t.tick();
    expect((await stored()).status).toBe('RESOLVED');
    expect(mine()).toEqual([]);
  });

  it('says it in six languages: stars counted right, a base that held, loot only when there is some, an abandoned base by its name', () => {
    const say = (locale: Parameters<typeof autoFoughtMessage>[0], stars: number, loot: boolean) => autoFoughtMessage(locale, { target: 'Neutral T1-07', stars, loot }, 'm', 'p');
    expect(say('tr', 0, false)).toMatchObject({ title: 'Filon savaştı, üs dayandı', body: 'Hedef: Terk edilmiş üs 19.' });
    expect(say('en', 1, true)).toMatchObject({ title: 'Your fleet fought: 1 star', body: 'Target: Abandoned base 19. Loot is on its way.' });
    expect(say('en', 2, true).title).toBe('Your fleet fought: 2 stars');
    expect([say('de', 1, true).title, say('de', 3, true).title]).toEqual(['Deine Flotte hat gekämpft: 1 Stern', 'Deine Flotte hat gekämpft: 3 Sterne']);
    for (const locale of ['tr', 'en', 'de', 'es', 'fr', 'ja'] as const) {
      const all = [say(locale, 0, true), say(locale, 1, true), say(locale, 3, false), raidOrbitMessage('raid_orbit_ready', locale, 'Neutral T1-07', 'm', 'p', true)];
      for (const m of all) {
        expect(`${m.title} ${m.body}`, locale).not.toMatch(/[{}]|Neutral|undefined/);
        expect(m.body, locale).toContain('19');
        expect(m).toMatchObject({ kind: 'raid_over', data: { category: 'fleet', refId: 'm', planetId: 'p' } });
      }
    }
  });
});
