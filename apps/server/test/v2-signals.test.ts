import { createHmac } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GALAXY, asteroidActive, asteroidBandForKm, distance } from '@astera/rules';
import { SHIPS, SIGNAL, roomForWreck, signalFind, signalKind, signalMinutes, storageCapacity, wreckScrap, type BaseDoc, type SignalFind, type SignalKind } from '@astera/rules/base2d';
import { buildApp } from '../src/app.js';
import { createDb } from '../src/db/client.js';
import { botProfiles, miningRuns, notifications, planets, scheduledEvents, seasons, units, unknownSignals, unknownSignalState, v2Bases } from '../src/db/schema.js';
import { minutesSince } from '../src/clock.js';
import { asteroidId } from '../src/services/asteroidField.js';
import { loadMiningSnapshot } from '../src/services/mining.js';
import { lockBases, saveBase, settleRow } from '../src/services/v2/base.js';
import { resolveSignalArrival, resolveSignalReturn, sweepV2Signals } from '../src/services/v2/signal.js';
import { V2_EVENT_KINDS } from '../src/worker/engineMode.js';
import { EventWorker } from '../src/worker/loop.js';
import { TEST_DATABASE_URL, testDb, testEnv } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * SIGNALS NEAR THE BASE (owner 2026-12-26, docs/v2-buyume/faz-09-sinyal.md): the Radar Station finds one now and then, only
 * its owner is told, and only as much as the radar's level shows. The one Prospector goes there or to an asteroid.
 */
const MIN = 60_000;
const HOUR = 60 * MIN;
const START = new Date('2026-12-26T12:00:00.000Z');

type App = Awaited<ReturnType<typeof v2App>>;
type Commander = Awaited<ReturnType<App['commander']>>;
type Signal = typeof unknownSignals.$inferSelect;
let t: App;
let me: Commander;
let them: Commander;

const grown = (levels: { km?: number; radar?: number; dock?: number; pad?: number; yard?: number; hangar?: number }) => (doc: BaseDoc): BaseDoc => {
  const add = [['RADAR_STATION', levels.radar], ['MINING_DOCK', levels.dock], ['LAUNCH_PAD', levels.pad], ['SHIPYARD', levels.yard], ['FLEET_HANGAR', levels.hangar]] as const;
  const named = add.filter(([, level]) => level !== undefined).map(([type]) => type as string);
  return { ...doc, econ: { ...doc.econ, buildings: [
    ...doc.econ.buildings.filter((b) => !named.includes(b.type)).map((b) => (b.type === 'COMMAND_CENTER' && levels.km ? { ...b, level: levels.km } : b)),
    ...add.flatMap(([type, level]) => (level ? [{ id: type.toLowerCase(), type, level }] : [])),
  ] } };
};

beforeEach(async () => {
  t = await v2App(START);
  [me, them] = [await t.commander('Ada'), await t.commander('Kerem')];
  for (const who of [me, them]) { await who.call('GET', '/api/v2/base'); await t.setHome(who, { doc: grown({ km: 3, dock: 2, pad: 2, yard: 2, hangar: 1 }) }); }
});
afterEach(async () => { await t.close(); });

