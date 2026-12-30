import { randomInt } from 'node:crypto';
import { captureException } from '@sentry/node';
import { alias } from 'drizzle-orm/pg-core';
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lte, ne, or, sql } from 'drizzle-orm';
import type { ShipCosmeticEquipment } from '@astera/rules';
import { ORBIT_MS, SHIP_TYPES, asBaseNeutralTier, equipFleet, settleDoc, withFreeCapsules, type ArmyShip, type BaseNeutralTier, type CapsuleCounts } from '@astera/rules/base2d';
import { capsulesAfter, type BattleCommander } from '@astera/rules/siege2d';
import type { Clock } from '../../clock.js';
import type { Db, Queryable, Tx } from '../../db/client.js';
import { accounts, missions, neutralPlanetState, planets, v2Bases, v2NeutralBases, v2Raids, type V2RaidResult, type V2RaidStatus } from '../../db/schema.js';
import { publish, publishShard } from '../../stream/bus.js';
import { isDatabaseRace } from '../commanderTransfer.js';
import { recordRaidLook } from '../intel.js';
import { turnMissionHome } from '../movement.js';
import { GameError } from '../planet.js';
import { accountCosmeticEquipment } from '../cosmeticEquipment.js';
import { docOf, lockBases, type BaseRow } from './base.js';
import { CALL_OFF_MS, SCOUT_MS, SILENCE_MS, aloneSince, battleOver } from './battleClock.js';
import { flyHome } from './homecoming.js';
import { lockPirates, type PirateRow } from './pirates.js';
import { OVER_TARGET, clanMates, dayFights, openRevenges, protectedAt } from './raidRules.js';
import { resolveRaid } from './resolve.js';
import { orbitOver, scoutOver } from './siege.js';
import { armyOf, readHome } from './world.js';

/**
 * RAIDS OVER THEIR TARGET (owner 2026-12-03; notebook §11 G2). The flights are the galaxy's own missions; this is
 * what happens between them: the fleet waits in orbit, its commander looks and fights, or it attacks on its own or flies home whole. A raid
 * row moves on when its time is due — from a read and from the worker's sweep alike. Locks: both worlds, both base
 * rows (or attacker base + neutral base row), then the raid row.
 */
export type RaidRow = typeof v2Raids.$inferSelect;
export type NeutralBaseRow = typeof v2NeutralBases.$inferSelect;

export interface RaidView {
  id: string;
  missionId: string;
  role: 'ATTACKER' | 'DEFENDER';
  status: V2RaidStatus;
  /** The world it is over. */
  planetId: string;
  opponent: string;
  /** Present and true when the target is nobody's: an abandoned neutral base (G4) or a pirate fleet. */
  neutral?: boolean;
  /** A pirate fleet: a battle on the field alone. An older client reads it as another ownerless target. */
  pirate?: true;
  arrivesAt: string;
  orbitExpiresAt: string;
  /** Someone else is fighting over this base: the clock stands still until they are done. */
  busy: boolean;
  aborted: string | null;
  /** The fight's outcome once it is resolved (both sides see the report). */
  result: V2RaidResult | null;
  /** The fleet attacked on its own (owner 2026-12-26): the attacker's to know, never the defender's. */
  auto?: true;
  /** The attacker takes revenge for a raid (owner 2026-12-26): both of them know, nobody else. */
  revenge?: true;
  /** The attacker's own ships; a defender is not told what is coming. */
  fleet?: ArmyShip[];
  /** The attacker's carried battle capsules; a defender is not told before the fight (G7). */
  capsules?: CapsuleCounts;
  /** The attacker's Commander Ship flying with this raid; hidden from defender until battle. */
  commander?: BattleCommander;
  /** Each side's ship skins, as its commander owns and wears them (owner 2026-12-16): on one raid, never in a list. */
  skins?: RaidSkins;
}
export interface RaidSkins { ATTACK: ShipCosmeticEquipment; DEFENSE: ShipCosmeticEquipment }

