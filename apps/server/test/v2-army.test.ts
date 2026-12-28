import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SHIPS, shipMaxHp } from '@astera/rules/base2d';
import { baseViewSchema } from '../../web/src/api/v2Schemas.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

const STORED = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const;

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 STEP 3.5 (plan §6.2). The army over the wire — Shipyard queue, Lab, Repair Yard —
 * on the same `mutateBase` path as the economy. The rules are tested in base2d-army; this
 * proves each route reaches them and answers with the new view.
 */
describe('v2 army routes', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  let me: Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  beforeEach(async () => {
    t = await v2App();
    me = await t.commander('Admiral');
    await me.call('GET', '/api/v2/base');
    await t.setHome(me, {
      resources: { ALLOY: 50_000, CRYSTAL: 50_000 },
      army: [{ ship: 'SHIELD', level: 1, hpLost: shipMaxHp('SHIELD', 1) / 2 }, { ship: 'SWARM', level: 1, hpLost: 0 }],
      doc: (doc) => ({ ...doc,
        econ: { ...doc.econ, buildings: [...doc.econ.buildings.map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: 2 } : b),
          { id: 'sy', type: 'SHIPYARD', level: 1 }, { id: 'fh', type: 'FLEET_HANGAR', level: 1 }, { id: 'ry', type: 'REPAIR_YARD', level: 1 }] },
        placed: { ...doc.placed, sy: { x: 9, y: 4 }, fh: { x: 12, y: 30 }, ry: { x: 30, y: 4 } } }),
    });
  });
  afterEach(async () => { await t.close(); });

  const view = async (method: 'POST' | 'DELETE', url: string, body?: object) => {
    const r = await me.call(method, url, body);
    expect(r.statusCode, r.body).toBe(200);
    return baseViewSchema.parse(r.json());
  };

  it('trains, cancels with a refund, and the trained ship joins the army in time', async () => {
    const before = (await view('GET' as 'POST', '/api/v2/base')).doc.econ.resources;
    const v = await view('POST', '/api/v2/shipyard/train', { ship: 'SWARM', count: 1 });
    expect(v.doc.training).toHaveLength(1);
    const price = SHIPS.SWARM.trainCost[0]!;
    for (const r of STORED) expect(v.doc.econ.resources[r], r).toBe(before[r] - price[r]);
    const c = await view('DELETE', '/api/v2/shipyard/queue/0');
    expect(c.doc.training).toEqual([]);
    for (const r of STORED) expect(c.doc.econ.resources[r], r).toBe(before[r] - price[r] + Math.floor(price[r] / 2));
    expect((await me.call('POST', '/api/v2/shipyard/train', { ship: 'SNIPER', count: 1 })).json()).toMatchObject({ error: 'LOCKED' });
    expect((await me.call('POST', '/api/v2/shipyard/train', { ship: 'SWARM', count: 0 })).statusCode).toBe(400);
  });

  it('keeps the onboarding marks on the account, so a second device does not replay the lessons', async () => {
    expect((await view('GET' as 'POST', '/api/v2/base')).doc.tutorial).toBeUndefined();
    expect((await view('POST', '/api/v2/base/tutorial', { collected: true })).doc.tutorial).toEqual({ collected: true });
    expect((await view('POST', '/api/v2/base/tutorial', { practiced: true, welcomeDone: true })).doc.tutorial)
      .toEqual({ collected: true, practiced: true, welcomeDone: true });
    expect((await me.call('POST', '/api/v2/base/tutorial', { collected: 'yes' })).statusCode).toBe(400);
    expect((await me.call('POST', '/api/v2/base/tutorial', { gems: 500 })).statusCode).toBe(400);
    expect((await t.view(me)).doc.tutorial).toEqual({ collected: true, practiced: true, welcomeDone: true });
  });

  it('saves how the home fleet lines up on the field (meydan plan 2026-12-06)', async () => {
    expect((await view('GET' as 'POST', '/api/v2/base')).doc.formation).toBeUndefined();
    expect((await view('POST', '/api/v2/army/formation', { formation: 'PINCER' })).doc.formation).toBe('PINCER');
    expect((await me.call('POST', '/api/v2/army/formation', { formation: 'WALL' })).statusCode).toBe(400);
    expect((await t.view(me)).doc.formation).toBe('PINCER');
  });

  it('docks the wounded for repair and refuses research without a Lab', async () => {
    const v = await view('POST', '/api/v2/dock/repair');
    expect(v.doc.repair?.ships).toHaveLength(1);
    expect(v.doc.army).toEqual([{ ship: 'SWARM', level: 1, hpLost: 0 }]);
    expect((await me.call('POST', '/api/v2/lab/research', { ship: 'SWARM' })).json()).toMatchObject({ error: 'NO_LAB' });
  });
});
