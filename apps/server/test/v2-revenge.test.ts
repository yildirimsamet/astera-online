import { randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ORBIT_MS, REVENGE_MS, type ArmyShip, type BaseDoc } from '@astera/rules/base2d';
import { raidListSchema, raidLogSchema } from '../../web/src/api/v2Schemas.js';
import { clanCeasefires, clanMemberships, clans, missions, planets, v2Bases, v2MockBattles, v2Raids, type V2RaidResult } from '../src/db/schema.js';
import { clearTheSky } from '../src/services/v2/raids.js';
import { openRevenge } from '../src/services/v2/raidRules.js';
import { openBaseStrike } from '../src/services/v2/strike.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * THE REAL REVENGE (owner 2026-12-26, docs/v2-buyume/faz-07-rovans.md): for twelve hours a raider's shield and level do not
 * stop the commander they raided. One raid, one right; a fleet that never fought gives it back, and a revenge makes none.
 */
const MIN = 60_000;
const HOUR = 60 * MIN;
const ARMY: ArmyShip[] = Array.from({ length: 12 }, () => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 }));
const ZERO = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
const HARMED: Partial<V2RaidResult> = { stars: 1, percent: 60, loot: { ...ZERO, ALLOY: 400 } };
const kmTo = (level: number) => (doc: BaseDoc): BaseDoc => ({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level } : b)) } });

type App = Awaited<ReturnType<typeof v2App>>;
type Commander = Awaited<ReturnType<App['commander']>>;
let t: App;
/** Kerem raids; Ada is raided and takes revenge; Third is somebody else. */
let kerem: Commander;
let ada: Commander;
let third: Commander;

beforeEach(async () => {
  t = await v2App(new Date('2026-12-02T12:00:00.000Z'));
  [kerem, ada, third] = [await t.commander('Kerem'), await t.commander('Ada'), await t.commander('Third')];
  for (const [i, who] of [kerem, ada, third].entries()) {
    await who.call('GET', '/api/v2/base');
    await t.db.update(planets).set({ x: i * 900, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
    await t.setHome(who, { army: ARMY, resources: { ALLOY: 400, CRYSTAL: 400, DEUTERIUM: 900 } });
  }
});
afterEach(async () => { await t.close(); });

const planetOf = async (who: Commander) => (await t.db.select().from(planets).where(eq(planets.id, (await t.row(who)).planetId)))[0]!;
/** A fight that is over, as the server keeps it. */
const fought = async (by: Commander, on: Commander, result: Partial<V2RaidResult> = HARMED, { ago = HOUR, avenges = null, status = 'RESOLVED' }: { ago?: number; avenges?: string | null; status?: 'RESOLVED' | 'TURNED' } = {}) => {
  const [from, to] = [await planetOf(by), await planetOf(on)];
  const at = new Date(t.clock.now().getTime() - ago);
  const [mission] = await t.db.insert(missions).values({ fuelPaid: 0, seasonId: from.seasonId, kind: 'attack', status: 'resolved', ownerPlayerId: from.controllerPlayerId!, originPlanetId: from.id, targetPlanetId: to.id,
    fleet: { SWARM: 1 }, distance: 1, departAt: at, arriveAt: at, avengesRaidId: avenges }).returning();
  const [raid] = await t.db.insert(v2Raids).values({ missionId: mission!.id, attackerAccountId: by.id, defenderAccountId: on.id, status, seed: 7, fleet: [], arrivesAt: at, orbitExpiresAt: at, resolvedAt: at, result }).returning();
  return raid!.id;
};
const shield = async (who: Commander, ms = 8 * HOUR) => {
  await t.db.update(v2Bases).set({ shieldUntil: new Date(t.clock.now().getTime() + ms), guardUntil: new Date(t.clock.now().getTime() + ms + HOUR) }).where(eq(v2Bases.accountId, who.id));
};
const launch = async (by: Commander, on: Commander, fleet: Record<string, number> = { SWARM: 2 }) => by.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(on)).planetId, fleet });
const sent = async (by: Commander, on: Commander) => {
  const res = await launch(by, on);
  expect(res.statusCode, res.body).toBe(200);
  const { missionId, arriveAt } = z.object({ missionId: z.string(), arriveAt: z.string() }).parse(res.json());
  return { missionId, arriveAt: new Date(arriveAt) };
};
const missionOf = async (id: string) => (await t.db.select().from(missions).where(eq(missions.id, id)))[0]!;
const raidOf = async (missionId: string) => (await t.db.select().from(v2Raids).where(eq(v2Raids.missionId, missionId)))[0];
const right = (me: Commander, them: Commander) => openRevenge(t.db, me.id, them.id, t.clock.now());
const log = async (who: Commander) => raidLogSchema.parse((await who.call('GET', '/api/v2/raids/log')).json());
const arrive = async (at: Date) => { t.clock.set(at); await t.tick(); };
/** Every flight home has landed. */
const allHome = async () => { t.later(3 * HOUR); await t.tick(); await t.tick(); };