/** The skins both commanders wear (a neutral base wears none), checked against what each owns now. */
export async function raidSkins(q: Queryable, raid: Pick<RaidRow, 'attackerAccountId' | 'defenderAccountId'>): Promise<RaidSkins> {
  const looks = await accountCosmeticEquipment(q, [raid.attackerAccountId, ...(raid.defenderAccountId ? [raid.defenderAccountId] : [])]);
  return { ATTACK: looks.get(raid.attackerAccountId)?.SHIP ?? {}, DEFENSE: (raid.defenderAccountId ? looks.get(raid.defenderAccountId)?.SHIP : undefined) ?? {} };
}

const attackerAccount = alias(accounts, 'raid_attacker');
const defenderAccount = alias(accounts, 'raid_defender');
const defenderBase = alias(v2Bases, 'raid_base');
const attackerBase = alias(v2Bases, 'raid_attacker_base');
const targetPlanet = alias(planets, 'raid_target_planet');
const neutralBase = alias(v2NeutralBases, 'raid_neutral');
const seenRaids = (q: Queryable) => q.select({
  raid: v2Raids,
  attacker: attackerAccount.displayName,
  defender: defenderAccount.displayName,
  planetId: missions.targetPlanetId,
  originPlanetId: missions.originPlanetId,
  avengesRaidId: missions.avengesRaidId,
  attackerPlanetId: attackerBase.planetId,
  planetName: targetPlanet.name,
  planetKind: targetPlanet.kind,
  fightingId: defenderBase.underAttackRaidId,
  neutralFightingId: neutralBase.underAttackRaidId,
})
  .from(v2Raids)
  .innerJoin(missions, eq(missions.id, v2Raids.missionId))
  .innerJoin(targetPlanet, eq(targetPlanet.id, missions.targetPlanetId))
  .innerJoin(attackerAccount, eq(attackerAccount.id, v2Raids.attackerAccountId))
  .leftJoin(defenderAccount, eq(defenderAccount.id, v2Raids.defenderAccountId))
  .leftJoin(defenderBase, eq(defenderBase.accountId, v2Raids.defenderAccountId))
  .leftJoin(attackerBase, eq(attackerBase.accountId, v2Raids.attackerAccountId))
  .leftJoin(neutralBase, eq(neutralBase.planetId, missions.targetPlanetId));

/** How the raid ended, as this side may know it: the attacker's rocket is not the defender's to measure. */
export function resultFor(raid: RaidRow, viewer: string): V2RaidResult | null {
  if (!raid.resolvedAt || !raid.result) return null;
  const { hold, ...told } = raid.result;
  return hold && raid.attackerAccountId === viewer ? raid.result : told;
}

function viewOf(row: Awaited<ReturnType<typeof seenRaids>>[number], viewer: string): RaidView {
  const { raid } = row;
  const neutral = raid.defenderAccountId === null;
  const attacker = raid.attackerAccountId === viewer;
  const fightingId = neutral ? row.neutralFightingId : row.fightingId;
  return {
    id: raid.id, missionId: raid.missionId, role: attacker ? 'ATTACKER' : 'DEFENDER', status: raid.status,
    planetId: row.planetId,
    opponent: attacker ? (neutral ? row.planetName : (row.defender ?? row.planetName)) : row.attacker,
    ...(neutral ? { neutral: true } : {}),
    ...(row.planetKind === 'PIRATE' ? { pirate: true as const } : {}),
    arrivesAt: raid.arrivesAt.toISOString(), orbitExpiresAt: raid.orbitExpiresAt.toISOString(),
    busy: fightingId !== null && fightingId !== raid.id,
    aborted: raid.result?.aborted ?? null,
    result: resultFor(raid, viewer),
    ...(attacker && raid.auto ? { auto: true as const } : {}),
    ...(row.avengesRaidId !== null ? { revenge: true as const } : {}),
    ...(attacker ? { fleet: raid.fleet } : {}),
    ...(attacker && raid.capsules && Object.values(raid.capsules).some((n) => n > 0) ? { capsules: raid.capsules } : {}),
    ...(attacker && raid.commander ? { commander: raid.commander } : {}),
  };
}

