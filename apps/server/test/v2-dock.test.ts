import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BaseDoc } from '@astera/rules/base2d';
import { satellites, units } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 G7a (owner 2026-12-03): the Mining Dock is the world's Prospectors and, from level 3, the old Derrick. Its level
 * is written where the galaxy's mining reads it: Prospector craft on the world, never fewer than it already owns, and
 * the Derrick in its orbit.
 */
const withDock = (level: number) => (doc: BaseDoc): BaseDoc => ({ ...doc,
  econ: { ...doc.econ, buildings: [...doc.econ.buildings.filter((b) => b.type !== 'MINING_DOCK').map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: 5 } : b),
    { id: 'md', type: 'MINING_DOCK', level }] },
  placed: { ...doc.placed, md: { x: 30, y: 4 } } });

describe('v2 mining dock', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  let planetId: string;
  let setDock: (level: number) => Promise<void>;
  beforeEach(async () => {
    t = await v2App();
    const me = await t.commander('Miner');
    await me.call('GET', '/api/v2/base');
    planetId = (await t.row(me)).planetId;
    setDock = async (level) => { await t.setHome(me, { doc: withDock(level) }); };
  });
  afterEach(async () => { await t.close(); });

  const owned = async () => (await t.db.select().from(units).where(and(eq(units.planetId, planetId), eq(units.hull, 'PROSPECTOR'))))
    .reduce((n, r) => n + r.count, 0);
  const derrick = async () => (await t.db.select().from(satellites).where(and(eq(satellites.planetId, planetId), eq(satellites.type, 'DERRICK')))).length;

  it('its level is the world’s Prospectors, and from level 3 its Derrick', async () => {
    await setDock(1);
    expect(await owned()).toBe(1);
    expect(await derrick()).toBe(0);
    await setDock(2);
    expect(await owned()).toBe(2);
    await setDock(3);
    expect(await owned()).toBe(2);
    expect(await derrick()).toBe(1);
  });

  it('a craft away still counts: a level up adds only what is missing', async () => {
    await setDock(2);
    await t.db.update(units).set({ location: 'mission-away' }).where(and(eq(units.planetId, planetId), eq(units.hull, 'PROSPECTOR')));
    await setDock(4);
    expect(await owned()).toBe(3);
  });
});
