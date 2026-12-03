import { randomInt } from 'node:crypto';
import { alias } from 'drizzle-orm/pg-core';
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { SHIP_TYPES, type ArmyShip } from '@astera/rules/base2d';
import type { Clock } from '../../clock.js';
import type { Db, Queryable, Tx } from '../../db/client.js';
import { accounts, missions, v2Bases, v2Raids, type V2RaidResult, type V2RaidStatus } from '../../db/schema.js';
import { publish, publishShard } from '../../stream/bus.js';
import { turnMissionHome } from '../movement.js';
import { GameError } from '../planet.js';
import { lockBases, settleRow, type BaseRow } from './base.js';
import { flyHome } from './homecoming.js';
import { OVER_TARGET, protectedAt } from './raidRules.js';
import { resolveRaid } from './resolve.js';
import { armyOf } from './world.js';

/**
 * RAIDS OVER THEIR TARGET (owner 2026-12-03; notebook §11 G2). The flights are the galaxy's own missions; this is
 * what happens between them: the fleet waits in orbit, its commander looks and fights, or it flies home whole. A raid
 * row moves on when its time is due — from a read and from the worker's sweep alike. Locks: both worlds, both base
 * rows, then the raid row.
 */
export type RaidRow = typeof v2Raids.$inferSelect;
/** How long a fleet waits over its target (owner asked 3, agreed to be tuned in play). */
export const ORBIT_MS = 5 * 60_000;
/** Plan §4.3: 30 s to look, 15 s grace, then the fleet turns home unspent. */
export const SCOUT_MS = 45_000;
/** Plan §4.3-5: a live battle is resolved 30 s after the attacker's last word, or 225 s after the first drop. */
export const SILENCE_MS = 30_000;

export interface RaidView {
  id: string;
  missionId: string;
  role: 'ATTACKER' | 'DEFENDER';
  status: V2RaidStatus;
  /** The world it is over. */
  planetId: string;
  opponent: string;
  arrivesAt: string;
  orbitExpiresAt: string;
  /** Someone else is fighting over this base: the clock stands still until they are done. */
  busy: boolean;
  aborted: string | null;
  /** The fight's outcome once it is resolved (both sides see the report). */
  result: V2RaidResult | null;
  /** The attacker's own ships; a defender is not told what is coming. */
  fleet?: ArmyShip[];
}

const attackerAccount = alias(accounts, 'raid_attacker');
const defenderAccount = alias(accounts, 'raid_defender');
const defenderBase = alias(v2Bases, 'raid_base');
const seenRaids = (q: Queryable) => q.select({ raid: v2Raids, attacker: attackerAccount.displayName, defender: defenderAccount.displayName,
  planetId: defenderBase.planetId, fightingId: defenderBase.underAttackRaidId })
  .from(v2Raids).innerJoin(attackerAccount, eq(attackerAccount.id, v2Raids.attackerAccountId))
  .innerJoin(defenderAccount, eq(defenderAccount.id, v2Raids.defenderAccountId))
  .innerJoin(defenderBase, eq(defenderBase.accountId, v2Raids.defenderAccountId));

function viewOf(row: Awaited<ReturnType<typeof seenRaids>>[number], viewer: string): RaidView {
  const { raid } = row;
  const attacker = raid.attackerAccountId === viewer;
  return {
    id: raid.id, missionId: raid.missionId, role: attacker ? 'ATTACKER' : 'DEFENDER', status: raid.status,
    planetId: row.planetId, opponent: attacker ? row.defender : row.attacker,
    arrivesAt: raid.arrivesAt.toISOString(), orbitExpiresAt: raid.orbitExpiresAt.toISOString(),
    busy: row.fightingId !== null && row.fightingId !== raid.id,
    aborted: raid.result?.aborted ?? null,
    result: raid.resolvedAt ? raid.result : null,
    ...(attacker ? { fleet: raid.fleet } : {}),
  };
}

export async function raidView(q: Queryable, raidId: string, viewer: string): Promise<RaidView> {
  const [row] = await seenRaids(q).where(eq(v2Raids.id, raidId));
  if (!row) throw new GameError('NOT_FOUND', 'No such raid', 404);
  return viewOf(row, viewer);
}

/**
 * AN ATTACK REACHES A WORLD THAT CARRIES A BASE: the fleet takes up orbit over it, still a flight of the galaxy, or
 * turns straight home from a base that has come under a shield. True when this arrival was one of these.
 */
