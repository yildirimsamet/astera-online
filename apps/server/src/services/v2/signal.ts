import { createHmac } from 'node:crypto';
import { and, asc, eq, gt, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { BASE_RULESET_VERSION, baseApplies, distance, fleetCount, prospectorSpeed, seededFrom, type HpDamageLot, type Resources, type Vec3 } from '@astera/rules';
import { SIGNAL, roomForWreck, settleDoc, signalFind, signalKind, signalMinutes, signalPlace, signalShown, wreckScrap, type SignalFind, type SignalShown } from '@astera/rules/base2d';
import { addMinutes, type Clock } from '../../clock.js';
import type { Db, Tx } from '../../db/client.js';
import { planets, players, satellites, seasons, units, unknownSignals, unknownSignalState, v2Bases } from '../../db/schema.js';
import { publish, publishShard } from '../../stream/bus.js';
import { schedule } from '../../worker/queue.js';
import { assertFreeBay } from '../flight.js';
import { takeHomeHealth } from '../homeHealth.js';
import { assertProspectorsRested } from '../mining.js';
import { notify } from '../notifications.js';
import { isPerson } from '../people.js';
import { GameError, assertSeasonOpenThrough, assertWorldOperational, loadLocked, orbitOf, setUnits } from '../planet.js';
import { dockNotice, landHpShips } from '../shipDamage.js';
import { PLANET_LOCATION } from '../unitLocation.js';
import { flightKey, repairSignalClocks } from '../unknownSignal.js';
import { ensureUnknownSignalSchedule, queueUnknownSignalSpawn } from '../unknownSignalSchedule.js';
import { assertOutsideSilentSpace } from '../waitingRoom.js';
import { docOf, lockBases, readBase, settleRow, topLevel } from './base.js';
import { landOnBase } from './homecoming.js';

/**
 * SIGNALS NEAR A BASE (owner 2026-12-26, docs/v2-buyume/faz-09-sinyal.md). They live in the old game's two tables, on its
 * four events. What a signal holds is worked out from its secret seed when it is asked for, and written down
 * (`content`) as the Prospector leaves; the old `outcome` column stays empty, because the galaxy's traffic and an app of
 * before this release both read it.
 */
type Signal = typeof unknownSignals.$inferSelect;
const location = (id: string): string => `unknown-signal:${id}`;
const between = (seed: string, [min, max]: readonly [number, number]): number => min + seededFrom(seed)() * (max - min);
const gone = (): GameError => new GameError('UNKNOWN_SIGNAL_NOT_FOUND', 'That signal no longer exists', 404);

/** Whether this galaxy plays with bases: its signals are these, not the old game's. */
export async function hasBaseSignals(tx: Tx, seasonId: string): Promise<boolean> {
  const [season] = await tx.select({ version: seasons.rulesetVersion }).from(seasons).where(eq(seasons.id, seasonId));
  return season !== undefined && baseApplies(season.version);
}

/**
 * A signal's moment has come: it appears now, whatever the moment was, so a late worker takes nothing from its two
 * hours; the next is counted from here. `skip` only moves the clock on, for an event that failed for good.
 */
export async function resolveSignalSpawn(tx: Tx, playerId: string, dueAt: Date, clock: Clock, skip = false): Promise<void> {
  const now = clock.now();
  // The base before the clock, the order a Radar Station's first level writes them in.
  const [base] = await tx.select({ planetId: v2Bases.planetId, silentSince: v2Bases.silentSince, home: planets, asteroidKey: seasons.asteroidKey }).from(v2Bases)
    .innerJoin(planets, eq(planets.id, v2Bases.planetId)).innerJoin(players, eq(players.id, planets.controllerPlayerId)).innerJoin(seasons, eq(seasons.id, planets.seasonId))
    .where(and(eq(players.id, playerId), isPerson, eq(seasons.status, 'live'))).for('share', { of: v2Bases });
  const [state] = await tx.select().from(unknownSignalState).where(eq(unknownSignalState.playerId, playerId)).for('update');
  if (state?.nextAt?.getTime() !== dueAt.getTime() || dueAt > now) return;
  const sequence = state.sequence + 1;
  // A base in Silent Space hears nothing; the sweep starts its clock again when it is back.
  const nextAt = !base || base.silentSince ? null : addMinutes(now, between(`v2-signal:gap:${state.seasonId}:${playerId}:${String(sequence)}`, SIGNAL.gapMinutes));
  await tx.update(unknownSignalState).set({ sequence, nextAt }).where(eq(unknownSignalState.playerId, playerId));
  await queueUnknownSignalSpawn(tx, { ...state, sequence, nextAt });
  if (!nextAt || !base || skip) return;
  const worlds = await tx.select({ x: planets.x, y: planets.y, z: planets.z }).from(planets).where(and(eq(planets.seasonId, state.seasonId), ne(planets.kind, 'PIRATE')));
  // Keyed, so an id or a place in the sky tells nobody what is there.
  const seedAt = (again: string): string => createHmac('sha256', base.asteroidKey).update(`v2-signal:${state.seasonId}:${playerId}:${String(state.sequence)}${again}`).digest('hex');
  let seed = seedAt('');
  // A base's very first signal always holds something (2026-12-27).
  for (let again = 1; state.sequence === 0 && signalKind(seed) === 'EMPTY'; again++) seed = seedAt(`:${String(again)}`);
  const at = signalPlace(seed, base.home, worlds);
  if (!at) return;
  await tx.update(unknownSignals).set({ status: 'expired' }).where(and(eq(unknownSignals.playerId, playerId), eq(unknownSignals.status, 'open'), lte(unknownSignals.expiresAt, now)));
  const expiresAt = addMinutes(now, SIGNAL.lifetimeMinutes);
  const [signal] = await tx.insert(unknownSignals).values({ playerId, seasonId: state.seasonId, seed, ...at, appearedAt: now, expiresAt })
    .onConflictDoNothing().returning({ id: unknownSignals.id });
  if (!signal) return;
  await schedule(tx, { seasonId: state.seasonId, kind: 'unknown_signal_expire', refId: signal.id, resolveAt: expiresAt, dedupeKey: `unknown-signal:expire:${signal.id}` });
  await publish(tx, playerId, 'private:unknown-signal-spawn');
}

/**
 * The worker's sweep, a bounded number at a time: bases with a Radar Station and no signal clock get one (those that
 * stood before this release, and those back from Silent Space), and a lost event is queued again. Returns how many started.
 */
export async function sweepV2Signals(db: Db, clock: Clock, batch = 250): Promise<number> {
  const now = clock.now();
  const waiting = await db.select({ playerId: players.id, seasonId: planets.seasonId }).from(v2Bases)
    .innerJoin(planets, eq(planets.id, v2Bases.planetId)).innerJoin(players, eq(players.id, planets.controllerPlayerId)).innerJoin(seasons, eq(seasons.id, planets.seasonId))
    .innerJoin(satellites, and(eq(satellites.planetId, planets.id), eq(satellites.type, 'RADAR'), gt(satellites.level, 0)))
    .leftJoin(unknownSignalState, eq(unknownSignalState.playerId, players.id))
    .where(and(eq(seasons.status, 'live'), isPerson, isNull(v2Bases.silentSince), isNull(unknownSignalState.nextAt)))
    .orderBy(asc(players.id)).limit(batch);
  let started = 0;
  if (waiting.length > 0) await db.transaction(async (tx) => {
    for (const { playerId, seasonId } of waiting) {
      if (await ensureUnknownSignalSchedule(tx, playerId, seasonId, now, false, false, SIGNAL.backfillGapMinutes)) { started++; continue; }
      const nextAt = addMinutes(now, between(`v2-signal:again:${playerId}:${now.toISOString()}`, SIGNAL.backfillGapMinutes));
      const [again] = await tx.update(unknownSignalState).set({ nextAt }).where(and(eq(unknownSignalState.playerId, playerId), isNull(unknownSignalState.nextAt))).returning();
      if (again) { await queueUnknownSignalSpawn(tx, again); started++; }
    }
  });
  const live = await db.select({ id: seasons.id }).from(seasons).where(and(eq(seasons.status, 'live'), sql`${seasons.rulesetVersion} >= ${BASE_RULESET_VERSION}`));
  if (live.length > 0) await repairSignalClocks(db, clock, live.map((season) => season.id));
  return started;
}

async function ownSignal(tx: Tx, id: string, playerId: string): Promise<Signal> {
  const [signal] = await tx.select().from(unknownSignals).where(and(eq(unknownSignals.id, id), eq(unknownSignals.playerId, playerId))).for('update');
  if (!signal) throw gone();
  return signal;
}

/** Send the Prospector. The world's lock is taken first, as every flight takes it: of two orders for the one craft, one wins. */
export async function launchSignal(db: Db, accountId: string, id: string, clock: Clock): Promise<{ signalId: string; arriveAt: string }> {
  return db.transaction(async (tx) => {
    const [base] = await tx.select({ planetId: v2Bases.planetId }).from(v2Bases).where(eq(v2Bases.accountId, accountId));
    if (!base) throw gone();
    const origin = await loadLocked(tx, base.planetId, clock);
    assertWorldOperational(origin);
    assertOutsideSilentSpace(origin);
    const signal = await ownSignal(tx, id, origin.playerId);
    if (signal.status === 'expired' || (signal.status === 'open' && signal.expiresAt <= origin.now)) throw new GameError('UNKNOWN_SIGNAL_EXPIRED', 'That signal has faded', 409);
    if (signal.status !== 'open') throw new GameError('UNKNOWN_SIGNAL_TAKEN', 'A Prospector has already gone to this signal', 409);
    const available = origin.homeFleet.PROSPECTOR ?? 0;
    if (available < 1) throw new GameError('NOT_ENOUGH_CRAFT', 'No Prospector at home', 400, { available });
    await assertFreeBay(tx, base.planetId, origin.buildings.CORE, origin.faults);
    await assertProspectorsRested(tx, base.planetId, origin.now, available, 1);
    const speed = prospectorSpeed(origin.orbit, origin.rulesetVersion);
    const minutes = signalMinutes(distance(origin, signal), speed);
    const arriveAt = addMinutes(origin.now, minutes);
    assertSeasonOpenThrough(origin, addMinutes(arriveAt, minutes));
    const [row] = await lockBases(tx, [accountId]);
    if (!row) throw gone();
    const content = signalFind(signal.seed, settleDoc(docOf(row), origin.now.getTime()));

    const damage = await takeHomeHealth(tx, base.planetId, { PROSPECTOR: 1 }, origin.now);
    await setUnits(tx, base.planetId, { ...origin.homeFleet, PROSPECTOR: available - 1 }, PLANET_LOCATION);
    await setUnits(tx, base.planetId, { PROSPECTOR: 1 }, location(id));
    await tx.update(units).set({ damage }).where(and(eq(units.planetId, base.planetId), eq(units.location, location(id))));
    await tx.update(unknownSignals).set({ status: 'outbound', content, originPlanetId: base.planetId, origin: { x: origin.x, y: origin.y, z: origin.z },
      fleet: { PROSPECTOR: 1 }, departAt: origin.now, arriveAt, radiationSettledAt: origin.now }).where(eq(unknownSignals.id, id));
    await schedule(tx, { seasonId: signal.seasonId, kind: 'unknown_signal_arrival', refId: id, resolveAt: arriveAt, dedupeKey: flightKey('arrival', id, arriveAt) });
    await publish(tx, origin.playerId, 'private:unknown-signal');
    await publishShard(tx, signal.seasonId, 'launch');
    return { signalId: id, arriveAt: arriveAt.toISOString() };
  });
}

async function turnHome(tx: Tx, signal: Signal, set: Partial<typeof unknownSignals.$inferInsert>, from: Date, returnAt: Date): Promise<void> {
  await tx.update(unknownSignals).set({ ...set, returnDepartAt: from, returnAt }).where(eq(unknownSignals.id, signal.id));
  await schedule(tx, { seasonId: signal.seasonId, kind: 'unknown_signal_return', refId: signal.id, resolveAt: returnAt, dedupeKey: flightKey('return', signal.id, returnAt) });
  await publish(tx, signal.playerId, 'private:unknown-signal');
}

/** The Prospector is there: its commander is told what it found, and it turns for home. */
export async function resolveSignalArrival(tx: Tx, id: string, clock: Clock): Promise<void> {
  const [signal] = await tx.select().from(unknownSignals).where(eq(unknownSignals.id, id)).for('update');
  if (signal?.status !== 'outbound' || !signal.departAt || !signal.arriveAt || !signal.content || signal.arriveAt > clock.now()) return;
  const returnAt = new Date(2 * signal.arriveAt.getTime() - signal.departAt.getTime());
  await turnHome(tx, signal, { status: 'returning' }, signal.arriveAt, returnAt);
  await notify(tx, { playerId: signal.playerId, kind: 'unknown_signal_result', refId: id, at: signal.arriveAt,
    payload: { signalId: id, find: signal.content, returnAt: returnAt.toISOString() } });
  await publishShard(tx, signal.seasonId, 'arrival');
}

export async function recallSignal(db: Db, accountId: string, id: string, clock: Clock): Promise<{ signalId: string; returnAt: string }> {
  return db.transaction(async (tx) => {
    const [me] = await tx.select({ playerId: planets.controllerPlayerId }).from(v2Bases).innerJoin(planets, eq(planets.id, v2Bases.planetId)).where(eq(v2Bases.accountId, accountId));
    if (!me?.playerId) throw gone();
    const signal = await ownSignal(tx, id, me.playerId);
    const now = clock.now();
    if (signal.status !== 'outbound' || !signal.origin || !signal.departAt || !signal.arriveAt || signal.arriveAt <= now) {
      throw new GameError('NOT_RECALLABLE', 'That flight cannot be called back', 409);
    }
    // At least a moment, or the turn would not tell where the signal stands (`placeOf`).
    const flown = Math.max(1, now.getTime() - signal.departAt.getTime());
    const part = flown / (signal.arriveAt.getTime() - signal.departAt.getTime());
    const { origin } = signal;
    const turn = { x: origin.x + (signal.x - origin.x) * part, y: origin.y + (signal.y - origin.y) * part, z: origin.z + (signal.z - origin.z) * part };
    const returnAt = new Date(now.getTime() + flown);
    await turnHome(tx, signal, { status: 'recalled', recalledAt: now, ...turn }, now, returnAt);
    await publishShard(tx, signal.seasonId, 'launch');
    return { signalId: id, returnAt: returnAt.toISOString() };
  });
}

/** Where a signal stands. A recall wrote the Prospector's turn over it (others see the flight by that): it lies on along the same line. */
function placeOf({ x, y, z, origin, departAt, arriveAt, returnDepartAt, returnAt }: Signal): Vec3 {
  if (!origin || !departAt || !arriveAt || !returnDepartAt || !returnAt) return { x, y, z };
  const whole = (arriveAt.getTime() - departAt.getTime()) / (returnAt.getTime() - returnDepartAt.getTime());
  return { x: origin.x + (x - origin.x) * whole, y: origin.y + (y - origin.y) * whole, z: origin.z + (z - origin.z) * whole };
}

/**
 * The Prospector was called back and is home (2026-12-29): the signal is there to be flown to again while its time runs and
 * no other one stands. Its expiry is still in the queue. What it holds is read anew as the next flight leaves.
 */
async function standsAgain(tx: Tx, signal: Signal, now: Date): Promise<boolean> {
  if (signal.status !== 'recalled' || signal.expiresAt <= now) return false;
  // The clock a new signal appears under, so none does meanwhile.
  await tx.select({ id: unknownSignalState.playerId }).from(unknownSignalState).where(eq(unknownSignalState.playerId, signal.playerId)).for('update');
  const [other] = await tx.select({ id: unknownSignals.id }).from(unknownSignals).where(and(eq(unknownSignals.playerId, signal.playerId), eq(unknownSignals.status, 'open')));
  if (other) return false;
  await tx.update(unknownSignals).set({ ...placeOf(signal), status: 'open', content: null, originPlanetId: null, origin: null, fleet: null, departAt: null, arriveAt: null,
    returnDepartAt: null, returnAt: null, recalledAt: null, radiationSettledAt: null }).where(eq(unknownSignals.id, signal.id));
  return true;
}

const NOTHING: Resources = { alloy: 0, crystal: 0, deuterium: 0 };

/** The Prospector is home, with what it found unless it was called back. */
export async function resolveSignalReturn(tx: Tx, id: string, clock: Clock): Promise<void> {
  const [flight] = await tx.select().from(unknownSignals).where(eq(unknownSignals.id, id));
  if (!flight?.originPlanetId) return;
  const planetId = flight.originPlanetId;
  const planet = await loadLocked(tx, planetId, clock, { requireLive: false });
  const signal = await ownSignal(tx, id, flight.playerId);
  if ((signal.status !== 'returning' && signal.status !== 'recalled') || !signal.returnAt || signal.returnAt > planet.now) return;
  const find: SignalFind | null = signal.status === 'returning' ? signal.content : null;

  let loot = NOTHING;
  let derelict: HpDamageLot | null = null;
  let scrapped = false;
  if (find?.kind === 'CARGO') loot = { ...NOTHING, alloy: find.alloy, crystal: find.crystal };
  if (find?.kind === 'FUEL') loot = { ...NOTHING, deuterium: find.deuterium };
  if (find?.kind === 'WRECK') {
    const [base] = await tx.select({ accountId: v2Bases.accountId }).from(v2Bases).where(eq(v2Bases.planetId, planetId));
    const [row] = base ? await lockBases(tx, [base.accountId]) : [];
    if (!row) throw new Error(`no base on ${planetId} to land on`);
    const doc = await settleRow(tx, row, planet.now);
    scrapped = !roomForWreck(doc, find.ship);
    if (scrapped) loot = wreckScrap(doc, find.ship);
    else derelict = { hull: find.ship, count: 1, damageBp: find.damageBp };
  }
  const landed = await landOnBase(tx, planetId, derelict ? { [derelict.hull]: 1 } : {}, derelict ? [derelict] : null, loot, planet.now);

  const craft = await tx.select({ damage: units.damage }).from(units).where(and(eq(units.planetId, planetId), eq(units.location, location(id))));
  await tx.delete(units).where(and(eq(units.planetId, planetId), eq(units.location, location(id))));
  const fleet = signal.fleet ?? {};
  const report = await landHpShips(tx, { planetId, ownerPlayerId: signal.playerId, fleet, damage: craft.flatMap((row) => row.damage), at: planet.now });
  const again = await standsAgain(tx, signal, planet.now);
  if (!again) await tx.update(unknownSignals).set({ status: 'done', deliveredAt: signal.returnAt }).where(eq(unknownSignals.id, id));
  const wasted = loot.alloy + loot.crystal + loot.deuterium - landed.alloy - landed.crystal - landed.deuterium;
  // Worded as a mining flight's, not a raid's: an app of before signals reads the raid's words out of any trip it does not know.
  // One signal is told home once (`refId`), and that is kept for the flight that ends it.
  await notify(tx, { playerId: signal.playerId, kind: 'fleet_returned', refId: again ? null : id, at: signal.returnAt, payload: {
    trip: 'signal', craft: fleetCount(fleet), ...landed,
    ...(wasted > 0 ? { wasted } : {}), ...(signal.recalledAt ? { recalled: true } : {}),
    ...(find?.kind === 'WRECK' ? { wreck: find.ship, ...(scrapped ? { scrapped: true } : {}) } : {}), ...dockNotice(report) } });
  await publish(tx, signal.playerId, 'private:unknown-signal');
  await publishShard(tx, signal.seasonId, 'arrival');
}

export interface SignalView extends SignalShown {
  id: string;
  at: Vec3;
  status: 'open' | 'outbound' | 'returning' | 'recalled';
  appearedAt: string;
  expiresAt: string;
  /** One way, from this base. */
  minutes: number;
  departAt?: string;
  arriveAt?: string;
  returnAt?: string;
}
/** The Radar Station's level, and the commander's own signals: open ones and those the Prospector is flying for. */
export interface SignalsView { radar: number; signals: SignalView[] }

/** Read against the radar as it stands this moment, so a level more clears an open signal up at once. */
export async function signalsOf(db: Db, accountId: string, clock: Clock): Promise<SignalsView> {
  const row = await readBase(db, accountId);
  if (!row) return { radar: 0, signals: [] };
  const now = clock.now();
  const doc = settleDoc(docOf(row), now.getTime());
  const radar = topLevel(doc.econ.buildings, 'RADAR_STATION');
  const [home] = await db.select({ x: planets.x, y: planets.y, z: planets.z, rulesetVersion: seasons.rulesetVersion }).from(planets)
    .innerJoin(seasons, eq(seasons.id, planets.seasonId)).where(eq(planets.id, row.planetId));
  if (!home) return { radar, signals: [] };
  const speed = prospectorSpeed(await orbitOf(db, row.planetId), home.rulesetVersion);
  const found = await db.select().from(unknownSignals).where(and(eq(unknownSignals.playerId, row.home.playerId), or(
    and(eq(unknownSignals.status, 'open'), gt(unknownSignals.expiresAt, now)), inArray(unknownSignals.status, ['outbound', 'returning', 'recalled']))))
    .orderBy(asc(unknownSignals.appearedAt));
  return { radar, signals: found.flatMap((signal): SignalView[] => {
    const { status } = signal;
    if (status !== 'open' && status !== 'outbound' && status !== 'returning' && status !== 'recalled') return [];
    // Called back, it found nothing: there is no more to say of it.
    const shown = status === 'recalled' ? {} : signalShown(signal.content ?? signalFind(signal.seed, doc), status === 'returning' ? SIGNAL.amountFrom : radar);
    return [{ id: signal.id, at: { x: signal.x, y: signal.y, z: signal.z }, status, appearedAt: signal.appearedAt.toISOString(), expiresAt: signal.expiresAt.toISOString(),
      minutes: signalMinutes(distance(home, signal), speed), ...shown,
      ...(signal.departAt ? { departAt: signal.departAt.toISOString() } : {}), ...(signal.arriveAt ? { arriveAt: signal.arriveAt.toISOString() } : {}),
      ...(signal.returnAt ? { returnAt: signal.returnAt.toISOString() } : {}) }];
  }) };
}
