import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { protectionAfterDefence, rebuildBill, type ArmyShip, type BaseDoc } from '@astera/rules/base2d';
import { formationPlaces, sampleKm5Base, sampleKm5Garrisons } from '@astera/rules/siege2d';
import { planets, v2Raids } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * Faz 5 G8 (docs/kusatma-tek-olcek-faz5-plani-2026-12-16.md §3.5): the defender sees what they got and what it cost.
 * A fought raid's result carries the shield, guard and production boost the defence granted, the home ships shot down
 * (wrecks for the Repair Yard) with what rebuilding them costs and takes, and the loot lost against the most the raid
 * could take. No rule changes: the block reports what the server settled.
 */
const SEC = 1000;
const res = z.object({ ALLOY: z.number(), CRYSTAL: z.number(), DEUTERIUM: z.number() });
const defenceSchema = z.object({
  shieldUntil: z.string().optional(), guardUntil: z.string().optional(), boostUntil: z.string().optional(),
  wrecks: z.record(z.string(), z.number()),
  rebuild: z.object({ cost: res, seconds: z.number() }),
  lootLost: res, lootCap: res,
});
const logSchema = z.array(z.object({
  id: z.string(), role: z.string(),
  result: z.object({ percent: z.number(), commandCenterDestroyed: z.boolean(), loot: res, defence: defenceSchema.optional() }).passthrough(),
}).passthrough());

function km5Doc(base: BaseDoc): BaseDoc {
  const items = sampleKm5Base();
  const held = sampleKm5Garrisons();
  return {
    ...base,
    econ: { ...base.econ, buildings: items.filter((i) => i.kind !== 'OBSTACLE').map((i) => ({ id: i.id, type: i.type, level: i.level })) },
    placed: Object.fromEntries(items.map((i) => [i.id, { x: i.x, y: i.y }])),
    obstacles: [],
    clanHangar: held.find((g) => g.buildingId === 'ch')!.ships,
  };
}
const ARMY: ArmyShip[] = [
  ...Array.from({ length: 4 }, () => ({ ship: 'SHIELD' as const, level: 2, hpLost: 0 })),
  ...Array.from({ length: 8 }, () => ({ ship: 'SNIPER' as const, level: 2, hpLost: 0 })),
  ...Array.from({ length: 3 }, () => ({ ship: 'BOMBER' as const, level: 2, hpLost: 0 })),
];
/** A small home fleet the raid outguns, so some of it falls. */
const HOME: ArmyShip[] = [...Array.from({ length: 6 }, () => ({ ship: 'SNIPER' as const, level: 1, hpLost: 0 })), { ship: 'SHIELD', level: 1, hpLost: 0 }];

describe('the defence report (G8)', () => {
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
    await t.setHome(def, { doc: km5Doc, army: HOME, resources: { ALLOY: 150_000, CRYSTAL: 150_000 } });
    await t.setHome(atk, { doc: (doc) => ({ ...doc, research: { SHIELD: 2, SNIPER: 2, BOMBER: 2 } }), army: ARMY, resources: { DEUTERIUM: 100 } });
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, (await t.row(atk)).planetId));
    await t.db.update(planets).set({ x: 900, y: 0, z: 0 }).where(eq(planets.id, (await t.row(def)).planetId));
  });
  afterEach(async () => { await t.close(); });

  it('the defender reads the shield, guard and boost granted, the ships to rebuild with cost and time, and the loot against the cap', async () => {
    const launched = await atk.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(def)).planetId, fleet: { SHIELD: 4, SNIPER: 8, BOMBER: 3 } });
    expect(launched.statusCode, launched.body).toBe(200);
    t.clock.set(new Date(launched.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    const raidId = z.array(z.object({ id: z.string() }).passthrough()).parse((await atk.call('GET', '/api/v2/raids')).json())[0]!.id;
    const post = (path: string, body?: object) => atk.call('POST', `/api/v2/raids/${raidId}/${path}`, body);
    expect((await post('scout')).statusCode).toBe(200);
    const fleet = (await t.db.select().from(v2Raids).where(eq(v2Raids.id, raidId)))[0]!.fleet;
    expect((await post('commit', { plan: { side: 'S', places: formationPlaces(fleet, 'STANDARD', 'ATTACK') } })).statusCode).toBe(200);
    t.later(10 * SEC);
    expect((await post('finish', { commands: [{ tick: 90, ships: [0, 1, 2, 3, 4, 5], building: 'as1' }] })).statusCode).toBe(200);

    const raid = (await t.db.select().from(v2Raids).where(eq(v2Raids.id, raidId)))[0]!;
    const theirs = logSchema.parse((await def.call('GET', '/api/v2/raids/log')).json()).find((r) => r.id === raidId)!;
    expect(theirs.role).toBe('DEFENDER');
    const d = theirs.result.defence;
    expect(d).toBeDefined();
    if (!d) return;

    const granted = protectionAfterDefence(raid.resolvedAt!.getTime(), theirs.result.percent, theirs.result.commandCenterDestroyed);
    const iso = (ms: number | undefined) => (ms === undefined ? undefined : new Date(ms).toISOString());
    expect(d.shieldUntil).toBe(iso(granted.shieldUntil));
    expect(d.guardUntil).toBe(iso(granted.guardUntil));
    expect(d.boostUntil).toBe(iso(granted.boostUntil));

    const after = (await t.view(def)).doc;
    const wrecks = Object.fromEntries(Object.entries(after.wrecks ?? {}).filter(([, n]) => n > 0));
    expect(Object.values(wrecks).reduce((n, c) => n + c, 0)).toBeGreaterThan(0);
    expect(d.wrecks).toEqual(wrecks);
    expect(d.rebuild).toEqual(rebuildBill(after, wrecks));

    // The raider has no wide-hold node, so what they were paid is what the defender lost.
    expect(d.lootLost).toEqual(theirs.result.loot);
    expect(d.lootCap).toEqual(raid.snapshot!.loot.total);
    for (const r of ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const) expect(d.lootLost[r]).toBeLessThanOrEqual(d.lootCap[r]);
  });
});
