import { planPlanetReturn } from './returnPlanning.js';
import { refreshPlanetAegis } from './planetAegis.js';
import { commandProvenance } from './commandOrigin.js';
import { recordPlayerLegacyFact } from './legacyEvents.js';
import { recordLegacyActivity } from './legacy.js';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import {
  BUILD,
  BUILDING_IDS,
  HULLS,
  INSTRUMENT_IDS,
  RESEARCH_PROJECTS,
  RESEARCH_PROJECT_IDS,
  SATELLITE_IDS,
  cancelRefund,
  coreTier,
  hashSeed,
  investedInInstrument,
  satelliteSlots,
  type BuildQueueId,
  type BuildingId,
  type BuildingLevels,
  type Fleet,
  type HullId,
  type InstrumentId,
  type InstrumentLevels,
  type ResearchProjectId,
  type Resources,
  type SatelliteId,
} from '@astera/rules';
import type { Clock } from '../clock.js';
import type { Db, Tx } from '../db/client.js';
import {
  buildOrders,
  moons,
  playerResearch,
  planets,
  satellites,
  scheduledEvents,
  shipDamageLots,
  type BuildOrderKind,
} from '../db/schema.js';
import { publishShard } from '../stream/bus.js';
import {
  recheckRadarLegsForWorld,
  wakeInboundRadarWarnings,
  wakeStrategicInterceptions,
} from './radar.js';
import { schedule } from '../worker/queue.js';
import { armFaults } from './faults.js';
import { stopUnknownSignalSchedule } from './unknownSignalSchedule.js';
import { publicPlanetIdentity, recordGalaxyEvent } from './chronicle.js';
import {
  GameError,
  addUnits,
  assertWorldOperational,
  loadLocked,
  refreshWealth,
  saveResources,
  setBuildingLevel,
  totalUnitsOf,
  withPlanetLock,
  type LockedPlanet,
} from './planet.js';
import { loadPlanetViewData, buildPlanetResult, type PlanetView } from './planetView.js';
import { markProgress } from './waitingRoom.js';
import { researchLevels } from './researchState.js';
import { landHpShips, releaseRepairedLots } from './shipDamage.js';
import { refreshSensorEpoch } from './sensorHistory.js';

type BuildOrder = typeof buildOrders.$inferSelect;

const BUILDINGS = new Set<string>(BUILDING_IDS);
const INSTRUMENTS = new Set<string>(INSTRUMENT_IDS);
const SATELLITES = new Set<string>(SATELLITE_IDS);
const RESEARCH = new Set<string>(RESEARCH_PROJECT_IDS);

const isBuilding = (value: string): value is BuildingId => BUILDINGS.has(value);
const isHull = (value: string): value is HullId => Object.hasOwn(HULLS, value);
const isInstrument = (value: string): value is InstrumentId => INSTRUMENTS.has(value);
const isSatellite = (value: string): value is SatelliteId => SATELLITES.has(value);
const isResearch = (value: string): value is ResearchProjectId => RESEARCH.has(value);

export interface ProjectedBuildState {
  buildings: BuildingLevels;
  instruments: InstrumentLevels;
  /** Every installed or earlier-queued satellite, in physical slot order. */
  orbit: SatelliteId[];
  /** Only the prefix whose slots the projected Core has opened. */
  effectiveOrbit: SatelliteId[];
  /**
   * Levels, not a set. T7: a project can now be a ladder, and "have I got it" is
   * the wrong question to ask about one. A missing entry is level 0.
   */
  research: Map<ResearchProjectId, number>;
  units: Fleet;
}

export interface BuildQueueContext {
  queue: BuildQueueId;
  orders: BuildOrder[];
  projected: ProjectedBuildState;
}

/**
 * Read the state a new order will inherit.
 *
 * Only orders in THIS queue are ahead of the new one. The two queues run in
 * parallel, so a Shipyard still building in CONSTRUCTION cannot honestly unlock a
 * hull that may finish first in YARD. Within one queue, however, projected gates
 * are the point: Core 1→2 may be followed immediately by Refinery 1→2.
 */