export async function raidView(q: Queryable, raidId: string, viewer: string): Promise<RaidView> {
  const [row] = await seenRaids(q).where(eq(v2Raids.id, raidId));
  if (!row) throw new GameError('NOT_FOUND', 'No such raid', 404);
  return { ...viewOf(row, viewer), skins: await raidSkins(q, row.raid) };
}

async function lockNeutralRow(tx: Tx, planetId: string, now: Date): Promise<NeutralBaseRow> {
  await tx.insert(v2NeutralBases).values({ planetId, updatedAt: now }).onConflictDoNothing({ target: v2NeutralBases.planetId });
  const [row] = await tx.select().from(v2NeutralBases).where(eq(v2NeutralBases.planetId, planetId)).for('update');
  if (!row) throw new Error(`neutral base ${planetId} vanished under lock`);
  return row;
}

/**
 * AN ATTACK REACHES A WORLD THAT CARRIES A BASE (or a neutral ready base): the fleet takes up orbit over it, still a
 * flight of the galaxy, or turns straight home from a base that has come under a shield (never a revenge, owner 2026-12-26)
 * or is resting. True when this arrival was one of these.
 */
export async function openOrbit(tx: Tx, missionId: string, dueAt: Date): Promise<boolean> {
  const [mission] = await tx.select().from(missions).where(and(eq(missions.id, missionId), eq(missions.status, 'in_flight'), eq(missions.kind, 'attack'), lte(missions.arriveAt, dueAt)));
  if (mission?.recalledAt !== null) return false;
  const pair = await tx.select({ accountId: v2Bases.accountId, planetId: v2Bases.planetId }).from(v2Bases)
    .where(inArray(v2Bases.planetId, [mission.originPlanetId, mission.targetPlanetId]));
  const hasOrigin = pair.some((p) => p.planetId === mission.originPlanetId);
  if (!hasOrigin) return false;
  const hasTargetBase = pair.some((p) => p.planetId === mission.targetPlanetId);
  const at = mission.arriveAt;
  const ships = SHIP_TYPES.flatMap((ship) => {
    const count = mission.fleet[ship] ?? 0;
    return count > 0 ? [{ ship, count, damage: (mission.damage ?? []).filter((lot) => lot.hull === ship) }] : [];
  });

  if (hasTargetBase) {
    const rows = await lockBases(tx, pair.map((p) => p.accountId));
    const atk = rows.find((r) => r.planetId === mission.originPlanetId);
    const def = rows.find((r) => r.planetId === mission.targetPlanetId);
    if (!atk || !def) return false;
    // Only read: the army as it stands now, its parts frozen on (C1). Saving is the next real write's (settleRow books debris gems; B-04).
    const doc = settleDoc(docOf(atk), at.getTime());
    const [raid] = await tx.insert(v2Raids).values({
      missionId, attackerAccountId: atk.accountId, defenderAccountId: def.accountId, status: 'ORBIT_READY', seed: randomInt(0, 2 ** 31 - 1),
      fleet: equipFleet(doc, armyOf(doc, ships)), capsules: withFreeCapsules(mission.battleCapsules ?? {}),
      ...(mission.commander ? { commander: mission.commander } : {}),
      arrivesAt: at, orbitExpiresAt: new Date(at.getTime() + ORBIT_MS),
    }).onConflictDoNothing({ target: v2Raids.missionId }).returning();
    if (raid) {
      if (protectedAt(def, at) && mission.avengesRaidId === null) await turnHome(tx, raid, at, 'SHIELDED');
      else if (await clanMates(tx, atk.planetId, def.planetId)) await turnHome(tx, raid, at, 'CLANMATE');
    }
    if (raid) {
      await publishShard(tx, mission.seasonId, 'arrival');
      for (const base of [atk, def]) await publish(tx, base.home.playerId, 'raid');
    }
    return true;
  }

  const [target] = await tx.select({ id: planets.id, kind: planets.kind }).from(planets).where(eq(planets.id, mission.targetPlanetId));
  if (target?.kind !== 'NEUTRAL' && target?.kind !== 'PIRATE') return false;
  const worldIds = [mission.originPlanetId, mission.targetPlanetId].sort();
  for (const id of worldIds) await tx.select({ id: planets.id }).from(planets).where(eq(planets.id, id)).for('update');
  const originAccountId = pair.find((p) => p.planetId === mission.originPlanetId)!.accountId;
  const [atkRaw] = await tx.select().from(v2Bases).where(eq(v2Bases.accountId, originAccountId)).for('update');
  if (!atkRaw) return false;
  const atk: BaseRow = { ...atkRaw, home: await readHome(tx, atkRaw.planetId) };
  const closed = target.kind === 'PIRATE'
    ? (await lockPirates(tx, target.id)).status !== 'HERE'
    : ((await lockNeutralRow(tx, target.id, at)).restUntil ?? at) > at;
  // Only read: the army as it stands now, its parts frozen on (C1). Saving is the next real write's (settleRow books debris gems; B-04).
  const doc = settleDoc(docOf(atk), at.getTime());
  const [raid] = await tx.insert(v2Raids).values({
    missionId, attackerAccountId: atk.accountId, defenderAccountId: null, status: 'ORBIT_READY', seed: randomInt(0, 2 ** 31 - 1),
    fleet: equipFleet(doc, armyOf(doc, ships)), capsules: withFreeCapsules(mission.battleCapsules ?? {}),
    ...(mission.commander ? { commander: mission.commander } : {}),
    arrivesAt: at, orbitExpiresAt: new Date(at.getTime() + ORBIT_MS),
  }).onConflictDoNothing({ target: v2Raids.missionId }).returning();
  if (raid && closed) await turnHome(tx, raid, at, 'RESTING');
  if (raid) {
    await publishShard(tx, mission.seasonId, 'arrival');
    await publish(tx, atk.home.playerId, 'raid');
  }
  return true;
}

