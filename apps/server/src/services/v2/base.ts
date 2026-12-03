import { asc, count, eq, inArray, sql } from 'drizzle-orm';
import { commandCenterLevel, settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import type { Clock } from '../../clock.js';
import type { Db, Queryable, Tx } from '../../db/client.js';
import { v2Bases, v2GemLedger } from '../../db/schema.js';
import { GameError } from '../planet.js';

/**
 * A COMMANDER'S v2 BASE (plan §6.2, notebook §10.2f). The first read builds it — CoC's starting
 * village in the least crowded of the 64 sectors — and every read shows it settled to now. Reads
 * never write: production is worked out from `settledAt` the moment it is asked for (PE-09).
 */
export type BaseRow = typeof v2Bases.$inferSelect;
const SECTORS = 8;

/** Lock base rows in one order (account id ascending) so two-base transactions never deadlock (plan §6.2). */
export const lockBases = (tx: Tx, ids: string[]) =>
  tx.select().from(v2Bases).where(inArray(v2Bases.accountId, ids)).orderBy(asc(v2Bases.accountId)).for('update');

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

/** Bases a galaxy holds (a thousand commanders); the next one opens when every one is full. */
export const GALAXY_SEATS = 1000;

/** The first galaxy with room, and the emptiest sector of it (lowest index, y × 8 + x, on a tie). */
async function quietSeat(q: Queryable): Promise<{ galaxy: number; sectorX: number; sectorY: number }> {
  const held = await galaxiesOf(q);
  const galaxy = held.find((g) => g.bases < GALAXY_SEATS)?.ordinal ?? (held.at(-1)?.ordinal ?? 0) + 1;
  const rows = await q.select({ x: v2Bases.sectorX, y: v2Bases.sectorY, n: count() })
    .from(v2Bases).where(eq(v2Bases.galaxy, galaxy)).groupBy(v2Bases.sectorX, v2Bases.sectorY);
  const taken = new Map(rows.map((r) => [r.y * SECTORS + r.x, r.n]));
  let best = 0;
  for (let i = 1; i < SECTORS * SECTORS; i++) if ((taken.get(i) ?? 0) < (taken.get(best) ?? 0)) best = i;
  return { galaxy, sectorX: best % SECTORS, sectorY: Math.floor(best / SECTORS) };
}

/** Every galaxy, and how many bases stand in it. */
export async function galaxiesOf(q: Queryable): Promise<{ ordinal: number; bases: number }[]> {
  return q.select({ ordinal: v2Bases.galaxy, bases: count() }).from(v2Bases).groupBy(v2Bases.galaxy).orderBy(asc(v2Bases.galaxy));
}

/** The commander's base row, built on first use; racing first reads all get the one row. */
export async function openBase(db: Db, accountId: string, clock: Clock): Promise<BaseRow> {
  const found = await db.select().from(v2Bases).where(eq(v2Bases.accountId, accountId)).limit(1);
  if (found[0]) return found[0];
  return db.transaction(async (tx) => {
    // One builder at a time picks a sector, so two new bases never count the same emptiest one.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('v2_bases_sector'))`);
    const seat = await quietSeat(tx);
    await tx.insert(v2Bases).values({ accountId, doc: starterBase(clock.now().getTime()), ...seat })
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
    doc: settleDoc(row.doc, now),
  };
}

export type BaseOp = (doc: BaseDoc, now: number) =>
  | { ok: true; doc: BaseDoc }
  | { ok: false; code: string; params?: Record<string, string | number> };

/** A locked base settled to now; the gems its cleared debris paid are a ledger line. */
export async function settleRow(tx: Tx, row: BaseRow, now: Date): Promise<BaseDoc> {
  const doc = settleDoc(row.doc, now.getTime());
  const paid = doc.econ.gems - row.doc.econ.gems;
  if (paid !== 0) await tx.insert(v2GemLedger).values({ accountId: row.accountId, delta: paid, balance: doc.econ.gems, reason: 'OBSTACLE', at: now });
  return doc;
}

/**
 * One change to a base (plan §6.2): lock the row, refuse while a raid is landing on it (§4.3-6),
 * settle to now, run the rules `op`, write the document back. Every gem that moved is a ledger
 * line — the debris paid on settling (`OBSTACLE`), then the change itself (`reason`).
 */
export async function mutateBase(db: Db, accountId: string, clock: Clock, reason: string, op: BaseOp): Promise<BaseView> {
  await openBase(db, accountId, clock);
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(v2Bases).where(eq(v2Bases.accountId, accountId)).for('update');
    if (!row) throw new Error('v2 base vanished under lock');
    if (row.underAttackRaidId) throw new GameError('UNDER_ATTACK', 'Your base is under attack', 409);
    const now = clock.now();
    const settled = await settleRow(tx, row, now);
    const r = op(settled, now.getTime());
    if (!r.ok) throw new GameError(r.code, `Refused: ${r.code}`, 409, r.params);
    const delta = r.doc.econ.gems - settled.econ.gems;
    if (delta !== 0) await tx.insert(v2GemLedger).values({ accountId, delta, balance: r.doc.econ.gems, reason, at: now });
    const [saved] = await tx.update(v2Bases)
      .set({ doc: r.doc, km: Math.max(1, commandCenterLevel(r.doc.econ)), version: row.version + 1, updatedAt: now })
      .where(eq(v2Bases.accountId, accountId)).returning();
    if (!saved) throw new Error('v2 base vanished on write');
    return baseView(saved, now.getTime());
  });
}