export async function buildQueueContext(
  tx: Tx,
  planet: LockedPlanet,
  queue: BuildQueueId,
): Promise<BuildQueueContext> {
  const orders = await tx
    .select()
    .from(buildOrders)
    .where(and(
      eq(buildOrders.planetId, planet.planetId),
      eq(buildOrders.queue, queue),
      eq(buildOrders.status, 'BUILDING'),
    ))
    .orderBy(asc(buildOrders.slot));

  if (orders.length >= BUILD.queueDepth) {
    throw new GameError('QUEUE_FULL', `The ${queue.toLowerCase()} queue is full`, 409, {
      queue,
      max: BUILD.queueDepth,
    });
  }
  if (orders.some((order, index) => order.slot !== index)) {
    throw new Error(`build queue ${planet.planetId}/${queue} is not compact`);
  }
  if (orders[0] && orders[0].readyAt <= planet.now) {
    throw new GameError('QUEUE_SETTLING', 'The completed order is settling now', 409, { queue });
  }

  const [research, units] = await Promise.all([
    researchLevels(tx, planet.playerId),
    totalUnitsOf(tx, planet.planetId),
  ]);
  const projected: ProjectedBuildState = {
    buildings: { ...planet.buildings },
    instruments: { ...planet.instruments },
    orbit: [...planet.storedOrbit],
    effectiveOrbit: [...planet.orbit],
    research,
    units,
  };

  for (const order of orders) projectOrder(projected, order);
  return { queue, orders, projected };
}

function projectOrder(state: ProjectedBuildState, order: BuildOrder): void {
  switch (order.kind) {
    case 'BUILDING':
      if (isBuilding(order.subject)) {
        state.buildings[order.subject] += 1;
        if (order.subject === 'CORE') projectEffectiveOrbit(state);
      }
      return;
    case 'HULL':
      if (isHull(order.subject)) {
        state.units[order.subject] = (state.units[order.subject] ?? 0) + order.count;
      }
      return;
    case 'INSTRUMENT':
      if (isInstrument(order.subject)) {
        state.instruments[order.subject] = (state.instruments[order.subject] ?? 0) + 1;
      }
      return;
    case 'SATELLITE':
      if (isSatellite(order.subject) && !state.orbit.includes(order.subject)) {
        state.orbit.push(order.subject);
        projectEffectiveOrbit(state);
      }
      return;
    case 'RESEARCH':
      /*
        THE ORDER'S `count` IS ITS TARGET LEVEL. T7.

        Chosen over encoding the level into `subject` so that `isResearch` and the
        prerequisite walk below keep reading a plain project id, and so the
        `count > 0` constraint the table already carries is satisfied by
        construction — a target level is never zero. Every project is maxLevel 1
        today, so every research order carries a 1.
      */
      if (isResearch(order.subject)) {
        state.research.set(
          order.subject,
          Math.max(state.research.get(order.subject) ?? 0, order.count),
        );
      }
  }
}

/** A Core owns a prefix of physical orbit slots; damage never reorders hardware. */
function projectEffectiveOrbit(state: ProjectedBuildState): void {
  state.effectiveOrbit = state.orbit.slice(0, satelliteSlots(state.buildings.CORE));
}

/**
 * Whether removing an earlier commitment would change what a later one means.
 *
 * A build row deliberately stores the subject rather than a target level. Its
 * meaning therefore comes from every order ahead of it: two queued Core orders
 * mean L1→L2 and L2→L3, not two interchangeable "+1" writes. Core also prices
 * the duration of every later CONSTRUCTION order. The remaining relationships
 * are the gates which can be supplied by an earlier order in that same queue.
 *
 * Player cancellation refuses to cut such a dependency out from under the tail.
 * A system abandonment cannot refuse, so it uses the same predicate to fail and
 * fully refund the affected tail as well.
 */
function dependsOnEarlier(later: BuildOrder, earlier: BuildOrder): boolean {
  if (later.queue !== earlier.queue || later.slot <= earlier.slot) return false;
  if (earlier.queue === 'YARD') return false;

  if (earlier.kind === 'BUILDING') {
    // Core is both a gate and the throughput input for everything behind it.
    if (earlier.subject === 'CORE') return true;
    return later.kind === 'BUILDING' && later.subject === earlier.subject;
  }
  if (earlier.kind === 'INSTRUMENT') {
    return later.kind === 'INSTRUMENT' && later.subject === earlier.subject;
  }
  if (earlier.kind === 'SATELLITE' && earlier.subject === 'UPLINK') {
    return later.kind === 'INSTRUMENT'
      && (later.subject === 'TELESCOPE' || later.subject === 'RADAR');
  }
  if (earlier.kind === 'RESEARCH' && later.kind === 'RESEARCH' && isResearch(later.subject)) {
    /*
      A HIGHER RUNG OF THE SAME LADDER DEPENDS ON THE ONE BELOW IT.

      Not through `prerequisite` — a ladder rung has none, it depends on itself one
      step down — so this walk could not see it. That was harmless only while both
      orders were stamped with rung one; now that each carries the rung it buys, a
      surviving upper order would write `GREATEST(level, 2)` for a commander who had
      just been refunded rung one. A free rung, produced by a cancellation.
    */
    if (later.subject === earlier.subject && later.count > earlier.count) return true;
    let prerequisite = RESEARCH_PROJECTS[later.subject].prerequisite;
    while (prerequisite !== null) {
      if (prerequisite === earlier.subject) return true;
      prerequisite = RESEARCH_PROJECTS[prerequisite].prerequisite;
    }
  }
  return false;
}

