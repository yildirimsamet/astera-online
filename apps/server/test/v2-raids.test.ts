import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fleetTravelExact, missionFuel, UNAIDED } from '@astera/rules';
import { shipMaxHp, type ArmyShip } from '@astera/rules/base2d';
import { missions, planets, v2Bases, v2GemLedger, v2Raids } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * A RAID FLIES LIKE ANY FLEET OF THE GALAXY (owner 2026-12-03; notebook §11 G2). The old launch, its distance, speed,
 * fuel, bays and recall; on arrival the fleet waits in orbit for ten minutes and the commander opens the battle, or
 * it flies home whole. What either side may do meanwhile is the owner's: an enemy in orbit freezes the layout and
 * nothing else; a battle freezes the base.
 */
const SEC = 1000;
const MIN = 60 * SEC;
const ORBIT = 10 * MIN;
const raid = z.object({
  id: z.string(), missionId: z.string(), role: z.enum(['ATTACKER', 'DEFENDER']), status: z.enum(['ORBIT_READY', 'SCOUTING', 'ACTIVE', 'RESOLVED', 'TURNED']),
  arrivesAt: z.string(), orbitExpiresAt: z.string(), busy: z.boolean(), opponent: z.string(), planetId: z.string(),
  fleet: z.array(z.object({ ship: z.string(), level: z.number(), hpLost: z.number() })).optional(),
  aborted: z.string().nullable(),
}).passthrough();
const launched = z.object({ missionId: z.string(), arriveAt: z.string() }).passthrough();
const SWARM2: ArmyShip[] = [{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 0 }];

