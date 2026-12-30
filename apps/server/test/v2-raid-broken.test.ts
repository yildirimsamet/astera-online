import type * as Sentry from '@sentry/node';
import { captureException } from '@sentry/node';
import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shipMaxHp, type ArmyShip } from '@astera/rules/base2d';
import { missions, planets, v2Bases, v2Raids } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

vi.mock('@sentry/node', async (original) => ({ ...await original<typeof Sentry>(), captureException: vi.fn() }));

afterAll(async () => { await (await testDb()).close(); });

/**
 * A BATTLE THE SERVER CANNOT SETTLE LOCKS NOBODY OUT (owner 2026-12-22). One raid that threw while it settled made
 * every read of both commanders' bases fail for seven hours. A raid's failure stays its own: the reads answer, the
 * worker moves the other raids on, and a battle that still cannot be settled a minute after its end is called off.
 */
const SEC = 1000;
const FLEET: ArmyShip[] = [{ ship: 'SWARM', level: 1, hpLost: 7 }, { ship: 'SWARM', level: 1, hpLost: 0 }];

describe('a raid that cannot be settled', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;
  let other: Commander;
  let raidId: string;
  let snapshot: typeof v2Raids.$inferSelect['snapshot'];

  const launch = async (who: Commander, target: Commander) => {
    const r = await who.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(target)).planetId, fleet: { SWARM: 2 } });
    expect(r.statusCode, r.body).toBe(200);
    return new Date(r.json<{ arriveAt: string }>().arriveAt);
  };
  const raidOf = async (who: Commander) => (await t.db.select().from(v2Raids).where(eq(v2Raids.attackerAccountId, who.id)))[0]!;
  const homeward = async () => t.db.select().from(missions).where(and(eq(missions.kind, 'return'), eq(missions.status, 'in_flight')));
  const moveCentre = async (who: Commander) => {
    const { doc } = await t.view(who);
    const centre = doc.econ.buildings.find((b) => b.type === 'COMMAND_CENTER')!;
    return who.call('POST', '/api/v2/base/move', { id: centre.id, ...doc.placed[centre.id] });
  };

  beforeEach(async () => {
    vi.mocked(captureException).mockClear();
    t = await v2App();
    [atk, def, other] = [await t.commander('Raider'), await t.commander('Keeper'), await t.commander('Third')];
    for (const [i, who] of [atk, def, other].entries()) {
      await who.call('GET', '/api/v2/base');
      await t.db.update(planets).set({ x: i * 1000, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
      await t.setHome(who, { army: FLEET, resources: { DEUTERIUM: 100 } });
    }
    // The raid over the keeper is fought, and what it was fought on is gone: it cannot be settled.
    t.clock.set(await launch(atk, def));
    await t.tick();
    raidId = (await raidOf(atk)).id;
    expect((await atk.call('POST', `/api/v2/raids/${raidId}/scout`)).statusCode).toBe(200);
    expect((await atk.call('POST', `/api/v2/raids/${raidId}/commit`, { plan: await t.plan(raidId) })).statusCode).toBe(200);
    snapshot = (await raidOf(atk)).snapshot;
    await t.db.update(v2Raids).set({ snapshot: null }).where(eq(v2Raids.id, raidId));
  });
  afterEach(async () => { await t.close(); });

  it('keeps neither commander out of the game, and is reported once', async () => {
    t.later(31 * SEC);
    for (const who of [atk, def]) {
      for (const url of ['/api/v2/base', '/api/v2/raids', '/api/v2/raids/log']) {
        const r = await who.call('GET', url);
        expect(r.statusCode, `${url} ${r.body}`).toBe(200);
      }
    }
    expect((await raidOf(atk)).status).toBe('ACTIVE');
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('no snapshot') as string }), { extra: { raidId } });
  });

  it('does not hold up the raids behind it in the worker\'s sweep', async () => {
    t.later(31 * SEC);
    const now = t.clock.now();
    await t.setHome(other, { doc: (doc) => ({ ...doc, autoAttack: false }) });
    const landed = await launch(other, atk);
    const [flight] = await t.db.select().from(missions).where(and(eq(missions.kind, 'attack'), eq(missions.arriveAt, landed)));
    await t.db.insert(v2Raids).values({ missionId: flight!.id, attackerAccountId: other.id, defenderAccountId: atk.id, status: 'ORBIT_READY', seed: 1,
      fleet: FLEET, arrivesAt: now, orbitExpiresAt: now });
    await t.tick();
    expect((await raidOf(atk)).status, 'the broken one is first in line and still open').toBe('ACTIVE');
    expect(await raidOf(other)).toMatchObject({ status: 'TURNED', result: { aborted: 'EXPIRED' } });
  });

  it('settles as fought when the trouble passes within a minute', async () => {
    t.later(60 * SEC);
    await t.tick();
    await t.db.update(v2Raids).set({ snapshot }).where(eq(v2Raids.id, raidId));
    t.later(20 * SEC);
    await t.tick();
    const raid = await raidOf(atk);
    expect(raid.status).toBe('RESOLVED');
    expect(raid.result?.stars).toBeDefined();
  });

  it('is called off a minute after its end: the fleet flies home as it came, and the defender is free and unharmed', async () => {
    const before = { atk: await t.row(atk), def: await t.row(def) };
    t.later(31 * SEC);
    expect((await moveCentre(def)).json()).toMatchObject({ error: 'UNDER_ATTACK' });
    t.later(60 * SEC);
    await t.tick();
    expect(await raidOf(atk)).toMatchObject({ status: 'TURNED', result: { aborted: 'EXPIRED' } });
    const [home, ...more] = await homeward();
    expect(more).toEqual([]);
    expect(home).toMatchObject({ fleet: { SWARM: 2 }, loot: null, damage: [{ hull: 'SWARM', count: 1 }] });
    const after = { atk: await t.row(atk), def: await t.row(def) };
    expect([after.atk.trophies, after.def.trophies]).toEqual([before.atk.trophies, before.def.trophies]);
    expect(after.def).toMatchObject({ underAttackRaidId: null, shieldUntil: before.def.shieldUntil });
    expect((await moveCentre(def)).statusCode).toBe(200);
    t.clock.set(home!.arriveAt);
    await t.tick();
    expect((await t.view(atk)).doc.army).toHaveLength(2);
  });

  it('is called off by a commander\'s own read too, once, however many ask', async () => {
    t.later(91 * SEC);
    const answers = await Promise.all([atk, def, atk, def].map((who) => who.call('GET', '/api/v2/base')));
    expect(answers.map((r) => r.statusCode)).toEqual([200, 200, 200, 200]);
    expect((await raidOf(atk)).status).toBe('TURNED');
    expect(await homeward()).toHaveLength(1);
    const [base] = await t.db.select().from(v2Bases).where(eq(v2Bases.accountId, def.id));
    expect(base!.underAttackRaidId).toBeNull();
  });
});

/** The field leaves a ship alive on a fraction of a hit point; rounded to a whole wound, it could never be saved again. */
describe('a ship that lives on less than half a hit point', () => {
  it('comes home and leaves its base in working order', async () => {
    const t = await v2App();
    try {
      const who = await t.commander('Survivor');
      await who.call('GET', '/api/v2/base');
      const max = shipMaxHp('SWARM', 3);
      await t.setHome(who, { doc: (doc) => ({ ...doc, research: { SWARM: 3 } }), army: [{ ship: 'SWARM', level: 3, hpLost: max - 0.02 }] });
      const { doc } = await t.view(who);
      const centre = doc.econ.buildings.find((b) => b.type === 'COMMAND_CENTER')!;
      const moved = await who.call('POST', '/api/v2/base/move', { id: centre.id, ...doc.placed[centre.id] });
      expect(moved.statusCode, moved.body).toBe(200);
      const [ship] = (await t.view(who)).doc.army;
      expect(ship!.hpLost).toBeGreaterThan(max * 0.95);
      expect(ship!.hpLost).toBeLessThan(max);
    } finally { await t.close(); }
  });
});