/** Includes transitive dependants: removing Isotope also removes Dense, then its children. */
function dependentTail(queue: readonly BuildOrder[], removed: BuildOrder): BuildOrder[] {
  const affected: BuildOrder[] = [removed];
  for (const candidate of queue) {
    if (affected.some((earlier) => dependsOnEarlier(candidate, earlier))) affected.push(candidate);
  }
  return affected.slice(1);
}

export interface NewBuildOrder {
  kind: BuildOrderKind;
  subject: string;
  count: number;
  cost: Resources;
  minutes: number;
}

/** Commit resources and schedule one completion in the transaction holding the planet lock. */
export async function placeBuildOrder(
  tx: Tx,
  planet: LockedPlanet,
  context: BuildQueueContext,
  input: NewBuildOrder,
): Promise<BuildOrder> {
  if (context.orders.length >= BUILD.queueDepth) {
    throw new GameError('QUEUE_FULL', `The ${context.queue.toLowerCase()} queue is full`, 409, {
      queue: context.queue,
      max: BUILD.queueDepth,
    });
  }
  if (!Number.isInteger(input.count) || input.count < 1) {
    throw new GameError('BAD_COUNT', 'Count must be a positive integer');
  }
  // Zero is the five-minute rule's instant upgrade (`upgradeOrderMinutes`); nothing else may ask for it.
  if (!Number.isFinite(input.minutes) || input.minutes < 0) {
    throw new Error(`invalid build duration for ${input.kind}/${input.subject}`);
  }
  if (
    planet.alloy < input.cost.alloy
    || planet.crystal < input.cost.crystal
    || planet.deuterium < input.cost.deuterium
  ) {
    throw new GameError('INSUFFICIENT_RESOURCES', 'Not enough resources');
  }

  /*
    AN INSTANT ORDER ON A FREE QUEUE IS DONE IN THIS TRANSACTION (owner, 2026-11-20). Behind another
    order it keeps the one-second floor every order has, so no two completions share an instant and
    the worker still applies them in queue order.
  */
  const instant = input.minutes === 0 && context.orders.length === 0;
  const durationSeconds = instant ? 0 : Math.max(1, Math.ceil(input.minutes * 60));
  const startedAt = context.orders.at(-1)?.readyAt ?? planet.now;
  const readyAt = new Date(startedAt.getTime() + durationSeconds * 1_000);
  // The freeze event owns the deadline itself. Equality would leave two due
  // events whose UUID ordering decides whether the purchase completes or is
  // frozen first, so a build must finish strictly before the boundary.
  if (readyAt >= planet.seasonEndsAt) {
    throw new GameError(
      'SEASON_ENDS_BEFORE_BUILD',
      'That order cannot finish before the season ends',
      409,
      { endsAt: planet.seasonEndsAt.toISOString() },
    );
  }

  planet.alloy -= input.cost.alloy;
  planet.crystal -= input.cost.crystal;
  planet.deuterium -= input.cost.deuterium;
  await saveResources(tx, planet.planetId, {
    alloy: planet.alloy,
    crystal: planet.crystal,
    deuterium: planet.deuterium,
  });

  const [order] = await tx
    .insert(buildOrders)
    .values({
      ...commandProvenance(planet.now, planet.playerId, planet.seasonId),
      planetId: planet.planetId,
      queue: context.queue,
      slot: context.orders.length,
      kind: input.kind,
      subject: input.subject,
      count: input.count,
      status: instant ? 'COMPLETED' : 'BUILDING',
      startedAt,
      readyAt,
      remainingSeconds: durationSeconds,
      cost: input.cost,
    })
    .returning();
  if (!order) throw new Error('build order insert returned no row');

  if (instant) {
    await finishOrder(tx, planet, order);
  } else {
    await schedule(tx, {
      seasonId: planet.seasonId,
      kind: 'build_complete',
      refId: order.id,
      payload: { expectedReadyAt: readyAt.toISOString() },
      resolveAt: readyAt,
    });
  }
  await refreshWealth(tx, planet);
  // D212: building, ship, defence, instrument and satellite orders keep a commander home; a repair does not.
  if (input.kind !== 'REPAIR') await markProgress(tx, planet.playerId, planet.now);
  else await recordLegacyActivity(tx, planet.playerId, planet.now);
  await planPlanetReturn(tx, planet);
  return order;
}