describe('v2 raids fly the galaxy', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;
  let other: Commander;
  beforeEach(async () => {
    t = await v2App();
    [atk, def, other] = [await t.commander('Raider'), await t.commander('Keeper'), await t.commander('Third')];
    for (const [i, who] of [atk, def, other].entries()) {
      await who.call('GET', '/api/v2/base');
      await t.db.update(planets).set({ x: i * 1000, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
      await t.setHome(who, { army: SWARM2, resources: { DEUTERIUM: 100 } });
    }
  });
  afterEach(async () => { await t.close(); });

  const launch = async (who: Commander, target: Commander, fleet: Record<string, number>, more: object = {}) =>
    who.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(target)).planetId, fleet, ...more });
  const fly = async (who: Commander, target: Commander, fleet: Record<string, number> = { SWARM: 2 }) => {
    const r = await launch(who, target, fleet);
    expect(r.statusCode, r.body).toBe(200);
    return launched.parse(r.json());
  };
  /** The fleet arrives, and the worker sees it. */
  const arrive = async (f: { arriveAt: string }) => { t.clock.set(new Date(f.arriveAt)); await t.tick(); };
  const raids = async (who: Commander) => z.array(raid).parse((await who.call('GET', '/api/v2/raids')).json());
  const army = async (who: Commander) => (await t.view(who)).doc.army;
  const missionsOf = async (kind: 'attack' | 'return', status: 'in_flight' | 'resolved') =>
    t.db.select().from(missions).where(and(eq(missions.kind, kind), eq(missions.status, status)));
  const shield = async (who: Commander, ms: number) => { await t.db.update(v2Bases).set({ shieldUntil: new Date(t.clock.now().getTime() + ms) }).where(eq(v2Bases.accountId, who.id)); };

  it('launches like any fleet: its ships leave the base, it burns deuterium, and its distance and slowest ship set its time', async () => {
    const f = await fly(atk, def);
    expect(Date.parse(f.arriveAt) - t.clock.now().getTime()).toBeCloseTo(fleetTravelExact(1000, { SWARM: 2 }, UNAIDED) * MIN, -2);
    expect(await army(atk)).toEqual([]);
    expect((await t.view(atk)).doc.away).toEqual({ SWARM: 2 });
    expect((await t.view(atk)).doc.econ.resources.DEUTERIUM).toBe(100 - missionFuel({ SWARM: 2 }, 1000, 2));
    expect(await raids(atk)).toEqual([]);
    expect(await raids(def)).toEqual([]);
    expect(await missionsOf('attack', 'in_flight')).toHaveLength(1);
  });

  it('flies faster for more deuterium', async () => {
    const r = await launch(atk, def, { SWARM: 2 }, { pace: 1.5 });
    expect(r.statusCode, r.body).toBe(200);
    expect(Date.parse(launched.parse(r.json()).arriveAt) - t.clock.now().getTime()).toBeCloseTo(fleetTravelExact(1000, { SWARM: 2 }, { ...UNAIDED, pace: 1.5 }) * MIN, -2);
    expect((await t.view(atk)).doc.econ.resources.DEUTERIUM).toBe(100 - missionFuel({ SWARM: 2 }, 1000, 2, 'HOSTILE', 1.5));
  });

  it('refuses your own world, ships you lack, a wreck, an empty tank, a shielded base and one far below you', async () => {
    const refused = async (target: Commander, fleet: Record<string, number>, code: string) => { expect((await launch(atk, target, fleet)).json()).toMatchObject({ error: code }); };
    await refused(atk, { SWARM: 1 }, 'SELF_ATTACK');
    await refused(def, { SWARM: 3 }, 'NOT_ENOUGH_SHIPS');
    await shield(def, MIN);
    await refused(def, { SWARM: 1 }, 'TARGET_SHIELDED');
    await t.db.update(v2Bases).set({ shieldUntil: null }).where(eq(v2Bases.accountId, def.id));
    await t.db.update(v2Bases).set({ km: 4 }).where(eq(v2Bases.accountId, atk.id));
    await refused(def, { SWARM: 1 }, 'TARGET_LOW');
    await t.db.update(v2Bases).set({ km: 1 }).where(eq(v2Bases.accountId, atk.id));
    await t.setHome(atk, { resources: { DEUTERIUM: 0 } });
    expect((await launch(atk, def, { SWARM: 2 })).statusCode).toBeGreaterThanOrEqual(400);
    await t.setHome(atk, { resources: { DEUTERIUM: 100 }, army: [{ ship: 'SWARM', level: 1, hpLost: Math.round(shipMaxHp('SWARM', 1) * 0.97) }] });
    await refused(def, { SWARM: 1 }, 'NOT_ENOUGH_COMBAT_READY_SHIPS');
    expect(await missionsOf('attack', 'in_flight')).toEqual([]);
  });

  it('waits ten minutes over the target, still out in the galaxy, its ships and wounds as it left', async () => {
    await t.setHome(atk, { army: [{ ship: 'SWARM', level: 1, hpLost: 7 }] });
    const f = await fly(atk, def, { SWARM: 1 });
    await arrive(f);
    await t.tick();
    const [mine] = await raids(atk);
    expect(mine).toMatchObject({ role: 'ATTACKER', status: 'ORBIT_READY', missionId: f.missionId, busy: false, planetId: (await t.row(def)).planetId });
    expect(mine!.opponent).toContain('Keeper');
    expect(mine!.fleet).toEqual([{ ship: 'SWARM', level: 1, hpLost: 7 }]);
    expect(Date.parse(mine!.orbitExpiresAt) - Date.parse(f.arriveAt)).toBe(ORBIT);
    const [theirs] = await raids(def);
    expect(theirs).toMatchObject({ role: 'DEFENDER', status: 'ORBIT_READY' });
    expect(theirs!.fleet).toBeUndefined();
    expect(await t.db.select().from(v2Raids)).toHaveLength(1);
    expect(await missionsOf('attack', 'in_flight')).toHaveLength(1);
  });

  /**
   * ONE ATTACKER AT A TIME (owner 2026-12-08: "saldıranın filosu gezegeninden çıktığı anda savunan hedef gezegene başka
   * biri tarafından saldırı başlatılamasın"). From the moment a fleet leaves for a base until it is called back or its
   * raid is over, nobody else may launch at that base; the base is free again once the first attack ends.
   */
  it('lets one attacker at a base at a time: from launch until the raid ends or the fleet is called back', async () => {
    const refused = async () => { expect((await launch(other, def, { SWARM: 1 })).json()).toMatchObject({ error: 'TARGET_UNDER_ATTACK' }); };
    await t.setHome(atk, { doc: (doc) => ({ ...doc, autoAttack: false }) });
    const f = await fly(atk, def, { SWARM: 1 });
    await refused();
    await arrive(f);
    await refused();
    t.later(ORBIT);
    await t.tick();
    expect((await t.db.select().from(v2Raids))[0]).toMatchObject({ status: 'TURNED' });
    expect((await launch(other, def, { SWARM: 1 })).statusCode).toBe(200);
  });

  it('frees the base the moment the first attacker calls its fleet back from the air', async () => {
    const f = await fly(atk, def, { SWARM: 1 });
    expect((await launch(other, def, { SWARM: 1 })).json()).toMatchObject({ error: 'TARGET_UNDER_ATTACK' });
    expect((await atk.call('POST', `/api/fleet/${f.missionId}/recall`)).statusCode).toBe(200);
    expect((await launch(other, def, { SWARM: 1 })).statusCode).toBe(200);
  });

  it('tells every commander in the galaxy which worlds are under attack, so the attack key can say so first', async () => {
    const underAttack = async (who: Commander) => z.object({ underAttack: z.array(z.string()) }).parse((await who.call('GET', '/api/galaxy/traffic')).json()).underAttack;
    const target = (await t.row(def)).planetId;
    expect(await underAttack(other)).toEqual([]);
    const f = await fly(atk, def, { SWARM: 1 });
    expect(await underAttack(other)).toEqual([target]);
    expect((await atk.call('POST', `/api/fleet/${f.missionId}/recall`)).statusCode).toBe(200);
    expect(await underAttack(other)).toEqual([]);
  });

  it('with auto attack off, flies home whole when the ten minutes are up, as long as it flew out, and mends light wounds', async () => {
    await t.setHome(atk, { doc: (doc) => ({ ...doc, autoAttack: false }), army: [{ ship: 'SWARM', level: 1, hpLost: 1 }] });
    const before = t.clock.now().getTime();
    const f = await fly(atk, def, { SWARM: 1 });
    const out = Date.parse(f.arriveAt) - before;
    await arrive(f);
    t.later(ORBIT);
    await t.tick();
    expect(await raids(atk)).toEqual([]);
    expect((await t.db.select().from(v2Raids))[0]).toMatchObject({ status: 'TURNED', result: { aborted: 'EXPIRED' } });
    expect(await missionsOf('attack', 'in_flight')).toEqual([]);
    const [home] = await missionsOf('return', 'in_flight');
    expect(home).toMatchObject({ fleet: { SWARM: 1 }, targetPlanetId: (await t.row(atk)).planetId });
    expect(home!.arriveAt.getTime() - t.clock.now().getTime()).toBe(out);
    t.clock.set(home!.arriveAt);
    await t.tick();
    expect(await army(atk)).toEqual([{ ship: 'SWARM', level: 1, hpLost: 0 }]);
    expect((await t.view(atk)).doc.away).toEqual({});
  });

  it('an unfought raid stays in the attacker’s battle log: when and why it turned home (owner 2026-12-21)', async () => {
    const log = async (who: Commander) => z.array(raid.extend({ resolvedAt: z.string() })).parse((await who.call('GET', '/api/v2/raids/log')).json());
    await t.setHome(atk, { doc: (doc) => ({ ...doc, autoAttack: false }) });
    const f = await fly(atk, def);
    await arrive(f);
    const [r] = await raids(atk);
    t.later(ORBIT);
    await t.tick();
    expect(await log(atk)).toEqual([expect.objectContaining({ id: r!.id, role: 'ATTACKER', status: 'TURNED', aborted: 'EXPIRED', resolvedAt: r!.orbitExpiresAt })]);
    // The defender never fought and never saw the order: nothing in their log.
    expect(await log(def)).toEqual([]);
    t.clock.set((await missionsOf('return', 'in_flight'))[0]!.arriveAt);
    await t.tick();

    await arrive(await fly(atk, def));
    const [again] = await raids(atk);
    const at = t.clock.now().toISOString();
    await atk.call('POST', `/api/v2/raids/${again!.id}/abort`);
    expect((await log(atk))[0]).toMatchObject({ id: again!.id, aborted: 'RECALLED', resolvedAt: at });
  });

  it('a heavy wound stays on the ship when it lands, for the repair dock', async () => {
    const hurt = Math.round(shipMaxHp('SWARM', 1) / 2);
    await t.setHome(atk, { army: [{ ship: 'SWARM', level: 1, hpLost: hurt }] });
    await arrive(await fly(atk, def, { SWARM: 1 }));
    await atk.call('POST', `/api/v2/raids/${(await raids(atk))[0]!.id}/abort`);
    t.clock.set((await missionsOf('return', 'in_flight'))[0]!.arriveAt);
    await t.tick();
    expect(await army(atk)).toEqual([{ ship: 'SWARM', level: 1, hpLost: hurt }]);
  });

  it('is called back from the air by the old recall, and from orbit by the raid’s own', async () => {
    const f = await fly(atk, def);
    t.later(20 * SEC);
    const back = await atk.call('POST', `/api/fleet/${f.missionId}/recall`);
    expect(back.statusCode, back.body).toBe(200);
    t.later(20 * SEC);
    await t.tick();
    expect(await army(atk)).toHaveLength(2);
    expect(await t.db.select().from(v2Raids)).toEqual([]);

    await arrive(await fly(atk, def));
    const [r] = await raids(atk);
    expect((await def.call('POST', `/api/v2/raids/${r!.id}/abort`)).statusCode).toBe(404);
    expect((await atk.call('POST', `/api/v2/raids/${r!.id}/abort`)).json()).toMatchObject({ status: 'TURNED', aborted: 'RECALLED' });
    expect((await missionsOf('return', 'in_flight'))[0]).toMatchObject({ fleet: { SWARM: 2 } });
    expect((await atk.call('POST', `/api/v2/raids/${r!.id}/abort`)).json()).toMatchObject({ error: 'TOO_LATE' });
  });

  it('a base shielded while the fleet flies turns it home on arrival, nothing lost', async () => {
    const f = await fly(atk, def);
    await shield(def, 60 * MIN);
    await arrive(f);
    expect(await raids(atk)).toEqual([]);
    expect((await t.db.select().from(v2Raids))[0]).toMatchObject({ status: 'TURNED', result: { aborted: 'SHIELDED' } });
    t.clock.set((await missionsOf('return', 'in_flight'))[0]!.arriveAt);
    await t.tick();
    expect(await army(atk)).toHaveLength(2);
  });

  /** Owner 2026-12-03 + 12-11: in orbit the defender builds and sends ships; only the layout stays as it may have been seen. */
  it('an enemy in orbit freezes the layout and nothing else', async () => {
    await arrive(await fly(atk, def));
    const move = () => def.call('POST', '/api/v2/base/move', { id: 'dock1', x: 12, y: 30 });
    expect((await move()).json()).toMatchObject({ error: 'ENEMY_IN_ORBIT' });
    expect((await def.call('POST', '/api/v2/base/layout', { moves: [{ id: 'dock1', x: 12, y: 30 }] })).json()).toMatchObject({ error: 'ENEMY_IN_ORBIT' });
    const built = await def.call('POST', '/api/v2/base/place', { type: 'BASTION', x: 10, y: 10 });
    expect(built.statusCode, built.body).toBe(200);
    expect((await atk.call('POST', '/api/v2/base/move', { id: 'dock1', x: 12, y: 30 })).statusCode).toBe(200);
    // Its ships may still leave: to fight the raider's own empty base, say.
    expect((await launch(def, atk, { SWARM: 2 })).statusCode).toBe(200);
    await atk.call('POST', `/api/v2/raids/${(await raids(atk))[0]!.id}/abort`);
    expect((await move()).statusCode).toBe(200);
  });

  /**
   * Owner 2026-12-11: from the scout on (siege, battle) the defender does nothing: no new build or upgrade, no move,
   * no ship leaves, nothing spent from the galaxy (v2-siege). A build already running is not stopped.
   */
  /** B-04 (review 2026-12-11): the fleet taking up orbit reads its base; it must not book a cleared debris's gems twice. */
  it('one cleared debris writes one ledger line, even when a raid arrives before the base is saved again', async () => {
    await t.setHome(atk, { resources: { ALLOY: 5000 } });
    const cleared = await atk.call('POST', '/api/v2/base/obstacles/ob1/clear');
    expect(cleared.statusCode, cleared.body).toBe(200);
    await arrive(await fly(atk, def));
    const any = await atk.call('POST', '/api/v2/base/start-production');
    expect(any.statusCode, any.body).toBe(200);
    const gems = (await t.view(atk)).doc.econ.gems;
    const lines = await t.db.select().from(v2GemLedger).where(eq(v2GemLedger.accountId, atk.id));
    expect(lines.filter((l) => l.reason === 'OBSTACLE')).toHaveLength(1);
    expect(lines.at(-1)?.balance ?? gems).toBe(gems);
  });

  it('a battle freezes the base: no order, no move, and no ship leaves; a running build still finishes', async () => {
    await arrive(await fly(atk, def));
    const started = await def.call('POST', '/api/v2/base/place', { type: 'BASTION', x: 10, y: 10 });
    expect(started.statusCode, started.body).toBe(200);
    await atk.call('POST', `/api/v2/raids/${(await raids(atk))[0]!.id}/scout`);
    expect((await def.call('POST', '/api/v2/base/upgrade', { id: 'ext1' })).json()).toMatchObject({ error: 'UNDER_ATTACK' });
    expect((await def.call('POST', '/api/v2/base/place', { type: 'BASTION', x: 4, y: 4 })).json()).toMatchObject({ error: 'UNDER_ATTACK' });
    expect((await def.call('POST', '/api/v2/base/move', { id: 'dock1', x: 12, y: 30 })).json()).toMatchObject({ error: 'UNDER_ATTACK' });
    expect((await def.call('POST', '/api/v2/base/layout', { moves: [{ id: 'dock1', x: 12, y: 30 }] })).json()).toMatchObject({ error: 'UNDER_ATTACK' });
    expect((await launch(def, other, { SWARM: 2 })).json()).toMatchObject({ error: 'UNDER_ATTACK' });
    const doc = (await t.view(def)).doc;
    const site = doc.econ.buildings.find((b) => b.type === 'BASTION');
    expect(site, 'the build started in orbit stands').toBeDefined();
    const due = site!.upgradeEndsAt;
    expect(due, 'it is still building').toBeTypeOf('number');
    t.clock.set(new Date(due! + 1_000));
    const finished = (await t.view(def)).doc.econ.buildings.find((b) => b.id === site!.id);
    expect(finished?.upgradeEndsAt ?? null, 'it finished on time, never stopped by the battle').toBeNull();
    expect(finished?.level).toBe(1);
  });

  /** The cargo rocket (owner 2026-12-04, L10): one per base, on its Launch Pad; it flies with every raid and must be home for the next. */
  describe('the cargo rocket', () => {
    const noPad = (doc: Parameters<NonNullable<Parameters<typeof t.setHome>[1]['doc']>>[0]) =>
      ({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.filter((b) => b.type !== 'LAUNCH_PAD') } });

    it('no raid leaves a base without a Launch Pad', async () => {
      await t.setHome(atk, { doc: noPad });
      expect((await launch(atk, def, { SWARM: 1 })).json()).toMatchObject({ error: 'NO_PAD' });
      expect(await missionsOf('attack', 'in_flight')).toEqual([]);
    });

    it('a raid leaves when the pad stands and the rocket is home', async () => {
      await fly(atk, def, { SWARM: 1 });
      expect(await missionsOf('attack', 'in_flight')).toHaveLength(1);
    });

    it('no second raid while the rocket is out with the first, on the way out or over the target', async () => {
      const f = await fly(atk, def, { SWARM: 1 });
      expect((await launch(atk, other, { SWARM: 1 })).json()).toMatchObject({ error: 'CAPSULE_AWAY' });
      await arrive(f);
      expect((await launch(atk, other, { SWARM: 1 })).json()).toMatchObject({ error: 'CAPSULE_AWAY' });
    });

    it('nor while it rides home; once it lands a new raid may leave', async () => {
      await t.setHome(atk, { doc: (doc) => ({ ...doc, autoAttack: false }) });
      const f = await fly(atk, def, { SWARM: 1 });
      await arrive(f);
      t.later(ORBIT);
      await t.tick();
      const [home] = await missionsOf('return', 'in_flight');
      expect((await launch(atk, other, { SWARM: 1 })).json()).toMatchObject({ error: 'CAPSULE_AWAY' });
      t.clock.set(home!.arriveAt);
      await t.tick();
      expect((await launch(atk, other, { SWARM: 1 })).statusCode).toBe(200);
    });
  });
});

