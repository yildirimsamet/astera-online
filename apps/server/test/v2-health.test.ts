import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { planets, scheduledEvents } from '../src/db/schema.js';
import { V2_EVENT_KINDS } from '../src/worker/engineMode.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * A v2 SERVER'S HEALTH READS ITS OWN QUEUE (review 2026-12-11: B-05, Y-04). The v2 worker claims only
 * `V2_EVENT_KINDS`; a v1 event left in the table is never claimed, and `/health` measured the oldest overdue event
 * of any kind, so one stray v1 row reported the server `stalled` (503) for good and hid a real hang.
 */
const healthSchema = z.object({ ok: z.boolean(), checks: z.object({ queue: z.string().optional(), queueLagSeconds: z.number().nullable() }).passthrough() });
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

  it('takes the probe battery’s shot as a v2 job (owner 2026-12-11: the battery works in v2)', () => {
    expect(V2_EVENT_KINDS).toContain('probe_defence');
  });
});
