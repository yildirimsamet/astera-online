import { and, eq, inArray } from 'drizzle-orm';
import type { Queryable, Tx } from '../../db/client.js';
import { v2Bases, v2Raids, type V2RaidStatus } from '../../db/schema.js';
import { GameError } from '../planet.js';

/** Who may raid whom, and what a raid over a base lets its commander do (owner 2026-12-03, notebook §10 "4. cevap"). */
type Base = typeof v2Bases.$inferSelect;
/** A base whose Command Center is more than this many levels under the attacker's is left alone. */
export const KM_REACH = 2;
/** Raids that stand over a base. */
export const OVER_TARGET: V2RaidStatus[] = ['ORBIT_READY', 'SCOUTING', 'ACTIVE'];

export const protectedAt = (base: Pick<Base, 'shieldUntil' | 'guardUntil'>, at: Date): boolean =>
  (base.shieldUntil !== null && base.shieldUntil > at) || (base.guardUntil !== null && base.guardUntil > at);

/** Why a fleet may not leave for that base now; null if it may. */
export type RaidBlock = 'LOW' | 'SHIELD';
export const raidBlock = (me: Pick<Base, 'km'>, them: Pick<Base, 'km' | 'shieldUntil' | 'guardUntil'>, now: Date): RaidBlock | null => {
  if (them.km < me.km - KM_REACH) return 'LOW';
  return protectedAt(them, now) ? 'SHIELD' : null;
};
const REFUSED: Readonly<Record<RaidBlock, string>> = { LOW: 'TARGET_LOW', SHIELD: 'TARGET_SHIELDED' };

/** The launch's own gate: both worlds are locked by the caller. */
export async function assertBaseRaid(tx: Tx, originPlanetId: string, targetPlanetId: string, now: Date): Promise<void> {
  const rows = await tx.select().from(v2Bases).where(inArray(v2Bases.planetId, [originPlanetId, targetPlanetId]));
  const me = rows.find((r) => r.planetId === originPlanetId);
  const them = rows.find((r) => r.planetId === targetPlanetId);
  if (!me || !them) throw new GameError('NOT_A_TARGET', 'There is no base to raid there', 409);
  const block = raidBlock(me, them, now);
  if (block) throw new GameError(REFUSED[block], 'That base cannot be raided now', 409);
}

/** Nothing leaves a base that is being fought over. A fleet only waiting over it holds nothing back. */
export async function assertNotUnderAttack(q: Queryable, planetId: string): Promise<void> {
  const [base] = await q.select({ raid: v2Bases.underAttackRaidId }).from(v2Bases).where(eq(v2Bases.planetId, planetId));
  if (base?.raid) throw new GameError('UNDER_ATTACK', 'Your base is under attack', 409);
}

/** An enemy waiting over the base: its layout stays as the enemy's probes may have seen it. */
export async function enemyInOrbit(q: Queryable, accountId: string): Promise<boolean> {
  const [raid] = await q.select({ id: v2Raids.id }).from(v2Raids)
    .where(and(eq(v2Raids.defenderAccountId, accountId), inArray(v2Raids.status, OVER_TARGET))).limit(1);
  return raid !== undefined;
}