/** Both sides hear that their raid is over: the siren, the log, the shield and the stores follow it (state review 2026-12-23). */
export async function tellSides(tx: Tx, raid: RaidRow): Promise<void> {
  const accounts = raid.defenderAccountId === null ? [raid.attackerAccountId] : [raid.attackerAccountId, raid.defenderAccountId];
  const sides = await tx.select({ playerId: planets.controllerPlayerId }).from(v2Bases)
    .innerJoin(planets, eq(planets.id, v2Bases.planetId)).where(inArray(v2Bases.accountId, accounts));
  for (const { playerId } of sides) if (playerId !== null) await publish(tx, playerId, 'raid');
}

/** A raid that ends unfought: every ship and carried capsule flies home from `at` (the free one is not kept). `at` is when it ended, for the attacker's log. */
export async function turnHome(tx: Tx, raid: RaidRow, at: Date, aborted: NonNullable<V2RaidResult['aborted']>): Promise<RaidRow> {
  await flyHome(tx, raid.missionId, raid.fleet, at, undefined, capsulesAfter(raid.capsules, null));
  const [next] = await tx.update(v2Raids).set({ status: 'TURNED', result: { aborted }, resolvedAt: at }).where(eq(v2Raids.id, raid.id)).returning();
  if (!next) throw new Error(`raid ${raid.id} vanished under lock`);
  await tellSides(tx, next);
  return next;
}

/** The flight that brought this raid takes revenge for another. */
export async function avenges(q: Queryable, raid: Pick<RaidRow, 'missionId'>): Promise<boolean> {
  const [flight] = await q.select({ raidId: missions.avengesRaidId }).from(missions).where(eq(missions.id, raid.missionId));
  return (flight?.raidId ?? null) !== null;
}