export interface CancelBuildResult {
  orderId: string;
  refund: Resources;
  planet: PlanetView;
}

/** Player choice: remove one order, return half, and pull everything behind it forward. */
export async function cancelBuildOrder(
  db: Db,
  planetId: string,
  orderId: string,
  clock: Clock,
  expectedPlayerId?: string,
): Promise<CancelBuildResult> {
  return withPlanetLock(db, planetId, clock, async (tx, planet) => {
    assertWorldOperational(planet);
    const active = await activeQueue(tx, planetId);
    const order = active.find((candidate) => candidate.id === orderId);
    if (!order) throw new GameError('BUILD_ORDER_NOT_FOUND', 'No active build order by that id', 404);
    if (order.readyAt <= planet.now) {
      throw new GameError('BUILD_ORDER_FINISHED', 'That order has already finished', 409);
    }
    const sameQueue = active.filter((candidate) => candidate.queue === order.queue);
    const dependants = dependentTail(sameQueue, order);
    if (dependants.length > 0) {
      throw new GameError(
        'BUILD_ORDER_HAS_DEPENDENTS',
        'Cancel the dependent orders behind this one first',
        409,
        { count: dependants.length },
      );
    }
    const head = active.find((candidate) => candidate.queue === order.queue);
    const refund = cancelRefund(order.cost);

    await tx
      .update(buildOrders)
      .set({ status: 'CANCELLED' })
      .where(and(eq(buildOrders.id, order.id), eq(buildOrders.status, 'BUILDING')));
    await tx
      .update(scheduledEvents)
      .set({ status: 'done', claimedAt: null })
      .where(and(
        eq(scheduledEvents.kind, 'build_complete'),
        eq(scheduledEvents.refId, order.id),
        inArray(scheduledEvents.status, ['pending', 'processing']),
      ));

    planet.alloy += refund.alloy;
    planet.crystal += refund.crystal;
    planet.deuterium += refund.deuterium;
    await saveResources(tx, planetId, {
      alloy: planet.alloy,
      crystal: planet.crystal,
      deuterium: planet.deuterium,
    });
    await reflowQueue(tx, planetId, order.queue, planet.now, head?.id !== order.id);
    await refreshWealth(tx, planet);
    return { orderId, refund, planet: await loadPlanetViewData(tx, planetId, clock) };
  }, expectedPlayerId).then(buildPlanetResult);
}

/**
 * WHAT A BOMBARDMENT DOES TO THE WORK IN PROGRESS. D113, owner instruction.
 *
 * Every building order on this world is cancelled where it stands and NOTHING is
 * returned. `cancelBuildOrder` hands back half because cancelling is the player's
 * own change of mind; this is not that. The scaffolding was on the ground when the
 * rocket landed, so the alloy in it is gone with everything else that was.
 *
 * IT IS ALSO THE FIX FOR A REAL HOLE. `applyOrderEffect` raises a building to
 * `before + 1` without re-reading the Core ceiling, so an order placed while the
 * Core was high could complete after a strike had lowered it and leave a Refinery
 * standing ABOVE a Core that `build.ts` would never let it reach. Cancelling the
 * order removes the only way that state was reachable.
 *
 * BUILDINGS ONLY, and that is deliberate. Instruments are effective-capped by the
 * Core already (D97) so one stored a level high is inert and self-corrects;
 * satellites are gated by slot count, not level; research carries no level at all;
 * and hulls are in the other queue, which a strike does not touch. Widening this
 * would burn resources to fix problems that do not exist.
 */
export async function destroyBuildingOrders(
  tx: Tx,
  planetId: string,
  now: Date,
): Promise<{
  id: string;
  kind: BuildOrderKind;
  subject: string;
  count: number;
  cost: Resources;
}[]> {
  const doomed = (await activeQueue(tx, planetId))
    .filter((order) => order.queue === 'CONSTRUCTION' && order.kind === 'BUILDING');
  if (doomed.length === 0) return [];
  const ids = doomed.map((order) => order.id);
  await tx
    .update(buildOrders)
    .set({ status: 'CANCELLED' })
    .where(and(inArray(buildOrders.id, ids), eq(buildOrders.status, 'BUILDING')));
  await tx
    .update(scheduledEvents)
    .set({ status: 'done', claimedAt: null })
    .where(and(
      eq(scheduledEvents.kind, 'build_complete'),
      inArray(scheduledEvents.refId, ids),
      inArray(scheduledEvents.status, ['pending', 'processing']),
    ));
  // The tail closes up behind them. `preserveFirst` is false because the head of
  // this queue may itself be one of the orders that just went.
  await reflowQueue(tx, planetId, 'CONSTRUCTION', now, false);
  return doomed.map((order) => ({
    id: order.id,
    kind: order.kind,
    subject: order.subject,
    count: order.count,
    cost: order.cost,
  }));
}

