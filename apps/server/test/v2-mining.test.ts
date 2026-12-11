import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BASE_RULESET_VERSION, asteroidActive, prospectorReturnSpeed, prospectorSpeed, travelExact } from '@astera/rules';
import type { BaseDoc } from '@astera/rules/base2d';
import { asteroidSpawnHours, miningRuns, planets, units } from '../src/db/schema.js';
import { asteroidId } from '../src/services/asteroidField.js';
import { minutesSince } from '../src/clock.js';
import { loadMiningSnapshot } from '../src/services/mining.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 G7a (owner 2026-12-03): MINING STAYS AND IS BOUND TO THE BASE. Asteroids cross the base galaxy as they cross the
 * old one, seen by everyone (the telescope is closed), with no pirate lane (closed for now); what a craft digs lands
 * in the base's storages, which take what they have room for.
 */
const withDock = (doc: BaseDoc): BaseDoc => ({ ...doc,
  econ: { ...doc.econ, buildings: [...doc.econ.buildings.map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: 5 } : b), { id: 'md', type: 'MINING_DOCK', level: 2 }] },
  placed: { ...doc.placed, md: { x: 30, y: 4 } } });
const fieldSchema = z.object({ asteroids: z.array(z.object({ id: z.string() }).passthrough()) });

describe('v2 mining', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let me: Commander;
  let planetId: string;
  let seasonId: string;

  beforeEach(async () => {
    t = await v2App();
    me = await t.commander('Miner');
    await me.call('GET', '/api/v2/base');
    planetId = (await t.row(me)).planetId;
    const [world] = await t.db.select().from(planets).where(eq(planets.id, planetId));
    if (!world) throw new Error('no world');
    seasonId = world.seasonId;
    await t.setHome(me, { doc: withDock, resources: { ALLOY: 0, CRYSTAL: 0 } });
  });
  afterEach(async () => { await t.close(); });

  const rock = async () => {
    for (let i = 0; i < 200; i++) {
      await t.tick();
      const snapshot = await loadMiningSnapshot(t.db, seasonId, t.clock.now());
      const at = minutesSince(snapshot.startsAt, t.clock.now());
      const usable = snapshot.asteroids.find((a) => asteroidActive(a, at) && a.expiresAt - at > 45);
      if (usable) return asteroidId(snapshot.asteroidKey, usable.index);
      t.later(10 * 60_000);
      // Still playing: an hour counts who was here in it.
      await me.call('GET', '/api/session');
    }
    throw new Error('no asteroid crossed the galaxy');
  };

  it('rocks cross the base galaxy, seen by a commander with no telescope, with no pirate lane', async () => {
    const id = await rock();
    const body = fieldSchema.parse((await me.call('GET', '/api/mining')).json());
    expect(body.asteroids.map((a) => a.id)).toContain(id);
    const hours = await t.db.select().from(asteroidSpawnHours).where(eq(asteroidSpawnHours.seasonId, seasonId));
    expect(hours.length).toBeGreaterThan(0);
    expect(hours.every((h) => h.pirateLane === null)).toBe(true);
  });

  const dig = async () => {
    const sent = await me.call('POST', '/api/mining/launch', { asteroidId: await rock(), craft: 2 });
    expect(sent.statusCode, sent.body).toBe(200);
    for (let i = 0; i < 400; i++) {
      t.later(60_000);
      await t.tick();
      const [run] = await t.db.select().from(miningRuns).where(eq(miningRuns.planetId, planetId));
      if (run?.status === 'done') return run;
    }
    throw new Error('the craft never came home');
  };

  /** G8 is the base season's pace (owner 2026-12-11): the drill flies 3×, laden home at full speed. */
  it('flies the base season’s drill at G8 pace, out and laden home alike', async () => {
    const status = z.object({ craftSpeed: z.number() }).passthrough().parse((await me.call('GET', '/api/mining')).json());
    expect(status.craftSpeed).toBe(prospectorSpeed([], BASE_RULESET_VERSION));
    const sent = await me.call('POST', '/api/mining/launch', { asteroidId: await rock(), craft: 2 });
    expect(sent.statusCode, sent.body).toBe(200);
    const [run] = await t.db.select().from(miningRuns).where(eq(miningRuns.planetId, planetId));
    if (!run) throw new Error('no run');
    const [world] = await t.db.select().from(planets).where(eq(planets.id, planetId));
    if (!world) throw new Error('no world');
    const leg = Math.hypot(run.interceptX - world.x, run.interceptY - world.y, run.interceptZ - world.z);
    const outMinutes = (run.arriveAt.getTime() - run.departAt.getTime()) / 60_000;
    expect(outMinutes).toBeLessThan(travelExact(leg, prospectorSpeed([], 1)));
    for (let i = 0; i < 400; i++) {
      t.later(60_000);
      await t.tick();
      const [now] = await t.db.select().from(miningRuns).where(eq(miningRuns.id, run.id));
      if (now?.homeAt && now.status !== 'outbound') {
        const homeMinutes = (now.homeAt.getTime() - now.arriveAt.getTime()) / 60_000;
        expect(homeMinutes).toBeCloseTo(travelExact(leg, prospectorReturnSpeed([], true, BASE_RULESET_VERSION)), 1);
        return;
      }
    }
    throw new Error('the craft never turned home');
  });

  it('what is dug lands in the base’s storages, and the craft stand at home again', async () => {
    const run = await dig();
    expect(run.minedAlloy + run.minedCrystal).toBeGreaterThan(0);
    const { doc } = await t.view(me);
    expect(doc.econ.resources.ALLOY).toBe(Math.floor(run.minedAlloy));
    expect(doc.econ.resources.CRYSTAL).toBe(Math.floor(run.minedCrystal));
    const [world] = await t.db.select().from(planets).where(eq(planets.id, planetId));
    expect([world?.bufferAlloy, world?.bufferCrystal]).toEqual([0, 0]);
    const [home] = await t.db.select().from(units).where(and(eq(units.planetId, planetId), eq(units.hull, 'PROSPECTOR'), eq(units.location, 'home')));
    expect(home?.count).toBe(2);
  });

  it('a full storage takes nothing more and what stands in it is kept', async () => {
    await t.setHome(me, { resources: { ALLOY: 10_000_000, CRYSTAL: 10_000_000 } });
    await dig();
    const { doc } = await t.view(me);
    expect([doc.econ.resources.ALLOY, doc.econ.resources.CRYSTAL]).toEqual([10_000_000, 10_000_000]);
  });
});