const world = async (who = me) => {
  const [home] = await t.db.select().from(planets).where(eq(planets.id, (await t.row(who)).planetId));
  if (!home?.controllerPlayerId) throw new Error('no world');
  return { ...home, player: home.controllerPlayerId };
};
const rows = async (who = me): Promise<Signal[]> => t.db.select().from(unknownSignals).where(eq(unknownSignals.playerId, (await world(who)).player)).orderBy(unknownSignals.appearedAt);
const state = async (who = me) => (await t.db.select().from(unknownSignalState).where(eq(unknownSignalState.playerId, (await world(who)).player)))[0];
const until = (at: Date | null | undefined) => { if (!at) throw new Error('no such moment'); t.clock.set(at); };
const seedOf = (kind: SignalKind, fits: (find: SignalFind) => boolean = () => true, doc?: BaseDoc): string => {
  for (let i = 0; i < 20_000; i++) { const seed = `test:${String(i)}`; if (signalKind(seed) === kind && (!doc || fits(signalFind(seed, doc)))) return seed; }
  throw new Error('no such seed');
};
/** A signal of this kind near the base, found by a radar of this level. */
const signal = async (radar: number, kind: SignalKind, fits?: (find: SignalFind) => boolean): Promise<Signal> => {
  await t.setHome(me, { doc: grown({ radar }) });
  if ((await rows()).every((s) => s.status !== 'open')) { until((await state())?.nextAt); await t.tick(); }
  const open = (await rows()).find((s) => s.status === 'open');
  if (!open) throw new Error('no signal came');
  const [set] = await t.db.update(unknownSignals).set({ seed: seedOf(kind, fits, (await t.view(me)).doc) }).where(eq(unknownSignals.id, open.id)).returning();
  return set!;
};
interface Seen { radar: number; signals: ({ id: string; at: { x: number; y: number; z: number }; status: string; expiresAt: string; minutes: number; arriveAt?: string; returnAt?: string } & Record<string, unknown>)[] }
const seen = async (who = me): Promise<Seen> => {
  const res = await who.call('GET', '/api/v2/signals');
  expect(res.statusCode, res.body).toBe(200);
  return res.json();
};
const launch = (id: string, who = me) => who.call('POST', `/api/v2/signals/${id}/launch`);
const recall = (id: string, who = me) => who.call('POST', `/api/v2/signals/${id}/recall`);
const sent = async (id: string) => { const res = await launch(id); expect(res.statusCode, res.body).toBe(200); return (await rows()).find((s) => s.id === id)!; };
const arrive = async (id: string) => { until((await rows()).find((s) => s.id === id)?.arriveAt); await t.tick(); return (await rows()).find((s) => s.id === id)!; };
const comeHome = async (id: string) => { until((await rows()).find((s) => s.id === id)?.returnAt); await t.tick(); return (await rows()).find((s) => s.id === id)!; };
const prospectors = async (who = me) => {
  const at = await t.db.select().from(units).where(and(eq(units.planetId, (await world(who)).id), eq(units.hull, 'PROSPECTOR')));
  return Object.fromEntries(at.filter((u) => u.count > 0).map((u) => [u.location, u.count]));
};
const store = async () => { const { ALLOY, CRYSTAL, DEUTERIUM } = (await t.view(me)).doc.econ.resources; return { alloy: ALLOY, crystal: CRYSTAL, deuterium: DEUTERIUM }; };
const news = async (kind: 'unknown_signal_result' | 'fleet_returned') => (await t.db.select().from(notifications).where(and(eq(notifications.playerId, (await world()).player), eq(notifications.kind, kind)))).map((n) => n.payload);
const rock = async () => {
  for (let i = 0; i < 200; i++) {
    await t.tick();
    const { seasonId } = await world();
    const field = await loadMiningSnapshot(t.db, seasonId, t.clock.now());
    const at = minutesSince(field.startsAt, t.clock.now());
    const usable = field.asteroids.find((a) => a.level === asteroidBandForKm(3) && asteroidActive(a, at) && a.expiresAt - at > 45);
    if (usable) return asteroidId(field.asteroidKey, usable.index);
    t.later(10 * MIN);
    await me.call('GET', '/api/auth/me');
  }
  throw new Error('no asteroid crossed the galaxy');
};

