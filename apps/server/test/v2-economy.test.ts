import { asc, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OBSTACLE_GEMS, speedUpGems } from '@astera/rules/base2d';
import { v2Bases, v2GemLedger } from '../src/db/schema.js';
import { baseViewSchema } from '../../web/src/api/v2Schemas.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 STEP 3.4 (plan §6.2). The base economy over the wire: every mutation locks the base row,
 * settles it to now, runs the same rules function the client runs, writes the document back and
 * answers with the new view. Gems are money: each change is a ledger line.
 */
describe('v2 base economy', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  let me: Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  beforeEach(async () => {
    t = await v2App();
    me = await t.commander('Builder');
    await me.call('GET', '/api/v2/base');
  });
  afterEach(async () => { await t.close(); });

  const view = async (method: 'GET' | 'POST', url: string, body?: object) => {
    const r = await me.call(method, url, body);
    expect(r.statusCode, r.body).toBe(200);
    return baseViewSchema.parse(r.json());
  };
  const refused = async (url: string, body: object | undefined, code: string) => {
    const r = await me.call('POST', url, body);
    expect(r.statusCode, r.body).toBe(409);
    expect(r.json()).toMatchObject({ error: code });
  };
  /** The starter refinery and extractor these rules were written against; the onboarding builds them now (b8f261ea). */
  const withCollectors = () => t.setHome(me, { doc: (doc) => ({ ...doc,
    econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'ref1', type: 'ALLOY_REFINERY', level: 1 }, { id: 'ext1', type: 'CRYSTAL_EXTRACTOR', level: 1 }] },
    placed: { ...doc.placed, ref1: { x: 24, y: 16 }, ext1: { x: 24, y: 22 } } }) });
  const ledger = () => t.db.select().from(v2GemLedger).where(eq(v2GemLedger.accountId, me.id)).orderBy(asc(v2GemLedger.id));

  it('places a building: paid, under construction, version bumped', async () => {
    const v = await view('POST', '/api/v2/base/place', { type: 'BASTION', x: 10, y: 10 });
    expect(v.doc.econ.buildings.find((b) => b.type === 'BASTION')).toMatchObject({ level: 0 });
    expect(v.doc.econ.resources.CRYSTAL).toBe(2_250);   // 2 500 starting crystal (c014a771) less the Bastion's 250
    expect(v.doc.econ.resources.ALLOY).toBe(750);
    expect(v.version).toBe(1);
    t.later(5_000);
    expect((await view('GET', '/api/v2/base')).doc.econ.buildings.find((b) => b.type === 'BASTION')?.level).toBe(1);
  });

  it('refuses what the rules refuse, with their code, and a malformed body as 400', async () => {
    await refused('/api/v2/base/place', { type: 'BASTION', x: 19, y: 19 }, 'BAD_PLACE');
    await refused('/api/v2/base/place', { type: 'MORTAR', x: 10, y: 10 }, 'BAD_PLACE');
    await refused('/api/v2/base/finish', { id: 'cc' }, 'NOT_UPGRADING');
    await refused('/api/v2/base/move', { id: 'nope', x: 5, y: 5 }, 'NO_SUCH_ITEM');
    expect((await me.call('POST', '/api/v2/base/place', { type: 'NUKE', x: 10, y: 10 })).statusCode).toBe(400);
    expect((await me.call('POST', '/api/v2/base/place', { type: 'BASTION', x: 10.5, y: 10 })).statusCode).toBe(400);
    expect((await view('GET', '/api/v2/base')).version).toBe(0);
  });

  it('finishes an upgrade now for gems and writes the ledger line', async () => {
    await view('POST', '/api/v2/base/place', { type: 'BASTION', x: 10, y: 10 });
    const id = (await view('GET', '/api/v2/base')).doc.econ.buildings.find((b) => b.type === 'BASTION')!.id;
    t.later(1_000);
    const v = await view('POST', '/api/v2/base/finish', { id });
    const price = speedUpGems(4);
    expect(v.doc.econ.gems).toBe(500 - price);
    expect(v.doc.econ.buildings.find((b) => b.id === id)?.level).toBe(1);
    expect((await ledger()).map((l) => [l.delta, l.balance, l.reason])).toEqual([[-price, 500 - price, 'FINISH_NOW']]);
  });

  it('collects a refinery into storage', async () => {
    await withCollectors();
    t.later(3_600_000);
    const v = await view('POST', '/api/v2/base/collect', { id: 'ref1' });
    expect(v.doc.econ.resources.ALLOY).toBe(950);
  });

  it('stops every collector 24 hours after the last collect; "start production" restarts them (owner 2026-12-09)', async () => {
    const T0 = t.clock.now().getTime();
    await withCollectors();
    t.later(30 * 3_600_000);
    const stopped = await view('GET', '/api/v2/base');
    expect(stopped.doc.econ.collectedAt).toBe(T0);
    const held = stopped.doc.econ.buildings.find((b) => b.id === 'ref1')!.stockUnits;
    const started = await view('POST', '/api/v2/base/start-production');
    expect(started.doc.econ.collectedAt).toBe(T0 + 30 * 3_600_000);
    expect(started.doc.econ.buildings.find((b) => b.id === 'ref1')!.stockUnits).toBe(held);
  });

  it('buys a builder dock for gems and moves a building', async () => {
    await withCollectors();
    const v = await view('POST', '/api/v2/base/builders/buy', { x: 9, y: 4 });
    expect(v.doc.econ.gems).toBe(250);
    expect((await ledger()).map((l) => [l.delta, l.balance, l.reason])).toEqual([[-250, 250, 'BUILDER_DOCK']]);
    const moved = await view('POST', '/api/v2/base/move', { id: 'ref1', x: 12, y: 30 });
    expect(moved.doc.placed.ref1).toEqual({ x: 12, y: 30 });
  });

  it('clears debris; its gems land in the document and on the ledger at the next write', async () => {
    const v = await view('POST', '/api/v2/base/obstacles/ob1/clear');
    expect(v.doc.obstacles.find((o) => o.id === 'ob1')?.clearEndsAt).toBeDefined();
    t.later(10_000);
    expect((await view('GET', '/api/v2/base')).doc.obstacles.some((o) => o.id === 'ob1')).toBe(false);
    await view('POST', '/api/v2/base/collect', { id: 'ref1' });
    expect((await ledger()).map((l) => [l.delta, l.reason])).toEqual(OBSTACLE_GEMS[0]! > 0 ? [[OBSTACLE_GEMS[0]!, 'OBSTACLE']] : []);
  });

  it('with one builder, two racing builds get one yes and one NO_BUILDER, paid once', async () => {
    const [a, b] = await Promise.all([
      me.call('POST', '/api/v2/base/place', { type: 'BASTION', x: 10, y: 10 }),
      me.call('POST', '/api/v2/base/place', { type: 'ALLOY_STORAGE', x: 30, y: 28 }),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 409]);
    expect([a, b].find((r) => r.statusCode === 409)?.json()).toMatchObject({ error: 'NO_BUILDER' });
    const v = await view('GET', '/api/v2/base');
    expect(v.version).toBe(1);
    expect(v.doc.econ.buildings).toHaveLength(3);   // Command Center, the first dock and the one build that won
  });

  it('raises a row of walls in one call, all or none (comparison row 21)', async () => {
    await t.setHome(me, { resources: { ALLOY: 2_500, CRYSTAL: 0 }, doc: (doc) => ({ ...doc,
      econ: { ...doc.econ, buildings: [...doc.econ.buildings.map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: 2 } : b),
        { id: 'w1', type: 'ENERGY_WALL', level: 1 }, { id: 'w2', type: 'ENERGY_WALL', level: 1 }] },
      placed: { ...doc.placed, w1: { x: 2, y: 2 }, w2: { x: 3, y: 2 } } }) });
    await refused('/api/v2/base/upgrade-row', { ids: ['w1', 'cc'] }, 'NOT_A_WALL');
    expect((await me.call('POST', '/api/v2/base/upgrade-row', { ids: [] })).statusCode).toBe(400);
    expect((await me.call('POST', '/api/v2/base/upgrade-row', { ids: Array.from({ length: 43 }, (_, i) => `w${String(i)}`) })).statusCode).toBe(400);
    const v = await view('POST', '/api/v2/base/upgrade-row', { ids: ['w1', 'w2'] });
    expect(v.doc.econ.buildings.filter((b) => b.type === 'ENERGY_WALL').map((b) => b.level)).toEqual([2, 2]);
    expect(v.doc.econ.resources.ALLOY).toBe(500);
    await refused('/api/v2/base/upgrade-row', { ids: ['w1', 'w2'] }, 'KM_TOO_LOW');
  });

  it('raises a row of walls paid in crystal and refuses wrong or invalid pay resources (G6)', async () => {
    await t.setHome(me, { resources: { ALLOY: 0, CRYSTAL: 2_500 }, doc: (doc) => ({ ...doc,
      econ: { ...doc.econ, buildings: [...doc.econ.buildings.map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: 2 } : b),
        { id: 'w1', type: 'ENERGY_WALL', level: 1 }, { id: 'w2', type: 'ENERGY_WALL', level: 1 }] },
      placed: { ...doc.placed, w1: { x: 2, y: 2 }, w2: { x: 3, y: 2 } } }) });
    expect((await me.call('POST', '/api/v2/base/upgrade-row', { ids: ['w1', 'w2'], pay: 'GEMS' })).statusCode).toBe(400);
    await refused('/api/v2/base/upgrade-row', { ids: ['w1', 'w2'], pay: 'DEUTERIUM' }, 'WRONG_RESOURCE');
    const v = await view('POST', '/api/v2/base/upgrade-row', { ids: ['w1', 'w2'], pay: 'CRYSTAL' });
    expect(v.doc.econ.buildings.filter((b) => b.type === 'ENERGY_WALL').map((b) => b.level)).toEqual([2, 2]);
    expect(v.doc.econ.resources.CRYSTAL).toBe(500);
    expect(v.doc.econ.resources.ALLOY).toBe(0);
  });

  it('toggles a wall into a gate and refuses past the KM gate limit (G1)', async () => {
    await t.setHome(me, { doc: (doc) => ({ ...doc,
      econ: { ...doc.econ, buildings: [...doc.econ.buildings.map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: 2 } : b),
        { id: 'w1', type: 'ENERGY_WALL', level: 1 }, { id: 'w2', type: 'ENERGY_WALL', level: 1 }, { id: 'w3', type: 'ENERGY_WALL', level: 1 }] },
      placed: { ...doc.placed, w1: { x: 4, y: 4 }, w2: { x: 5, y: 4 }, w3: { x: 6, y: 4 } } }) });
    expect((await me.call('POST', '/api/v2/base/gate', { id: 'w1', on: 'yes' })).statusCode).toBe(400);
    await refused('/api/v2/base/gate', { id: 'cc', on: true }, 'NOT_A_WALL');
    const v1 = await view('POST', '/api/v2/base/gate', { id: 'w1', on: true });
    expect(v1.doc.gates).toEqual(['w1']);
    const v2 = await view('POST', '/api/v2/base/gate', { id: 'w2', on: true });
    expect(v2.doc.gates).toEqual(['w1', 'w2']);
    await refused('/api/v2/base/gate', { id: 'w3', on: true }, 'GATE_LIMIT');
    const off = await view('POST', '/api/v2/base/gate', { id: 'w1', on: false });
    expect(off.doc.gates).toEqual(['w2']);
  });

  it('saves an edited layout in one call: two things trade places (comparison row 20)', async () => {
    // The refinery (24,16) and crystal extractor (24,22) are both 3×3.
    await withCollectors();
    await refused('/api/v2/base/layout', { moves: [{ id: 'ref1', x: 24, y: 22 }] }, 'BAD_PLACE');
    expect((await me.call('POST', '/api/v2/base/layout', { moves: [] })).statusCode).toBe(400);
    expect((await me.call('POST', '/api/v2/base/layout', { moves: [{ id: 'ref1', x: 1.5, y: 3 }] })).statusCode).toBe(400);
    const v = await view('POST', '/api/v2/base/layout', { moves: [{ id: 'ref1', x: 24, y: 22 }, { id: 'ext1', x: 24, y: 16 }] });
    expect(v.doc.placed.ref1).toEqual({ x: 24, y: 22 });
    expect(v.doc.placed.ext1).toEqual({ x: 24, y: 16 });
  });

  // Owner 2026-12-11, "Dikdörtgen yerleşim … istiyorum": a rectangle is put up, moved and laid out turned or not.
  it('puts up, moves and lays out the 4 × 3 hangar turned a quarter; a malformed turn is a 400', async () => {
    const put = await view('POST', '/api/v2/base/place', { type: 'FLEET_HANGAR', x: 9, y: 4, turned: true });
    const id = put.doc.econ.buildings.find((b) => b.type === 'FLEET_HANGAR')?.id ?? '';
    expect(put.doc.placed[id]).toEqual({ x: 9, y: 4, turned: true });
    expect((await me.call('POST', '/api/v2/base/move', { id, x: 9, y: 4, turned: 'yes' })).statusCode).toBe(400);
    expect((await view('POST', '/api/v2/base/move', { id, x: 9, y: 5 })).doc.placed[id]).toEqual({ x: 9, y: 5 });
    expect((await view('POST', '/api/v2/base/layout', { moves: [{ id, x: 9, y: 4, turned: true }] })).doc.placed[id]).toEqual({ x: 9, y: 4, turned: true });
    await refused('/api/v2/base/move', { id, x: 9, y: 36, turned: true }, 'BAD_PLACE');
  });

  it('refuses every change while a raid is landing on the base', async () => {
    await t.db.update(v2Bases).set({ underAttackRaidId: '00000000-0000-0000-0000-000000000001' }).where(eq(v2Bases.accountId, me.id));
    await refused('/api/v2/base/place', { type: 'BASTION', x: 10, y: 10 }, 'UNDER_ATTACK');
    await refused('/api/v2/base/collect', { id: 'ref1' }, 'UNDER_ATTACK');
  });
});
