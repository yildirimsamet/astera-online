import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmyShip } from '@astera/rules/base2d';
import { missions, planets, v2Raids } from '../src/db/schema.js';
import { galaxyTraffic } from '../src/services/traffic.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 G5 (notebook §11): A FLEET OVER A BASE, AS THE GALAXY SHOWS IT. The old galaxy fought for ten seconds at the moment
 * of arrival; a base's attacker waits in orbit, so nothing is fired until its commander attacks, and then the battle is
 * the galaxy's to see for as long as it is fought.
 */
const ARMY: ArmyShip[] = Array.from({ length: 4 }, () => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 }));
const pendingSchema = z.object({ pending: z.array(z.object({ id: z.string().optional(), kind: z.string(), overBase: z.boolean().optional(), recallable: z.boolean().optional() }).passthrough()) });

describe('v2 a fleet over a base, in the galaxy', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;
  let seasonId: string;
  let arriveAt: Date;

  beforeEach(async () => {
    t = await v2App();
    atk = await t.commander('Raider');
    def = await t.commander('Keeper');
    await atk.call('GET', '/api/v2/base');
    await def.call('GET', '/api/v2/base');
    await t.setHome(atk, { army: ARMY, resources: { DEUTERIUM: 100 } });
    await t.setHome(def, {});
    const home = (await t.row(atk)).planetId;
    const target = (await t.row(def)).planetId;
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, home));
    await t.db.update(planets).set({ x: 900, y: 0, z: 0 }).where(eq(planets.id, target));
    seasonId = (await t.db.select({ id: planets.seasonId }).from(planets).where(eq(planets.id, home)))[0]!.id;
    const launched = await atk.call('POST', '/api/fleet/launch', { targetPlanetId: target, fleet: { SWARM: 4 } });
    expect(launched.statusCode, launched.body).toBe(200);
    arriveAt = new Date(launched.json<{ arriveAt: string }>().arriveAt);
  });
  afterEach(async () => { await t.close(); });

  const threads = async (who: Commander) => pendingSchema.parse((await who.call('GET', '/api/session/pending')).json()).pending;
  const contacts = async () => galaxyTraffic(t.db, seasonId, null, t.clock.now());

  it('the attacker’s own flight says it ends over a base, on the way and in orbit', async () => {
    expect((await threads(atk))[0]).toMatchObject({ kind: 'fleet', overBase: true, recallable: true });
    t.clock.set(new Date(arriveAt.getTime() + 1));
    await t.tick();
    const [over] = await threads(atk);
    expect(over).toMatchObject({ kind: 'fleet', overBase: true });
    expect(over?.recallable).toBeUndefined();
  });

  // The warning before it is the base's Radar Station (v2-radar.test.ts).
  it('the defender’s warning ends when the fleet is overhead: its raid says the rest', async () => {
    t.clock.set(new Date(arriveAt.getTime() + 1));
    expect((await threads(def)).filter((x) => x.kind === 'incoming')).toEqual([]);
  });

  it('nothing is fired on arrival, before or after the orbit opens', async () => {
    t.clock.set(new Date(arriveAt.getTime() + 1));
    expect((await contacts()).some((c) => c.engagement)).toBe(false);
    await t.tick();
    t.clock.set(new Date(arriveAt.getTime() + 3000));
    expect((await contacts()).some((c) => c.engagement)).toBe(false);
  });

  it('a battle under way is fought over the target for everyone, as long as one led by hand may last', async () => {
    t.clock.set(arriveAt);
    await t.tick();
    const from = new Date(arriveAt.getTime() + 60_000);
    // An automatic battle ends sooner: the galaxy is not told, its defender would read it (owner 2026-12-26).
    await t.db.update(v2Raids).set({ status: 'ACTIVE', committedAt: from, ttlAt: new Date(from.getTime() + 90_000), lastHeartbeatAt: null, auto: true });
    t.clock.set(new Date(from.getTime() + 5000));
    const [fight] = (await contacts()).filter((c) => c.engagement);
    expect(fight?.engagement).toMatchObject({ arriveAt: from, endsAt: new Date(from.getTime() + 225_000) });
    await t.db.update(v2Raids).set({ status: 'SCOUTING', committedAt: null });
    expect((await contacts()).some((c) => c.engagement)).toBe(false);
  });

  /** Owner 2026-12-24: another commander's fleet over a base wears its state, and its cargo rocket is drawn. */
  describe('what the others are told about the fleet they see', () => {
    /** The keeper's own eyes, on the world the fleet comes to. */
    const inSight = async () => galaxyTraffic(t.db, seasonId, (await t.row(def)).planetId, t.clock.now());
    const seen = async () => (await inSight()).filter((c) => c.kind === 'fleet');

    it('on the way it carries the capsule and is not in orbit', async () => {
      t.clock.set(new Date(arriveAt.getTime() - 5000));
      const [flying] = await seen();
      expect(flying).toMatchObject({ kind: 'fleet', capsule: true });
      expect(flying?.orbiting).toBeUndefined();
    });

    it('waiting over the base it is in orbit, and fighting it is not', async () => {
      t.clock.set(new Date(arriveAt.getTime() + 1));
      await t.tick();
      const [waiting] = await seen();
      expect(waiting).toMatchObject({ capsule: true, orbiting: true });
      const from = new Date(arriveAt.getTime() + 60_000);
      await t.db.update(v2Raids).set({ status: 'ACTIVE', committedAt: from, ttlAt: new Date(from.getTime() + 180_000), lastHeartbeatAt: from });
      t.clock.set(new Date(from.getTime() + 5000));
      const [fighting] = await seen();
      expect(fighting).toMatchObject({ capsule: true, engagement: { arriveAt: from } });
      expect(fighting?.orbiting).toBeUndefined();
    });

    it('a capsule going home with no ships left is still seen', async () => {
      const [out] = await t.db.select().from(missions).where(eq(missions.kind, 'attack'));
      if (!out) throw new Error('no attack');
      const departAt = new Date(arriveAt.getTime() + 60_000);
      await t.db.update(missions).set({ status: 'resolved' }).where(eq(missions.id, out.id));
      await t.db.insert(missions).values({ fuelPaid: 0, seasonId, kind: 'return', status: 'in_flight', ownerPlayerId: out.ownerPlayerId, originPlanetId: out.targetPlanetId,
        targetPlanetId: out.originPlanetId, fleet: {}, distance: out.distance, pace: out.pace, departAt, arriveAt: new Date(departAt.getTime() + 600_000) });
      t.clock.set(new Date(departAt.getTime() + 60_000));
      const [alone] = await seen();
      expect(alone).toMatchObject({ kind: 'fleet', capsule: true, fleet: {} });
    });
  });
});