describe('a signal appears', () => {
  it('first 2 to 10 minutes after the Radar Station stands, and not before one does', async () => {
    expect(await state()).toBeUndefined();
    await t.setHome(me, { doc: grown({ radar: 1 }) });
    const wait = ((await state())!.nextAt!.getTime() - START.getTime()) / MIN;
    expect(wait).toBeGreaterThanOrEqual(2);
    expect(wait).toBeLessThanOrEqual(10);
    expect(await rows()).toEqual([]);
    until((await state())!.nextAt);
    await t.tick();
    const [found] = await rows();
    expect(found).toMatchObject({ status: 'open', appearedAt: t.clock.now(), outcome: null, content: null });
    expect(found!.expiresAt.getTime() - found!.appearedAt.getTime()).toBe(2 * HOUR);
  });

  it('is never empty the first time, and later ones may be', async () => {
    await t.setHome(me, { doc: grown({ radar: 1 }) });
    const { seasonId, player } = await world();
    const keyAt = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
    const keyed = (key: string, sequence: number) => createHmac('sha256', key).update(`v2-signal:${seasonId}:${player}:${String(sequence)}`).digest('hex');
    for (const sequence of [0, 1]) {
      let i = 0;
      while (signalKind(keyed(keyAt(i), sequence)) !== 'EMPTY') i++;
      await t.db.update(seasons).set({ asteroidKey: keyAt(i) }).where(eq(seasons.id, seasonId));
      expect((await state())!.sequence).toBe(sequence);
      until((await state())!.nextAt);
      await t.tick();
      const kind = signalKind((await rows())[sequence]!.seed);
      if (sequence === 0) expect(kind).not.toBe('EMPTY'); else expect(kind).toBe('EMPTY');
    }
  });

  it('stands 4 to 12 minutes from the base, inside the galaxy and clear of every world', async () => {
    const found = await signal(1, 'CARGO');
    const reach = distance(await world(), found);
    expect(reach).toBeGreaterThanOrEqual(SIGNAL.distance[0] - 0.001);
    expect(reach).toBeLessThanOrEqual(SIGNAL.distance[1] + 0.001);
    expect(Math.hypot(found.x, found.y, found.z)).toBeLessThanOrEqual(GALAXY.radius);
    for (const w of await t.db.select().from(planets)) expect(distance(w, found)).toBeGreaterThanOrEqual(SIGNAL.minFromWorld);
    expect((await seen()).signals[0]!.minutes).toBeCloseTo(signalMinutes(reach), 5);
  });

  it('is gone two hours later, and the next one comes 2 to 4 hours after it', async () => {
    const first = await signal(1, 'CARGO');
    const gap = ((await state())!.nextAt!.getTime() - first.appearedAt.getTime()) / MIN;
    expect(gap).toBeGreaterThanOrEqual(120);
    expect(gap).toBeLessThanOrEqual(240);
    until(first.expiresAt);
    expect((await seen()).signals).toEqual([]);
    expect((await launch(first.id)).json()).toMatchObject({ error: 'UNKNOWN_SIGNAL_EXPIRED' });
    await t.tick();
    expect((await rows())[0]!.status).toBe('expired');
    until((await state())!.nextAt);
    await t.tick();
    expect((await rows()).map((s) => s.status)).toEqual(['expired', 'open']);
  });

  it('a late worker shows it for its full two hours, one at a time', async () => {
    await t.setHome(me, { doc: grown({ radar: 1 }) });
    t.later(9 * HOUR);
    await t.tick();
    await t.tick();
    const all = await rows();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ status: 'open', appearedAt: t.clock.now() });
    expect((await state())!.nextAt!.getTime()).toBeGreaterThanOrEqual(all[0]!.expiresAt.getTime());
  });

  it('none on a base in Silent Space; back in the galaxy, they start again', async () => {
    await t.setHome(me, { doc: grown({ radar: 1 }) });
    await t.db.update(v2Bases).set({ silentSince: t.clock.now() }).where(eq(v2Bases.accountId, me.id));
    until((await state())!.nextAt);
    await t.tick();
    expect(await rows()).toEqual([]);
    expect((await state())!.nextAt).toBeNull();
    t.later(MIN);
    expect(await sweepV2Signals(t.db, t.clock)).toBe(0);
    await t.db.update(v2Bases).set({ silentSince: null }).where(eq(v2Bases.accountId, me.id));
    expect(await sweepV2Signals(t.db, t.clock)).toBe(1);
    expect((await state())!.nextAt).not.toBeNull();
  });

  it('a level more on the radar does not start a second chain', async () => {
    await t.setHome(me, { doc: grown({ radar: 1 }) });
    const first = await state();
    await t.setHome(me, { doc: grown({ radar: 2 }) });
    expect(await state()).toEqual(first);
  });
});

describe('Radar Stations that stood before this release', () => {
  const before = async (who: Commander) => { await t.setHome(who, { doc: grown({ radar: 2 }) }); await t.db.delete(unknownSignalState); await t.db.delete(scheduledEvents).where(eq(scheduledEvents.kind, 'unknown_signal_spawn')); };

  it('start by themselves within two hours, once, however often the sweep runs', async () => {
    for (const who of [me, them]) await before(who);
    expect(await sweepV2Signals(t.db, t.clock)).toBe(2);
    const at = await t.db.select().from(unknownSignalState).orderBy(unknownSignalState.playerId);
    for (const s of at) {
      expect(s.nextAt!.getTime() - START.getTime()).toBeGreaterThanOrEqual(0);
      expect(s.nextAt!.getTime() - START.getTime()).toBeLessThanOrEqual(2 * HOUR);
    }
    expect(at[0]!.nextAt).not.toEqual(at[1]!.nextAt);
    expect(await sweepV2Signals(t.db, t.clock)).toBe(0);
    expect(await t.db.select().from(unknownSignalState).orderBy(unknownSignalState.playerId)).toEqual(at);
  });

  it('a bounded number at a time', async () => {
    for (const who of [me, them]) await before(who);
    expect(await sweepV2Signals(t.db, t.clock, 1)).toBe(1);
    expect(await sweepV2Signals(t.db, t.clock, 1)).toBe(1);
    expect(await sweepV2Signals(t.db, t.clock, 1)).toBe(0);
  });

  it('not a base without one, and not a seat the server plays itself', async () => {
    await before(them);
    await t.db.insert(botProfiles).values({ accountId: them.id, ordinal: 1, persona: 'RAIDER', nextActionAt: t.clock.now(), createdAt: t.clock.now() });
    expect(await sweepV2Signals(t.db, t.clock)).toBe(0);
  });

  it('the worker runs the sweep by itself', async () => {
    await before(me);
    await t.tick();
    expect((await state())?.nextAt).toBeInstanceOf(Date);
  });

  it('a lost clock is set again: the appearing, the arrival and the way home', async () => {
    const drop = async (kind: 'unknown_signal_spawn' | 'unknown_signal_arrival' | 'unknown_signal_return') => { await t.db.delete(scheduledEvents).where(eq(scheduledEvents.kind, kind)); await sweepV2Signals(t.db, t.clock); };
    await t.setHome(me, { doc: grown({ radar: 1 }) });
    await drop('unknown_signal_spawn');
    const found = await signal(1, 'CARGO');
    await sent(found.id);
    await drop('unknown_signal_arrival');
    expect((await arrive(found.id)).status).toBe('returning');
    await drop('unknown_signal_return');
    expect((await comeHome(found.id)).status).toBe('done');
  });
});

