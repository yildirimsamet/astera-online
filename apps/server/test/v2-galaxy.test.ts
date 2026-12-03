import { eq, sql } from 'drizzle-orm';
import { pino } from 'pino';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { probeCost, type ArmyShip } from '@astera/rules/base2d';
import { v2Bases, v2GemLedger } from '../src/db/schema.js';
import { GALAXY_SEATS } from '../src/services/v2/base.js';
import { EventWorker } from '../src/worker/loop.js';
import { baseViewSchema } from '../../web/src/api/v2Schemas.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * THE GALAXY (owner 2026-12-03, item 5: the universe and the galaxy stay, the base is the third screen; fleets
 * and probes are sent from the focus sheet of a planet). Every base of the commander's galaxy is a planet, with
 * why it cannot be raided now; every fleet in flight is seen; a probe pays, flies and reports what stood there.
 */
const SEC = 1000;
const world = z.object({
  id: z.string().uuid(), name: z.string(), country: z.string().length(2), km: z.number(), trophies: z.number(),
  sector: z.object({ x: z.number(), y: z.number() }), flightSec: z.number(),
  block: z.enum(['SELF', 'LOW', 'SHIELD', 'BESIEGED']).nullable(),
}).strict();
const flight = z.object({
  id: z.string().uuid(), home: z.string().uuid(), target: z.string().uuid(), leg: z.enum(['OUT', 'HOME']), share: z.number(),
  startAt: z.string(), endAt: z.string(), /** What flies: told only to its commander (intel is Faz 6). */
  fleet: z.record(z.number()).nullable(),
}).strict();
const report = z.object({
  km: z.number(), loot: z.object({ ALLOY: z.number(), CRYSTAL: z.number(), DEUTERIUM: z.number() }),
  guns: z.array(z.object({ type: z.string(), level: z.number(), count: z.number() })), at: z.string(),
}).strict();
const probe = z.object({ target: z.string().uuid(), startAt: z.string(), arrivesAt: z.string(), flying: z.boolean(), report: report.nullable() }).strict();
const galaxy = z.object({
  serverNow: z.number(), me: z.string().uuid(), ordinal: z.number(), worlds: z.array(world), flights: z.array(flight), probes: z.array(probe),
  galaxies: z.array(z.object({ ordinal: z.number(), bases: z.number() }).strict()),
}).strict();