describe('when a right arises', () => {
  it.each([
    ['a star taken', { stars: 1, loot: ZERO }, true],
    ['resources taken without a star', { stars: 0, percent: 20, loot: { ...ZERO, CRYSTAL: 1 } }, true],
    ['a defence that held and lost nothing', { stars: 0, percent: 20, loot: ZERO }, false],
    ['an early quit', { stars: 0, loot: { ...ZERO, ALLOY: 5 }, quit: true }, false],
  ] as const)('%s', async (_name, result, opens) => {
    const id = await fought(kerem, ada, result);
    expect(await right(ada, kerem)).toBe(opens ? id : null);
    expect(await right(kerem, ada), 'never the raider\'s').toBeNull();
    expect(await right(third, kerem), 'never anybody else\'s').toBeNull();
  });

  it('a raid that turned home is none, and a revenge makes none', async () => {
    const first = await fought(ada, kerem, HARMED, { ago: 5 * HOUR });
    await fought(kerem, ada, { aborted: 'RECALLED' }, { status: 'TURNED' });
    await fought(kerem, ada, HARMED, { avenges: first });
    expect(await right(ada, kerem)).toBeNull();
    expect(await right(kerem, ada), 'the right it used is spent').toBeNull();
  });

  it('stands for twelve hours from the end of the raid', async () => {
    const id = await fought(kerem, ada, HARMED, { ago: 0 });
    const end = t.clock.now().getTime() + REVENGE_MS;
    t.clock.set(new Date(end - 1));
    expect(await right(ada, kerem)).toBe(id);
    t.clock.set(new Date(end));
    expect(await right(ada, kerem)).toBeNull();
  });
});