describe('what the radar shows', () => {
  const raw = async () => (await me.call('GET', '/api/v2/signals')).body;

  it('at level 1 neither the kind nor the amount is in the answer', async () => {
    for (const kind of ['CARGO', 'FUEL', 'WRECK', 'EMPTY'] as const) {
      await signal(1, kind);
      const [one] = (await seen()).signals;
      expect(Object.keys(one!).sort()).toEqual(['appearedAt', 'at', 'expiresAt', 'id', 'minutes', 'status']);
      expect(await raw()).not.toMatch(/kind|amount|CARGO|FUEL|WRECK|EMPTY|seed|alloy|crystal|deuterium|ship/i);
    }
  });

  it.each([2, 3])('at level %i the kind, and not the amount', async (radar) => {
    for (const kind of ['CARGO', 'FUEL', 'WRECK', 'EMPTY'] as const) {
      await signal(radar, kind);
      expect((await seen()).signals[0]).toMatchObject({ kind });
      expect(await raw()).not.toMatch(/amount|seed|alloy|crystal|deuterium|"ship"|damage/i);
    }
  });

  it('from level 4 the amount too: what the Prospector would bring', async () => {
    const found = await signal(4, 'FUEL');
    const find = signalFind(found.seed, (await t.view(me)).doc);
    expect(find.kind).toBe('FUEL');
    expect((await seen()).signals[0]).toMatchObject({ kind: 'FUEL', amount: { deuterium: (find as { deuterium: number }).deuterium } });
    expect(await raw()).not.toMatch(/seed/i);
  });

  it('a radar that rises while the signal stands clears it up at once; one being upgraded shows its old level', async () => {
    const found = await signal(1, 'CARGO');
    await t.db.transaction(async (tx) => {
      const [row] = await lockBases(tx, [me.id]);
      const doc = await settleRow(tx, row!, t.clock.now());
      await saveBase(tx, row!, { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'RADAR_STATION' ? { ...b, upgradeEndsAt: t.clock.now().getTime() + 10 * MIN } : b)) } }, t.clock.now());
    });
    expect(await seen()).toMatchObject({ radar: 1 });
    expect((await seen()).signals[0]).not.toHaveProperty('kind');
    t.later(10 * MIN);
    expect(await seen()).toMatchObject({ radar: 2, signals: [{ id: found.id, kind: 'CARGO' }] });
  });

  it('nobody but its owner is told of it', async () => {
    const found = await signal(4, 'CARGO');
    expect((await seen(them)).signals).toEqual([]);
    expect((await launch(found.id, them)).statusCode).toBe(404);
    expect((await recall(found.id, them)).statusCode).toBe(404);
  });
});

