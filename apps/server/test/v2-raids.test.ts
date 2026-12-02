import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { shipMaxHp, type ArmyShip } from '@astera/rules/base2d';
import { v2Bases, v2Raids } from '../src/db/schema.js';
import { sweepV2Raids } from '../src/services/v2/raids.js';
import { EventWorker } from '../src/worker/loop.js';
import { pino } from 'pino';
import { baseViewSchema } from '../../web/src/api/v2Schemas.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 STEP 3.6 (plan §4.3, edge rules 1–3; notebook §10.2f). Targets in the trophy band, a launch
 * that locks the ships into a 1/3/5-minute flight, the 10-minute orbit window, the flight home,
 * the shield race, and the defender's warning. The raid row is its own queue: reads and the
 * worker sweep both move it on.
 */
const MIN = 60_000;
const target = z.object({ id: z.string(), name: z.string(), km: z.number(), trophies: z.number(), flightSec: z.number() });
const raid = z.object({
  id: z.string(), role: z.enum(['ATTACKER', 'DEFENDER']), status: z.string(), flightSec: z.number(),
  arrivesAt: z.string(), orbitExpiresAt: z.string().nullable(), returnArrivesAt: z.string().nullable(),
  fleet: z.array(z.object({ ship: z.string(), level: z.number(), hpLost: z.number() })).optional(),
  aborted: z.string().nullable(),
});

