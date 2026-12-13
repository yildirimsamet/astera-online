import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { baseProspectorHold } from '@astera/rules';
import type { BaseDoc } from '@astera/rules/base2d';
import { satellites, units } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 G7a (owner 2026-12-03, rebalanced 2026-12-13): one upgradable Prospector per planet from KM 1.
 * The Mining Dock's level scales that Prospector's hold (`baseProspectorHold`), and from level 3
 * installs the Derrick for ×1.5 speed (without multiplying hold).
 */
const withDock = (level: number, km = 9) => (doc: BaseDoc): BaseDoc => ({ ...doc,
  econ: { ...doc.econ, buildings: [...doc.econ.buildings.filter((b) => b.type !== 'MINING_DOCK').map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b),
    { id: 'md', type: 'MINING_DOCK', level }] },
  placed: { ...doc.placed, md: { x: 30, y: 4 } } });

const miningViewSchema = z.object({ craftHold: z.number(), derrickHold: z.number() }).passthrough();

describe('v2 mining dock', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let me: Commander;
  let planetId: string;
  let setDock: (level: number, km?: number) => Promise<void>;
  beforeEach(async () => {
    t = await v2App();
    me = await t.commander('Miner');
    await me.call('GET', '/api/v2/base');
    planetId = (await t.row(me)).planetId;
    setDock = async (level, km = 9) => { await t.setHome(me, { doc: withDock(level, km) }); };
  });
  afterEach(async () => { await t.close(); });

  const owned = async () => (await t.db.select().from(units).where(and(eq(units.planetId, planetId), eq(units.hull, 'PROSPECTOR'))))
    .reduce((n, r) => n + r.count, 0);
  const derrick = async () => (await t.db.select().from(satellites).where(and(eq(satellites.planetId, planetId), eq(satellites.type, 'DERRICK')))).length;
  const miningStatus = async () => miningViewSchema.parse((await me.call('GET', '/api/mining/status')).json());

  it('keeps 1 Prospector per planet from level 1, scales hold across levels 1..5, and adds Derrick speed from level 3', async () => {
    await setDock(1, 1);
    expect(await owned()).toBe(1);
    expect(await derrick()).toBe(0);
    expect(await miningStatus()).toMatchObject({ craftHold: baseProspectorHold(1), derrickHold: baseProspectorHold(1) });

    await setDock(2, 3);
    expect(await owned()).toBe(1);
    expect(await miningStatus()).toMatchObject({ craftHold: baseProspectorHold(2), derrickHold: baseProspectorHold(2) });

    await setDock(3, 5);
    expect(await owned()).toBe(1);
    expect(await derrick()).toBe(1);
    expect(await miningStatus()).toMatchObject({ craftHold: baseProspectorHold(3), derrickHold: baseProspectorHold(3) });

    await setDock(5, 9);
    expect(await owned()).toBe(1);
    expect(await miningStatus()).toMatchObject({ craftHold: baseProspectorHold(5), derrickHold: baseProspectorHold(5) });
  });

  it('a craft away still counts: upgrading the dock never spawns a second Prospector', async () => {
    await setDock(1, 1);
    await t.db.update(units).set({ location: 'mission-away' }).where(and(eq(units.planetId, planetId), eq(units.hull, 'PROSPECTOR')));
    await setDock(4, 7);
    expect(await owned()).toBe(1);
  });
});