describe('the flight', () => {
  it('goes, finds, comes home: the Prospector is away and the store gets what was there', async () => {
    const found = await signal(1, 'CARGO');
    const leg = signalMinutes(distance(await world(), found)) * MIN;
    const find = signalFind(found.seed, (await t.view(me)).doc) as Extract<SignalFind, { kind: 'CARGO' }>;
    await t.setHome(me, { resources: { ALLOY: 0, CRYSTAL: 0 } });
    const out = await sent(found.id);
    expect(out).toMatchObject({ status: 'outbound', fleet: { PROSPECTOR: 1 }, outcome: null });
    expect(Math.abs(out.arriveAt!.getTime() - t.clock.now().getTime() - leg)).toBeLessThanOrEqual(1);
    expect(await prospectors()).toEqual({ [`unknown-signal:${found.id}`]: 1 });
    expect((await seen()).signals[0]).not.toHaveProperty('kind');

    const back = await arrive(found.id);
    expect(back).toMatchObject({ status: 'returning', outcome: null });
    expect(Math.abs(back.returnAt!.getTime() - t.clock.now().getTime() - leg)).toBeLessThanOrEqual(1);
    expect(await news('unknown_signal_result')).toEqual([{ signalId: found.id, find: { kind: 'CARGO', alloy: find.alloy, crystal: find.crystal }, returnAt: back.returnAt!.toISOString() }]);
    expect((await seen()).signals[0]).toMatchObject({ status: 'returning', kind: 'CARGO', amount: { alloy: find.alloy, crystal: find.crystal } });

    const before = await store();
    expect((await comeHome(found.id)).status).toBe('done');
    const after = await store();
    expect(after.alloy).toBeGreaterThanOrEqual(before.alloy + find.alloy);
    expect(after.crystal).toBeGreaterThanOrEqual(before.crystal + find.crystal);
    expect(await prospectors()).toEqual({ home: 1 });
    expect((await seen()).signals).toEqual([]);
    expect(await news('fleet_returned')).toMatchObject([{ trip: 'signal', craft: 1, alloy: find.alloy, crystal: find.crystal, deuterium: 0 }]);
  });

  it('a mining flight uses no fuel, and neither does this one', async () => {
    const found = await signal(1, 'EMPTY');
    const { deuterium } = await store();
    await sent(found.id);
    expect((await store()).deuterium).toBe(deuterium);
  });

  it('an empty echo: the Prospector comes home whole with nothing', async () => {
    const found = await signal(1, 'EMPTY');
    await sent(found.id);
    await arrive(found.id);
    expect(await news('unknown_signal_result')).toMatchObject([{ find: { kind: 'EMPTY' } }]);
    await comeHome(found.id);
    expect(await prospectors()).toEqual({ home: 1 });
    expect(await news('fleet_returned')).toMatchObject([{ trip: 'signal', alloy: 0, crystal: 0, deuterium: 0 }]);
  });

  it('what it holds is fixed as it leaves: a dock that grows on the way changes nothing', async () => {
    const found = await signal(4, 'CARGO');
    const shown = (await seen()).signals[0]!.amount;
    await sent(found.id);
    await t.setHome(me, { doc: grown({ dock: 3 }) });
    await arrive(found.id);
    expect((await seen()).signals[0]!.amount).toEqual(shown);
  });

  it('a signal whose time runs out while the Prospector flies does not get away', async () => {
    const found = await signal(1, 'CARGO');
    t.clock.set(new Date(found.expiresAt.getTime() - 1000));
    await sent(found.id);
    until(found.expiresAt);
    await t.tick();
    expect((await rows())[0]!.status).toBe('outbound');
    expect((await arrive(found.id)).status).toBe('returning');
  });

  it('a full store loses what has no room and says how much', async () => {
    const found = await signal(1, 'CARGO');
    const find = signalFind(found.seed, (await t.view(me)).doc) as Extract<SignalFind, { kind: 'CARGO' }>;
    const cap = storageCapacity((await t.view(me)).doc.econ);
    await sent(found.id);
    await arrive(found.id);
    await t.setHome(me, { resources: { ALLOY: cap.ALLOY - 10, CRYSTAL: 0 } });
    await comeHome(found.id);
    expect((await store()).alloy).toBe(cap.ALLOY);
    expect(await news('fleet_returned')).toMatchObject([{ alloy: 10, crystal: find.crystal, wasted: find.alloy - 10 }]);
  });

  it('a derelict joins the army, hurt', async () => {
    const found = await signal(1, 'WRECK', (find) => find.kind === 'WRECK' && find.ship === 'SWARM');
    await sent(found.id);
    await arrive(found.id);
    const before = (await t.view(me)).doc.army.length;
    await comeHome(found.id);
    const { army } = (await t.view(me)).doc;
    expect(army).toHaveLength(before + 1);
    // Hurt too badly to mend by itself, so it waits for the Repair Yard as a raid's wounded do.
    expect(army.find((s) => s.ship === 'SWARM')!.hpLost).toBeGreaterThan(0);
    expect(await news('fleet_returned')).toMatchObject([{ trip: 'signal', craft: 1, wreck: 'SWARM' }]);
  });

  it('with no room in the hangars it is broken up for 30 % of its price, and the news says why', async () => {
    const found = await signal(1, 'WRECK', (find) => find.kind === 'WRECK' && find.ship === 'SWARM');
    await sent(found.id);
    await arrive(found.id);
    await t.setHome(me, { doc: (doc) => { let full = doc; expect(roomForWreck(full, 'SWARM')).toBe(true); while (roomForWreck(full, 'SWARM')) full = { ...full, army: [...full.army, { ship: 'SWARM', level: 1, hpLost: 0 }] }; return full; }, resources: { ALLOY: 0, CRYSTAL: 0 } });
    const full = (await t.view(me)).doc;
    await comeHome(found.id);
    expect((await t.view(me)).doc.army).toHaveLength(full.army.length);
    const scrap = wreckScrap(full, 'SWARM');
    const { ALLOY, CRYSTAL } = SHIPS.SWARM.trainCost[0]!;
    expect(scrap).toEqual({ alloy: Math.floor(ALLOY * 0.3), crystal: Math.floor(CRYSTAL * 0.3), deuterium: 0 });
    expect(await news('fleet_returned')).toMatchObject([{ trip: 'signal', craft: 1, wreck: 'SWARM', scrapped: true, alloy: scrap.alloy, crystal: scrap.crystal }]);
  });

  it('called back, it comes home empty, and the signal stands where it did as long as its time is not over', async () => {
    const found = await signal(1, 'CARGO');
    const out = await sent(found.id);
    expect((await launch(found.id)).json()).toMatchObject({ error: 'UNKNOWN_SIGNAL_TAKEN' });
    t.clock.set(new Date(out.departAt!.getTime() + (out.arriveAt!.getTime() - out.departAt!.getTime()) / 2));
    const before = await store();
    const back = await recall(found.id);
    expect(back.statusCode, back.body).toBe(200);
    const turned = (await rows())[0]!;
    expect(turned.status).toBe('recalled');
    expect(Math.abs(turned.returnAt!.getTime() - t.clock.now().getTime() - (t.clock.now().getTime() - out.departAt!.getTime()))).toBeLessThanOrEqual(1);
    expect((await recall(found.id)).json()).toMatchObject({ error: 'NOT_RECALLABLE' });
    expect((await launch(found.id)).json()).toMatchObject({ error: 'UNKNOWN_SIGNAL_TAKEN' });
    const again = await comeHome(found.id);
    expect(again).toMatchObject({ status: 'open', seed: found.seed, appearedAt: found.appearedAt, expiresAt: found.expiresAt, content: null, fleet: null, recalledAt: null, arriveAt: null, returnAt: null });
    for (const axis of ['x', 'y', 'z'] as const) expect(again[axis]).toBeCloseTo(found[axis], 6);
    expect(await prospectors()).toEqual({ home: 1 });
    expect((await store()).crystal).toBe(before.crystal);
    const home = await news('fleet_returned');
    expect(home).toMatchObject([{ trip: 'signal', recalled: true, alloy: 0 }]);
    // Radar 1 has told nothing of it, and neither does the way back.
    expect(home[0]).not.toHaveProperty('wreck');
    const [shown] = (await seen()).signals;
    expect(shown).toMatchObject({ id: found.id, status: 'open' });
    expect(shown).not.toHaveProperty('kind');
    // The flight that never arrived finds nothing at its hour.
    if (out.arriveAt! > t.clock.now()) until(out.arriveAt);
    await t.tick();
    expect(await news('unknown_signal_result')).toEqual([]);
    expect((await rows())[0]!.status).toBe('open');
  });

  it('sent to it a second time, it finds, brings and tells everything as on a first flight, even when it was called back at once', async () => {
    const found = await signal(1, 'CARGO');
    const first = await sent(found.id);
    await recall(found.id);
    await comeHome(found.id);
    // Long before the first flight would have arrived: its event is still in the queue.
    expect(t.clock.now().getTime()).toBeLessThan(first.arriveAt!.getTime());
    const second = await sent(found.id);
    for (const axis of ['x', 'y', 'z'] as const) expect(second[axis]).toBeCloseTo(found[axis], 3);
    until(first.arriveAt);
    await t.tick();
    if (second.arriveAt! > first.arriveAt!) expect((await rows())[0]!.status).toBe('outbound');
    expect((await arrive(found.id)).status).toBe('returning');
    expect(await news('unknown_signal_result')).toHaveLength(1);
    const before = await store();
    expect((await comeHome(found.id)).status).toBe('done');
    expect((await store()).crystal).toBeGreaterThan(before.crystal);
    expect(await news('fleet_returned')).toHaveLength(2);
  });

  it('a second flight whose clock was lost is set again too', async () => {
    const drop = async (kind: 'unknown_signal_arrival' | 'unknown_signal_return') => { await t.db.delete(scheduledEvents).where(and(eq(scheduledEvents.kind, kind), eq(scheduledEvents.status, 'pending'))); await sweepV2Signals(t.db, t.clock); };
    const found = await signal(1, 'CARGO');
    await sent(found.id);
    t.later(MIN);
    await recall(found.id);
    await comeHome(found.id);
    await sent(found.id);
    await drop('unknown_signal_arrival');
    expect((await arrive(found.id)).status).toBe('returning');
    await drop('unknown_signal_return');
    expect((await comeHome(found.id)).status).toBe('done');
  });

  it('open again, it still goes at its own hour', async () => {
    const found = await signal(1, 'CARGO');
    await sent(found.id);
    t.later(MIN);
    await recall(found.id);
    expect((await comeHome(found.id)).status).toBe('open');
    until(found.expiresAt);
    await t.tick();
    expect((await rows())[0]!.status).toBe('expired');
    expect((await seen()).signals).toEqual([]);
  });

  it('home after its time is over, the signal ends', async () => {
    const found = await signal(1, 'CARGO');
    t.clock.set(new Date(found.expiresAt.getTime() - 1));
    await sent(found.id);
    t.later(MIN);
    await recall(found.id);
    expect((await comeHome(found.id)).status).toBe('done');
    expect((await seen()).signals).toEqual([]);
  });

  it('home while another signal stands, it ends: never two open ones', async () => {
    const found = await signal(1, 'CARGO');
    await sent(found.id);
    t.later(MIN);
    await recall(found.id);
    const { player, seasonId } = await world();
    const [other] = await t.db.insert(unknownSignals).values({ playerId: player, seasonId, seed: 'other', x: 1, y: 1, z: 1, appearedAt: t.clock.now(), expiresAt: new Date(t.clock.now().getTime() + HOUR) }).returning();
    expect((await comeHome(found.id)).status).toBe('done');
    expect((await seen()).signals.map((s) => s.id)).toEqual([other!.id]);
  });

  it('an arrival or a landing delivered twice is one', async () => {
    const found = await signal(1, 'CARGO');
    await sent(found.id);
    until((await rows())[0]!.arriveAt);
    await t.db.transaction((tx) => resolveSignalArrival(tx, found.id, t.clock));
    await t.db.transaction((tx) => resolveSignalArrival(tx, found.id, t.clock));
    until((await rows())[0]!.returnAt);
    await t.db.transaction((tx) => resolveSignalReturn(tx, found.id, t.clock));
    const once = await store();
    await t.db.transaction((tx) => resolveSignalReturn(tx, found.id, t.clock));
    expect(await store()).toEqual(once);
    expect(await prospectors()).toEqual({ home: 1 });
  });
});