/** A base has come under a shield or a neutral base has entered rest: every fleet waiting over it or flying at it turns home, nothing lost; a shield does not turn a revenge. */
export async function clearTheSky(
  tx: Tx,
  targetPlanetId: string,
  now: Date,
  aborted: NonNullable<V2RaidResult['aborted']> = 'SHIELDED',
): Promise<void> {
  const stopped = aborted === 'SHIELDED' ? isNull(missions.avengesRaidId) : undefined;
  const waiting = await tx.select({ raid: v2Raids }).from(v2Raids)
    .innerJoin(missions, eq(missions.id, v2Raids.missionId))
    .where(and(eq(missions.targetPlanetId, targetPlanetId), eq(v2Raids.status, 'ORBIT_READY'), stopped));
  for (const { raid } of waiting) await turnHome(tx, raid, now, aborted);
  const flying = await tx.select().from(missions).where(and(eq(missions.targetPlanetId, targetPlanetId), eq(missions.kind, 'attack'),
    eq(missions.status, 'in_flight'), isNull(missions.recalledAt), gt(missions.arriveAt, now), stopped)).for('update');
  for (const mission of flying) {
    await turnMissionHome(tx, mission, now);
    await publish(tx, mission.ownerPlayerId, 'raid');
  }
}

export interface NeutralTarget {
  kind: 'NEUTRAL';
  planetId: string;
  planetName: string;
  tier: BaseNeutralTier;
  row: NeutralBaseRow;
}
/** A pirate fleet (`pirates.ts`). One attacker at a time flies at a world, so nobody ever waits for another over it. */
export interface PirateTarget { kind: 'PIRATE'; planetId: string; fleet: PirateRow }
export type LockedTarget = { kind: 'PLAYER'; base: BaseRow } | NeutralTarget | PirateTarget;
export interface LockedRaid { raid: RaidRow; atk: BaseRow; target: LockedTarget }

export const targetPlanetIdOf = (target: LockedTarget): string =>
  target.kind === 'PLAYER' ? target.base.planetId : target.planetId;

export const underAttackIdOf = (target: LockedTarget): string | null =>
  target.kind === 'PLAYER' ? target.base.underAttackRaidId : target.kind === 'NEUTRAL' ? target.row.underAttackRaidId : null;

/** Lock a raid with both its worlds and base rows (or neutral row), moved on through every transition already due. */
export async function lockRaid(tx: Tx, raidId: string, now: Date): Promise<LockedRaid | null> {
  const locked = await lockRows(tx, raidId, now);
  return locked && { ...locked, raid: await advance(tx, locked, now) };
}

