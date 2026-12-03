import { and, asc, eq, lte } from 'drizzle-orm';
import { PROBE_LIMIT, probeCost, probeReport, probeSeconds, settleDoc } from '@astera/rules/base2d';
import type { Clock } from '../../clock.js';
import type { Db } from '../../db/client.js';
import { v2Bases, v2Probes } from '../../db/schema.js';
import { GameError } from '../planet.js';
import { lockBases, openBase, settleRow } from './base.js';
import { flightSeconds } from './raids.js';

/**
 * PROBES (owner 2026-12-03, item 5). Paid in alloy as it leaves, half a fleet's flight, and its report is
 * written the moment it arrives (by the worker, or by whoever looks first). One row for each planet a commander
 * has ever looked at: the last report stays until the next probe brings a newer one.
 */
export interface ProbeView {
  target: string;
  startAt: string;
  arrivesAt: string;
  flying: boolean;
  report: (NonNullable<typeof v2Probes.$inferSelect['report']> & { at: string }) | null;
}

export async function sendProbe(db: Db, accountId: string, targetId: string, clock: Clock): Promise<ProbeView> {
  await openBase(db, accountId, clock);
  await landMine(db, accountId, clock.now());
  return db.transaction(async (tx) => {
    const now = clock.now();
    const [me] = await lockBases(tx, [accountId]);
    const [them] = await tx.select({ accountId: v2Bases.accountId, galaxy: v2Bases.galaxy, sectorX: v2Bases.sectorX, sectorY: v2Bases.sectorY })
      .from(v2Bases).where(eq(v2Bases.accountId, targetId));
    if (!me || !them || targetId === accountId || me.galaxy !== them.galaxy) throw new GameError('NOT_A_TARGET', 'No probe can be sent there', 409);
    const out = await tx.select({ target: v2Probes.targetAccountId }).from(v2Probes)
      .where(and(eq(v2Probes.accountId, accountId), eq(v2Probes.flying, true)));
    if (out.some((p) => p.target === targetId)) throw new GameError('PROBE_FLYING', 'A probe is already on its way there', 409);
    if (out.length >= PROBE_LIMIT) throw new GameError('PROBES_OUT', 'Every probe is in flight', 409);
    const doc = await settleRow(tx, me, now);
    const cost = probeCost(me.km);
    if (doc.econ.resources.ALLOY < cost) throw new GameError('NOT_ENOUGH', 'Not enough alloy for a probe', 409);
    await tx.update(v2Bases).set({
      doc: { ...doc, econ: { ...doc.econ, resources: { ...doc.econ.resources, ALLOY: doc.econ.resources.ALLOY - cost } } },
      version: me.version + 1, updatedAt: now,
    }).where(eq(v2Bases.accountId, accountId));
    const flight = { launchedAt: now, arrivesAt: new Date(now.getTime() + probeSeconds(flightSeconds(me, them)) * 1000), flying: true };
    const [row] = await tx.insert(v2Probes).values({ accountId, targetAccountId: targetId, ...flight })
      .onConflictDoUpdate({ target: [v2Probes.accountId, v2Probes.targetAccountId], set: flight }).returning();
    if (!row) throw new Error('probe insert returned nothing');
    return probeView(row);
  });
}

function probeView(row: typeof v2Probes.$inferSelect): ProbeView {
  return {
    target: row.targetAccountId, startAt: row.launchedAt.toISOString(), arrivesAt: row.arrivesAt.toISOString(), flying: row.flying,
    report: row.report && row.reportedAt ? { ...row.report, at: row.reportedAt.toISOString() } : null,
  };
}

/** Write one arrived probe's report; another worker or reader holding it is skipped. */
async function landProbe(db: Db, accountId: string, targetId: string, now: Date): Promise<boolean> {
  return db.transaction(async (tx) => {
    const key = and(eq(v2Probes.accountId, accountId), eq(v2Probes.targetAccountId, targetId));
    const [row] = await tx.select().from(v2Probes).where(and(key, eq(v2Probes.flying, true), lte(v2Probes.arrivesAt, now))).for('update', { skipLocked: true });
    if (!row) return false;
    const [them] = await tx.select({ doc: v2Bases.doc }).from(v2Bases).where(eq(v2Bases.accountId, targetId));
    const [sender] = await tx.select({ km: v2Bases.km }).from(v2Bases).where(eq(v2Bases.accountId, accountId));
    if (!them || !sender) return false;
    const at = row.arrivesAt;
    const report = probeReport(settleDoc(them.doc, Math.max(at.getTime(), them.doc.econ.settledAt)), sender.km);
    await tx.update(v2Probes).set({ flying: false, report, reportedAt: at }).where(key);
    return true;
  });
}

const due = (now: Date) => and(eq(v2Probes.flying, true), lte(v2Probes.arrivesAt, now));

/** The worker's sweep: every probe that has arrived. Returns how many reported. */
export async function sweepV2Probes(db: Db, clock: Clock, batch = 100): Promise<number> {
  const now = clock.now();
  const rows = await db.select({ me: v2Probes.accountId, target: v2Probes.targetAccountId }).from(v2Probes)
    .where(due(now)).orderBy(asc(v2Probes.arrivesAt)).limit(batch);
  let landed = 0;
  for (const r of rows) if (await landProbe(db, r.me, r.target, now)) landed++;
  return landed;
}

/** Read every one of the commander's probes that has arrived. */
async function landMine(db: Db, accountId: string, now: Date): Promise<void> {
  const arrived = await db.select({ target: v2Probes.targetAccountId }).from(v2Probes).where(and(eq(v2Probes.accountId, accountId), due(now)));
  for (const r of arrived) await landProbe(db, accountId, r.target, now);
}

/** The commander's probes and reports, each arrived one read first. */
export async function myProbes(db: Db, accountId: string, clock: Clock): Promise<ProbeView[]> {
  await landMine(db, accountId, clock.now());
  const rows = await db.select().from(v2Probes).where(eq(v2Probes.accountId, accountId)).orderBy(asc(v2Probes.arrivesAt));
  return rows.map(probeView);
}
