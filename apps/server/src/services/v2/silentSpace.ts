import { and, asc, eq, inArray, isNull, lte } from 'drizzle-orm';
import { SILENT_SPACE_AFTER_MS } from '@astera/rules/base2d';
import type { Clock } from '../../clock.js';
import type { Db } from '../../db/client.js';
import { missions, planets, v2Bases, v2Raids } from '../../db/schema.js';
import { publishShard } from '../../stream/bus.js';
import { OVER_TARGET } from './raidRules.js';

/**
 * SILENT SPACE IN v2 (owner 2026-12-09). A commander who has not opened the game for three days leaves the galaxy:
 * the base is not drawn on it (`publicGalaxy`) and no raid may leave for it (`raidRules.assertBaseRaid`). Opening the
 * game (`GET /api/v2/base`) brings it straight back. Nothing else changes: its collectors already stop a day after the
 * last collect. A base with an attack on its way, or a raid over it, waits for the next sweep.
 */
/** `seen_at` is written at most this often, so reading the base stays a read. */
const SEEN_STAMP_MS = 3_600_000;

/** The commander opened the game: stamp it, and bring the base back if it was in Silent Space. True when it stamped. */
export async function markSeen(db: Db, base: { accountId: string; planetId: string; seenAt: Date; silentSince: Date | null }, clock: Clock): Promise<boolean> {
  const now = clock.now();
  if (base.silentSince === null && now.getTime() - base.seenAt.getTime() < SEEN_STAMP_MS) return false;
  await db.transaction(async (tx) => {
    const [back] = await tx.update(v2Bases).set({ seenAt: now, silentSince: null })
      .where(eq(v2Bases.accountId, base.accountId)).returning({ planetId: v2Bases.planetId });
    if (base.silentSince === null || !back) return;
    const [world] = await tx.select({ seasonId: planets.seasonId }).from(planets).where(eq(planets.id, back.planetId));
    if (world) await publishShard(tx, world.seasonId, 'world');
  });
  return true;
}

/** The worker's sweep: bases unopened for three days leave the galaxy, one locked world at a time. */
export async function sweepV2SilentSpace(db: Db, clock: Clock, batch = 50): Promise<number> {
  const now = clock.now();
  const quiet = await db.select({ accountId: v2Bases.accountId, planetId: v2Bases.planetId }).from(v2Bases)
    .where(and(isNull(v2Bases.silentSince), lte(v2Bases.seenAt, new Date(now.getTime() - SILENT_SPACE_AFTER_MS))))
    .orderBy(asc(v2Bases.seenAt)).limit(batch);
  let moved = 0;
  for (const base of quiet) {
    moved += await db.transaction(async (tx) => {
      // The raid launch holds the target world's lock: taking it here means no attack slips in between.
      const [world] = await tx.select({ seasonId: planets.seasonId }).from(planets).where(eq(planets.id, base.planetId)).for('update', { skipLocked: true });
      if (!world) return 0;
      const [row] = await tx.select({ seenAt: v2Bases.seenAt, silentSince: v2Bases.silentSince, underAttack: v2Bases.underAttackRaidId })
        .from(v2Bases).where(eq(v2Bases.accountId, base.accountId)).for('update');
      if (row?.silentSince !== null || row.underAttack !== null || row.seenAt.getTime() > now.getTime() - SILENT_SPACE_AFTER_MS) return 0;
      const [incoming] = await tx.select({ id: missions.id }).from(missions).where(and(
        eq(missions.targetPlanetId, base.planetId), eq(missions.kind, 'attack'), eq(missions.status, 'in_flight'),
      )).limit(1);
      const [over] = await tx.select({ id: v2Raids.id }).from(v2Raids).where(and(
        eq(v2Raids.defenderAccountId, base.accountId), inArray(v2Raids.status, OVER_TARGET),
      )).limit(1);
      if (incoming || over) return 0;
      await tx.update(v2Bases).set({ silentSince: now }).where(eq(v2Bases.accountId, base.accountId));
      await publishShard(tx, world.seasonId, 'world');
      return 1;
    });
  }
  return moved;
}