/** The same locks, with the raid as it stands. */
async function lockRows(tx: Tx, raidId: string, now: Date): Promise<LockedRaid | null> {
  const [seen] = await tx.select({ raid: v2Raids, targetPlanetId: missions.targetPlanetId })
    .from(v2Raids).innerJoin(missions, eq(missions.id, v2Raids.missionId)).where(eq(v2Raids.id, raidId));
  if (!seen) return null;

  if (seen.raid.defenderAccountId !== null) {
    const bases = await lockBases(tx, [seen.raid.attackerAccountId, seen.raid.defenderAccountId]);
    const atk = bases.find((b) => b.accountId === seen.raid.attackerAccountId);
    const def = bases.find((b) => b.accountId === seen.raid.defenderAccountId);
    const [raid] = await tx.select().from(v2Raids).where(eq(v2Raids.id, raidId)).for('update');
    if (!raid || !atk || !def) return null;
    return { raid, atk, target: { kind: 'PLAYER', base: def } };
  }

  const [atkMeta] = await tx.select({ planetId: v2Bases.planetId }).from(v2Bases).where(eq(v2Bases.accountId, seen.raid.attackerAccountId));
  if (!atkMeta) return null;
  const worldIds = [atkMeta.planetId, seen.targetPlanetId].sort();
  for (const id of worldIds) await tx.select({ id: planets.id }).from(planets).where(eq(planets.id, id)).for('update');
  const [atkRaw] = await tx.select().from(v2Bases).where(eq(v2Bases.accountId, seen.raid.attackerAccountId)).for('update');
  if (!atkRaw) return null;
  const atk: BaseRow = { ...atkRaw, home: await readHome(tx, atkRaw.planetId) };
  const [world] = await tx.select({ kind: planets.kind, name: planets.name, tier: neutralPlanetState.tier }).from(planets)
    .leftJoin(neutralPlanetState, eq(neutralPlanetState.planetId, planets.id))
    .where(eq(planets.id, seen.targetPlanetId));
  if (!world) return null;
  const planetId = seen.targetPlanetId;
  const target: LockedTarget = world.kind === 'PIRATE'
    ? { kind: 'PIRATE', planetId, fleet: await lockPirates(tx, planetId) }
    : { kind: 'NEUTRAL', planetId, planetName: world.name, tier: asBaseNeutralTier(world.tier), row: await lockNeutralRow(tx, planetId, now) };
  const [raid] = await tx.select().from(v2Raids).where(eq(v2Raids.id, raidId)).for('update');
  if (!raid) return null;
  return { raid, atk, target };
}

async function advance(tx: Tx, locked: LockedRaid, now: Date): Promise<RaidRow> {
  const { raid, target } = locked;
  if (raid.status === 'ORBIT_READY' && raid.orbitExpiresAt <= now && underAttackIdOf(target) === null) return orbitOver(tx, locked, now);
  if (raid.status === 'SCOUTING' && raid.scoutedAt && raid.scoutedAt.getTime() + SCOUT_MS <= now.getTime()) {
    return scoutOver(tx, locked, new Date(raid.scoutedAt.getTime() + SCOUT_MS), now);
  }
  if (raid.status === 'ACTIVE' && battleOver(raid, now)) return resolveRaid(tx, locked, now, null, aloneSince(raid));
  return raid;
}

/**
 * The raid saw the base: its commander keeps the look (owner 2026-12-26, `recordRaidLook`). It stands on a savepoint of its
 * own: a look that fails is reported and never holds the raid up (owner 2026-12-22).
 */
export async function keepLook(tx: Tx, { raid, target }: Pick<LockedRaid, 'raid' | 'target'>, at: Date): Promise<void> {
  // A pirate fleet has no secrets and is gone tomorrow: there is nothing to keep.
  if (target.kind === 'PIRATE') return;
  try {
    await tx.transaction((look) => recordRaidLook(look, raid.missionId, at));
  } catch (error) {
    captureException(error, { extra: { raidId: raid.id } });
  }
}

/** The base is free again (it was locked from the scout on); the fleets still waiting over it get back the time they stood still. */
export async function freeDefender(tx: Tx, raid: RaidRow, target: LockedTarget, at: Date): Promise<void> {
  if (target.kind === 'PIRATE') return;
  if (target.kind === 'PLAYER') {
    await tx.update(v2Bases).set({ underAttackRaidId: null }).where(and(eq(v2Bases.accountId, target.base.accountId), eq(v2Bases.underAttackRaidId, raid.id)));
  } else {
    await tx.update(v2NeutralBases).set({ underAttackRaidId: null, updatedAt: at }).where(and(eq(v2NeutralBases.planetId, target.planetId), eq(v2NeutralBases.underAttackRaidId, raid.id)));
  }
  await giveBackTime(tx, raid, targetPlanetIdOf(target), at);
}