/** The event handler's idempotent state transition. */
export async function applyBuildCompletion(
  tx: Tx,
  orderId: string,
  expectedReadyAt: string,
  clock: Clock,
): Promise<boolean> {
  const [identity] = await tx
    .select({ planetId: buildOrders.planetId, status: buildOrders.status, readyAt: buildOrders.readyAt,
      kind: buildOrders.kind, subject: buildOrders.subject })
    .from(buildOrders)
    .where(eq(buildOrders.id, orderId));
  /*
    A settled order has nothing to apply, and asked BEFORE the lock: its world may no
    longer have a commander for `loadLocked` to find. A seceded colony cancels its
    queue, and a completion already claimed in the same batch still runs after it.
  */
  if (identity?.status !== 'BUILDING') return false;

  const aegisChange = (identity.kind === 'BUILDING' && identity.subject === 'CORE')
    || (identity.kind === 'INSTRUMENT' && identity.subject === 'AEGIS');
  // Advance old hardware only to its real replacement instant, even after a late worker wakeup.
  const completionClock = aegisChange ? { now: () => identity.readyAt } : clock;
  const planet = await loadLocked(tx, identity.planetId, completionClock, { requireLive: false, radiationAt: identity.readyAt });
  const queue = await activeQueue(tx, identity.planetId);
  const [order] = queue.filter((candidate) => candidate.id === orderId);
  if (order?.readyAt.toISOString() !== expectedReadyAt) return false;
  const head = queue.find((candidate) => candidate.queue === order.queue);
  if (head?.id !== order.id) throw new Error(`build order ${order.id} completed out of sequence`);

  const claimed = await tx
    .update(buildOrders)
    .set({ status: 'COMPLETED' })
    .where(and(eq(buildOrders.id, order.id), eq(buildOrders.status, 'BUILDING')))
    .returning({ id: buildOrders.id });
  if (claimed.length === 0) return false;

  await finishOrder(tx, planet, order);
  return true;
}

/**
 * WHAT A COMPLETED ORDER DOES TO ITS WORLD, whether the worker reached its instant or the
 * five-minute rule completed it in the transaction that placed it.
 */
async function finishOrder(tx: Tx, planet: LockedPlanet, order: BuildOrder): Promise<void> {
  await applyOrderEffect(tx, planet, order);
  if ((order.kind === 'BUILDING' && order.subject === 'CORE') || (order.kind === 'INSTRUMENT' && order.subject === 'AEGIS')) {
    await refreshPlanetAegis(tx, planet.planetId, order.readyAt);
  }
  if (
    (order.kind === 'BUILDING' && order.subject === 'CORE')
    || (order.kind === 'INSTRUMENT' && order.subject === 'TELESCOPE')
    || (order.kind === 'SATELLITE' && order.subject === 'UPLINK')
  ) {
    // The order became effective at its promised readyAt, even if a restart made
    // the worker apply it later. Starting history at worker time would lose every
    // analytically recoverable contact between those two instants.
    await refreshSensorEpoch(tx, planet.planetId, order.readyAt);
  }
  /*
    A COLONY CROSSING THE CORE GATE STARTS AGEING. Koloni arızaları.

    Armed here rather than anywhere else because this is where a Core level actually
    changes, and `armFaults` is silent on a world that is not a colony, is below the
    gate, or is already armed — so calling it on every completion costs one query and
    can never double-arm.
  */
  if (order.kind === 'BUILDING' && order.subject === 'CORE') {
    if (coreTier(planet.buildings.CORE) > 3) await stopUnknownSignalSchedule(tx, planet.playerId, planet.seasonId);
    await armFaults(tx, {
      seasonId: planet.seasonId,
      planetId: planet.planetId,
      kind: planet.kind,
      coreLevel: planet.buildings.CORE,
      now: planet.now,
    });
  }
  await reflowQueue(tx, order.planetId, order.queue, planet.now, true);
  await refreshWealth(tx, planet);
}

