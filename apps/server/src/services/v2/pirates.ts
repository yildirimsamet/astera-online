import { randomInt } from 'node:crypto';
import { and, asc, eq, gte, inArray, isNull, lte, notExists, or, sql } from 'drizzle-orm';
import { BASE_RULESET_VERSION, MULTI_WORLD, generateGalaxy, type Vec3 } from '@astera/rules';
import { PIRATE_STRENGTHS, pirateFleet, pirateName, piratePlace, pirateRoll, type ArmyShip, type PirateStrength } from '@astera/rules/base2d';
import { FORMATIONS, type Formation } from '@astera/rules/siege2d';
import type { Clock } from '../../clock.js';
import type { Db, Queryable, Tx } from '../../db/client.js';
import { missions, planets, seasons, v2Bases, v2PirateFleets } from '../../db/schema.js';
import { publishShard } from '../../stream/bus.js';
import { GameError } from '../planet.js';
import { clearTheSky } from './raids.js';

/**
 * THE PIRATE FLEETS' COMINGS AND GOINGS (owner 2026-12-26, docs/v2-buyume/faz-10-korsan-filosu.md; the rules: `base2d/pirate.ts`).
 * One row waits or stands for each strength of a galaxy, never two, so a server that was down opens at most three, each for
 * its whole stay from then on. Nothing comes before the operator has opened them (`season open-pirates`): an API of an older
 * release cannot fight them. Locks: the world, then the fleet's row, as a raid takes them.
 */
export type PirateRow = typeof v2PirateFleets.$inferSelect;

export const pirateKm = (row: Pick<PirateRow, 'strength' | 'seed'>): number => pirateRoll(row.strength, row.seed).km;
export const pirateFormation = (row: Pick<PirateRow, 'seed'>): Formation => FORMATIONS[row.seed % FORMATIONS.length]!;

const waiting = (seasonId: string, strength: PirateStrength, opensAt: Date): typeof v2PirateFleets.$inferInsert =>
  ({ seasonId, strength, seed: randomInt(0, 2 ** 31 - 1), opensAt });

/** The first three of a galaxy, due now. One that already has a fleet of a strength keeps it. */
async function startPirates(tx: Tx, seasonId: string, now: Date): Promise<PirateStrength[]> {
  const opened = await tx.insert(v2PirateFleets).values(PIRATE_STRENGTHS.map((s) => waiting(seasonId, s, now))).onConflictDoNothing().returning({ strength: v2PirateFleets.strength });
  return opened.map((r) => r.strength);
}

/** A new galaxy has pirates from its first day once the operator has opened them anywhere. */
export async function startPiratesIfOpen(tx: Tx, seasonId: string, now: Date): Promise<void> {
  const [any] = await tx.select({ id: v2PirateFleets.id }).from(v2PirateFleets).limit(1);
  if (any) await startPirates(tx, seasonId, now);
}

/** `season open-pirates`: every live base galaxy gets its three. Safe to run again. Without `apply` it only says which strengths are missing where. */
export async function openPirates(db: Db, clock: Clock, apply: boolean): Promise<{ seasonId: string; opened: PirateStrength[] }[]> {
  const live = await db.select({ id: seasons.id }).from(seasons)
    .where(and(eq(seasons.status, 'live'), gte(seasons.rulesetVersion, BASE_RULESET_VERSION))).orderBy(asc(seasons.startsAt), asc(seasons.id));
  const out: { seasonId: string; opened: PirateStrength[] }[] = [];
  for (const { id } of live) {
    if (apply) out.push({ seasonId: id, opened: await db.transaction((tx) => startPirates(tx, id, clock.now())) });
    else {
      const there = await db.select({ strength: v2PirateFleets.strength }).from(v2PirateFleets).where(and(eq(v2PirateFleets.seasonId, id), inArray(v2PirateFleets.status, ['COMING', 'HERE'])));
      out.push({ seasonId: id, opened: PIRATE_STRENGTHS.filter((s) => !there.some((r) => r.strength === s)) });
    }
  }
  return out;
}

/** What every commander sees of a fleet standing in the galaxy: all of it. The loot is the client's to work out, by the commander's own level (`pirateLoot`). */
export interface PirateView { id: string; name: string; position: Vec3; km: number; ships: ArmyShip[]; formation: Formation; leavesAt: string }

export async function piratesHere(q: Queryable, seasonId: string): Promise<PirateView[]> {
  const rows = await q.select({ fleet: v2PirateFleets, world: { id: planets.id, name: planets.name, x: planets.x, y: planets.y, z: planets.z } })
    .from(v2PirateFleets).innerJoin(planets, eq(planets.id, v2PirateFleets.planetId))
    .where(and(eq(v2PirateFleets.seasonId, seasonId), eq(v2PirateFleets.status, 'HERE'))).orderBy(asc(v2PirateFleets.number));
  return rows.map(({ fleet, world: { id, name, ...position } }) => ({
    id, name, position, km: pirateKm(fleet), ships: fleet.ships, formation: pirateFormation(fleet), leavesAt: fleet.leavesAt!.toISOString(),
  }));
}

/** The fleet at that world, locked. The caller holds the world. */
export async function lockPirates(tx: Tx, planetId: string): Promise<PirateRow> {
  const [row] = await tx.select().from(v2PirateFleets).where(eq(v2PirateFleets.planetId, planetId)).for('update');
  if (!row) throw new Error(`pirate world ${planetId} has no fleet`);
  return row;
}

