import { randomInt } from 'node:crypto';
import { and, asc, desc, eq, inArray, isNotNull, lte, ne, or, sql } from 'drizzle-orm';
import { SHIP_TYPES, landFleet, shipCanFight, storageCapacity, type ArmyShip, type BaseDoc, type ShipType } from '@astera/rules/base2d';
import type { Clock } from '../../clock.js';
import type { Db, Tx } from '../../db/client.js';
import { accounts, v2Bases, v2Raids, type V2RaidResult, type V2RaidStatus } from '../../db/schema.js';
import { GameError } from '../planet.js';
import { lockBases, openBase, settleRow, type BaseRow } from './base.js';
import { resolveRaid } from './resolve.js';

/**
 * v2 RAIDS, FLIGHT PART (plan §4.3; notebook §10.2f). Targets in the attacker's trophy band; a
 * launch that locks the chosen ships into a 1/3/5-minute flight; a 10-minute orbit window; the
 * flight home. The raid row is its own queue: `advanceRaid` moves it on when its time is due,
 * from a read and from the worker sweep alike. Locks: raid row first, then base rows by id.
 */
export type { RaidRow } from './resolve.js';
import type { RaidRow } from './resolve.js';
const MIN = 60_000;
const ORBIT_MS = 10 * MIN;
/** Plan §4.3: 30 s to look, 15 s grace, then the fleet turns home unspent. */
export const SCOUT_MS = 45_000;
/** Plan §4.3-5: a live battle is resolved 30 s after the attacker's last word, or 225 s after the first drop. */
export const SILENCE_MS = 30_000;
const BANDS = [200, 400, 800, Number.POSITIVE_INFINITY];
const MAX_TARGETS = 10;
/** A base whose Command Center is more than this many levels under the attacker's is left alone. */
const KM_REACH = 2;
/** Raids that still hold the attacker: one at a time. */
const UNRESOLVED: V2RaidStatus[] = ['IN_FLIGHT', 'ORBIT_READY', 'SCOUTING', 'ACTIVE'];
export const OPEN: V2RaidStatus[] = [...UNRESOLVED, 'RESOLVED', 'RETURNING'];

/** Plan §4.3-1: the same sector 1 minute, up to two sectors away 3, further 5. */
export function flightSeconds(a: { sectorX: number; sectorY: number }, b: { sectorX: number; sectorY: number }): 60 | 180 | 300 {
  const d = Math.max(Math.abs(a.sectorX - b.sectorX), Math.abs(a.sectorY - b.sectorY));
  return d === 0 ? 60 : d <= 2 ? 180 : 300;
}

export interface RaidTarget { id: string; name: string; km: number; trophies: number; flightSec: number }

/** Bases the attacker may raid now, nearest trophies first; the band widens only while it is empty. Ties break per attacker. */
export async function raidTargets(db: Db, accountId: string, clock: Clock): Promise<RaidTarget[]> {
  const me = await openBase(db, accountId, clock);
  const now = clock.now();
  const open = and(
    eq(v2Bases.galaxy, me.galaxy),
    ne(v2Bases.accountId, accountId),
    sql`${v2Bases.km} >= ${me.km - KM_REACH}`,
    sql`(${v2Bases.shieldUntil} is null or ${v2Bases.shieldUntil} <= ${now.toISOString()}::timestamptz)`,
    sql`(${v2Bases.guardUntil} is null or ${v2Bases.guardUntil} <= ${now.toISOString()}::timestamptz)`,
    sql`${v2Bases.underAttackRaidId} is null`,
  );
  for (const band of BANDS) {
    const near = Number.isFinite(band) ? sql`abs(${v2Bases.trophies} - ${me.trophies}) <= ${band}` : sql`true`;
    const rows = await db.select({ id: v2Bases.accountId, name: accounts.displayName, km: v2Bases.km, trophies: v2Bases.trophies,
      sectorX: v2Bases.sectorX, sectorY: v2Bases.sectorY })
      .from(v2Bases).innerJoin(accounts, eq(accounts.id, v2Bases.accountId))
      .where(and(open, near))
      // Ties (every new base sits at 0) break by a hash of attacker and target: each commander sees
      // their own ten, the same ten each time they look.
      .orderBy(sql`abs(${v2Bases.trophies} - ${me.trophies})`, sql`md5(${accountId}::text || ${v2Bases.accountId}::text)`)
      .limit(MAX_TARGETS);
    if (rows.length > 0) return rows.map((r) => ({ id: r.id, name: r.name, km: r.km, trophies: r.trophies, flightSec: flightSeconds(me, r) }));
  }
  return [];
}