/** Radiation closes only REPAIR: finish work already due, then return each remaining invoice once. */
export async function cancelRepairsForRadiation(tx: Tx, planetId: string, at: Date) {
  const repairs = (await activeQueue(tx, planetId)).filter(order => order.queue === 'REPAIR' && order.kind === 'REPAIR');
  for (const order of repairs) {
    if (order.readyAt > at) continue;
    const [claimed] = await tx.update(buildOrders).set({ status: 'COMPLETED' })
      .where(and(eq(buildOrders.id, order.id), eq(buildOrders.status, 'BUILDING'))).returning();
    if (!claimed) continue;
    const [world] = await tx.select({ playerId: planets.controllerPlayerId }).from(planets).where(eq(planets.id, planetId));
    if (world?.playerId) await releaseRepairedLots(tx, { planetId, ownerPlayerId: world.playerId, orderId: order.id });
  }
  const remaining = repairs.filter(order => order.readyAt > at);
  const cancelled = remaining.length === 0 ? [] : await tx.update(buildOrders).set({ status: 'CANCELLED' })
    .where(and(inArray(buildOrders.id, remaining.map(order => order.id)), eq(buildOrders.status, 'BUILDING'))).returning();
  const refund = cancelled.reduce((total, order) => ({ alloy: total.alloy + order.cost.alloy,
    crystal: total.crystal + order.cost.crystal, deuterium: total.deuterium + order.cost.deuterium }),
  { alloy: 0, crystal: 0, deuterium: 0 });
  const ended = [...repairs.filter(order => order.readyAt <= at).map(order => order.id), ...cancelled.map(order => order.id)];
  if (ended.length > 0) await tx.update(scheduledEvents).set({ status: 'done' })
    .where(and(eq(scheduledEvents.kind, 'build_complete'), inArray(scheduledEvents.refId, ended),
      inArray(scheduledEvents.status, ['pending', 'processing'])));
  if (cancelled.length > 0) {
    await tx.update(shipDamageLots).set({ repairOrderId: null }).where(inArray(shipDamageLots.repairOrderId, cancelled.map(order => order.id)));
    await tx.update(planets).set({ alloy: sql`${planets.alloy} + ${refund.alloy}`,
      crystal: sql`${planets.crystal} + ${refund.crystal}`, deuterium: sql`${planets.deuterium} + ${refund.deuterium}` })
      .where(eq(planets.id, planetId));
  }
  return { count: cancelled.length, refund };
}

/**
 * Ay V1: a moon born in battle while a moon order stands. The order is the system's to drop, so its whole
 * price comes back. Written as increments: the battle has already saved the defender's stock by now.
 */
export async function abandonMoonOrders(tx: Tx, planetId: string, now: Date): Promise<number> {
  const active = await activeQueue(tx, planetId);
  const doomed = active.filter((order) => order.kind === 'MOON');
  if (doomed.length === 0) return 0;
  const ids = doomed.map((order) => order.id);
  await tx.update(buildOrders).set({ status: 'FAILED' })
    .where(and(inArray(buildOrders.id, ids), eq(buildOrders.status, 'BUILDING')));
  await tx.update(scheduledEvents).set({ status: 'done', claimedAt: null })
    .where(and(eq(scheduledEvents.kind, 'build_complete'), inArray(scheduledEvents.refId, ids),
      inArray(scheduledEvents.status, ['pending', 'processing'])));
  const refund = doomed.reduce((total, order) => ({ alloy: total.alloy + order.cost.alloy,
    crystal: total.crystal + order.cost.crystal, deuterium: total.deuterium + order.cost.deuterium }),
  { alloy: 0, crystal: 0, deuterium: 0 });
  await tx.update(planets).set({ alloy: sql`${planets.alloy} + ${refund.alloy}`,
    crystal: sql`${planets.crystal} + ${refund.crystal}`, deuterium: sql`${planets.deuterium} + ${refund.deuterium}` })
    .where(eq(planets.id, planetId));
  const head = active.find((order) => order.queue === 'CONSTRUCTION');
  await reflowQueue(tx, planetId, 'CONSTRUCTION', now, head !== undefined && !ids.includes(head.id));
  return doomed.length;
}

