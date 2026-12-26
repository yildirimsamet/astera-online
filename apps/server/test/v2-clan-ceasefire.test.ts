import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmyShip, BaseDoc } from '@astera/rules/base2d';
import { clanMemberships, clans, planets, v2Raids } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * NO RAID BETWEEN FORMER CLAN MATES FOR TWELVE HOURS (owner 2026-12-26: "24 saat çok. 12 saat yapalım"). A mate's base, fleet and
 * stores are open to the clan, so whoever leaves with what they saw may not raid on it at once; nor may the clan raid them.
 */
const HOURS_12 = 12 * 3_600_000;
const ARMY: ArmyShip[] = Array.from({ length: 6 }, () => ({ ship: 'SNIPER' as const, level: 1, hpLost: 0 }));
const built = (doc: BaseDoc): BaseDoc => ({ ...doc,
  econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'pad', type: 'LAUNCH_PAD', level: 1 }, { id: 'fh', type: 'FLEET_HANGAR', level: 2 }] },
  placed: { ...doc.placed, pad: { x: 30, y: 14 }, fh: { x: 30, y: 22 } } });

describe('former clan mates', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let leader: Commander;
  let member: Commander;
  let stranger: Commander;

  const planetOf = async (who: Commander) => (await t.db.select().from(planets).where(eq(planets.id, (await t.row(who)).planetId)))[0]!;
  const join = async (members: readonly Commander[]) => {
    const homes = await Promise.all(members.map(planetOf));
    const at = t.clock.now();
    const [clan] = await t.db.insert(clans).values({ seasonId: homes[0]!.seasonId, name: 'Mates', nameKey: 'mates', tag: 'MAT', createdAt: at }).returning();
    await t.db.insert(clanMemberships).values(homes.map((home, slot) => ({ seasonId: home.seasonId, clanId: clan!.id, playerId: home.controllerPlayerId!, slot,
      role: slot === 0 ? 'LEADER' as const : 'MEMBER' as const, joinedAt: at, matureAt: at, aidPolicyChangedAt: at })));
  };
  const launch = async (who: Commander, target: Commander) => who.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(target)).planetId, fleet: { SNIPER: 1 } });
  const inClan = async (who: Commander, order: 'leave' | 'kick', payload: object) => {
    const done = await t.app.inject({ method: 'POST', url: `/api/clan/${order}`, headers: { ...who.headers, 'idempotency-key': randomUUID() }, payload });
    expect(done.statusCode, done.body).toBe(200);
  };
  const leave = async (who: Commander) => { await inClan(who, 'leave', {}); };

  beforeEach(async () => {
    t = await v2App();
    [leader, member, stranger] = [await t.commander('Leader'), await t.commander('Member'), await t.commander('Stranger')];
    for (const [i, who] of [leader, member, stranger].entries()) {
      await who.call('GET', '/api/v2/base');
      await t.db.update(planets).set({ x: i * 900, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
      await t.setHome(who, { doc: built, army: ARMY, resources: { ALLOY: 900, CRYSTAL: 700, DEUTERIUM: 100 } });
    }
  });
  afterEach(async () => { await t.close(); });

  it('may not raid each other for twelve hours after one leaves, either way, and may then', async () => {
    await join([leader, member]);
    await leave(member);
    const until = new Date(t.clock.now().getTime() + HOURS_12);
    for (const [who, target] of [[member, leader], [leader, member]] as const) {
      const refused = await launch(who, target);
      expect(refused.json(), refused.body).toMatchObject({ error: 'CLAN_CEASEFIRE', params: { until: until.toISOString() } });
    }
    t.clock.set(new Date(until.getTime() - 1));
    expect((await launch(member, leader)).json()).toMatchObject({ error: 'CLAN_CEASEFIRE' });
    t.clock.set(until);
    const gone = await launch(member, leader);
    expect(gone.statusCode, gone.body).toBe(200);
  });

  it('may raid anyone else meanwhile, and a stranger may raid them', async () => {
    await join([leader, member]);
    await leave(member);
    for (const [who, target] of [[member, stranger], [stranger, leader]] as const) {
      const gone = await launch(who, target);
      expect(gone.statusCode, gone.body).toBe(200);
    }
  });

  it('holds for one who was put out of the clan', async () => {
    await join([leader, member]);
    await inClan(leader, 'kick', { playerId: (await planetOf(member)).controllerPlayerId });
    expect((await launch(member, leader)).json()).toMatchObject({ error: 'CLAN_CEASEFIRE' });
  });

  it('holds for a fleet that left before they were mates: it may only turn home', async () => {
    const flown = await launch(member, leader);
    expect(flown.statusCode, flown.body).toBe(200);
    t.clock.set(new Date(flown.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    const [raid] = await t.db.select().from(v2Raids);
    expect(raid!.status).toBe('ORBIT_READY');
    await join([leader, member]);
    await leave(member);
    expect((await member.call('POST', `/api/v2/raids/${raid!.id}/scout`)).json()).toMatchObject({ error: 'CLAN_CEASEFIRE' });
    expect((await t.row(leader)).underAttackRaidId).toBeNull();
    expect((await member.call('POST', `/api/v2/raids/${raid!.id}/abort`)).json()).toMatchObject({ status: 'TURNED' });
  });
});