describe('v2 galaxy', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let me: Commander;
  let them: Commander;
  const setBase = async (who: Commander, set: Partial<typeof v2Bases.$inferInsert>) => {
    await t.db.update(v2Bases).set(set).where(eq(v2Bases.accountId, who.id));
  };
  const docOf = async (who: Commander) => (await t.db.select().from(v2Bases).where(eq(v2Bases.accountId, who.id)))[0]!.doc;
  const giveArmy = async (who: Commander, army: ArmyShip[]) => { await setBase(who, { doc: { ...await docOf(who), army } }); };
  const look = async (who: Commander) => galaxy.parse((await who.call('GET', '/api/v2/galaxy')).json());
  const seen = async (who: Commander, id: string) => (await look(who)).worlds.find((w) => w.id === id);
  const launch = (who: Commander, targetId: string) => who.call('POST', '/api/v2/raids/launch', { targetId, ships: { SWARM: 1 } });
  const send = (who: Commander, targetId: string) => who.call('POST', '/api/v2/probes', { targetId });
  const alloy = async (who: Commander) => baseViewSchema.parse((await who.call('GET', '/api/v2/base')).json()).doc.econ.resources.ALLOY;

  beforeEach(async () => {
    t = await v2App();
    me = await t.commander('Raider');
    them = await t.commander('Keeper');
    await me.call('GET', '/api/v2/base');
    await them.call('GET', '/api/v2/base');
    await setBase(me, { sectorX: 2, sectorY: 2 });
    await setBase(them, { sectorX: 2, sectorY: 3 });
    await giveArmy(me, [{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 0 }]);
  });
  afterEach(async () => { await t.close(); });

  it('shows every base of the galaxy, its own among them, and nothing that tells one commander from another', async () => {
    const view = await look(me);
    expect(view.me).toBe(me.id);
    expect(view.ordinal).toBe(1);
    expect(view.galaxies).toEqual([{ ordinal: 1, bases: 2 }]);
    expect(view.worlds.map((w) => w.id).sort()).toEqual([me.id, them.id].sort());
    expect(view.worlds.find((w) => w.id === them.id)).toEqual({ id: them.id, name: 'Keeper', country: 'TR', km: 1, trophies: 0, sector: { x: 2, y: 3 }, flightSec: 180, block: null });
    expect(view.worlds.find((w) => w.id === me.id)).toMatchObject({ block: 'SELF', flightSec: 60 });
  });

  it('says why a base cannot be raided: too small, shielded, besieged', async () => {
    const soon = new Date(t.clock.now().getTime() + 60 * SEC);
    await setBase(them, { shieldUntil: soon });
    expect((await seen(me, them.id))?.block).toBe('SHIELD');
    await setBase(them, { shieldUntil: null, guardUntil: soon });
    expect((await seen(me, them.id))?.block).toBe('SHIELD');
    await setBase(them, { guardUntil: null, underAttackRaidId: '00000000-0000-0000-0000-000000000009' });
    expect((await seen(me, them.id))?.block).toBe('BESIEGED');
    await setBase(them, { underAttackRaidId: null });
    await setBase(me, { km: 3 });
    expect((await seen(me, them.id))?.block).toBeNull();
    await setBase(me, { km: 4 });
    expect((await seen(me, them.id))?.block).toBe('LOW');
  });

  it('a fleet may be sent at any planet that is not blocked, whatever its trophies, and at none that is', async () => {
    const other = await t.commander('Nearer');
    await other.call('GET', '/api/v2/base');
    await setBase(them, { trophies: 3000 });
    await setBase(me, { km: 4 });
    expect((await launch(me, them.id)).json()).toMatchObject({ error: 'TARGET_LOW' });
    await setBase(me, { km: 1 });
    await setBase(them, { shieldUntil: new Date(t.clock.now().getTime() + 60 * SEC) });
    expect((await launch(me, them.id)).json()).toMatchObject({ error: 'TARGET_SHIELDED' });
    await setBase(them, { shieldUntil: null, underAttackRaidId: '00000000-0000-0000-0000-000000000009' });
    expect((await launch(me, them.id)).json()).toMatchObject({ error: 'TARGET_BESIEGED' });
    await setBase(them, { underAttackRaidId: null });
    expect((await launch(me, me.id)).json()).toMatchObject({ error: 'NOT_A_TARGET' });
    expect((await launch(me, '00000000-0000-4000-8000-000000000001')).json()).toMatchObject({ error: 'NOT_A_TARGET' });
    expect((await launch(me, them.id)).statusCode).toBe(200);
  });

  it('every fleet in the galaxy is seen by everyone: out, over its target, and turned back part way', async () => {
    const watcher = await t.commander('Watcher');
    await watcher.call('GET', '/api/v2/base');
    expect((await launch(me, them.id)).statusCode).toBe(200);
    const out = (await look(watcher)).flights[0]!;
    expect(out).toMatchObject({ home: me.id, target: them.id, leg: 'OUT', share: 1, fleet: null });
    expect(Date.parse(out.endAt) - Date.parse(out.startAt)).toBe(180 * SEC);
    expect((await look(me)).flights[0]!.fleet).toEqual({ SWARM: 1 });
    expect((await look(them)).flights[0]!.fleet).toBeNull();
    t.later(45 * SEC);
    const raidId = out.id;
    expect((await me.call('POST', `/api/v2/raids/${raidId}/abort`)).statusCode).toBe(200);
    const back = (await look(watcher)).flights[0]!;
    expect(back).toMatchObject({ leg: 'HOME', share: 0.25 });
    expect(Date.parse(back.endAt) - Date.parse(back.startAt)).toBe(45 * SEC);
    t.later(46 * SEC);
    await me.call('GET', '/api/v2/base');
    expect((await look(watcher)).flights).toEqual([]);
  });

  it('a probe pays alloy, flies half a fleet’s way and reports what stood there as it arrived', async () => {
    const before = await alloy(me);
    const r = await send(me, them.id);
    expect(r.statusCode, r.body).toBe(200);
    expect(await alloy(me)).toBe(before - probeCost(1));
    const sent = (await look(me)).probes[0]!;
    expect(sent).toMatchObject({ target: them.id, flying: true, report: null });
    expect(Date.parse(sent.arrivesAt) - Date.parse(sent.startAt)).toBe(90 * SEC);
    const doc = await docOf(them);
    await setBase(them, { doc: { ...doc, econ: { ...doc.econ, resources: { ALLOY: 900, CRYSTAL: 900, DEUTERIUM: 0 } } } });
    t.later(90 * SEC);
    const landed = (await look(me)).probes[0]!;
    expect(landed.flying).toBe(false);
    expect(landed.report).toMatchObject({ km: 1, guns: [], at: sent.arrivesAt });
    expect(landed.report!.loot.ALLOY).toBeGreaterThan(0);
    // What was seen stays as it was seen; nobody else sees it.
    const emptied = await docOf(them);
    await setBase(them, { doc: { ...emptied, econ: { ...emptied.econ, resources: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } } } });
    expect((await look(me)).probes[0]!.report).toEqual(landed.report);
    expect((await look(them)).probes).toEqual([]);
  });

  it('a second probe keeps the old report until it arrives with its own', async () => {
    await send(me, them.id);
    t.later(90 * SEC);
    const first = (await look(me)).probes[0]!.report!;
    expect((await send(me, them.id)).statusCode).toBe(200);
    expect((await look(me)).probes).toHaveLength(1);
    expect((await look(me)).probes[0]).toMatchObject({ flying: true, report: first });
    t.later(90 * SEC);
    const second = (await look(me)).probes[0]!;
    expect(second.flying).toBe(false);
    expect(Date.parse(second.report!.at)).toBeGreaterThan(Date.parse(first.at));
  });

  it('refuses a probe at oneself or nowhere, one already on its way, a fourth, or one that cannot be paid for', async () => {
    expect((await send(me, me.id)).json()).toMatchObject({ error: 'NOT_A_TARGET' });
    expect((await send(me, '00000000-0000-4000-8000-000000000001')).json()).toMatchObject({ error: 'NOT_A_TARGET' });
    expect((await send(me, 'nope')).statusCode).toBe(400);
    expect((await send(me, them.id)).statusCode).toBe(200);
    expect((await send(me, them.id)).json()).toMatchObject({ error: 'PROBE_FLYING' });
    for (const name of ['A', 'B', 'C']) {
      const who = await t.commander(name);
      await who.call('GET', '/api/v2/base');
      expect((await send(me, who.id)).json()).toMatchObject(name === 'C' ? { error: 'PROBES_OUT' } : {});
    }
    t.later(10 * 60 * SEC);
    const doc = await docOf(me);
    await setBase(me, { doc: { ...doc, econ: { ...doc.econ, resources: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, settledAt: t.clock.now().getTime() } } });
    expect((await send(me, them.id)).json()).toMatchObject({ error: 'NOT_ENOUGH' });
    expect((await look(me)).probes.filter((p) => p.flying)).toEqual([]);
  });

  it('two racing probes at one planet: one flies, one is refused, one is paid for', async () => {
    const before = await alloy(me);
    const [a, b] = await Promise.all([send(me, them.id), send(me, them.id)]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    expect(await alloy(me)).toBe(before - probeCost(1));
  });

  it('a probe may look at a shielded base, and at one too small to raid', async () => {
    await setBase(them, { shieldUntil: new Date(t.clock.now().getTime() + 3600 * SEC) });
    await setBase(me, { km: 6 });
    expect((await send(me, them.id)).statusCode).toBe(200);
  });

  it('the worker brings a probe’s report in on time, though nobody looks', async () => {
    await send(me, them.id);
    t.later(91 * SEC);
    const worker = new EventWorker(t.db, t.clock, { pollMs: 1000, batch: 100, staleMinutes: 5, engineMode: 'v2' }, pino({ level: 'silent' }));
    await worker.tick();
    const doc = await docOf(them);
    await setBase(them, { doc: { ...doc, econ: { ...doc.econ, resources: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, buildings: doc.econ.buildings.filter((b) => b.type === 'COMMAND_CENTER') } } });
    expect((await look(me)).probes[0]!.report!.loot.ALLOY).toBeGreaterThan(0);
  });

  it('a galaxy holds a thousand bases; the next one opens after it, and its planets are its own', async () => {
    expect(GALAXY_SEATS).toBe(1000);
    const free = GALAXY_SEATS - 2;
    await t.db.execute(sql`insert into accounts (username, display_name, password_hash)
      select 'seat' || n, 'Seat ' || n, 'x' from generate_series(1, ${free}) n`);
    await t.db.execute(sql`insert into v2_bases (account_id, doc, sector_x, sector_y)
      select a.id, b.doc, 0, 0 from accounts a, v2_bases b where a.username like 'seat%' and b.account_id = ${me.id}`);
    const late = await t.commander('Late');
    await late.call('GET', '/api/v2/base');
    const view = await look(late);
    expect(view.ordinal).toBe(2);
    expect(view.worlds.map((w) => w.id)).toEqual([late.id]);
    expect(view.galaxies).toEqual([{ ordinal: 1, bases: GALAXY_SEATS }, { ordinal: 2, bases: 1 }]);
    expect((await look(me)).worlds).toHaveLength(GALAXY_SEATS);
    await giveArmy(late, [{ ship: 'SWARM', level: 1, hpLost: 0 }]);
    expect((await launch(late, me.id)).json()).toMatchObject({ error: 'NOT_A_TARGET' });
    expect((await send(late, me.id)).json()).toMatchObject({ error: 'NOT_A_TARGET' });
    expect((await late.call('GET', '/api/v2/raids/targets')).json()).toEqual([]);
  });

  it('every gem paid while a base is settled for a launch or a probe is a ledger line', async () => {
    const doc = await docOf(me);
    const cleared = { ...doc, obstacles: doc.obstacles.map((o, i) => (i === 0 ? { ...o, clearEndsAt: t.clock.now().getTime() - 1 } : o)) };
    await setBase(me, { doc: cleared });
    expect((await send(me, them.id)).statusCode).toBe(200);
    const lines = await t.db.select().from(v2GemLedger).where(eq(v2GemLedger.accountId, me.id));
    expect(lines.map((l) => l.reason)).toEqual(['OBSTACLE']);
    const theirs = await docOf(them);
    await giveArmy(them, [{ ship: 'SWARM', level: 1, hpLost: 0 }]);
    await setBase(them, { doc: { ...await docOf(them), obstacles: theirs.obstacles.map((o, i) => (i === 0 ? { ...o, clearEndsAt: t.clock.now().getTime() - 1 } : o)) } });
    expect((await launch(them, me.id)).statusCode).toBe(200);
    expect((await t.db.select().from(v2GemLedger).where(eq(v2GemLedger.accountId, them.id))).map((l) => l.reason)).toEqual(['OBSTACLE']);
  });
});
