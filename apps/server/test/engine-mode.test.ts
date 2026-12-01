import { and, eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate.js';
import { planets, scheduledEvents } from '../src/db/schema.js';
import { EventWorker } from '../src/worker/loop.js';
import { seedWorld, setLevel, testDb, testEnv } from './helpers.js';

/**
 * v2 plan §5.1 and trap §8/3 (step 0.4). A server started with ASTERA_ENGINE_MODE=v2 runs none
 * of the live game's timed systems: its worker claims no v1 event and its migrations arm no
 * colony fault. Absent, the mode is v1 and nothing changes.
 */
const logger = pino({ level: 'silent' });
afterAll(async () => { const { close } = await testDb(); await close(); });
const opts = { pollMs: 1000, batch: 100, staleMinutes: 5 };

describe('ASTERA_ENGINE_MODE', () => {
  it('defaults to v1, accepts v2 and refuses anything else', () => {
    expect(testEnv().ASTERA_ENGINE_MODE).toBe('v1');
    expect(testEnv({ ASTERA_ENGINE_MODE: 'v2' }).ASTERA_ENGINE_MODE).toBe('v2');
    expect(() => testEnv({ ASTERA_ENGINE_MODE: 'v3' })).toThrow();
  });

  it('a v2 worker leaves a due v1 event pending; a v1 worker resolves it', async () => {
    const f = await seedWorld(2);
    const [event] = await f.db.insert(scheduledEvents).values({ seasonId: f.seasonId, kind: 'fault_spawn',
      refId: f.planetIds[0]!, dedupeKey: `engine-mode:${f.planetIds[0]!}`, resolveAt: f.clock.now() }).returning();
    const v2 = await new EventWorker(f.db, f.clock, { ...opts, engineMode: 'v2' }, logger).tick();
    expect(v2.claimed).toBe(0);
    const [still] = await f.db.select().from(scheduledEvents).where(eq(scheduledEvents.id, event!.id));
    expect(still).toMatchObject({ status: 'pending', attempts: 0 });
    const v1 = await new EventWorker(f.db, f.clock, opts, logger).tick();
    expect(v1.claimed).toBe(1);
  });

  it('v2 migrations arm no colony fault; v1 migrations still do', async () => {
    const f = await seedWorld(2);
    await f.db.update(planets).set({ kind: 'COLONY' }).where(eq(planets.id, f.planetIds[0]!));
    await setLevel(f.db, f.planetIds[0]!, 'CORE', 6);
    const armed = () => f.db.select().from(scheduledEvents)
      .where(and(eq(scheduledEvents.seasonId, f.seasonId), eq(scheduledEvents.kind, 'fault_spawn')));
    await runMigrations(f.db, { engineMode: 'v2' });
    expect(await armed()).toHaveLength(0);
    await runMigrations(f.db);
    expect(await armed()).toHaveLength(1);
  });
});