export async function openOrbit(tx: Tx, missionId: string, dueAt: Date): Promise<boolean> {
  const [mission] = await tx.select().from(missions).where(and(eq(missions.id, missionId), eq(missions.status, 'in_flight'), eq(missions.kind, 'attack'), lte(missions.arriveAt, dueAt)));
  if (mission?.recalledAt !== null) return false;
  const pair = await tx.select({ accountId: v2Bases.accountId, planetId: v2Bases.planetId }).from(v2Bases)
    .where(inArray(v2Bases.planetId, [mission.originPlanetId, mission.targetPlanetId]));
  const rows = await lockBases(tx, pair.map((p) => p.accountId));
  const atk = rows.find((r) => r.planetId === mission.originPlanetId);
  const def = rows.find((r) => r.planetId === mission.targetPlanetId);
  if (!atk || !def) return false;
  const at = mission.arriveAt;
  const doc = await settleRow(tx, atk, at);
  const ships = SHIP_TYPES.flatMap((ship) => {
    const count = mission.fleet[ship] ?? 0;
    return count > 0 ? [{ ship, count, damage: (mission.damage ?? []).filter((lot) => lot.hull === ship) }] : [];
  });
  const [raid] = await tx.insert(v2Raids).values({
    missionId, attackerAccountId: atk.accountId, defenderAccountId: def.accountId, status: 'ORBIT_READY', seed: randomInt(0, 2 ** 31 - 1),
    fleet: armyOf(doc, ships), arrivesAt: at, orbitExpiresAt: new Date(at.getTime() + ORBIT_MS),
  }).onConflictDoNothing({ target: v2Raids.missionId }).returning();
  if (raid && protectedAt(def, at)) await turnHome(tx, raid, at, 'SHIELDED');
  if (raid) {
    await publishShard(tx, mission.seasonId, 'arrival');
    for (const base of [atk, def]) await publish(tx, base.home.playerId, 'raid');
  }
  return true;
}

/** A raid that ends unfought: every ship flies home from `at`. */
export async function turnHome(tx: Tx, raid: RaidRow, at: Date, aborted: NonNullable<V2RaidResult['aborted']>): Promise<RaidRow> {
  await flyHome(tx, raid.missionId, raid.fleet, at);
  const [next] = await tx.update(v2Raids).set({ status: 'TURNED', result: { aborted } }).where(eq(v2Raids.id, raid.id)).returning();
  if (!next) throw new Error(`raid ${raid.id} vanished under lock`);
  return next;
}

/** A base has come under a shield: every fleet waiting over it or flying at it turns home, nothing lost. */
export async function clearTheSky(tx: Tx, def: BaseRow, now: Date): Promise<void> {
  const waiting = await tx.select().from(v2Raids).where(and(eq(v2Raids.defenderAccountId, def.accountId), eq(v2Raids.status, 'ORBIT_READY')));
  for (const raid of waiting) await turnHome(tx, raid, now, 'SHIELDED');
  const flying = await tx.select().from(missions).where(and(eq(missions.targetPlanetId, def.planetId), eq(missions.kind, 'attack'),
    eq(missions.status, 'in_flight'), isNull(missions.recalledAt), gt(missions.arriveAt, now))).for('update');
  for (const mission of flying) await turnMissionHome(tx, mission, now);
}

export interface LockedRaid { raid: RaidRow; atk: BaseRow; def: BaseRow }

/** Lock a raid with both its bases, moved on through every transition already due. */
export async function lockRaid(tx: Tx, raidId: string, now: Date): Promise<LockedRaid | null> {
  const [seen] = await tx.select().from(v2Raids).where(eq(v2Raids.id, raidId));
  if (!seen) return null;
  const bases = await lockBases(tx, [seen.attackerAccountId, seen.defenderAccountId]);
  const atk = bases.find((b) => b.accountId === seen.attackerAccountId);
  const def = bases.find((b) => b.accountId === seen.defenderAccountId);
  const [raid] = await tx.select().from(v2Raids).where(eq(v2Raids.id, raidId)).for('update');
  if (!raid || !atk || !def) return null;
  return { raid: await advance(tx, { raid, atk, def }, now), atk, def };
}

/** A live battle nobody will add to any more: past its TTL, or 30 s without a word. */
const battleOver = (r: RaidRow, now: Date): boolean =>
  (r.ttlAt !== null && r.ttlAt <= now) || (r.lastHeartbeatAt !== null && r.lastHeartbeatAt.getTime() + SILENCE_MS <= now.getTime());

async function advance(tx: Tx, locked: LockedRaid, now: Date): Promise<RaidRow> {
  const { raid, atk, def } = locked;
  if (raid.status === 'ORBIT_READY' && raid.orbitExpiresAt <= now && def.underAttackRaidId === null) return turnHome(tx, raid, raid.orbitExpiresAt, 'EXPIRED');
  if (raid.status === 'SCOUTING' && raid.scoutedAt && raid.scoutedAt.getTime() + SCOUT_MS <= now.getTime()) {
    const end = new Date(raid.scoutedAt.getTime() + SCOUT_MS);
    await freeDefender(tx, raid, end);
    return turnHome(tx, raid, end, 'EXPIRED');
  }
  if (raid.status === 'ACTIVE' && battleOver(raid, now)) return resolveRaid(tx, { raid, atk, def }, now, null);
  return raid;
}

