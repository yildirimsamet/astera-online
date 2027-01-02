import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CAPSULES, type ArmyShip, type BaseDoc } from '@astera/rules/base2d';
import { fieldToWorld, sampleKm5Base, sampleKm5Garrisons } from '@astera/rules/siege2d';
import { battleReports, missions, planets } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

const SEC = 1000;
const MIN = 60 * SEC;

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
];

describe('v2 battle capsules: make, cancel, raid launch, drop, replay, homecoming', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;

  beforeEach(async () => {
    t = await v2App();
    atk = await t.commander('Raider');
    def = await t.commander('Keeper');
    await atk.call('GET', '/api/v2/base');
    await def.call('GET', '/api/v2/base');
    await t.setHome(def, { doc: km5Doc, resources: { ALLOY: 150_000, CRYSTAL: 150_000 } });
    await t.setHome(atk, {
      doc: (doc) => ({
        ...doc,
        econ: {
          ...doc.econ,
          buildings: [
            ...doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 6 } : b)),
            { id: 'cl', type: 'CAPSULE_LAB', level: 2 },
          ],
        },
        placed: { ...doc.placed, cl: { x: 10, y: 10 } },
        research: { SHIELD: 2, SNIPER: 2 },
      }),
      army: ARMY,
      resources: { ALLOY: 50_000, CRYSTAL: 50_000, DEUTERIUM: 500 },
    });
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, (await t.row(atk)).planetId));
    await t.db.update(planets).set({ x: 900, y: 0, z: 0 }).where(eq(planets.id, (await t.row(def)).planetId));
  });
  afterEach(async () => { await t.close(); });

  it('keeps battle reports readable: the schema adds no battle_reports column without a migration', async () => {
    const db = await testDb();
    await expect(db.db.select().from(battleReports).limit(1)).resolves.toBeDefined();
  });

  it('makes and cancels capsules via /api/v2/capsules routes', async () => {
    // Locked capsule (BLIGHT needs lab 3, base has lab 2)
    expect((await atk.call('POST', '/api/v2/capsules/make', { capsule: 'BLIGHT' })).json()).toMatchObject({ error: 'LOCKED', params: { level: 3 } });
    // Hidden BREAKER capsule is refused while walls are off (2.1)
    expect((await atk.call('POST', '/api/v2/capsules/make', { capsule: 'BREAKER' })).json()).toMatchObject({ error: 'LOCKED' });
    // The free FIELD_MEND is never made (Faz 5)
    expect((await atk.call('POST', '/api/v2/capsules/make', { capsule: 'FIELD_MEND' })).statusCode).toBe(400);

    const before = await t.view(atk);
    const m1 = await atk.call('POST', '/api/v2/capsules/make', { capsule: 'RAGE' });
    expect(m1.statusCode, m1.body).toBe(200);
    const m2 = await atk.call('POST', '/api/v2/capsules/make', { capsule: 'PLASMA' });
    expect(m2.statusCode, m2.body).toBe(200);
    expect(m2.json<{ doc: BaseDoc }>().doc.capsuleQueue).toHaveLength(2);

    // Cancel the second queued capsule: half of its crystal back (owner 2026-12-05)
    const cancelled = await atk.call('DELETE', '/api/v2/capsules/queue/1');
    expect(cancelled.statusCode, cancelled.body).toBe(200);
    const afterCancel = cancelled.json<{ doc: BaseDoc }>().doc;
    expect(afterCancel.capsuleQueue).toHaveLength(1);
    expect(afterCancel.econ.resources.CRYSTAL).toBe(before.doc.econ.resources.CRYSTAL - CAPSULES.RAGE.cost - CAPSULES.PLASMA.cost + Math.floor(CAPSULES.PLASMA.cost / 2));

    // Advance time until the first finishes
    t.later(CAPSULES.RAGE.seconds * SEC);
    const settled = await t.view(atk);
    expect(settled.doc.capsules).toEqual({ RAGE: 1 });
    expect(settled.doc.capsuleQueue).toEqual([]);
  });

  it('launches with 2 capsules, uses 1 of 2 in battle, brings the unused one home, and records the drop in replay and log', async () => {
    await atk.call('POST', '/api/v2/capsules/make', { capsule: 'RAGE' });
    await atk.call('POST', '/api/v2/capsules/make', { capsule: 'RAGE' });
    t.later(2 * CAPSULES.RAGE.seconds * SEC);
    expect((await t.view(atk)).doc.capsules).toEqual({ RAGE: 2 });

    // Launch requesting more than ready is refused
    const tooMany = await atk.call('POST', '/api/fleet/launch', {
      targetPlanetId: (await t.row(def)).planetId,
      fleet: { SHIELD: 4, SNIPER: 8 },
      capsules: { RAGE: 3 },
    });
    expect(tooMany.statusCode).toBe(400);

    // Launch with 2 RAGE capsules: removed from base doc
    const launched = await atk.call('POST', '/api/fleet/launch', {
      targetPlanetId: (await t.row(def)).planetId,
      fleet: { SHIELD: 4, SNIPER: 8 },
      capsules: { RAGE: 2 },
    });
    expect(launched.statusCode, launched.body).toBe(200);
    expect((await t.view(atk)).doc.capsules).toEqual({});

    t.clock.set(new Date(launched.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    const raids = z.array(z.object({ id: z.string(), capsules: z.record(z.number()).optional() }).passthrough()).parse((await atk.call('GET', '/api/v2/raids')).json());
    const raidId = raids[0]!.id;
    expect(raids[0]!.capsules).toEqual({ RAGE: 2, FIELD_MEND: 1 });   // every raid carries the free one (Faz 5)

    await atk.call('POST', `/api/v2/raids/${raidId}/scout`);
    // A capsule before the battle is committed is refused
    const early = await atk.call('POST', `/api/v2/raids/${raidId}/checkpoint`, { commands: [{ tick: 0, capsule: 'RAGE', x: 20, y: 20 }] });
    expect(early.json()).toMatchObject({ error: 'NOT_ACTIVE' });

    // Commit the plan, then drop 1 RAGE capsule and finish
    expect((await atk.call('POST', `/api/v2/raids/${raidId}/commit`, { plan: await t.plan(raidId) })).statusCode).toBe(200);
    t.later(2 * SEC);
    // Dropping a capsule type not brought is refused
    const notBrought = await atk.call('POST', `/api/v2/raids/${raidId}/checkpoint`, {
      commands: [{ tick: 30, capsule: 'PLASMA', x: 20, y: 20 }],
    });
    expect(notBrought.json()).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'NO_CAPSULE_LEFT' } });

    // On the chosen side's field: while the fleets fight there the base takes no capsule (owner 2026-12-22).
    const capDrop = { tick: 30, capsule: 'RAGE', ...fieldToWorld('S', 20, 15) };
    const offGround = await atk.call('POST', `/api/v2/raids/${raidId}/checkpoint`, { commands: [{ ...capDrop, ...fieldToWorld('N', 20, 15) }] });
    expect(offGround.json(), 'the north field is not the side chosen').toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'BAD_POSITION' } });
    expect((await atk.call('POST', `/api/v2/raids/${raidId}/checkpoint`, { commands: [capDrop] })).statusCode).toBe(200);
    t.later(2 * SEC);
    const done = await atk.call('POST', `/api/v2/raids/${raidId}/finish`, { commands: [] });
    expect(done.statusCode, done.body).toBe(200);
    expect(done.json<{ result: { capsulesUsed?: Record<string, number> } }>().result.capsulesUsed).toEqual({ RAGE: 1 });

    // Defender sees capsule drop in replay and capsulesUsed in battle log
    const replay = (await def.call('GET', `/api/v2/raids/${raidId}/replay`)).json<{ commands: unknown[]; capsules?: Record<string, number>; result?: { capsulesUsed?: Record<string, number> } }>();
    expect(replay.commands).toContainEqual(capDrop);
    expect(replay.capsules).toEqual({ RAGE: 2, FIELD_MEND: 1 });
    expect(replay.result?.capsulesUsed).toEqual({ RAGE: 1 });
    const defLog = (await def.call('GET', '/api/v2/raids/log')).json<{ result?: { capsulesUsed?: Record<string, number> } }[]>();
    expect(defLog[0]?.result?.capsulesUsed).toEqual({ RAGE: 1 });

    // Return flight carries the 1 unused RAGE capsule home
    const [ret] = await t.db.select().from(missions).where(and(eq(missions.kind, 'return'), eq(missions.status, 'in_flight')));
    expect(ret?.battleCapsules).toEqual({ RAGE: 1 });
    t.clock.set(ret!.arriveAt);
    await t.tick();
    expect((await t.view(atk)).doc.capsules).toEqual({ RAGE: 1 });
  });

  it('capsules out with the fleet keep their place in the lab till they are home (owner 2026-12-22, D6-1)', async () => {
    const make = async () => atk.call('POST', '/api/v2/capsules/make', { capsule: 'RAGE' });
    for (let i = 0; i < 3; i++) expect((await make()).statusCode).toBe(200); // Lab 2: three places.
    t.later(3 * CAPSULES.RAGE.seconds * SEC);
    const launched = await atk.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(def)).planetId, fleet: { SHIELD: 2 }, capsules: { RAGE: 2 } });
    expect(launched.statusCode, launched.body).toBe(200);
    const full = async (where: string) => {
      expect((await t.view(atk)).doc.capsulesAway, where).toEqual({ RAGE: 2 });
      expect((await make()).json(), where).toMatchObject({ error: 'NO_ROOM' });
    };
    await full('on the way out');
    t.clock.set(new Date(launched.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    await full('in orbit');
    const raidId = z.array(z.object({ id: z.string() }).passthrough()).parse((await atk.call('GET', '/api/v2/raids')).json())[0]!.id;
    expect((await atk.call('POST', `/api/v2/raids/${raidId}/abort`)).statusCode).toBe(200);
    await full('on the way home');
    const [ret] = await t.db.select().from(missions).where(and(eq(missions.kind, 'return'), eq(missions.status, 'in_flight')));
    t.clock.set(ret!.arriveAt);
    await t.tick();
    expect((await t.view(atk)).doc).toMatchObject({ capsules: { RAGE: 3 }, capsulesAway: {} });
  });

  it('refuses a raid with four different capsules and takes nothing; three go (owner 2026-12-22)', async () => {
    const four = { RAGE: 1, MEND: 1, PLASMA: 1, BLIGHT: 1 };
    await t.setHome(atk, { doc: (doc) => ({ ...doc, capsules: four }) });
    const launch = async (capsules: Record<string, number>) => atk.call('POST', '/api/fleet/launch', {
      targetPlanetId: (await t.row(def)).planetId, fleet: { SHIELD: 2 }, capsules,
    });
    const refused = await launch(four);
    expect(refused.statusCode).toBe(400);
    expect(refused.json()).toMatchObject({ error: 'BAD_CAPSULES' });
    expect((await t.view(atk)).doc.capsules).toEqual(four);
    const sent = await launch({ RAGE: 1, MEND: 1, PLASMA: 1 });
    expect(sent.statusCode, sent.body).toBe(200);
    expect((await t.view(atk)).doc.capsules).toEqual({ BLIGHT: 1 });
  });

  it('returns capsules when a raid is turned back from orbit and refuses capsules when none were brought', async () => {
    await atk.call('POST', '/api/v2/capsules/make', { capsule: 'MEND' });
    t.later(CAPSULES.MEND.seconds * SEC);

    const launched = await atk.call('POST', '/api/fleet/launch', {
      targetPlanetId: (await t.row(def)).planetId,
      fleet: { SHIELD: 2 },
      capsules: { MEND: 1 },
    });
    expect(launched.statusCode).toBe(200);
    expect((await t.view(atk)).doc.capsules).toEqual({});

    t.clock.set(new Date(launched.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    const raidId = z.array(z.object({ id: z.string() }).passthrough()).parse((await atk.call('GET', '/api/v2/raids')).json())[0]!.id;

    // Abort from orbit -> fleet and MEND capsule fly home
    expect((await atk.call('POST', `/api/v2/raids/${raidId}/abort`)).statusCode).toBe(200);
    const [ret] = await t.db.select().from(missions).where(and(eq(missions.kind, 'return'), eq(missions.status, 'in_flight')));
    expect(ret?.battleCapsules).toEqual({ MEND: 1 });
    t.clock.set(ret!.arriveAt);
    await t.tick();
    expect((await t.view(atk)).doc.capsules).toEqual({ MEND: 1 });

    // Launch without capsules: dropping any capsule is refused
    t.later(1 * MIN);
    const noCapsLaunch = await atk.call('POST', '/api/fleet/launch', {
      targetPlanetId: (await t.row(def)).planetId,
      fleet: { SHIELD: 2 },
    });
    expect(noCapsLaunch.statusCode).toBe(200);
    t.clock.set(new Date(noCapsLaunch.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    const raidId2 = z.array(z.object({ id: z.string() }).passthrough()).parse((await atk.call('GET', '/api/v2/raids')).json())[0]!.id;
    await atk.call('POST', `/api/v2/raids/${raidId2}/scout`);
    expect((await atk.call('POST', `/api/v2/raids/${raidId2}/commit`, { plan: await t.plan(raidId2) })).statusCode).toBe(200);
    const refused = await atk.call('POST', `/api/v2/raids/${raidId2}/checkpoint`, { commands: [{ tick: 10, capsule: 'RAGE', x: 10, y: 10 }] });
    expect(refused.json()).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'NO_CAPSULE_LEFT' } });
    // …but the free FIELD_MEND rides along with every raid (Faz 5)
    const free = await atk.call('POST', `/api/v2/raids/${raidId2}/checkpoint`, { commands: [{ tick: 10, capsule: 'FIELD_MEND', x: 5, y: 20 }] });
    expect(free.statusCode, free.body).toBe(200);
  });
});
