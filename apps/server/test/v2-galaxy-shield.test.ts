import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { planets, v2Bases } from '../src/db/schema.js';
import { publishShard } from '../src/stream/bus.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * A BASE'S SHIELD IS READ ON THE GALAXY (owner 2026-12-07: "saldıramayacaksam saldır butonu aktif olmasın"). The
 * raid launch refuses a shielded or guarded base (`raidRules.protectedAt`); the galaxy publishes the same clock as the
 * world's attack protection, so its attack key goes grey before the press.
 */
const galaxySchema = z.object({ planets: z.array(z.object({ id: z.string(), attackProtectedUntil: z.string().nullable().optional() }).passthrough()) });

describe('a v2 base shield on the galaxy', () => {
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
  });
  afterEach(async () => { await t.close(); });

  const protectionOf = async (planetId: string) => {
    const world = galaxySchema.parse((await atk.call('GET', '/api/galaxy')).json()).planets.find((p) => p.id === planetId);
    return world?.attackProtectedUntil ?? null;
  };

  it('publishes the later of the shield and the guard, and nothing once both have run out', async () => {
    const row = await t.row(def);
    const [world] = await t.db.select({ seasonId: planets.seasonId }).from(planets).where(eq(planets.id, row.planetId));
    const season = world?.seasonId ?? '';
    const now = t.clock.now().getTime();
    const shield = new Date(now + 60 * 60_000);
    const guard = new Date(now + 2 * 60 * 60_000);
    await t.db.update(v2Bases).set({ shieldUntil: shield, guardUntil: guard }).where(eq(v2Bases.accountId, def.id));
    await publishShard(t.db, season, 'world');
    await expect.poll(() => protectionOf(row.planetId)).toBe(guard.toISOString());

    await t.db.update(v2Bases).set({ shieldUntil: new Date(now - 1000), guardUntil: null }).where(eq(v2Bases.accountId, def.id));
    await publishShard(t.db, season, 'world');
    await expect.poll(() => protectionOf(row.planetId)).toBeNull();
  });
});
