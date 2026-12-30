import { eq, lte } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { missions, planets, scheduledEvents, v2Raids } from '../src/db/schema.js';
import { V2_EVENT_KINDS } from '../src/worker/engineMode.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * A v2 SERVER'S HEALTH READS ITS OWN QUEUE (review 2026-12-11: B-05, Y-04). The v2 worker claims only
 * `V2_EVENT_KINDS`; a v1 event left in the table is never claimed, and `/health` measured the oldest overdue event
 * of any kind, so one stray v1 row reported the server `stalled` (503) for good and hid a real hang.
 */
const healthSchema = z.object({
  ok: z.boolean(), checks: z.object({ queue: z.string().optional(), queueLagSeconds: z.number().nullable(), strandedFlights: z.number().optional() }).passthrough(),
});
const MIN = 60_000;

describe('v2 /health', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  let seasonId: string;

  beforeEach(async () => {
    t = await v2App();
    const me = await t.commander('Keeper');
    await me.call('GET', '/api/v2/base');
    const [world] = await t.db.select({ seasonId: planets.seasonId }).from(planets).where(eq(planets.id, (await t.row(me)).planetId));
    if (!world) throw new Error('no world');
    seasonId = world.seasonId;
  });
  afterEach(async () => { await t.close(); });

  const overdue = (kind: (typeof scheduledEvents.$inferInsert)['kind']) =>
    t.db.insert(scheduledEvents).values({ seasonId, kind, resolveAt: new Date(t.clock.now().getTime() - 60 * MIN) });
  const health = async () => healthSchema.parse((await t.app.inject({ method: 'GET', url: '/health' })).json());

  it('does not call the queue stalled over an overdue event no v2 worker takes', async () => {
    await overdue('newcomer_hour');
    await overdue('build_complete');
    const read = await health();
    expect(read.checks.queue).not.toBe('stalled');
    // The base's own jobs may be due this very second; the hour-old v1 rows must not count.
    expect(read.checks.queueLagSeconds ?? 0).toBeLessThan(60);
  });

  it('still calls it stalled when a v2 job is overdue', async () => {
    await overdue('mission_arrival');
    const read = await health();
    expect(read.checks.queue).toBe('stalled');
    expect(read.ok).toBe(false);
    expect(read.checks.queueLagSeconds).toBeCloseTo(3600, 0);
  });

  /**
   * A FLEET OVER ITS TARGET IS NOT LOST (owner alarm mails 2026-12-26). Its arrival event is spent and its attack stays
   * `in_flight` until the raid ends, so a wait of more than five minutes read as a stranded flight: every role answered
   * 503 and mailed the owner. It is lost only once it outstays its raid's own deadline.
   */
  describe('with a fleet over its target', () => {
    let arrivedAt: number;
    beforeEach(async () => {
      const [atk, def] = [await t.commander('Raider'), await t.commander('Target')];
      for (const [i, who] of [atk, def].entries()) {
        await who.call('GET', '/api/v2/base');
        await t.db.update(planets).set({ x: (i + 1) * 1000, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
        await t.setHome(who, { doc: (doc) => ({ ...doc, autoAttack: false }), army: [{ ship: 'SWARM', level: 1, hpLost: 0 }], resources: { DEUTERIUM: 100 } });
      }
      const r = await atk.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(def)).planetId, fleet: { SWARM: 1 } });
      expect(r.statusCode, r.body).toBe(200);
      arrivedAt = Date.parse(z.object({ arriveAt: z.string() }).parse(r.json()).arriveAt);
      t.clock.set(new Date(arrivedAt));
      await t.tick();
      expect(await t.db.select().from(v2Raids)).toMatchObject([{ status: 'ORBIT_READY', orbitExpiresAt: at(10 * MIN) }]);
    });
    const at = (ms: number) => new Date(arrivedAt + ms);
    /** Health at this long after the arrival. No worker runs, so the raid stays as it was put; every other job is taken as done. */
    const flightsAt = async (ms: number) => {
      t.clock.set(at(ms));
      await t.db.update(scheduledEvents).set({ status: 'done' }).where(lte(scheduledEvents.resolveAt, t.clock.now()));
      const { checks } = await health();
      return { strandedFlights: checks.strandedFlights, queue: checks.queue };
    };
    const FINE = { strandedFlights: 0, queue: 'ok' };
    const LOST = { strandedFlights: 1, queue: 'stranded strategic state' };

    it('stays healthy for the whole ten minutes in orbit, and after the fleet turned home', async () => {
      expect(await flightsAt(6 * MIN)).toEqual(FINE);
      expect(await flightsAt(10 * MIN)).toEqual(FINE);
      await t.tick();
      expect(await t.db.select().from(v2Raids)).toMatchObject([{ status: 'TURNED' }]);
      expect(await flightsAt(10 * MIN)).toEqual(FINE);
    });

    it('stays healthy through a scout and a battle that began in the last minute of the orbit', async () => {
      await t.db.update(v2Raids).set({ status: 'SCOUTING', scoutedAt: at(9.9 * MIN) });
      expect(await flightsAt(12.5 * MIN)).toEqual(FINE);
      await t.db.update(v2Raids).set({ status: 'ACTIVE', committedAt: at(12.5 * MIN), lastHeartbeatAt: at(16 * MIN), ttlAt: at(16.25 * MIN) });
      expect(await flightsAt(16 * MIN)).toEqual(FINE);
    });

    it('still reports a fleet no worker moved on: five minutes past its orbit, or past its battle', async () => {
      expect(await flightsAt(15.1 * MIN)).toEqual(LOST);
      await t.db.update(v2Raids).set({ status: 'ACTIVE', scoutedAt: at(9.9 * MIN), committedAt: at(12.5 * MIN), lastHeartbeatAt: at(16 * MIN), ttlAt: at(16.25 * MIN) });
      expect(await flightsAt(21 * MIN)).toEqual(FINE);
      expect(await flightsAt(21.5 * MIN)).toEqual(LOST);
    });

    it('still reports an attack left in flight after its raid ended', async () => {
      await t.db.update(v2Raids).set({ status: 'RESOLVED', resolvedAt: at(MIN) });
      expect(await t.db.select().from(missions).where(eq(missions.status, 'in_flight'))).toHaveLength(1);
      expect(await flightsAt(6 * MIN)).toEqual(LOST);
    });
  });

  it('takes the probe battery’s shot as a v2 job (owner 2026-12-11: the battery works in v2)', () => {
    expect(V2_EVENT_KINDS).toContain('probe_defence');
  });
});