export async function giveBackTime(tx: Tx, raid: RaidRow, targetPlanetId: string, at: Date): Promise<void> {
  if (!raid.scoutedAt) return;
  const from = raid.scoutedAt.toISOString();
  const targetMissions = tx.select({ id: missions.id }).from(missions).where(eq(missions.targetPlanetId, targetPlanetId));
  await tx.update(v2Raids)
    .set({ orbitExpiresAt: sql`${v2Raids.orbitExpiresAt} + (${at.toISOString()}::timestamptz - greatest(${from}::timestamptz, ${v2Raids.arrivesAt}))` })
    .where(and(inArray(v2Raids.missionId, targetMissions), eq(v2Raids.status, 'ORBIT_READY'), ne(v2Raids.id, raid.id), lte(v2Raids.arrivesAt, at)));
}

const due = (now: Date) => or(
  and(eq(v2Raids.status, 'ORBIT_READY'), lte(v2Raids.orbitExpiresAt, now)),
  and(eq(v2Raids.status, 'SCOUTING'), lte(v2Raids.scoutedAt, new Date(now.getTime() - SCOUT_MS))),
  and(eq(v2Raids.status, 'ACTIVE'), or(lte(v2Raids.ttlAt, now), lte(v2Raids.lastHeartbeatAt, new Date(now.getTime() - SILENCE_MS)))),
);

/** Battles whose failure this process has already reported: the sweep comes back to them several times a second. */
const reported = new Set<string>();

/**
 * MOVE DUE BATTLES ON, EACH ON ITS OWN (owner 2026-12-22). One raid that could not be settled failed every read of both
 * its commanders' bases for seven hours. A battle's failure is reported and stays its own: the caller goes on, the next
 * pass tries again, and a battle that stays stuck is called off. Returns what failed.
 */
export async function settleEach(
  db: Db, ids: readonly { id: string }[], name: 'raidId' | 'mockBattleId', settle: (tx: Tx, id: string) => Promise<unknown>, giveUp: (tx: Tx, id: string) => Promise<void>,
): Promise<unknown[]> {
  const failures: unknown[] = [];
  for (const { id } of ids) {
    try {
      await db.transaction((tx) => settle(tx, id));
    } catch (error) {
      failures.push(error);
      if (!isDatabaseRace(error) && !reported.has(id)) {
        reported.add(id);
        captureException(error, { extra: { [name]: id } });
      }
      await db.transaction((tx) => giveUp(tx, id)).catch((again: unknown) => { failures.push(again); });
    }
  }
  return failures;
}
const settleRaids = (db: Db, ids: readonly { id: string }[], now: Date): Promise<unknown[]> =>
  settleEach(db, ids, 'raidId', (tx, id) => lockRaid(tx, id, now), (tx, id) => callOff(tx, id, now));

/** A battle nobody could settle for a minute counts as unfought: the fleet flies home as it came, the target is free again and nothing is won or lost. */
async function callOff(tx: Tx, raidId: string, now: Date): Promise<void> {
  const locked = await lockRows(tx, raidId, now);
  if (locked?.raid.status !== 'ACTIVE' || !battleOver(locked.raid, new Date(now.getTime() - CALL_OFF_MS))) return;
  await freeDefender(tx, locked.raid, locked.target, now);
  await turnHome(tx, locked.raid, now, 'EXPIRED');
}

/** The worker's sweep: every raid whose next step is due. What failed is thrown once the others have moved on, for the worker's log. */
export async function sweepV2Raids(db: Db, clock: Clock, batch = 100): Promise<void> {
  const now = clock.now();
  const ids = await db.select({ id: v2Raids.id }).from(v2Raids).where(due(now)).orderBy(asc(v2Raids.arrivesAt)).limit(batch);
  const failures = await settleRaids(db, ids, now);
  if (failures.length > 0) throw new AggregateError(failures, 'raids could not be settled');
}

const mineBothWays = (accountId: string) => or(eq(v2Raids.attackerAccountId, accountId), eq(v2Raids.defenderAccountId, accountId));