describe('the launch', () => {
  it('goes past a shield, a guard and a level too low, and says which raid it avenges', async () => {
    await t.setHome(ada, { doc: kmTo(9) });
    await t.db.update(v2Bases).set({ km: 9 }).where(eq(v2Bases.accountId, ada.id));
    expect((await launch(ada, kerem)).json()).toMatchObject({ error: 'TARGET_LOW' });
    const id = await fought(kerem, ada);
    await shield(kerem);
    const { missionId } = await sent(ada, kerem);
    expect((await missionOf(missionId)).avengesRaidId).toBe(id);
  });

  it('a guard alone does not stop it either; without a right it does', async () => {
    await t.db.update(v2Bases).set({ guardUntil: new Date(t.clock.now().getTime() + HOUR) }).where(eq(v2Bases.accountId, kerem.id));
    expect((await launch(ada, kerem)).json()).toMatchObject({ error: 'TARGET_SHIELDED' });
    await fought(kerem, ada);
    expect((await launch(third, kerem)).json(), 'the right is the victim\'s own').toMatchObject({ error: 'TARGET_SHIELDED' });
    expect((await launch(ada, kerem)).statusCode).toBe(200);
  });

  it('is a revenge with no shield up, and an ordinary raid once the twelve hours are over', async () => {
    const id = await fought(kerem, ada);
    const f = await sent(ada, kerem);
    expect((await missionOf(f.missionId)).avengesRaidId).toBe(id);
    await ada.call('POST', `/api/fleet/${f.missionId}/recall`);
    await allHome();
    t.later(REVENGE_MS);
    await shield(kerem);
    expect((await launch(ada, kerem)).json()).toMatchObject({ error: 'TARGET_SHIELDED' });
    await shield(kerem, -2 * HOUR);
    expect((await missionOf((await sent(ada, kerem)).missionId)).avengesRaidId).toBeNull();
  });

  it('uses the right that ends first, one raid each', async () => {
    const older = await fought(kerem, ada, HARMED, { ago: 5 * HOUR });
    const newer = await fought(kerem, ada, HARMED, { ago: HOUR });
    expect(await right(ada, kerem)).toBe(older);
    await fought(ada, kerem, HARMED, { ago: 10 * MIN, avenges: older });
    expect(await right(ada, kerem)).toBe(newer);
    await fought(ada, kerem, HARMED, { ago: 5 * MIN, avenges: newer });
    expect(await right(ada, kerem)).toBeNull();
    await shield(kerem);
    expect((await launch(ada, kerem)).json()).toMatchObject({ error: 'TARGET_SHIELDED' });
  });

  it('two at once: one leaves as the revenge, the other is refused', async () => {
    const id = await fought(kerem, ada);
    await shield(kerem);
    const answers = await Promise.all([launch(ada, kerem), launch(ada, kerem)]);
    expect(answers.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(await t.db.select({ avenges: missions.avengesRaidId }).from(missions).where(eq(missions.status, 'in_flight'))).toEqual([{ avenges: id }]);
  });

  /** The right opens the shield and the level: every other refusal stands, and leaves the right where it was. */
  describe('every other refusal', () => {
    const clanOf = async (members: readonly Commander[]) => {
      const homes = await Promise.all(members.map(planetOf));
      const at = t.clock.now();
      const [clan] = await t.db.insert(clans).values({ seasonId: homes[0]!.seasonId, name: 'Mates', nameKey: 'mates', tag: 'MAT', createdAt: at }).returning();
      return { clan: clan!, homes, at };
    };
    const cases: readonly [string, number, () => Promise<void>][] = [
      ['TARGET_VACATION', 409, async () => { await t.db.update(planets).set({ vacationUntil: new Date(t.clock.now().getTime() + HOUR) }).where(eq(planets.id, (await planetOf(kerem)).id)); }],
      ['OCCUPATION_PROTECTED', 409, async () => { await t.db.update(planets).set({ protectedUntil: new Date(t.clock.now().getTime() + HOUR) }).where(eq(planets.id, (await planetOf(kerem)).id)); }],
      ['WORLD_RECOVERING', 409, async () => { await t.db.update(planets).set({ recoveryUntil: new Date(t.clock.now().getTime() + HOUR) }).where(eq(planets.id, (await planetOf(kerem)).id)); }],
      ['NOT_A_TARGET', 409, async () => { await t.db.update(v2Bases).set({ silentSince: t.clock.now() }).where(eq(v2Bases.accountId, kerem.id)); }],
      ['FLEET_UPSET', 409, async () => { await fought(ada, third, { stars: 0, quit: true }, { ago: 10 * MIN }); }],
      ['TARGET_QUIT', 409, async () => { await fought(ada, kerem, { stars: 0, quit: true }, { ago: 2 * HOUR }); }],
      ['TARGET_CLANMATE', 409, async () => {
        const { clan, homes, at } = await clanOf([ada, kerem]);
        await t.db.insert(clanMemberships).values(homes.map((home, slot) => ({ seasonId: home.seasonId, clanId: clan.id, playerId: home.controllerPlayerId!, slot,
          role: slot === 0 ? 'LEADER' as const : 'MEMBER' as const, joinedAt: at, matureAt: at, aidPolicyChangedAt: at })));
      }],
      ['CLAN_CEASEFIRE', 403, async () => {
        const { clan, homes, at } = await clanOf([ada, kerem]);
        const [low, high] = homes.map((h) => h.controllerPlayerId!).sort();
        await t.db.insert(clanCeasefires).values({ seasonId: clan.seasonId, playerLowId: low!, playerHighId: high!, sourceClanId: clan.id, startsAt: at, endsAt: new Date(at.getTime() + HOUR) });
      }],
      ['TARGET_FRIENDLY', 409, async () => {
        const at = new Date(t.clock.now().getTime() - HOUR);
        await t.db.insert(v2MockBattles).values({ kind: 'FRIENDLY', accountId: ada.id, hostAccountId: kerem.id, status: 'DONE', engineVersion: 'x', seed: 1, fleet: [], capsules: {}, snapshot: { layout: [], garrisons: [] },
          scoutedAt: at, committedAt: at, resolvedAt: at, stars: 0, percent: 0, ticks: 1, result: { survivors: [], commandCenterDestroyed: false }, createdAt: at });
      }],
      ['TARGET_RAID_LIMIT', 409, async () => { for (const ago of [5, 4, 3]) await fought(ada, kerem, { stars: 0 }, { ago: ago * HOUR }); }],
      ['NO_PAD', 409, async () => { await t.setHome(ada, { doc: (doc) => ({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.filter((b) => b.type !== 'LAUNCH_PAD') } }) }); }],
      ['CAPSULE_AWAY', 409, async () => { await sent(ada, third); }],
      ['TARGET_UNDER_ATTACK', 409, async () => {
        await shield(kerem, -2 * HOUR);
        await sent(third, kerem);
        await shield(kerem);
      }],
      ['NOT_ENOUGH_SHIPS', 400, async () => { await t.setHome(ada, { army: [] }); }],
      ['INSUFFICIENT_FUEL', 400, async () => { await t.setHome(ada, { resources: { DEUTERIUM: 0 } }); }],
    ];
    it.each(cases)('%s', async (error, status, given) => {
      const id = await fought(kerem, ada);
      await shield(kerem);
      await given();
      const res = await launch(ada, kerem);
      expect(res.json(), res.body).toMatchObject({ error });
      expect(res.statusCode).toBe(status);
      expect(await right(ada, kerem), 'the right stands').toBe(id);
    });
  });

  it('opens nothing for a strike: a weapon still meets the shield and the level', async () => {
    await fought(kerem, ada);
    const strike = async () => t.db.transaction(async (tx) => openBaseStrike(tx, (await t.row(ada)).planetId, (await t.row(kerem)).planetId, t.clock.now()));
    await strike();
    await shield(kerem);
    await expect(strike()).rejects.toMatchObject({ code: 'TARGET_SHIELDED' });
    await t.db.update(v2Bases).set({ km: 9 }).where(eq(v2Bases.accountId, ada.id));
    await expect(strike()).rejects.toMatchObject({ code: 'TARGET_LOW' });
  });
});

