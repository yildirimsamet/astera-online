import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SILENT_SPACE_AFTER_MS, type ArmyShip } from '@astera/rules/base2d';
import { planets } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * SILENT SPACE IN v2 (owner 2026-12-09). A commander who has not opened the game for three days leaves the galaxy:
 * their base is not on it and cannot be raided. Opening the game brings it straight back. A base with a fleet on its
 * way to it, or one over it, stays until that is over.
 */
const galaxySchema = z.object({ planets: z.array(z.object({ id: z.string() }).passthrough()) });
const SWARM2: ArmyShip[] = [{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 0 }];
const H = 3_600_000;

describe('v2 Silent Space', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;

  beforeEach(async () => {
    t = await v2App();
    [atk, def] = [await t.commander('Raider'), await t.commander('Keeper')];
    for (const [i, who] of [atk, def].entries()) {
      await who.call('GET', '/api/v2/base');
      await t.db.update(planets).set({ x: i * 1000, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
      await t.setHome(who, { army: SWARM2, resources: { DEUTERIUM: 100 } });
    }
  });
  afterEach(async () => { await t.close(); });

  const onGalaxy = async (who: Commander, viewer: Commander) => {
    const id = (await t.row(who)).planetId;
    return galaxySchema.parse((await viewer.call('GET', '/api/galaxy')).json()).planets.some((p) => p.id === id);
  };
  const launch = async (who: Commander, target: Commander) =>
    who.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(target)).planetId, fleet: { SWARM: 1 } });
  /** Three days pass; only `stay` keeps opening the game. */
  const away = async (stay: Commander | null, ms = SILENT_SPACE_AFTER_MS + H) => {
    for (let done = 0; done < ms; done += 12 * H) {
      t.later(Math.min(12 * H, ms - done));
      if (stay) await stay.call('GET', '/api/v2/base');
    }
    await t.tick();
  };

  it('is three days', () => {
    expect(SILENT_SPACE_AFTER_MS).toBe(3 * 24 * H);
  });

  it('takes a base off the galaxy after three days unopened, and the raid launch refuses it', async () => {
    expect(await onGalaxy(def, atk)).toBe(true);
    await away(atk);
    expect((await t.row(def)).silentSince).not.toBeNull();
    expect((await t.row(atk)).silentSince).toBeNull();
    await expect.poll(() => onGalaxy(def, atk)).toBe(false);
    expect((await launch(atk, def)).json()).toMatchObject({ error: 'NOT_A_TARGET' });
  });

  it('keeps a base that was opened within the three days', async () => {
    await away(null, SILENT_SPACE_AFTER_MS - H);
    expect((await t.row(def)).silentSince).toBeNull();
    expect(await onGalaxy(def, atk)).toBe(true);
  });

  it('brings the base back the moment its commander opens the game', async () => {
    await away(atk);
    expect((await t.row(def)).silentSince).not.toBeNull();
    await def.call('GET', '/api/v2/base');
    expect((await t.row(def)).silentSince).toBeNull();
    await expect.poll(() => onGalaxy(def, atk)).toBe(true);
    expect((await launch(atk, def)).statusCode).toBe(200);
  });

  it('a base back from Silent Space has three more days before it leaves again', async () => {
    await away(atk);
    await def.call('GET', '/api/v2/base');
    await away(atk, SILENT_SPACE_AFTER_MS - H);
    expect((await t.row(def)).silentSince).toBeNull();
  });

  /**
   * The v1 clock (30 hours without an order) moves nobody here and no base order touches it: published, it counted down
   * a departure over a commander who was playing (owner report, 2026-12-22).
   */
  it('publishes no departure time to a commander who has the game open', async () => {
    t.later(20 * H);
    const world = z.object({ silentSpaceAt: z.string().nullable() }).passthrough().parse((await def.call('GET', '/api/planet')).json());
    expect(world.silentSpaceAt).toBeNull();
  });

  it('does not take a base with a fleet on its way to it', async () => {
    // Far enough that the fleet is still in the air when the three days run out.
    await t.db.update(planets).set({ x: 400_000 }).where(eq(planets.id, (await t.row(def)).planetId));
    await t.setHome(atk, { resources: { DEUTERIUM: 1_000_000 } });
    await away(null, SILENT_SPACE_AFTER_MS - H);
    const r = await launch(atk, def);
    expect(r.statusCode).toBe(200);
    const arrives = Date.parse(z.object({ arriveAt: z.string() }).passthrough().parse(r.json()).arriveAt);
    t.later(2 * H);
    expect(t.clock.now().getTime()).toBeLessThan(arrives);
    await t.tick();
    expect((await t.row(def)).silentSince).toBeNull();
  });
});