describe('v2 raids: targets, launch, flight', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;
  const setBase = async (who: Commander, set: Partial<typeof v2Bases.$inferInsert>) => {
    await t.db.update(v2Bases).set(set).where(eq(v2Bases.accountId, who.id));
  };
  const giveArmy = async (who: Commander, army: ArmyShip[]) => {
    const [row] = await t.db.select().from(v2Bases).where(eq(v2Bases.accountId, who.id));
    await setBase(who, { doc: { ...row!.doc, army } });
  };
  const army = async (who: Commander) => baseViewSchema.parse((await who.call('GET', '/api/v2/base')).json()).doc.army;
  const targets = async (who: Commander) => z.array(target).parse((await who.call('GET', '/api/v2/raids/targets')).json());
  const raids = async (who: Commander) => z.array(raid).parse((await who.call('GET', '/api/v2/raids')).json());
  const launch = (who: Commander, targetId: string, ships: Record<string, number>) => who.call('POST', '/api/v2/raids/launch', { targetId, ships });

  beforeEach(async () => {
    t = await v2App();
    atk = await t.commander('Raider');
    def = await t.commander('Keeper');
    await atk.call('GET', '/api/v2/base');
    await def.call('GET', '/api/v2/base');
    await giveArmy(atk, [{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SNIPER', level: 1, hpLost: 0 }]);
  });
  afterEach(async () => { await t.close(); });

  it('lists bases in the trophy band and KM range, never yourself, a shielded or a besieged base', async () => {
    expect((await targets(atk)).map((x) => x.id)).toEqual([def.id]);
    expect((await targets(atk))[0]).toMatchObject({ name: 'Keeper', km: 1, trophies: 0, flightSec: 180 });
    await setBase(def, { shieldUntil: new Date(t.clock.now().getTime() + MIN) });
    expect(await targets(atk)).toEqual([]);
    await setBase(def, { shieldUntil: null, underAttackRaidId: '00000000-0000-0000-0000-000000000009' });
    expect(await targets(atk)).toEqual([]);
    await setBase(def, { underAttackRaidId: null, km: 1 });
    await setBase(atk, { km: 4 });
    expect(await targets(atk)).toEqual([]);
  });

  it('widens the trophy band only when the closer bands are empty', async () => {
    const far = await t.commander('Far');
    await far.call('GET', '/api/v2/base');
    await setBase(def, { trophies: 1000 });
    await setBase(far, { trophies: 150 });
    expect((await targets(atk)).map((x) => x.id)).toEqual([far.id]);
    await setBase(far, { trophies: 2000 });
    expect((await targets(atk)).map((x) => x.id)).toEqual([def.id, far.id]);
  });

  it('breaks trophy ties per attacker, so commanders do not all see the same ten bases', async () => {
    const other = await t.commander('Other');
    await other.call('GET', '/api/v2/base');
    for (let i = 0; i < 14; i++) await (await t.commander(`Base${String(i)}`)).call('GET', '/api/v2/base');
    const mine = (await targets(atk)).map((x) => x.id);
    const theirs = (await targets(other)).map((x) => x.id);
    expect(mine).toHaveLength(10);
    expect(theirs).toHaveLength(10);
    // The pool both draw from (neither attacker): the old account-id order gave both the same first picks.
    const pool = (ids: string[]) => ids.filter((id) => id !== atk.id && id !== other.id).slice(0, 8);
    expect(pool(mine)).not.toEqual(pool(theirs));
    expect((await targets(atk)).map((x) => x.id)).toEqual(mine);
  });

  it('launch takes the chosen ships out of the army into a flight timed by sector distance', async () => {
    await setBase(def, { sectorX: 0, sectorY: 0 });
    const r = await launch(atk, def.id, { SWARM: 2 });
    expect(r.statusCode, r.body).toBe(200);
    const mine = raid.parse(r.json());
    expect(mine).toMatchObject({ role: 'ATTACKER', status: 'IN_FLIGHT', flightSec: 60, aborted: null });
    expect(mine.fleet).toHaveLength(2);
    expect(await army(atk)).toEqual([{ ship: 'SNIPER', level: 1, hpLost: 0 }]);
    expect((await raids(def))[0]).toMatchObject({ role: 'DEFENDER', status: 'IN_FLIGHT' });
    expect((await raids(def))[0]!.fleet).toBeUndefined();
  });

  it('refuses a launch at a base off the list, with ships you lack or that cannot fight, or while a raid is unresolved', async () => {
    expect((await launch(atk, atk.id, { SWARM: 1 })).json()).toMatchObject({ error: 'NOT_A_TARGET' });
    expect((await launch(atk, def.id, { SWARM: 3 })).json()).toMatchObject({ error: 'NOT_ENOUGH_SHIPS' });
    expect((await launch(atk, def.id, {})).statusCode).toBe(400);
    await giveArmy(atk, [{ ship: 'SWARM', level: 1, hpLost: shipMaxHp('SWARM', 1) * 0.96 }]);
    expect((await launch(atk, def.id, { SWARM: 1 })).json()).toMatchObject({ error: 'NOT_ENOUGH_SHIPS' });
    await giveArmy(atk, [{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 0 }]);
    expect((await launch(atk, def.id, { SWARM: 1 })).statusCode).toBe(200);
    expect((await launch(atk, def.id, { SWARM: 1 })).json()).toMatchObject({ error: 'RAID_IN_PROGRESS' });
  });

  it('two racing launches: one flies, one is refused', async () => {
    const [a, b] = await Promise.all([launch(atk, def.id, { SWARM: 1 }), launch(atk, def.id, { SNIPER: 1 })]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    expect(await t.db.select().from(v2Raids)).toHaveLength(1);
  });

  it('arrives into a 10-minute orbit window, then flies home and lands the ships (light wounds mended)', async () => {
    await giveArmy(atk, [{ ship: 'SWARM', level: 1, hpLost: 1 }]);
    raid.parse((await launch(atk, def.id, { SWARM: 1 })).json());
    t.later(3 * MIN);
    const orbit = (await raids(atk))[0]!;
    expect(orbit).toMatchObject({ status: 'ORBIT_READY' });
    expect(Date.parse(orbit.orbitExpiresAt!) - Date.parse(orbit.arrivesAt)).toBe(10 * MIN);
    t.later(10 * MIN);
    expect((await raids(atk))[0]).toMatchObject({ status: 'RETURNING' });
    t.later(3 * MIN);
    expect(await raids(atk)).toEqual([]);
    expect(await army(atk)).toEqual([{ ship: 'SWARM', level: 1, hpLost: 0 }]);
  });

  it('a base shielded while the fleet flies turns it home on arrival, nothing lost (shield race)', async () => {
    await launch(atk, def.id, { SWARM: 2 });
    await setBase(def, { shieldUntil: new Date(t.clock.now().getTime() + 60 * MIN) });
    t.later(3 * MIN);
    expect((await raids(atk))[0]).toMatchObject({ status: 'RETURNING', aborted: 'SHIELDED' });
    t.later(3 * MIN);
    expect(await army(atk)).toHaveLength(3);
  });

  it('turning back mid-flight takes as long as was flown', async () => {
    const r = raid.parse((await launch(atk, def.id, { SWARM: 1 })).json());
    t.later(MIN);
    const back = raid.parse((await atk.call('POST', `/api/v2/raids/${r.id}/abort`)).json());
    expect(back).toMatchObject({ status: 'RETURNING', aborted: 'RECALLED' });
    expect(Date.parse(back.returnArrivesAt!) - t.clock.now().getTime()).toBe(MIN);
    expect((await def.call('POST', `/api/v2/raids/${r.id}/abort`)).statusCode).toBe(404);
  });

  it('the worker sweep moves raids on with nobody reading', async () => {
    await launch(atk, def.id, { SWARM: 1 });
    t.later(3 * MIN);
    expect(await sweepV2Raids(t.db, t.clock)).toBe(1);
    expect((await t.db.select().from(v2Raids))[0]).toMatchObject({ status: 'ORBIT_READY' });
  });

  it('a v2 worker tick runs the raid sweep; a v1 worker does not', async () => {
    await launch(atk, def.id, { SWARM: 1 });
    t.later(3 * MIN);
    const opts = { pollMs: 1000, batch: 100, staleMinutes: 5 };
    await new EventWorker(t.db, t.clock, opts, pino({ level: 'silent' })).tick();
    expect((await t.db.select().from(v2Raids))[0]).toMatchObject({ status: 'IN_FLIGHT' });
    await new EventWorker(t.db, t.clock, { ...opts, engineMode: 'v2' }, pino({ level: 'silent' })).tick();
    expect((await t.db.select().from(v2Raids))[0]).toMatchObject({ status: 'ORBIT_READY' });
  });
});