/** System fault: fully refund the order and any tail whose meaning depended on it. */
export async function abandonBuildOrder(db: Db, orderId: string, clock: Clock): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [identity] = await tx
      .select({ planetId: buildOrders.planetId })
      .from(buildOrders)
      .where(eq(buildOrders.id, orderId));
    if (!identity) return false;
    const planet = await loadLocked(tx, identity.planetId, clock, { requireLive: false });
    const active = await activeQueue(tx, identity.planetId);
    const order = active.find((candidate) => candidate.id === orderId);
    if (!order) return false;
    const head = active.find((candidate) => candidate.queue === order.queue);
    const sameQueue = active.filter((candidate) => candidate.queue === order.queue);
    const abandoned = [order, ...dependentTail(sameQueue, order)];
    const abandonedIds = abandoned.map((candidate) => candidate.id);

    const failed = await tx
      .update(buildOrders)
      .set({ status: 'FAILED' })
      .where(and(inArray(buildOrders.id, abandonedIds), eq(buildOrders.status, 'BUILDING')))
      .returning({ id: buildOrders.id });
    if (!failed.some((candidate) => candidate.id === order.id)) return false;

    // Completion events for automatically failed dependants must not wake later
    // and try to apply an order whose prerequisite the system already refunded.
    await tx
      .update(scheduledEvents)
      .set({ status: 'done', claimedAt: null })
      .where(and(
        eq(scheduledEvents.kind, 'build_complete'),
        inArray(scheduledEvents.refId, abandonedIds),
        inArray(scheduledEvents.status, ['pending', 'processing']),
      ));

    for (const candidate of abandoned) {
      planet.alloy += candidate.cost.alloy;
      planet.crystal += candidate.cost.crystal;
      planet.deuterium += candidate.cost.deuterium;
    }
    await saveResources(tx, planet.planetId, {
      alloy: planet.alloy,
      crystal: planet.crystal,
      deuterium: planet.deuterium,
    });
    await reflowQueue(tx, order.planetId, order.queue, planet.now, head?.id !== order.id);
    await refreshWealth(tx, planet);
    return true;
  });
}

async function activeQueue(tx: Tx, planetId: string): Promise<BuildOrder[]> {
  return tx
    .select()
    .from(buildOrders)
    .where(and(eq(buildOrders.planetId, planetId), eq(buildOrders.status, 'BUILDING')))
    .orderBy(asc(buildOrders.queue), asc(buildOrders.slot));
}

/** Re-number one queue and make its absolute instants agree with the cancellation. */
async function reflowQueue(
  tx: Tx,
  planetId: string,
  queue: BuildQueueId,
  now: Date,
  preserveFirst: boolean,
): Promise<void> {
  const rows = (await activeQueue(tx, planetId)).filter((order) => order.queue === queue);
  let at = now;
  for (const [slot, row] of rows.entries()) {
    const preserve = slot === 0 && preserveFirst;
    const startedAt = preserve ? row.startedAt : at;
    const readyAt = preserve
      ? row.readyAt
      : new Date(startedAt.getTime() + row.remainingSeconds * 1_000);
    at = readyAt;
    await tx
      .update(buildOrders)
      .set({ slot, startedAt, readyAt })
      .where(and(eq(buildOrders.id, row.id), eq(buildOrders.status, 'BUILDING')));
    await tx
      .update(scheduledEvents)
      .set({
        resolveAt: readyAt,
        payload: { expectedReadyAt: readyAt.toISOString() },
      })
      .where(and(
        eq(scheduledEvents.kind, 'build_complete'),
        eq(scheduledEvents.refId, row.id),
        inArray(scheduledEvents.status, ['pending', 'processing']),
      ));
  }
}