/** The base is free again (it was locked from the scout on); the fleets still waiting over it get back the time they stood still. */
export async function freeDefender(tx: Tx, raid: RaidRow, at: Date): Promise<void> {
  await tx.update(v2Bases).set({ underAttackRaidId: null }).where(and(eq(v2Bases.accountId, raid.defenderAccountId), eq(v2Bases.underAttackRaidId, raid.id)));
  await giveBackTime(tx, raid, at);
}

export async function giveBackTime(tx: Tx, raid: RaidRow, at: Date): Promise<void> {
  if (!raid.scoutedAt) return;
  const from = raid.scoutedAt.toISOString();
  await tx.update(v2Raids)
    .set({ orbitExpiresAt: sql`${v2Raids.orbitExpiresAt} + (${at.toISOString()}::timestamptz - greatest(${from}::timestamptz, ${v2Raids.arrivesAt}))` })
    .where(and(eq(v2Raids.defenderAccountId, raid.defenderAccountId), eq(v2Raids.status, 'ORBIT_READY'), ne(v2Raids.id, raid.id), lte(v2Raids.arrivesAt, at)));
}

const due = (now: Date) => or(
  and(eq(v2Raids.status, 'ORBIT_READY'), lte(v2Raids.orbitExpiresAt, now)),
  and(eq(v2Raids.status, 'SCOUTING'), lte(v2Raids.scoutedAt, new Date(now.getTime() - SCOUT_MS))),
  and(eq(v2Raids.status, 'ACTIVE'), or(lte(v2Raids.ttlAt, now), lte(v2Raids.lastHeartbeatAt, new Date(now.getTime() - SILENCE_MS)))),
);

/** The worker's sweep: every raid whose next step is due. */
export async function sweepV2Raids(db: Db, clock: Clock, batch = 100): Promise<void> {
  const now = clock.now();
  const ids = await db.select({ id: v2Raids.id }).from(v2Raids).where(due(now)).orderBy(asc(v2Raids.arrivesAt)).limit(batch);
  for (const { id } of ids) await db.transaction((tx) => lockRaid(tx, id, now));
}

const mineBothWays = (accountId: string) => or(eq(v2Raids.attackerAccountId, accountId), eq(v2Raids.defenderAccountId, accountId));

/** Move on every due raid that touches the commander, so a read shows what is already over. */
export async function settleMyRaids(db: Db, accountId: string, clock: Clock): Promise<void> {
  const now = clock.now();
  const ids = await db.select({ id: v2Raids.id }).from(v2Raids).where(and(mineBothWays(accountId), due(now)));
  for (const { id } of ids) await db.transaction((tx) => lockRaid(tx, id, now));
}

/** The raids standing over a target, both ways. */
export async function myRaids(db: Db, accountId: string, clock: Clock): Promise<RaidView[]> {
  await settleMyRaids(db, accountId, clock);
  const rows = await seenRaids(db).where(and(mineBothWays(accountId), inArray(v2Raids.status, OVER_TARGET))).orderBy(asc(v2Raids.arrivesAt));
  return rows.map((r) => viewOf(r, accountId));
}

/** Call the fleet home from over its target, before the fight. */
export async function abortRaid(db: Db, accountId: string, raidId: string, clock: Clock): Promise<RaidView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const locked = await lockRaid(tx, raidId, now);
    if (locked?.raid.attackerAccountId !== accountId) throw new GameError('NOT_FOUND', 'No such raid', 404);
    const { raid } = locked;
    if (raid.status !== 'ORBIT_READY' && raid.status !== 'SCOUTING') throw new GameError('TOO_LATE', 'This raid can no longer turn back', 409);
    if (raid.status === 'SCOUTING') await freeDefender(tx, raid, now);
    await turnHome(tx, raid, now, 'RECALLED');
    return raidView(tx, raidId, accountId);
  });
}

export interface RaidLogEntry extends Omit<RaidView, 'fleet'> { resolvedAt: string }
const LOG_SIZE = 20;

/** The battle log (CoC's attack and defence log): every fought raid touching the commander, newest first. */
export async function raidLog(db: Db, accountId: string, clock: Clock): Promise<RaidLogEntry[]> {
  await settleMyRaids(db, accountId, clock);
  const rows = await seenRaids(db).where(and(mineBothWays(accountId), isNotNull(v2Raids.resolvedAt))).orderBy(desc(v2Raids.resolvedAt)).limit(LOG_SIZE);
  return rows.map((r) => {
    const { fleet: _fleet, ...view } = viewOf(r, accountId);
    return { ...view, resolvedAt: r.raid.resolvedAt!.toISOString() };
  });
}
