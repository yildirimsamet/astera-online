import { randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { layoutOf, type ArmyShip, type BaseDoc } from '@astera/rules/base2d';
import { clanMemberships, clans, missions, planets, probeReports, v2Bases } from '../src/db/schema.js';
import { baseViewSchema } from '../../web/src/api/v2Schemas.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * A CLAN MATE'S BASE IS OPEN (owner 2026-12-26): "Klan dostlarımın gezegenini inceleyebilmeliyim. Sonda yollamama gerek yok.
 * Üssünü görebilmeliyim, filosunu, kaynaklarını, araştırmalarını vs görebilmeliyim." As it stands now, only while both are in
 * one clan, and without its traps and hidden guns.
 */
const ARMY: ArmyShip[] = [{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 4 }, { ship: 'SHIELD', level: 1, hpLost: 0 }];
const built = (doc: BaseDoc): BaseDoc => ({ ...doc, tree: { ORE_YIELD: 2 },
  econ: { ...doc.econ, gems: 777, buildings: [...doc.econ.buildings, { id: 'bs', type: 'BASTION', level: 2 }, { id: 'arc', type: 'ARC_PYLON', level: 1 }, { id: 'mine', type: 'PLASMA_MINE', level: 1 }] },
  placed: { ...doc.placed, bs: { x: 30, y: 14 }, arc: { x: 30, y: 20 }, mine: { x: 34, y: 14 } } });

describe('a clan mate’s base', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let me: Commander;
  let mate: Commander;
  let stranger: Commander;

  const planetOf = async (who: Commander) => (await t.db.select().from(planets).where(eq(planets.id, (await t.row(who)).planetId)))[0]!;
  const visit = async (who: Commander, target: Commander) => who.call('GET', `/api/v2/clan-base/${(await t.row(target)).planetId}`);

  beforeEach(async () => {
    t = await v2App();
    [me, mate, stranger] = [await t.commander('Visitor'), await t.commander('Mate'), await t.commander('Stranger')];
    for (const [i, who] of [me, mate, stranger].entries()) {
      await who.call('GET', '/api/v2/base');
      await t.db.update(planets).set({ x: i * 900, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
      await t.setHome(who, { doc: built, army: ARMY, resources: { ALLOY: 900, CRYSTAL: 700, DEUTERIUM: 100 } });
    }
    const homes = [await planetOf(me), await planetOf(mate)];
    const at = t.clock.now();
    const [clan] = await t.db.insert(clans).values({ seasonId: homes[0]!.seasonId, name: 'Mates', nameKey: 'mates', tag: 'MAT', createdAt: at }).returning();
    await t.db.insert(clanMemberships).values(homes.map((home, slot) => ({ seasonId: home.seasonId, clanId: clan!.id, playerId: home.controllerPlayerId!, slot,
      role: slot === 0 ? 'LEADER' as const : 'MEMBER' as const, joinedAt: at, matureAt: at, aidPolicyChangedAt: at })));
  });
  afterEach(async () => { await t.close(); });

  it('opens without a probe: the base, its ships, its stores and its research as they stand now', async () => {
    const res = await visit(me, mate);
    expect(res.statusCode, res.body).toBe(200);
    const seen = baseViewSchema.parse(res.json());
    const theirs = await t.view(mate);
    expect(seen).toMatchObject({ planetId: theirs.planetId, km: theirs.km, serverNow: t.clock.now().getTime() });
    expect(seen.doc.econ.resources).toEqual(theirs.doc.econ.resources);
    expect(seen.doc.army).toEqual(theirs.doc.army);
    expect(seen.doc.tree).toEqual({ ORE_YIELD: 2 });
    expect(layoutOf(seen.doc).find((i) => i.id === 'bs')).toMatchObject({ type: 'BASTION', level: 2, x: 30, y: 14 });
    expect(await t.db.select().from(probeReports)).toEqual([]);
  });

  it('shows what changed since the last look at once', async () => {
    await visit(me, mate);
    await t.setHome(mate, { army: ARMY.slice(0, 1), resources: { ALLOY: 5 } });
    const seen = baseViewSchema.parse((await visit(me, mate)).json());
    expect(seen.doc.army).toHaveLength(1);
    expect(seen.doc.econ.resources.ALLOY).toBe(5);
  });

  it('says which ships are out flying', async () => {
    const sent = await mate.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(stranger)).planetId, fleet: { SHIELD: 1 } });
    expect(sent.statusCode, sent.body).toBe(200);
    const seen = baseViewSchema.parse((await visit(me, mate)).json());
    expect(seen.doc.away).toEqual({ SHIELD: 1 });
    expect(seen.doc.army.map((s) => s.ship)).toEqual(['SWARM', 'SWARM']);
  });

  it('keeps back their gems, traps and hidden guns', async () => {
    const body = (await visit(me, mate)).body;
    expect(body).not.toMatch(/PLASMA_MINE|ARC_PYLON|777/);
    // Nor how many of their quick first raids are left: that is theirs to plan with.
    expect(body).not.toContain('quickRaids');
  });

  it('changes nothing at the mate’s: a look is not a visit of theirs', async () => {
    const before = await t.row(mate);
    t.later(60_000);
    expect((await visit(me, mate)).statusCode).toBe(200);
    expect(await t.row(mate)).toEqual(before);
    expect(await t.db.select().from(missions)).toEqual([]);
  });

  it('is open to clan mates alone, both ways, and shut the moment one leaves', async () => {
    expect((await visit(mate, me)).statusCode).toBe(200);
    for (const [who, target] of [[me, stranger], [stranger, me]] as const) {
      const refused = await visit(who, target);
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ error: 'NOT_CLANMATE' });
    }
    await t.db.update(clanMemberships).set({ leftAt: t.clock.now() }).where(and(eq(clanMemberships.playerId, (await planetOf(mate)).controllerPlayerId!), isNull(clanMemberships.leftAt)));
    expect((await visit(me, mate)).json()).toMatchObject({ error: 'NOT_CLANMATE' });
  });

  it('refuses a world without a base, a malformed id and a caller who is not signed in', async () => {
    expect((await me.call('GET', `/api/v2/clan-base/${randomUUID()}`)).json()).toMatchObject({ error: 'NOT_CLANMATE' });
    expect((await me.call('GET', '/api/v2/clan-base/nope')).statusCode).toBe(400);
    expect((await t.app.inject({ method: 'GET', url: `/api/v2/clan-base/${(await t.row(mate)).planetId}` })).statusCode).toBe(401);
    expect(await t.db.select().from(v2Bases)).toHaveLength(3);
  });
});
