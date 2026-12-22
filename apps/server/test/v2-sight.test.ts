import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmyShip } from '@astera/rules/base2d';
import { planets, scanEvents } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 G6 (owner 2026-12-03): THE TELESCOPE IS CLOSED. Everything it showed is public in a base season: every world
 * reads to everyone wherever it is, with whether its fleet is home; every craft in the air is identified with what it
 * carries. Whose craft it is and where it is going stay hidden; the radar keeps its warning.
 */
const ARMY: ArmyShip[] = Array.from({ length: 4 }, () => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 }));
const galaxySchema = z.object({ planets: z.array(z.object({ id: z.string(), intel: z.string(), owner: z.string().nullable().optional(),
  fleet: z.object({ status: z.string(), etaMinutes: z.number().nullable(), clarity: z.string() }).optional() }).passthrough()) });
const trafficSchema = z.object({ contacts: z.array(z.object({ id: z.string(), kind: z.string(), fleet: z.record(z.string(), z.number()).optional() }).passthrough()) });

describe('v2 public sight', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let far: Commander;
  let watcher: Commander;
  let target: Commander;
  let farPlanet: string;

  beforeEach(async () => {
    t = await v2App();
    far = await t.commander('Faraway');
    watcher = await t.commander('Watcher');
    target = await t.commander('Target');
    for (const who of [far, watcher, target]) await who.call('GET', '/api/v2/base');
    await t.setHome(far, { army: ARMY, resources: { DEUTERIUM: 500 } });
    await t.setHome(target, {});
    farPlanet = (await t.row(far)).planetId;
    await t.db.update(planets).set({ x: 8_000, y: 0, z: 0 }).where(eq(planets.id, farPlanet));
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, (await t.row(watcher)).planetId));
    await t.db.update(planets).set({ x: 7_000, y: 0, z: 0 }).where(eq(planets.id, (await t.row(target)).planetId));
  });
  afterEach(async () => { await t.close(); });

  const galaxy = async () => galaxySchema.parse((await watcher.call('GET', '/api/galaxy')).json()).planets;
  const world = async (id: string) => (await galaxy()).find((p) => p.id === id);

  it('a commander with no telescope reads a world across the galaxy, its fleet at home', async () => {
    expect(await world(farPlanet)).toMatchObject({ intel: 'RESOLVED', fleet: { status: 'HOME', clarity: 'FULL' } });
  });

  it('a fleet out is public, and so is the craft that carries it, without its owner or target', async () => {
    const launched = await far.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(target)).planetId, fleet: { SWARM: 4 } });
    expect(launched.statusCode, launched.body).toBe(200);
    expect((await world(farPlanet))?.fleet?.status).toBe('AWAY');
    t.later(20_000);
    const contacts = trafficSchema.parse((await watcher.call('GET', '/api/galaxy/traffic')).json()).contacts;
    const craft = contacts.find((c) => c.kind === 'fleet');
    expect(craft?.fleet).toEqual({ SWARM: 4 });
    expect(JSON.stringify(craft)).not.toContain('Faraway');
    expect(craft).not.toHaveProperty('targetPlanetId');
  });

  it('a world is probed again only a minute after the last probe at it (owner 2026-12-03)', async () => {
    await t.setHome(watcher, { resources: { ALLOY: 5_000, CRYSTAL: 5_000, DEUTERIUM: 500 } });
    const targetPlanetId = farPlanet;
    const first = await watcher.call('POST', '/api/intel/probe', { targetPlanetId });
    expect(first.statusCode, first.body).toBe(200);
    t.later(30_000);
    const early = await watcher.call('POST', '/api/intel/probe', { targetPlanetId });
    expect(early.statusCode).toBe(409);
    expect(JSON.stringify(early.json())).toContain('PROBE_COOLDOWN');
    expect(JSON.stringify(early.json())).toContain('"seconds":30');
    const intel = z.object({ probeCooldowns: z.array(z.object({ targetPlanetId: z.string(), readyAt: z.string() })) })
      .parse((await watcher.call('GET', '/api/intel')).json());
    expect(intel.probeCooldowns).toEqual([{ targetPlanetId, readyAt: new Date(t.clock.now().getTime() + 30_000).toISOString() }]);
    t.later(30_000);
    const again = await watcher.call('POST', '/api/intel/probe', { targetPlanetId });
    expect(again.statusCode, again.body).toBe(200);
  });

  it('no old instrument is announced: no telescope, veil or uplink in a base season', async () => {
    await t.db.insert(scanEvents).values({ targetPlanetId: farPlanet, originPlanetId: (await t.row(watcher)).planetId, detected: true });
    const unlocks = z.object({ unlocked: z.array(z.string()) }).parse((await far.call('GET', '/api/session/unlocks')).json());
    expect(unlocks.unlocked).toEqual([]);
  });
});