async function applyOrderEffect(tx: Tx, planet: LockedPlanet, order: BuildOrder): Promise<void> {
  switch (order.kind) {
    case 'BUILDING': {
      if (!isBuilding(order.subject)) throw new Error(`unknown building ${order.subject}`);
      const before = planet.buildings[order.subject];
      const after = before + 1;
      await setBuildingLevel(tx, planet.planetId, order.subject, after);
      planet.buildings[order.subject] = after;
      if (order.subject === 'CORE') {
        await wakeStrategicInterceptions(tx, planet.planetId, planet.now);
      }
      if (order.subject === 'CORE' && coreTier(after) !== coreTier(before)) {
        await recheckRadarLegsForWorld(tx, planet.planetId, planet.now);
        await publishShard(tx, planet.seasonId, 'world');
        const identity = await publicPlanetIdentity(tx, planet.planetId);
        if (identity) {
          await recordGalaxyEvent(tx, {
            seasonId: planet.seasonId,
            kind: 'core_tier',
            refId: `${planet.planetId}:${String(coreTier(after))}`,
            subjectPlanetId: planet.planetId,
            payload: { ...identity, tier: coreTier(after) },
            occurredAt: order.readyAt,
          });
        }
      }
      return;
    }
    case 'HULL':
      if (!isHull(order.subject)) throw new Error(`unknown hull ${order.subject}`);
      if (planet.radiationBombStartsAt && !HULLS[order.subject].ground) {
        await landHpShips(tx, { planetId: planet.planetId, ownerPlayerId: planet.playerId,
          fleet: { [order.subject]: order.count }, damage: [], at: planet.now, radiationAt: order.readyAt });
      } else {
        await addUnits(tx, planet.planetId, { [order.subject]: order.count });
      }
      planet.seasonTelemetry = {
        ...planet.seasonTelemetry,
        shipsBuilt: {
          ...planet.seasonTelemetry.shipsBuilt,
          [order.subject]: (planet.seasonTelemetry.shipsBuilt[order.subject] ?? 0) + order.count,
        },
      };
      await tx
        .update(planets)
        .set({
          builtEver: sql`jsonb_set(
            ${planets.builtEver}, ${`{${order.subject}}`},
            to_jsonb(coalesce((${planets.builtEver} ->> ${order.subject})::int, 0)
              + ${order.count}), true)`,
          seasonTelemetry: planet.seasonTelemetry,
        })
        .where(eq(planets.id, planet.planetId));
      if (!HULLS[order.subject].ground) await recordPlayerLegacyFact(tx, planet.playerId, planet.seasonId,
        `SHIPS_BUILT:${order.subject}`, `build:${order.id}`, order.readyAt, order.count);
      return;
    case 'INSTRUMENT':
      if (!isInstrument(order.subject)) throw new Error(`unknown instrument ${order.subject}`);
      await writeInstalled(
        tx,
        planet.planetId,
        order.subject,
        (planet.instruments[order.subject] ?? 0) + 1,
        order.cost,
      );
      if (order.subject === 'RADAR') {
        await wakeInboundRadarWarnings(tx, planet.planetId, planet.now);
      }
      if (order.subject === 'RADAR' || order.subject === 'TELESCOPE') {
        await wakeStrategicInterceptions(tx, planet.planetId, planet.now);
      }
      return;
    case 'SATELLITE':
      if (!isSatellite(order.subject)) throw new Error(`unknown satellite ${order.subject}`);
      await writeInstalled(tx, planet.planetId, order.subject, 1);
      if (order.subject === 'UPLINK') {
        await wakeInboundRadarWarnings(tx, planet.planetId, planet.now);
        await wakeStrategicInterceptions(tx, planet.planetId, planet.now);
      }
      await publishShard(tx, planet.seasonId, 'world');
      return;
    case 'MOON': {
      /*
        Ay S8: a built moon is always Common. A moon already standing here (V1 cancels the order when one is born
        in battle, so this is only a guard) is never replaced by a commoner one.
      */
      const written = await tx.insert(moons).values({ planetId: planet.planetId, rarity: 'COMMON', origin: 'BUILT',
        visualSeed: hashSeed('moon-visual', order.id) % 2_147_483_647, bornAt: order.readyAt, asteriumSyncedAt: order.readyAt })
        .onConflictDoNothing({ target: moons.planetId }).returning({ planetId: moons.planetId });
      if (written.length > 0) await publishShard(tx, planet.seasonId, 'moons');
      return;
    }
    case 'REPAIR':
      // Kalıcı gemi hasarı: the Repair Station's job is done; the ships stand at home, whole.
      await releaseRepairedLots(tx, {
        planetId: planet.planetId,
        ownerPlayerId: planet.playerId,
        orderId: order.id,
      });
      return;
    case 'RESEARCH':
      if (!isResearch(order.subject)) throw new Error(`unknown research ${order.subject}`);
      /*
        WRITTEN TO THE COMMANDER, AND NEVER DOWNWARD. T7.

        `count` is the target level. `GREATEST` rather than a plain overwrite
        because a redelivered completion event must not be able to lower a ladder
        the player has since climbed — the same idempotency every scheduled handler
        in this file is built for.
      */
      await tx
        .insert(playerResearch)
        .values({
          playerId: planet.playerId,
          projectId: order.subject,
          level: order.count,
          completedAt: order.readyAt,
        })
        .onConflictDoUpdate({
          target: [playerResearch.playerId, playerResearch.projectId],
          set: { level: sql`GREATEST(${playerResearch.level}, ${order.count})` },
        });
  }
}

/** Instruments and satellites share storage; a new thing takes the next physical slot. */
export async function writeInstalled(
  tx: Tx,
  planetId: string,
  type: string,
  level: number,
  cost?: Resources,
): Promise<number> {
  const existing = await tx.select().from(satellites).where(eq(satellites.planetId, planetId));
  const installed = existing.find((row) => row.type === type);
  const slot = installed?.slot
    ?? (existing.length > 0 ? Math.max(...existing.map((row) => row.slot)) + 1 : 0);
  const investment = type === 'AEGIS' && cost !== undefined
    ? { aegisInvestedValue: (installed?.aegisInvestedValue ?? investedInInstrument('AEGIS', installed?.level ?? 0))
      + cost.alloy + cost.crystal + cost.deuterium }
    : {};
  await tx
    .insert(satellites)
    .values({ planetId, slot, type, level, ...investment })
    .onConflictDoUpdate({
      target: [satellites.planetId, satellites.slot],
      set: { type, level, ...investment },
    });
  return slot;
}