export interface RaidView {
  id: string;
  role: 'ATTACKER' | 'DEFENDER';
  status: V2RaidStatus;
  flightSec: number;
  launchedAt: string;
  arrivesAt: string;
  orbitExpiresAt: string | null;
  returnArrivesAt: string | null;
  aborted: string | null;
  /** The fight's outcome once it is resolved (both sides see the report). */
  result: V2RaidResult | null;
  /** The attacker's own ships; a defender is not told what is coming (intel is Faz 6). */
  fleet?: ArmyShip[];
}

export function raidView(row: RaidRow, viewer: string): RaidView {
  const attacker = row.attackerAccountId === viewer;
  return {
    id: row.id,
    role: attacker ? 'ATTACKER' : 'DEFENDER',
    status: row.status,
    flightSec: row.flightSec,
    launchedAt: row.launchedAt.toISOString(),
    arrivesAt: row.arrivesAt.toISOString(),
    orbitExpiresAt: row.orbitExpiresAt?.toISOString() ?? null,
    returnArrivesAt: row.returnArrivesAt?.toISOString() ?? null,
    aborted: row.result?.aborted ?? null,
    result: row.resolvedAt ? row.result : null,
    ...(attacker ? { fleet: row.fleet } : {}),
  };
}

/** The ships asked for, from those that can fight, least wounded first; null if there are not enough. */
function pickShips(army: readonly ArmyShip[], want: Partial<Record<ShipType, number>>): { fleet: ArmyShip[]; left: ArmyShip[] } | null {
  const taken = new Set<number>();
  for (const ship of SHIP_TYPES) {
    const n = want[ship] ?? 0;
    const ready = army.map((s, i) => ({ s, i })).filter(({ s }) => s.ship === ship && shipCanFight(s))
      .sort((a, b) => a.s.hpLost - b.s.hpLost || a.i - b.i);
    if (ready.length < n) return null;
    for (const { i } of ready.slice(0, n)) taken.add(i);
  }
  return { fleet: army.filter((_, i) => taken.has(i)), left: army.filter((_, i) => !taken.has(i)) };
}

export const protectedAt = (base: Pick<BaseRow, 'shieldUntil' | 'guardUntil'>, at: Date): boolean =>
  (base.shieldUntil !== null && base.shieldUntil > at) || (base.guardUntil !== null && base.guardUntil > at);

export type RaidBlock = 'SELF' | 'LOW' | 'SHIELD' | 'BESIEGED';
/** Why a base of the same galaxy cannot be raided by this commander now; null if it can. Trophies only choose the suggested ones. */
export function raidBlock(me: Pick<BaseRow, 'accountId' | 'km'>, them: Pick<BaseRow, 'accountId' | 'km' | 'shieldUntil' | 'guardUntil' | 'underAttackRaidId'>, now: Date): RaidBlock | null {
  if (me.accountId === them.accountId) return 'SELF';
  if (them.km < me.km - KM_REACH) return 'LOW';
  if (protectedAt(them, now)) return 'SHIELD';
  return them.underAttackRaidId ? 'BESIEGED' : null;
}
const REFUSED: Readonly<Record<RaidBlock, string>> = { SELF: 'NOT_A_TARGET', LOW: 'TARGET_LOW', SHIELD: 'TARGET_SHIELDED', BESIEGED: 'TARGET_BESIEGED' };

export async function launchRaid(db: Db, accountId: string, input: { targetId: string; ships: Partial<Record<ShipType, number>> }, clock: Clock): Promise<RaidView> {
  await openBase(db, accountId, clock);
  return db.transaction(async (tx) => {
    const now = clock.now();
    const rows = await lockBases(tx, [accountId, input.targetId]);
    const me = rows.find((r) => r.accountId === accountId);
    const them = rows.find((r) => r.accountId === input.targetId);
    if (!me || me.galaxy !== them?.galaxy) throw new GameError('NOT_A_TARGET', 'That base cannot be raided now', 409);
    const block = raidBlock(me, them, now);
    if (block) throw new GameError(REFUSED[block], 'That base cannot be raided now', 409);
    const busy = await tx.select({ id: v2Raids.id }).from(v2Raids)
      .where(and(eq(v2Raids.attackerAccountId, accountId), inArray(v2Raids.status, UNRESOLVED))).limit(1);
    if (busy.length > 0) throw new GameError('RAID_IN_PROGRESS', 'Your last raid is not over yet', 409);
    const doc = await settleRow(tx, me, now);
    const picked = pickShips(doc.army, input.ships);
    if (!picked || picked.fleet.length === 0) throw new GameError('NOT_ENOUGH_SHIPS', 'Not enough ships ready to fight', 409);
    await tx.update(v2Bases).set({ doc: { ...doc, army: picked.left }, version: me.version + 1, updatedAt: now })
      .where(eq(v2Bases.accountId, accountId));
    const flightSec = flightSeconds(me, them);
    const [row] = await tx.insert(v2Raids).values({
      attackerAccountId: accountId, defenderAccountId: input.targetId, status: 'IN_FLIGHT', flightSec,
      seed: randomInt(0, 2 ** 31 - 1), fleet: picked.fleet, launchedAt: now, arrivesAt: new Date(now.getTime() + flightSec * 1000),
    }).returning();
    if (!row) throw new Error('raid insert returned nothing');
    return raidView(row, accountId);
  });
}

