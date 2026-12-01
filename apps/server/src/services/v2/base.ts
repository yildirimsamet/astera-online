import { eq, sql } from 'drizzle-orm';
import { settleBaseAt, starterBase, type BaseDoc } from '@astera/rules/base2d';
import type { Clock } from '../../clock.js';
import type { Db, Queryable } from '../../db/client.js';
import { v2Bases } from '../../db/schema.js';

/**
 * A COMMANDER'S v2 BASE (plan §6.2, notebook §10.2f). The first read builds it — CoC's starting
 * village in the least crowded of the 64 sectors — and every read shows it settled to now. Reads
 * never write: production is worked out from `settledAt` the moment it is asked for (PE-09).
 */
export type BaseRow = typeof v2Bases.$inferSelect;
const SECTORS = 8;

export interface BaseView {
  km: number;
  trophies: number;
  shieldUntil: string | null;
  guardUntil: string | null;
  sector: { x: number; y: number };
  version: number;
  serverNow: number;
  doc: BaseDoc;
}

/** The emptiest sector, lowest index (y × 8 + x) on a tie. */
async function quietSector(q: Queryable): Promise<{ x: number; y: number }> {
  const rows = await q.select({ x: v2Bases.sectorX, y: v2Bases.sectorY, n: sql<number>`count(*)::int` })
    .from(v2Bases).groupBy(v2Bases.sectorX, v2Bases.sectorY);
  const count = new Map(rows.map((r) => [r.y * SECTORS + r.x, r.n]));
  let best = 0;
  for (let i = 1; i < SECTORS * SECTORS; i++) if ((count.get(i) ?? 0) < (count.get(best) ?? 0)) best = i;
  return { x: best % SECTORS, y: Math.floor(best / SECTORS) };
}

/** The commander's base row, built on first use; racing first reads all get the one row. */
export async function openBase(db: Db, accountId: string, clock: Clock): Promise<BaseRow> {
  const found = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId)).limit(1);
  if (found[0]) return found[0];
  return db.transaction(async (tx) => {
    // One builder at a time picks a sector, so two new bases never count the same emptiest one.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('v2_bases_sector'))`);
    const sector = await quietSector(tx);
    await tx.insert(v2Bases).values({ accountId, doc: starterBase(clock.now().getTime()), sectorX: sector.x, sectorY: sector.y })
      .onConflictDoNothing();
    const [row] = await tx.select().from(v2Bases).where(eq(v2Bases.accountId, accountId));
    if (!row) throw new Error('v2 base vanished after insert');
    return row;
  });
}

export function baseView(row: BaseRow, now: number): BaseView {
  return {
    km: row.km,
    trophies: row.trophies,
    shieldUntil: row.shieldUntil?.toISOString() ?? null,
    guardUntil: row.guardUntil?.toISOString() ?? null,
    sector: { x: row.sectorX, y: row.sectorY },
    version: row.version,
    serverNow: now,
    doc: { ...row.doc, econ: settleBaseAt(row.doc.econ, now) },
  };
}