describe('on the way and over the target', () => {
  it('arrives under a shield that came up meanwhile, though the twelve hours ran out in flight; an ordinary fleet turns home', async () => {
    await fought(kerem, ada, HARMED, { ago: REVENGE_MS - 1 });
    const revenge = await sent(ada, kerem);
    const plain = await sent(kerem, third);
    await shield(kerem);
    await shield(third);
    await arrive(new Date(Math.max(revenge.arriveAt.getTime(), plain.arriveAt.getTime())));
    expect(await raidOf(revenge.missionId)).toMatchObject({ status: 'ORBIT_READY' });
    expect(await raidOf(plain.missionId)).toMatchObject({ status: 'TURNED', result: { aborted: 'SHIELDED' } });
  });

  it('the raid can be scouted and fought under the shield, and the fleet that waits its time out attacks on its own', async () => {
    await fought(kerem, ada);
    await shield(kerem);
    const f = await sent(ada, kerem);
    await arrive(f.arriveAt);
    t.later(ORBIT_MS);
    await t.tick();
    expect(await raidOf(f.missionId)).toMatchObject({ status: 'ACTIVE', auto: true });
  });

  it('a sky cleared by a new shield leaves the revenge, waiting or flying, and turns every other fleet home', async () => {
    await fought(kerem, ada);
    const f = await sent(ada, kerem);
    // One attacker at a time (owner 2026-12-08): the other fleet stands in the rows only.
    const flying = await missionOf(f.missionId);
    const [other] = await t.db.insert(missions).values({ ...flying, id: randomUUID(), avengesRaidId: null }).returning();
    const clear = () => t.db.transaction(async (tx) => { await clearTheSky(tx, flying.targetPlanetId, t.clock.now(), 'SHIELDED'); });
    await clear();
    expect((await missionOf(f.missionId)).recalledAt).toBeNull();
    expect((await missionOf(other!.id)).recalledAt).not.toBeNull();
    await arrive(f.arriveAt);
    const raid = (await raidOf(f.missionId))!;
    const [late] = await t.db.insert(missions).values({ ...await missionOf(f.missionId), id: randomUUID(), avengesRaidId: null }).returning();
    await t.db.insert(v2Raids).values({ ...raid, id: randomUUID(), missionId: late!.id });
    await clear();
    expect(await raidOf(f.missionId)).toMatchObject({ status: 'ORBIT_READY' });
    expect(await raidOf(late!.id)).toMatchObject({ status: 'TURNED', result: { aborted: 'SHIELDED' } });
  });

  it('a revenge that never fought gives the right back: called back from the air, from orbit, or turned home by a server that does not know it', async () => {
    const id = await fought(kerem, ada);
    await shield(kerem);
    const air = await sent(ada, kerem);
    expect(await right(ada, kerem), 'taken while it flies').toBeNull();
    expect((await ada.call('POST', `/api/fleet/${air.missionId}/recall`)).statusCode).toBe(200);
    expect(await right(ada, kerem)).toBe(id);
    await allHome();

    const orbit = await sent(ada, kerem);
    await arrive(orbit.arriveAt);
    expect(await right(ada, kerem), 'taken while it waits').toBeNull();
    expect((await ada.call('POST', `/api/v2/raids/${(await raidOf(orbit.missionId))!.id}/abort`)).statusCode).toBe(200);
    expect(await right(ada, kerem)).toBe(id);
    await allHome();

    // An older server settles this arrival: it meets the shield, as it always did.
    const old = await sent(ada, kerem);
    await t.db.update(missions).set({ avengesRaidId: null }).where(eq(missions.id, old.missionId));
    await arrive(old.arriveAt);
    await t.db.update(missions).set({ avengesRaidId: id }).where(eq(missions.id, old.missionId));
    expect(await raidOf(old.missionId)).toMatchObject({ status: 'TURNED', result: { aborted: 'SHIELDED' } });
    expect(await right(ada, kerem)).toBe(id);
    await allHome();
    expect((await t.view(ada)).doc.army, 'the fleet came home whole').toHaveLength(ARMY.length);
    expect((await launch(ada, kerem)).statusCode).toBe(200);
  });

  /** Two rounds: the raid opens one right, the revenge opens none, and the second blow meets the shield. */
  it('a raid, its revenge, and nothing after it', async () => {
    const battle = async (by: Commander, on: Commander) => {
      const f = await sent(by, on);
      await arrive(f.arriveAt);
      const raid = (await raidOf(f.missionId))!;
      expect((await by.call('POST', `/api/v2/raids/${raid.id}/scout`)).statusCode).toBe(200);
      const res = await by.call('POST', `/api/v2/raids/${raid.id}/commit`, { plan: await t.plan(raid.id) });
      expect(res.statusCode, res.body).toBe(200);
      t.later(5 * MIN);
      await t.tick();
      const over = (await raidOf(f.missionId))!;
      expect(over.status).toBe('RESOLVED');
      // The battle is another test's: here it took something.
      await t.db.update(v2Raids).set({ result: { ...over.result!, stars: 1, loot: { ...ZERO, ALLOY: 100 } } }).where(eq(v2Raids.id, over.id));
      await allHome();
      await t.setHome(by, { army: ARMY, resources: { DEUTERIUM: 900 } });
      return over.id;
    };
    const first = await battle(kerem, ada);
    await shield(kerem);
    expect(await right(ada, kerem)).toBe(first);
    const revenge = await battle(ada, kerem);
    await shield(ada);
    await shield(kerem);
    expect([await right(ada, kerem), await right(kerem, ada)]).toEqual([null, null]);
    expect((await launch(ada, kerem)).json()).toMatchObject({ error: 'TARGET_SHIELDED' });
    expect((await launch(kerem, ada)).json()).toMatchObject({ error: 'TARGET_SHIELDED' });
    for (const who of [ada, kerem]) {
      expect((await log(who)).map((e) => [e.id, e.revenge ?? false, e.revengeUntil ?? null])).toEqual([[revenge, true, null], [first, false, null]]);
    }
  });
});