/** The launch's gate: the fleet is there, and will be when the attack arrives (its whole flight must fit before it leaves). */
export async function assertPiratesStay(q: Queryable, planetId: string, arriveAt: Date): Promise<void> {
  const [row] = await q.select().from(v2PirateFleets).where(eq(v2PirateFleets.planetId, planetId));
  if (row?.status !== 'HERE' || !row.leavesAt) throw new GameError('PIRATES_GONE', 'That pirate fleet has left', 409);
  if (arriveAt > row.leavesAt) throw new GameError('PIRATES_LEAVE_FIRST', 'The pirates will be gone before you arrive', 409, { until: row.leavesAt.toISOString() });
}

/** Beaten, or its time is over: its address is free, its world's row stays for the battles fought there, and the next one of its strength waits. */
export async function closePirates(tx: Tx, row: PirateRow, planetId: string, status: 'BEATEN' | 'GONE', now: Date): Promise<void> {
  await tx.update(v2PirateFleets).set({ status, closedAt: now, ...(status === 'BEATEN' ? { ships: [] } : {}) }).where(eq(v2PirateFleets.id, row.id));
  await tx.update(planets).set({ slotIndex: -row.number }).where(eq(planets.id, planetId));
  await tx.insert(v2PirateFleets).values(waiting(row.seasonId, row.strength, new Date(now.getTime() + pirateRoll(row.strength, row.seed).gapMs)));
  await publishShard(tx, row.seasonId, 'world');
}

async function arrive(tx: Tx, id: string, now: Date): Promise<void> {
  // Seating and the abandoned bases take addresses too: one at a time.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('v2_seat'))`);
  const [row] = await tx.select().from(v2PirateFleets).where(and(eq(v2PirateFleets.id, id), eq(v2PirateFleets.status, 'COMING'))).for('update');
  const [season] = row ? await tx.select({ seed: seasons.seed }).from(seasons).where(eq(seasons.id, row.seasonId)) : [];
  if (!row || !season) return;
  const taken = new Set((await tx.select({ slot: planets.slotIndex }).from(planets).where(eq(planets.seasonId, row.seasonId))).map((r) => r.slot));
  // The commanders' own shell stays free for the ones still to come.
  const free = generateGalaxy(season.seed, MULTI_WORLD.neutralSlotPool).slots.filter((slot) => slot.index >= MULTI_WORLD.capitalSlots && !taken.has(slot.index));
  const commanders = await tx.select({ km: v2Bases.km, x: planets.x, y: planets.y, z: planets.z }).from(v2Bases)
    .innerJoin(planets, eq(planets.id, v2Bases.planetId)).where(and(eq(planets.seasonId, row.seasonId), isNull(v2Bases.silentSince)));
  const slot = piratePlace(free, commanders.map(({ km, ...at }) => ({ km, at })), row.strength, row.seed);
  if (!slot) return;
  const [world] = await tx.insert(planets).values({
    controllerPlayerId: null, seasonId: row.seasonId, kind: 'PIRATE', name: pirateName(row.number), slotIndex: slot.index, x: slot.x, y: slot.y, z: slot.z, lastTickAt: now,
  }).returning({ id: planets.id });
  if (!world) throw new Error('pirate world insert returned nothing');
  const { km, stayMs } = pirateRoll(row.strength, row.seed);
  await tx.update(v2PirateFleets).set({ status: 'HERE', planetId: world.id, leavesAt: new Date(now.getTime() + stayMs), ships: pirateFleet(km, row.seed) }).where(eq(v2PirateFleets.id, id));
  await publishShard(tx, row.seasonId, 'world');
}

/** No attack is on its way in time, waits over the fleet or fights it: a mission stays open through all of that. */
const nobodyThere = (q: Queryable) => notExists(q.select({ id: missions.id }).from(missions).where(and(
  eq(missions.targetPlanetId, v2PirateFleets.planetId), eq(missions.kind, 'attack'), eq(missions.status, 'in_flight'), isNull(missions.recalledAt), lte(missions.arriveAt, v2PirateFleets.leavesAt),
)));

async function leave(tx: Tx, planetId: string, now: Date): Promise<void> {
  // The world first, as a launch takes it: none leaves for a fleet that is going.
  await tx.select({ id: planets.id }).from(planets).where(eq(planets.id, planetId)).for('update');
  const [row] = await tx.select().from(v2PirateFleets)
    .where(and(eq(v2PirateFleets.planetId, planetId), eq(v2PirateFleets.status, 'HERE'), lte(v2PirateFleets.leavesAt, now), nobodyThere(tx))).for('update');
  if (!row) return;
  // Only a flight that got longer after its launch is still in the air here.
  await clearTheSky(tx, planetId, now, 'RESTING');
  await closePirates(tx, row, planetId, 'GONE', now);
}

/** The worker's sweep: who is due comes, and whose time is over leaves, once nobody is over it. */
export async function sweepV2Pirates(db: Db, clock: Clock): Promise<void> {
  const now = clock.now();
  const due = await db.select({ id: v2PirateFleets.id, planetId: v2PirateFleets.planetId }).from(v2PirateFleets)
    .innerJoin(seasons, and(eq(seasons.id, v2PirateFleets.seasonId), eq(seasons.status, 'live')))
    .where(or(
      and(eq(v2PirateFleets.status, 'COMING'), lte(v2PirateFleets.opensAt, now)),
      and(eq(v2PirateFleets.status, 'HERE'), lte(v2PirateFleets.leavesAt, now), nobodyThere(db)),
    )).orderBy(asc(v2PirateFleets.number));
  const failures: unknown[] = [];
  for (const { id, planetId } of due) {
    try { await db.transaction((tx) => (planetId === null ? arrive(tx, id, now) : leave(tx, planetId, now))); }
    catch (error) { failures.push(error); }
  }
  if (failures.length > 0) throw new AggregateError(failures, 'pirate fleets could not come or go');
}