/** Move a locked raid row on through every transition already due at `now`; returns the new row. */
export async function advanceRaid(tx: Tx, raid: RaidRow, now: Date): Promise<RaidRow> {
  let r = raid;
  const flightMs = r.flightSec * 1000;
  for (;;) {
    let set: Partial<typeof v2Raids.$inferInsert> | null = null;
    if (r.status === 'IN_FLIGHT' && r.arrivesAt <= now) {
      const [them] = await tx.select().from(v2Bases).where(eq(v2Bases.accountId, r.defenderAccountId));
      set = them && protectedAt(them, r.arrivesAt)
        ? { status: 'RETURNING', returnArrivesAt: new Date(r.arrivesAt.getTime() + flightMs), result: { aborted: 'SHIELDED' } }
        : { status: 'ORBIT_READY', orbitExpiresAt: new Date(r.arrivesAt.getTime() + ORBIT_MS) };
    } else if (r.status === 'ORBIT_READY' && r.orbitExpiresAt && r.orbitExpiresAt <= now) {
      set = { status: 'RETURNING', returnArrivesAt: new Date(r.orbitExpiresAt.getTime() + flightMs), result: { aborted: 'EXPIRED' } };
    } else if (r.status === 'SCOUTING' && r.scoutedAt && r.scoutedAt.getTime() + SCOUT_MS <= now.getTime()) {
      const end = new Date(r.scoutedAt.getTime() + SCOUT_MS);
      await releaseDefender(tx, r);
      set = { status: 'RETURNING', returnArrivesAt: new Date(end.getTime() + flightMs), result: { aborted: 'EXPIRED' } };
    } else if (r.status === 'ACTIVE' && battleOver(r, now)) {
      r = await resolveRaid(tx, r, now, null);
      continue;
    } else if (r.status === 'RETURNING' && r.returnArrivesAt && r.returnArrivesAt <= now) {
      const [home] = await lockBases(tx, [r.attackerAccountId]);
      if (home) {
        const doc = withLoot(landFleet(await settleRow(tx, home, now), r.result?.survivors ?? r.fleet), r.result?.loot);
        await tx.update(v2Bases).set({ doc, version: home.version + 1, updatedAt: now }).where(eq(v2Bases.accountId, r.attackerAccountId));
      }
      set = { status: 'COMPLETED' };
    }
    if (!set) return r;
    const [next] = await tx.update(v2Raids).set(set).where(eq(v2Raids.id, r.id)).returning();
    if (!next) return r;
    r = next;
  }
}

const due = (now: Date) => or(
  and(eq(v2Raids.status, 'IN_FLIGHT'), lte(v2Raids.arrivesAt, now)),
  and(eq(v2Raids.status, 'ORBIT_READY'), lte(v2Raids.orbitExpiresAt, now)),
  and(eq(v2Raids.status, 'SCOUTING'), lte(v2Raids.scoutedAt, new Date(now.getTime() - SCOUT_MS))),
  and(eq(v2Raids.status, 'ACTIVE'), or(lte(v2Raids.ttlAt, now), lte(v2Raids.lastHeartbeatAt, new Date(now.getTime() - SILENCE_MS)))),
  and(eq(v2Raids.status, 'RETURNING'), lte(v2Raids.returnArrivesAt, now)),
);

/** A live battle nobody will add to any more: past its TTL, or 30 s without a word. */
export const battleOver = (r: RaidRow, now: Date): boolean =>
  (r.ttlAt !== null && r.ttlAt <= now) || (r.lastHeartbeatAt !== null && r.lastHeartbeatAt.getTime() + SILENCE_MS <= now.getTime());

/** The defender's base is free again (it was locked from the scout on). */
export async function releaseDefender(tx: Tx, r: RaidRow): Promise<void> {
  await tx.update(v2Bases).set({ underAttackRaidId: null }).where(and(eq(v2Bases.accountId, r.defenderAccountId), eq(v2Bases.underAttackRaidId, r.id)));
}