describe('one Prospector, one place', () => {
  it('away at a rock it goes to no signal, and away at a signal to no rock', async () => {
    const ore = await rock();
    const found = await signal(1, 'CARGO');
    await sent(found.id);
    expect((await me.call('POST', '/api/mining/launch', { asteroidId: ore, craft: 1 })).json()).toMatchObject({ error: 'NOT_ENOUGH_CRAFT' });
    await recall(found.id);
    await comeHome(found.id);
    expect((await me.call('POST', '/api/mining/launch', { asteroidId: await rock(), craft: 1 })).statusCode).toBe(200);
    const next = await signal(1, 'CARGO');
    expect((await launch(next.id)).json()).toMatchObject({ error: 'NOT_ENOUGH_CRAFT' });
    expect((await rows()).find((s) => s.id === next.id)!.status).toBe('open');
  });

  it('two orders at the same moment: one wins', async () => {
    const ore = await rock();
    const found = await signal(1, 'CARGO');
    const other = createDb(TEST_DATABASE_URL);
    const second = buildApp({ db: other.db, clock: t.clock, env: testEnv({ ASTERA_ENGINE_MODE: 'v2' }), logger: pino({ level: 'silent' }) });
    await second.app.ready();
    try {
      const [toRock, toSignal] = await Promise.all([
        second.app.inject({ method: 'POST', url: '/api/mining/launch', headers: me.headers, payload: { asteroidId: ore, craft: 1 } }),
        launch(found.id),
      ]);
      expect([toRock.statusCode, toSignal.statusCode].filter((code) => code === 200), `${toRock.body} ${toSignal.body}`).toHaveLength(1);
      expect(Object.values(await prospectors())).toEqual([1]);
      expect((await t.db.select().from(miningRuns)).length + (await rows()).filter((s) => s.status === 'outbound').length).toBe(1);
    } finally { await second.close(); await other.close(); }
  });

  it('a dock upgraded while it is out gets no second one', async () => {
    const found = await signal(1, 'CARGO');
    await sent(found.id);
    await t.setHome(me, { doc: grown({ dock: 3 }) });
    expect(await prospectors()).toEqual({ [`unknown-signal:${found.id}`]: 1 });
    await arrive(found.id);
    await t.setHome(me, { doc: grown({ dock: 4 }) });
    await comeHome(found.id);
    expect(await prospectors()).toEqual({ home: 1 });
  });

  it('the day\'s two mining flights are not made at a signal', async () => {
    const found = await signal(1, 'CARGO');
    await sent(found.id); await arrive(found.id); await comeHome(found.id);
    const day = (await me.call('GET', '/api/daily-quests')).json<{ quests: { id: string; progress: number }[] }>();
    expect(day.quests.find((q) => q.id === 'MINE')?.progress).toBe(0);
  });
});

