import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NEW_BASE_SHIELD_MS } from '@astera/rules/base2d';
import { accounts, missions, v2Bases, v2GemLedger, v2Raids } from '../src/db/schema.js';
import { makeAccount, testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 STEP 3.2 (plan §6.1) and the binding to the galaxy (notebook §11). One permanent base per account and per
 * world, a gem ledger and the raid row of an attack. The database itself refuses impossible values.
 */
describe('v2 core schema', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  beforeEach(async () => { t = await v2App(); });
  afterEach(async () => { await t.close(); });
  const founded = async (name: string) => {
    const who = await t.commander(name);
    await who.call('GET', '/api/v2/base');
    return { who, row: await t.row(who) };
  };

  it('keeps one base per account and per world, with KM 1, 0 trophies and a new commander’s shield', async () => {
    const { row } = await founded('Base');
    expect(row).toMatchObject({ km: 1, trophies: 0, shieldUntil: new Date(t.clock.now().getTime() + NEW_BASE_SHIELD_MS), guardUntil: null, underAttackRaidId: null, version: 0 });
    const other = await makeAccount(t.db, 'Other');
    await expect(t.db.insert(v2Bases).values({ accountId: row.accountId, planetId: row.planetId, doc: row.doc })).rejects.toThrow();
    await expect(t.db.insert(v2Bases).values({ accountId: other.id, planetId: row.planetId, doc: row.doc })).rejects.toThrow();
  });

  it('refuses an impossible KM and a negative trophy count', async () => {
    const { row } = await founded('Bad');
    for (const set of [{ km: 0 }, { km: 11 }, { trophies: -1 }]) {
      await expect(t.db.update(v2Bases).set(set).where(eq(v2Bases.accountId, row.accountId))).rejects.toThrow();
    }
  });

  it('a raid row belongs to one attack and takes only the known states', async () => {
    const [atk, def] = [await founded('Atk'), await founded('Def')];
    const { home } = { home: (await t.db.execute<{ player_id: string; season_id: string }>(sql`select player_id, season_id from planets where id = ${atk.row.planetId}`))[0]! };
    const [mission] = await t.db.insert(missions).values({ seasonId: home.season_id, kind: 'attack', ownerPlayerId: home.player_id, originPlanetId: atk.row.planetId,
      targetPlanetId: def.row.planetId, fleet: { SWARM: 1 }, distance: 1, fuelPaid: 0, departAt: new Date(0), arriveAt: new Date(60_000) }).returning();
    const raid = () => t.db.insert(v2Raids).values({
      missionId: mission!.id, attackerAccountId: atk.row.accountId, defenderAccountId: def.row.accountId, status: 'ORBIT_READY', seed: 1,
      arrivesAt: new Date(60_000), orbitExpiresAt: new Date(120_000), fleet: [],
    }).returning();
    const [ok] = await raid();
    expect(ok).toMatchObject({ engineVersion: 'v2.1', status: 'ORBIT_READY', commands: [] });
    await expect(raid()).rejects.toThrow();
    await expect(t.db.execute(sql`update v2_raids set status = 'IN_FLIGHT' where id = ${ok!.id}`)).rejects.toThrow();
  });

  it('a commander’s gem ledger goes with the account', async () => {
    const a = await makeAccount(t.db, 'Gone');
    await t.db.insert(v2GemLedger).values({ accountId: a.id, delta: -250, balance: 250, reason: 'BUILDER_DOCK', at: new Date(0) });
    await t.db.delete(accounts).where(eq(accounts.id, a.id));
    expect(await t.db.select().from(v2GemLedger)).toEqual([]);
  });
});