/** Loot lands in storage as far as there is room (CoC: the overflow is lost). */
function withLoot(doc: BaseDoc, loot: Partial<Record<'ALLOY' | 'CRYSTAL' | 'DEUTERIUM', number>> | undefined): BaseDoc {
  if (!loot) return doc;
  const cap = storageCapacity(doc.econ);
  const resources = { ...doc.econ.resources };
  for (const r of ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const) resources[r] = Math.max(resources[r], Math.min(cap[r], resources[r] + (loot[r] ?? 0)));
  return { ...doc, econ: { ...doc.econ, resources } };
}

/** One raid moved on under its row lock; another worker or reader holding it is skipped. */
async function advanceById(db: Db, id: string, now: Date): Promise<RaidRow | null> {
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(v2Raids).where(eq(v2Raids.id, id)).for('update', { skipLocked: true });
    return row ? advanceRaid(tx, row, now) : null;
  });
}

/** The worker's sweep: every raid whose next step is due. Returns how many moved. */
export async function sweepV2Raids(db: Db, clock: Clock, batch = 100): Promise<number> {
  const now = clock.now();
  const ids = await db.select({ id: v2Raids.id }).from(v2Raids).where(due(now)).orderBy(asc(v2Raids.arrivesAt)).limit(batch);
  let moved = 0;
  for (const { id } of ids) if (await advanceById(db, id, now)) moved++;
  return moved;
}

const mineBothWays = (accountId: string) => or(eq(v2Raids.attackerAccountId, accountId), eq(v2Raids.defenderAccountId, accountId));

/** Move on every due raid that touches the commander, so a base read shows ships that are home. */
export async function settleMyRaids(db: Db, accountId: string, clock: Clock): Promise<void> {
  const now = clock.now();
  const dueIds = await db.select({ id: v2Raids.id }).from(v2Raids).where(and(mineBothWays(accountId), due(now)));
  for (const { id } of dueIds) await advanceById(db, id, now);
}

/** The commander's open raids, both ways, each moved on to now first. */
export async function myRaids(db: Db, accountId: string, clock: Clock): Promise<RaidView[]> {
  await settleMyRaids(db, accountId, clock);
  const mine = mineBothWays(accountId);
  const rows = await db.select().from(v2Raids).where(and(mine, inArray(v2Raids.status, OPEN))).orderBy(asc(v2Raids.launchedAt));
  return rows.map((r) => raidView(r, accountId));
}

/** Turn back before the fight (plan §4.3): from the flight it takes as long as was flown, from orbit or scouting a full flight. */
export async function abortRaid(db: Db, accountId: string, raidId: string, clock: Clock): Promise<RaidView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const [found] = await tx.select().from(v2Raids).where(and(eq(v2Raids.id, raidId), eq(v2Raids.attackerAccountId, accountId))).for('update');
    if (!found) throw new GameError('NOT_FOUND', 'No such raid', 404);
    const row = await advanceRaid(tx, found, now);
    const back = row.status === 'IN_FLIGHT' ? now.getTime() - row.launchedAt.getTime()
      : row.status === 'ORBIT_READY' || row.status === 'SCOUTING' ? row.flightSec * 1000 : null;
    if (back === null) throw new GameError('TOO_LATE', 'This raid can no longer turn back', 409);
    if (row.status === 'SCOUTING') await releaseDefender(tx, row);
    const [next] = await tx.update(v2Raids).set({ status: 'RETURNING', returnArrivesAt: new Date(now.getTime() + back), result: { aborted: 'RECALLED' } })
      .where(eq(v2Raids.id, raidId)).returning();
    if (!next) throw new Error('raid vanished under lock');
    return raidView(next, accountId);
  });
}

export interface RaidLogEntry extends Omit<RaidView, 'fleet'> { opponent: string; resolvedAt: string }
const LOG_SIZE = 20;

/** The battle log (CoC's attack and defence log): every fought raid touching the commander, newest first. */
export async function raidLog(db: Db, accountId: string, clock: Clock): Promise<RaidLogEntry[]> {
  await settleMyRaids(db, accountId, clock);
  const rows = await db.select().from(v2Raids).where(and(mineBothWays(accountId), isNotNull(v2Raids.resolvedAt)))
    .orderBy(desc(v2Raids.resolvedAt)).limit(LOG_SIZE);
  const others = [...new Set(rows.map((r) => (r.attackerAccountId === accountId ? r.defenderAccountId : r.attackerAccountId)))];
  const names = others.length === 0 ? [] : await db.select({ id: accounts.id, name: accounts.displayName }).from(accounts).where(inArray(accounts.id, others));
  const nameOf = new Map(names.map((n) => [n.id, n.name]));
  return rows.map((r) => {
    const { fleet: _fleet, ...view } = raidView(r, accountId);
    const other = r.attackerAccountId === accountId ? r.defenderAccountId : r.attackerAccountId;
    return { ...view, opponent: nameOf.get(other) ?? '', resolvedAt: r.resolvedAt!.toISOString() };
  });
}
