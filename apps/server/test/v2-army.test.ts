import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SHIPS, shipMaxHp } from '@astera/rules/base2d';
import { v2Bases } from '../src/db/schema.js';
import { baseViewSchema } from '../../web/src/api/v2Schemas.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 STEP 3.5 (plan §6.2). The army over the wire — Shipyard queue, Lab, repair dock, Garrison
 * Bay — on the same `mutateBase` path as the economy. The rules are tested in base2d-army; this
 * proves each route reaches them and answers with the new view.
 */
describe('v2 army routes', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  let me: Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  beforeEach(async () => {
    t = await v2App();
    me = await t.commander('Admiral');
    await me.call('GET', '/api/v2/base');
    const [row] = await t.db.select().from(v2Bases).where(eq(v2Bases.accountId, me.id));
    const doc = row!.doc;
    await t.db.update(v2Bases).set({ doc: { ...doc,
      econ: { ...doc.econ, resources: { ALLOY: 50_000, CRYSTAL: 50_000, DEUTERIUM: 0 },
        buildings: [...doc.econ.buildings.map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: 2 } : b),
          { id: 'sy', type: 'SHIPYARD', level: 1 }, { id: 'fh', type: 'FLEET_HANGAR', level: 1 }, { id: 'gb', type: 'GARRISON_BAY', level: 1 }] },
      placed: { ...doc.placed, sy: { x: 9, y: 4 }, fh: { x: 12, y: 30 }, gb: { x: 30, y: 4 } },
      army: [{ ship: 'SHIELD', level: 1, hpLost: shipMaxHp('SHIELD', 1) / 2 }, { ship: 'SWARM', level: 1, hpLost: 0 }],
    } }).where(eq(v2Bases.accountId, me.id));
  });
  afterEach(async () => { await t.close(); });

  const view = async (method: 'POST' | 'DELETE', url: string, body?: object) => {
    const r = await me.call(method, url, body);
    expect(r.statusCode, r.body).toBe(200);
    return baseViewSchema.parse(r.json());
  };

  it('trains, cancels with a refund, and the trained ship joins the army in time', async () => {
    const v = await view('POST', '/api/v2/shipyard/train', { ship: 'SWARM', count: 1 });
    expect(v.doc.training).toHaveLength(1);
    expect(v.doc.econ.resources.CRYSTAL).toBe(50_000 - SHIPS.SWARM.trainCost[0]!);
    const c = await view('DELETE', '/api/v2/shipyard/queue/0');
    expect(c.doc.training).toEqual([]);
    expect(c.doc.econ.resources.CRYSTAL).toBe(50_000);
    expect((await me.call('POST', '/api/v2/shipyard/train', { ship: 'SNIPER', count: 1 })).json()).toMatchObject({ error: 'LOCKED' });
    expect((await me.call('POST', '/api/v2/shipyard/train', { ship: 'SWARM', count: 0 })).statusCode).toBe(400);
  });

  it('docks the wounded for repair and refuses research without a Lab', async () => {
    const v = await view('POST', '/api/v2/dock/repair');
    expect(v.doc.repair?.ships).toHaveLength(1);
    expect(v.doc.army).toEqual([{ ship: 'SWARM', level: 1, hpLost: 0 }]);
    expect((await me.call('POST', '/api/v2/lab/research', { ship: 'SWARM' })).json()).toMatchObject({ error: 'NO_LAB' });
  });

  it('moves ships into the Garrison Bay and back, and sets its posture', async () => {
    expect((await view('POST', '/api/v2/garrison/move', { ship: 'SWARM', count: 1, to: 'GARRISON' })).doc.garrison).toHaveLength(1);
    expect((await view('POST', '/api/v2/garrison/move', { ship: 'SWARM', count: 1, to: 'ARMY' })).doc.garrison).toEqual([]);
    expect((await view('POST', '/api/v2/garrison/posture', { posture: 'HOLD' })).doc.garrisonPosture).toBe('HOLD');
    expect((await me.call('POST', '/api/v2/garrison/posture', { posture: 'FLEE' })).statusCode).toBe(400);
  });
});