describe('what others can read', () => {
  it('the flight like any other, and nothing of what it carries, out or home', async () => {
    const found = await signal(4, 'WRECK', (find) => find.kind === 'WRECK' && find.ship === 'SWARM');
    // The other commander stands where the flight passes: everything they can see of it, they see.
    const home = await world();
    await t.db.update(planets).set({ x: (home.x + found.x) / 2, y: (home.y + found.y) / 2, z: (home.z + found.z) / 2 }).where(eq(planets.id, (await world(them)).id));
    await t.setHome(them, { doc: grown({ radar: 5 }) });
    const contacts = async () => {
      const body = (await them.call('GET', '/api/galaxy/traffic')).json<{ contacts: ({ id: string } & Record<string, unknown>)[] }>();
      return body.contacts.find((c) => c.id === found.id);
    };
    const nothing = /CARGO|WRECK|SWARM|damage|content|find|outcome|seed/i;
    const out = await sent(found.id);
    t.clock.set(new Date((out.departAt!.getTime() + out.arriveAt!.getTime()) / 2));
    const outbound = await contacts();
    expect(outbound).toBeDefined();
    expect(JSON.stringify(outbound)).not.toMatch(nothing);
    const back = await arrive(found.id);
    t.clock.set(new Date((back.returnDepartAt!.getTime() + back.returnAt!.getTime()) / 2));
    const inbound = await contacts();
    expect(inbound).toBeDefined();
    expect(JSON.stringify(inbound)).not.toMatch(nothing);
  });

  it('the server\'s log says nothing of it', async () => {
    const lines: string[] = [];
    const logger = pino({ level: 'trace' }, { write: (line: string) => { lines.push(line); } });
    const said = { log: console.log, warn: console.warn };
    console.log = console.warn = (...all: unknown[]) => { lines.push(JSON.stringify(all)); };
    try {
      const found = await signal(1, 'WRECK');
      const app = buildApp({ db: t.db, clock: t.clock, env: testEnv({ ASTERA_ENGINE_MODE: 'v2' }), logger });
      await app.app.ready();
      const worker = new EventWorker(t.db, t.clock, { pollMs: 1000, batch: 100, staleMinutes: 5, engineMode: 'v2' }, logger);
      await app.app.inject({ method: 'GET', url: '/api/v2/signals', headers: me.headers });
      expect((await app.app.inject({ method: 'POST', url: `/api/v2/signals/${found.id}/launch`, headers: me.headers })).statusCode).toBe(200);
      until((await rows())[0]!.arriveAt); await worker.tick();
      until((await rows())[0]!.returnAt); await worker.tick();
      expect((await rows())[0]!.status).toBe('done');
      await app.close();
      expect(lines.join('\n')).not.toMatch(/WRECK|damageBp|v2-signal:/);
    } finally { Object.assign(console, said); }
  });

  it('the old game\'s list is empty here, so an app of before this release draws nothing', async () => {
    const found = await signal(4, 'CARGO');
    const list = (await me.call('GET', '/api/unknown-signals')).json<{ signals: unknown[]; tier: number }>();
    expect(list.signals).toEqual([]);
    expect(list.tier).toBeGreaterThan(0);
    expect((await me.call('GET', `/api/unknown-signals/${found.id}`)).statusCode).toBe(404);
  });
});

describe('a release that rolls', () => {
  it('a worker that does not know signals leaves them waiting, and the next one that does loses nothing', async () => {
    expect(V2_EVENT_KINDS).toEqual(expect.arrayContaining(['unknown_signal_spawn', 'unknown_signal_expire', 'unknown_signal_arrival', 'unknown_signal_return']));
    const found = await signal(1, 'CARGO');
    const out = await sent(found.id);
    t.clock.set(new Date(out.arriveAt!.getTime() + 3 * HOUR));
    // Nobody resolved it for three hours: the event waits, the Prospector stays with it, and it arrives when somebody does.
    expect((await t.db.select().from(scheduledEvents).where(and(eq(scheduledEvents.refId, found.id), eq(scheduledEvents.kind, 'unknown_signal_arrival'))))[0]!.status).toBe('pending');
    for (let i = 0; i < 3; i++) await t.tick();
    expect((await rows()).find((s) => s.id === found.id)!.status).toBe('done');
    expect(await prospectors()).toEqual({ home: 1 });
  });
});
