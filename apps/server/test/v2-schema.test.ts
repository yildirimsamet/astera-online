import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { starterBase } from '@astera/rules/base2d';
import { accounts, v2Bases, v2GemLedger, v2Raids } from '../src/db/schema.js';
import { makeAccount, testDb, truncateAll } from './helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * v2 STEP 3.2 (plan §6.1, notebook §10.2f). Migration 0276: one permanent base per account (the
 * whole base as a document, plus the columns other players' searches read), a gem ledger and the
 * raid row. The database itself refuses impossible values.
 */
describe('v2 core schema', () => {
  beforeEach(async () => { await truncateAll((await testDb()).db); });

  const base = async (accountId: string) => (await testDb()).db.insert(v2Bases).values({
    accountId, doc: starterBase(0), sectorX: 3, sectorY: 4,
  }).returning();

  it('keeps one base per account with KM 1, 0 trophies, no shield by default, and the document intact', async () => {
    const { db } = await testDb();
    const a = await makeAccount(db, 'Base');
    const [row] = await base(a.id);
    expect(row).toMatchObject({ km: 1, trophies: 0, shieldUntil: null, guardUntil: null, underAttackRaidId: null, version: 0 });
    expect(row!.doc).toEqual(starterBase(0));
    await expect(base(a.id)).rejects.toThrow();
  });

  it('refuses an impossible KM, a negative trophy count, a sector off the grid', async () => {
    const { db } = await testDb();
    const a = await makeAccount(db, 'Bad');
    await base(a.id);
    for (const set of [{ km: 0 }, { km: 11 }, { trophies: -1 }, { sectorX: 8 }, { sectorY: -1 }]) {
      await expect(db.update(v2Bases).set(set).where(eq(v2Bases.accountId, a.id))).rejects.toThrow();
    }
  });

  it('a raid row takes only the known states and flight times; its base and ledger go with the account', async () => {
    const { db } = await testDb();
    const atk = await makeAccount(db, 'Atk');
    const def = await makeAccount(db, 'Def');
    await base(atk.id);
    await base(def.id);
    const raid = (over: Partial<typeof v2Raids.$inferInsert>) => db.insert(v2Raids).values({
      attackerAccountId: atk.id, defenderAccountId: def.id, status: 'IN_FLIGHT', flightSec: 60, seed: 1,
      launchedAt: new Date(0), arrivesAt: new Date(60_000), fleet: [], ...over,
    }).returning();
    const [ok] = await raid({});
    expect(ok).toMatchObject({ engineVersion: 'v2.1', status: 'IN_FLIGHT', commands: [] });
    await expect(raid({ flightSec: 120 })).rejects.toThrow();
    await expect(db.execute(sql`update v2_raids set status = 'LOST' where id = ${ok!.id}`)).rejects.toThrow();
    await db.insert(v2GemLedger).values({ accountId: atk.id, delta: -250, balance: 250, reason: 'BUILDER_DOCK', at: new Date(0) });
    await db.delete(accounts).where(eq(accounts.id, atk.id));
    expect(await db.select().from(v2Bases).where(eq(v2Bases.accountId, atk.id))).toEqual([]);
    expect(await db.select().from(v2GemLedger)).toEqual([]);
    expect(await db.select().from(v2Raids)).toEqual([]);
  });
});