/** Move on every due raid that touches the commander, so a read shows what is already over. */
export async function settleMyRaids(db: Db, accountId: string, clock: Clock): Promise<void> {
  const now = clock.now();
  const ids = await db.select({ id: v2Raids.id }).from(v2Raids).where(and(mineBothWays(accountId), due(now)));
  await settleRaids(db, ids, now);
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
    const { raid, target } = locked;
    if (raid.status !== 'ORBIT_READY' && raid.status !== 'SCOUTING') throw new GameError('TOO_LATE', 'This raid can no longer turn back', 409);
    if (raid.status === 'SCOUTING') {
      await freeDefender(tx, raid, target, now);
      await keepLook(tx, locked, now);
    }
    await turnHome(tx, raid, now, 'RECALLED');
    return raidView(tx, raidId, accountId);
  });
}

export interface RaidLogEntry extends Omit<RaidView, 'fleet'> {
  resolvedAt: string;
  /** The other side's base, for the way there; null once the raider's base stands somewhere else (owner 2026-12-22, D12-5). */
  opponentPlanetId: string | null;
  /** The attacker's own ships that did not come out of the battle, by type. */
  lost?: ShipCounts;
  /** On the raided commander's own row: until when a fleet of theirs goes past this raider's shield and level (`openRevenges`). */
  revengeUntil?: string;
}
type ShipCounts = Partial<Record<ArmyShip['ship'], number>>;
function shipsLost(raid: RaidRow): ShipCounts {
  const lost: ShipCounts = {};
  for (const s of raid.fleet) lost[s.ship] = (lost[s.ship] ?? 0) + 1;
  for (const s of raid.result?.survivors ?? raid.fleet) lost[s.ship] = (lost[s.ship] ?? 0) - 1;
  return Object.fromEntries(Object.entries(lost).filter(([, n]) => n > 0));
}
const LOG_SIZE = 20;

/** The battle log (CoC's attack and defence log): every fought raid touching the commander, newest first. */
export async function raidLog(db: Db, accountId: string, clock: Clock): Promise<RaidLogEntry[]> {
  await settleMyRaids(db, accountId, clock);
  // An unfought raid (turned home) is the attacker's alone: the defender never fought it (owner 2026-12-21).
  const mine = and(mineBothWays(accountId), isNotNull(v2Raids.resolvedAt), or(eq(v2Raids.status, 'RESOLVED'), eq(v2Raids.attackerAccountId, accountId)));
  const now = clock.now();
  const rights = new Map((await openRevenges(db, accountId, now)).map((r) => [r.raidId, r.until]));
  const newest = db.select({ id: v2Raids.id }).from(v2Raids).where(mine).orderBy(desc(v2Raids.resolvedAt)).limit(LOG_SIZE);
  // The day's own attacks stay past that: the galaxy counts them for the attack key. So do the raids a revenge is open for.
  const rows = await seenRaids(db).where(and(mine, or(inArray(v2Raids.id, newest), dayFights(accountId, now), inArray(v2Raids.id, [...rights.keys()])))).orderBy(desc(v2Raids.resolvedAt));
  return Promise.all(rows.map(async (r) => {
    const { fleet: _fleet, ...view } = viewOf(r, accountId);
    const attacker = view.role === 'ATTACKER';
    const opponentPlanetId = attacker ? r.planetId : r.attackerPlanetId === r.originPlanetId ? r.originPlanetId : null;
    const right = rights.get(r.raid.id);
    // Only where it can be used: a base that still stands there, of somebody who is no clan mate now.
    const revengeUntil = right && opponentPlanetId !== null && !await clanMates(db, r.planetId, opponentPlanetId) ? right.toISOString() : null;
    return {
      ...view, resolvedAt: r.raid.resolvedAt!.toISOString(), opponentPlanetId,
      ...(attacker && view.status === 'RESOLVED' ? { lost: shipsLost(r.raid) } : {}),
      ...(revengeUntil !== null ? { revengeUntil } : {}),
    };
  }));
}