describe('what each commander is told', () => {
  const entry = async (who: Commander, id: string) => (await log(who)).find((e) => e.id === id)!;

  it('the victim\'s own row says until when, while the right stands and only there', async () => {
    const id = await fought(kerem, ada);
    const until = new Date(t.clock.now().getTime() - HOUR + REVENGE_MS).toISOString();
    expect(await entry(ada, id)).toMatchObject({ role: 'DEFENDER', revengeUntil: until });
    expect(await entry(kerem, id)).not.toHaveProperty('revengeUntil');
    // A client from before drops what it does not know.
    const old = z.array(raidLogSchema.element.omit({ revenge: true, revengeUntil: true }));
    expect(old.parse((await ada.call('GET', '/api/v2/raids/log')).json())).toMatchObject([{ id, role: 'DEFENDER' }]);
    const f = await sent(ada, kerem);
    expect(await entry(ada, id), 'the fleet is on its way').not.toHaveProperty('revengeUntil');
    await ada.call('POST', `/api/fleet/${f.missionId}/recall`);
    expect(await entry(ada, id)).toMatchObject({ revengeUntil: until });
    t.clock.set(new Date(until));
    expect(await entry(ada, id)).not.toHaveProperty('revengeUntil');
  });

  it('two raiders are two rows with two times; the raid stays in the log however many came after', async () => {
    const [a, b] = [await fought(kerem, ada, HARMED, { ago: 9 * HOUR }), await fought(third, ada, HARMED, { ago: 8 * HOUR })];
    for (let i = 0; i < 21; i++) await fought(kerem, ada, { stars: 0, loot: ZERO }, { ago: i * MIN });
    expect((await entry(ada, a)).revengeUntil).toBe(new Date(t.clock.now().getTime() + 3 * HOUR).toISOString());
    expect((await entry(ada, b)).revengeUntil).toBe(new Date(t.clock.now().getTime() + 4 * HOUR).toISOString());
  });

  it('says nothing when the raider\'s base stands elsewhere now, or the two joined one clan', async () => {
    const id = await fought(kerem, ada);
    const homes = [await planetOf(ada), await planetOf(kerem)];
    const at = t.clock.now();
    const [clan] = await t.db.insert(clans).values({ seasonId: homes[0]!.seasonId, name: 'Mates', nameKey: 'mates', tag: 'MAT', createdAt: at }).returning();
    await t.db.insert(clanMemberships).values(homes.map((home, slot) => ({ seasonId: home.seasonId, clanId: clan!.id, playerId: home.controllerPlayerId!, slot,
      role: slot === 0 ? 'LEADER' as const : 'MEMBER' as const, joinedAt: at, matureAt: at, aidPolicyChangedAt: at })));
    expect(await entry(ada, id)).not.toHaveProperty('revengeUntil');
    await t.db.update(clanMemberships).set({ leftAt: at });
    expect(await entry(ada, id)).toHaveProperty('revengeUntil');
    await t.db.update(missions).set({ originPlanetId: (await planetOf(third)).id }).where(and(eq(missions.kind, 'attack'), isNull(missions.avengesRaidId)));
    expect(await entry(ada, id)).toMatchObject({ opponentPlanetId: null });
    expect(await entry(ada, id)).not.toHaveProperty('revengeUntil');
  });

  it('both sides see that a battle over the base is a revenge; the galaxy tells nobody', async () => {
    const id = await fought(kerem, ada);
    await shield(kerem);
    const f = await sent(ada, kerem);
    await arrive(f.arriveAt);
    for (const who of [ada, kerem]) expect(raidListSchema.parse((await who.call('GET', '/api/v2/raids')).json())).toMatchObject([{ revenge: true }]);
    for (const url of ['/api/galaxy', '/api/galaxy/traffic']) {
      const res = await third.call('GET', url);
      expect(res.statusCode, url).toBe(200);
      expect(res.body, url).not.toMatch(/reveng|aveng/i);
      expect(res.body, url).not.toContain(id);
    }
  });
});
