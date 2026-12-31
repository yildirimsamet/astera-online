import { and, asc, count, desc, eq, gt, inArray, isNull, ne, notExists, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { EARLY_QUIT, PAIR_RAIDS, QUICK_RAIDS, REVENGE_MS, asBaseNeutralTier, belowReach, neutralKm, neutralOpenTo, opensRevenge, pairOpensAt, quickRaidsLeft, settleDoc } from '@astera/rules/base2d';
import { FRIENDLY } from '@astera/rules/siege2d';
import type { Queryable, Tx } from '../../db/client.js';
import { clanMemberships, missions, neutralPlanetState, planets, v2Bases, v2MockBattles, v2NeutralBases, v2Raids, type V2RaidStatus } from '../../db/schema.js';
import { assertNoCeasefire } from '../clanCombat.js';
import { GameError } from '../planet.js';

/** Who may raid whom, and what a raid over a base lets its commander do (owner 2026-12-03, notebook §10 "4. cevap"). */
type Base = typeof v2Bases.$inferSelect;
/** Raids that stand over a base. */
export const OVER_TARGET: V2RaidStatus[] = ['ORBIT_READY', 'SCOUTING', 'ACTIVE'];

export const protectedAt = (base: Pick<Base, 'shieldUntil' | 'guardUntil'>, at: Date): boolean =>
  (base.shieldUntil !== null && base.shieldUntil > at) || (base.guardUntil !== null && base.guardUntil > at);

/** Why a fleet may not leave for that base now; null if it may. */
export type RaidBlock = 'LOW' | 'SHIELD';
export const raidBlock = (me: Pick<Base, 'km'>, them: Pick<Base, 'km' | 'shieldUntil' | 'guardUntil'>, now: Date): RaidBlock | null => {
  if (belowReach(me.km, them.km)) return 'LOW';
  return protectedAt(them, now) ? 'SHIELD' : null;
};
const REFUSED: Readonly<Record<RaidBlock, string>> = { LOW: 'TARGET_LOW', SHIELD: 'TARGET_SHIELDED' };

/**
 * An early quit's bans (owner 2026-12-08): the fleet is upset with its commander and will not fight for an hour, and the
 * player it ran from is off limits for four. Read from the quits of the last four hours, newest first.
 */
async function assertNotQuit(tx: Tx, attackerId: string, defenderId: string | null, now: Date): Promise<void> {
  const quits = await tx.select({ defender: v2Raids.defenderAccountId, at: v2Raids.resolvedAt }).from(v2Raids)
    .where(and(eq(v2Raids.attackerAccountId, attackerId), eq(v2Raids.status, 'RESOLVED'), gt(v2Raids.resolvedAt, new Date(now.getTime() - EARLY_QUIT.targetMs)),
      sql`(${v2Raids.result}->>'quit')::boolean is true`))
    .orderBy(desc(v2Raids.resolvedAt));
  const upset = quits[0]?.at ? quits[0].at.getTime() + EARLY_QUIT.upsetMs : 0;
  if (upset > now.getTime()) throw new GameError('FLEET_UPSET', 'The fleet will not fight yet', 409, { until: new Date(upset).toISOString() });
  const fled = defenderId === null ? undefined : quits.find((q) => q.defender === defenderId);
  if (fled?.at) throw new GameError('TARGET_QUIT', 'That player is off limits for now', 409, { until: new Date(fled.at.getTime() + EARLY_QUIT.targetMs).toISOString() });
}

/** The fights a commander had in the last 24 hours: the rows `pairOpensAt` counts, for the log too. */
export const dayFights = (attackerId: string, now: Date) => and(
  eq(v2Raids.attackerAccountId, attackerId), eq(v2Raids.status, 'RESOLVED'),
  gt(v2Raids.resolvedAt, new Date(now.getTime() - PAIR_RAIDS.windowMs)),
);

/** At most three fights with one player in a day (owner 2026-12-22). A commander's fleet is out once at a time, so none slips by. */
async function assertPairOpen(tx: Tx, attackerId: string, defenderId: string, now: Date): Promise<void> {
  const fights = await tx.select({ at: v2Raids.resolvedAt }).from(v2Raids).where(and(dayFights(attackerId, now), eq(v2Raids.defenderAccountId, defenderId)));
  const until = pairOpensAt(fights.flatMap((f) => (f.at ? [f.at.getTime()] : [])), now.getTime());
  if (until !== null) throw new GameError('TARGET_RAID_LIMIT', 'That player was raided enough for today', 409, { until: new Date(until).toISOString() });
}

/** How many of a commander's quick first raids are left (`QUICK_RAIDS`): battles over a base count, a pirate fleet's or a fleet that turned back does not. */
export async function quickRaidsOf(q: Queryable, { accountId, km }: { accountId: string; km: number }): Promise<number> {
  if (km >= QUICK_RAIDS.untilKm) return 0;
  const fought = await q.select({ id: v2Raids.id }).from(v2Raids)
    .innerJoin(missions, eq(missions.id, v2Raids.missionId)).innerJoin(planets, eq(planets.id, missions.targetPlanetId))
    .where(and(eq(v2Raids.attackerAccountId, accountId), eq(v2Raids.status, 'RESOLVED'), ne(planets.kind, 'PIRATE'))).limit(QUICK_RAIDS.count);
  return quickRaidsLeft(fought.length, km);
}

/**
 * THE REAL REVENGE (owner 2026-12-26). Each raid that harmed this commander in the last twelve hours opens its raider to them
 * once, the one that ends first in front. Nothing is stored but which raid an attack avenges: a right is taken while that
 * fleet is out and spent by its battle, so a fleet that turned back, whoever turned it, gives it back. A revenge opens none.
 */
export async function openRevenges(q: Queryable, meAccount: string, now: Date): Promise<{ raidId: string; raider: string; until: Date }[]> {
  const avenging = alias(missions, 'avenging');
  const avenged = alias(v2Raids, 'avenged');
  const rows = await q.select({ raidId: v2Raids.id, raider: v2Raids.attackerAccountId, at: v2Raids.resolvedAt, result: v2Raids.result }).from(v2Raids)
    .innerJoin(missions, eq(missions.id, v2Raids.missionId))
    .where(and(
      eq(v2Raids.defenderAccountId, meAccount), eq(v2Raids.status, 'RESOLVED'), gt(v2Raids.resolvedAt, new Date(now.getTime() - REVENGE_MS)), isNull(missions.avengesRaidId),
      notExists(q.select({ id: avenging.id }).from(avenging).leftJoin(avenged, eq(avenged.missionId, avenging.id))
        .where(and(eq(avenging.avengesRaidId, v2Raids.id), or(and(eq(avenging.status, 'in_flight'), isNull(avenging.recalledAt)), eq(avenged.status, 'RESOLVED'))))),
    ))
    .orderBy(asc(v2Raids.resolvedAt));
  return rows.flatMap(({ raidId, raider, at, result }) => (at && opensRevenge(result) ? [{ raidId, raider, until: new Date(at.getTime() + REVENGE_MS) }] : []));
}
/** The raid a fleet sent at that commander now would avenge; null when none is open. */
export const openRevenge = async (q: Queryable, meAccount: string, themAccount: string, now: Date): Promise<string | null> =>
  (await openRevenges(q, meAccount, now)).find((r) => r.raider === themAccount)?.raidId ?? null;

/** Both worlds' commanders are in one clan now: clan mates do not raid each other (owner 2026-12-22). */
export async function clanMates(q: Queryable, onePlanetId: string, otherPlanetId: string): Promise<boolean> {
  const [shared] = await q.select({ clanId: clanMemberships.clanId }).from(planets)
    .innerJoin(clanMemberships, and(eq(clanMemberships.playerId, planets.controllerPlayerId), isNull(clanMemberships.leftAt)))
    .where(inArray(planets.id, [onePlanetId, otherPlanetId]))
    .groupBy(clanMemberships.clanId).having(gt(count(), 1));
  return shared !== undefined;
}

/** A clan mate's base is open to the clan (`visitClanBase`), so nobody raids on what they saw there right after leaving (owner 2026-12-26). */
async function assertNotLatelyMates(tx: Tx, onePlanetId: string, otherPlanetId: string, now: Date): Promise<void> {
  const [one, other] = await tx.select({ playerId: planets.controllerPlayerId }).from(planets).where(inArray(planets.id, [onePlanetId, otherPlanetId]));
  if (one?.playerId && other?.playerId) await assertNoCeasefire(tx, one.playerId, other.playerId, now);
}

/** How long a friendly battle closes the base it was fought on to its attacker's raids. */
const FRIENDLY_BLOCK_MS = FRIENDLY.blockHours * 3_600_000;
/** A friendly battle opens a base's traps to its attacker (C2): whoever started one there may not raid it for a day. The host may raid them. */
export async function assertNoFriendly(tx: Tx, attackerId: string, defenderId: string, now: Date): Promise<void> {
  const [last] = await tx.select({ at: v2MockBattles.committedAt }).from(v2MockBattles)
    .where(and(eq(v2MockBattles.accountId, attackerId), eq(v2MockBattles.hostAccountId, defenderId), gt(v2MockBattles.committedAt, new Date(now.getTime() - FRIENDLY_BLOCK_MS))))
    .orderBy(desc(v2MockBattles.committedAt)).limit(1);
  if (last?.at) throw new GameError('TARGET_FRIENDLY', 'You fought a friendly battle there today', 409, { until: new Date(last.at.getTime() + FRIENDLY_BLOCK_MS).toISOString() });
}

/**
 * The launch's own gate: both worlds are locked by the caller. A fleet (`revenge`) goes past the target's shield and level
 * while its commander has a right to a revenge there; a weapon never does. Returns the raid it avenges.
 */
export async function assertBaseRaid(
  tx: Tx,
  originPlanetId: string,
  targetPlanetId: string,
  now: Date,
  opts: { allowNeutral?: boolean; revenge?: boolean } = {},
): Promise<string | null> {
  const rows = await tx.select().from(v2Bases).where(inArray(v2Bases.planetId, [originPlanetId, targetPlanetId]));
  const me = rows.find((r) => r.planetId === originPlanetId);
  const them = rows.find((r) => r.planetId === targetPlanetId);
  if (!me) throw new GameError('NOT_A_TARGET', 'There is no base to raid there', 409);
  await assertNotQuit(tx, me.accountId, them?.accountId ?? null, now);
  if (them) {
    // A base in Silent Space is off the galaxy (owner 2026-12-09, `silentSpace.ts`): there is nothing there to raid.
    if (them.silentSince !== null) throw new GameError('NOT_A_TARGET', 'There is no base to raid there', 409);
    if (await clanMates(tx, originPlanetId, targetPlanetId)) throw new GameError('TARGET_CLANMATE', 'That commander is in your clan', 409);
    await assertNotLatelyMates(tx, originPlanetId, targetPlanetId, now);
    await assertNoFriendly(tx, me.accountId, them.accountId, now);
    const avenges = opts.revenge === true ? await openRevenge(tx, me.accountId, them.accountId, now) : null;
    const block = avenges === null ? raidBlock(me, them, now) : null;
    if (block) throw new GameError(REFUSED[block], 'That base cannot be raided now', 409);
    await assertPairOpen(tx, me.accountId, them.accountId, now);
    return avenges;
  }
  if (opts.allowNeutral === false) throw new GameError('NOT_A_TARGET', 'There is no base to raid there', 409);
  const [target] = await tx.select({ kind: planets.kind, tier: neutralPlanetState.tier }).from(planets)
    .leftJoin(neutralPlanetState, eq(neutralPlanetState.planetId, planets.id)).where(eq(planets.id, targetPlanetId));
  // Whether the pirates are there, and still will be, is asked once the flight is timed (`assertPiratesStay`).
  if (target?.kind === 'PIRATE') return null;
  if (target?.kind !== 'NEUTRAL') throw new GameError('NOT_A_TARGET', 'There is no base to raid there', 409);
  if (!neutralOpenTo(neutralKm(asBaseNeutralTier(target.tier)), me.km)) throw new GameError(REFUSED.LOW, 'That base cannot be raided now', 409);
  const [neutral] = await tx.select({ restUntil: v2NeutralBases.restUntil }).from(v2NeutralBases).where(eq(v2NeutralBases.planetId, targetPlanetId));
  if (neutral?.restUntil !== null && neutral !== undefined && neutral.restUntil > now) {
    throw new GameError('TARGET_RESTING', 'That neutral base is recovering', 409, { until: neutral.restUntil.toISOString() });
  }
  return null;
}

/**
 * THE CARGO ROCKET (owner 2026-12-04, L10): each base has one, on its Launch Pad. It flies with every raid, carries
 * the loot home, and must be back before the next raid leaves: out, over the target, or riding home on the return.
 */
export async function assertRocketHome(tx: Tx, originPlanetId: string, now: Date): Promise<void> {
  const [me] = await tx.select({ accountId: v2Bases.accountId, doc: v2Bases.doc }).from(v2Bases).where(eq(v2Bases.planetId, originPlanetId));
  if (!me) throw new GameError('NOT_A_TARGET', 'There is no base to raid from', 409);
  const pad = Math.max(0, ...settleDoc(me.doc, now.getTime()).econ.buildings.filter((b) => b.type === 'LAUNCH_PAD').map((b) => b.level));
  if (pad < 1) throw new GameError('NO_PAD', 'Build a Launch Pad first', 409);
  const raidsOut = tx.select({ missionId: v2Raids.missionId }).from(v2Raids).where(eq(v2Raids.attackerAccountId, me.accountId));
  const [away] = await tx.select({ id: missions.id }).from(missions).where(and(eq(missions.status, 'in_flight'), or(
    and(eq(missions.kind, 'attack'), eq(missions.originPlanetId, originPlanetId)),
    and(eq(missions.kind, 'return'), inArray(missions.parentMissionId, raidsOut)),
  ))).limit(1);
  if (away) throw new GameError('CAPSULE_AWAY', 'The cargo rocket is not home yet', 409);
}

/**
 * ONE ATTACKER AT A TIME (owner 2026-12-08): from the moment a fleet leaves for a world until it is called back or its
 * raid is over, nobody else may launch at that world. The attack stays `in_flight` while the fleet is over the target,
 * so one open, not recalled attack is the whole question. The caller holds the target's lock, so two launches cannot
 * both pass.
 */
export async function assertTargetFree(q: Queryable, targetPlanetId: string): Promise<void> {
  const [busy] = await q.select({ id: missions.id }).from(missions).where(and(
    eq(missions.targetPlanetId, targetPlanetId), eq(missions.kind, 'attack'), eq(missions.status, 'in_flight'), isNull(missions.recalledAt),
  )).limit(1);
  if (busy) throw new GameError('TARGET_UNDER_ATTACK', 'Another commander is already attacking there', 409);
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
