import { MOON_LOCATION, PLANET_LOCATION } from './unitLocation.js';
import { observeHonorOwner } from './honorReference.js';
import { recordLegacyColonyLoss } from './legacyEvents.js';
import { and, eq, inArray, like, ne, sql } from 'drizzle-orm';
import {
  FAULT,
  HULLS,
  MULTI_WORLD,
  advanceLoyalty,
  faultsPossible,
  hashSeed,
  minutesUntilLoyalty,
  minutesUntilLoyaltyZero,
  nextLoyaltyMilestone,
  dockLocation,
  fleetCount,
  type Fleet,
} from '@astera/rules';
import type { Queryable, Tx } from '../db/client.js';
import {
  buildOrders,
  buildings,
  neutralPlanetState,
  planetFaults,
  planets,
  scheduledEvents,
  seasonTelemetrySegments,
  units,
  shipDamageLots,
} from '../db/schema.js';
import { schedule } from '../worker/queue.js';
import type { Handler } from '../worker/handlers.js';
import { loadLocked } from './planet.js';
import { revalidateClanWarTargetPlanet } from './clanWar.js';
import { loseSupportAtWorld, releaseSupportForWorldChange } from './clanSupport.js';
import { recordShipLoss } from './shipLossStats.js';
import { refreshSensorEpoch } from './sensorHistory.js';
import { notify } from './notifications.js';
import { prepareMonumentOriginChange, reanchorMonumentOrigin } from './monumentOwnership.js';
import { settleWorldMoonAsterium } from './synthesis.js';

/**
 * SADAKAT VE KOPUŞ. `docs/colony-faults-plan.md` §4-5.
 *
 * A colony that is left broken stops belonging to its commander. Loyalty falls while
 * faults stand — faster the more of them there are — and a battle loss cuts it
 * immediately. At zero the world secedes and goes NEUTRAL, buildings and stock
 * standing, for whoever gets there first.
 *
 * THIS RE-OPENS D179, WHICH REMOVED THE ONLY OTHER WAY A WORLD WAS EVER HANDED BACK TO
 * NOBODY. `ownership.ts` still carries the note. It is the owner's decision, and what
 * it costs is everything D167 had to pay for and D179 stopped paying: the fleet, the
 * flights in the air, the queue, the colony count, the caretaker row, and a commander
 * who has to be told.
 *
 * ONE PENDING EVENT CARRIES THE WHOLE DESCENT. `colony_secession` fires at the next
 * figure the world will reach — 50, 25, 10, then 0 — announces it and books the next.
 * Four stops, one row per colony, no sweep and no per-planet timer.
 */

/** 0-2 tier for a fallen world's caretaker garrison, read off what it grew into. */
const tierForCore = (coreLevel: number): 1 | 2 | 3 =>
  (coreLevel <= 9 ? 1 : coreLevel <= 15 ? 2 : 3);

/**
 * BOOK THE NEXT THING THIS WORLD'S LOYALTY WILL DO.
 *
 * Silent when nothing is falling: a world with no faults is climbing back to full and
 * has no dated moment ahead of it. The existing watch is cleared either way, because a
 * repair makes every instant the old row named wrong.
 */
export async function scheduleLoyaltyWatch(
  tx: Queryable,
  input: { seasonId: string; planetId: string; loyalty: number; activeCount: number; now: Date },
): Promise<void> {
  await tx.delete(scheduledEvents).where(and(
    eq(scheduledEvents.kind, 'colony_secession'),
    eq(scheduledEvents.refId, input.planetId),
    eq(scheduledEvents.status, 'pending'),
  ));
  if (input.loyalty <= 0) {
    await schedule(tx, {
      seasonId: input.seasonId,
      kind: 'colony_secession',
      refId: input.planetId,
      payload: { target: 0 },
      resolveAt: input.now,
    });
    return;
  }
  const target = nextLoyaltyMilestone(input.loyalty, input.activeCount);
  if (target === null) return;
  const minutes = minutesUntilLoyalty(input.loyalty, input.activeCount, target);
  if (minutes === null) return;
  await schedule(tx, {
    seasonId: input.seasonId,
    kind: 'colony_secession',
    refId: input.planetId,
    payload: { target },
    resolveAt: new Date(input.now.getTime() + minutes * 60_000),
  });
}

/**
 * Re-book after loyalty or the fault set changed, reading the world for itself.
 *
 * Called from both ends of a fault's life. Every fault that arrives or leaves moves
 * every instant ahead of this world, so a watch that was not re-booked would announce
 * a figure the world had already passed or would never reach.
 */
export async function rescheduleLoyaltyWatch(
  tx: Tx,
  input: { seasonId: string; planetId: string; now: Date },
): Promise<void> {
  const [world] = await tx.select().from(planets).where(eq(planets.id, input.planetId));
  if (!world) return;
  if (world.kind !== 'COLONY') return;
  const [levels, active] = await Promise.all([
    tx.select().from(buildings).where(eq(buildings.planetId, input.planetId)),
    tx.select({ kind: planetFaults.kind }).from(planetFaults)
      .where(eq(planetFaults.planetId, input.planetId)),
  ]);
  const core = levels.find((row) => row.type === 'CORE')?.level ?? 0;
  await scheduleLoyaltyWatch(tx, {
    seasonId: input.seasonId,
    planetId: input.planetId,
    loyalty: world.loyalty,
    activeCount: faultsPossible({ kind: world.kind, coreLevel: core, plantLevel: 0 })
      ? active.length : 0,
    now: input.now,
  });
}

/**
 * THE WORLD REACHES A FIGURE. `colony_secession`.
 *
 * Above zero it is a warning and a re-booking; at zero it is the end of the colony. One
 * handler for both because they are one descent, and splitting them would need the two
 * halves to agree about a loyalty figure they each read separately.
 */
export const onColonySecession: Handler = async ({ db, clock }, event) => {
  const planetId = event.refId;
  if (!planetId) return;
  await db.transaction(async (tx) => {
    const [initial] = await tx.select({ kind: planets.kind }).from(planets).where(eq(planets.id, planetId));
    if (initial?.kind !== 'COLONY') return;
    await prepareMonumentOriginChange(tx, planetId);
    const [world] = await tx.select().from(planets).where(eq(planets.id, planetId)).for('update');
    if (!world?.controllerPlayerId || world.kind !== 'COLONY') return;

    // Brings loyalty to `now` along with the ore; the figure below is never stale.
    const locked = await loadLocked(tx, planetId, clock, { requireLive: false });
    const activeCount = faultsPossible({
      kind: locked.kind,
      coreLevel: locked.buildings.CORE,
      plantLevel: locked.buildings.DEUTERIUM_PLANT,
    }) ? locked.faults.length : 0;
    const loyalty = advanceLoyalty(locked.loyalty, activeCount, 0);

    if (loyalty > 0) {
      const target = typeof event.payload?.target === 'number' ? event.payload.target : null;
      if (activeCount > 0 && target !== null && loyalty <= target + 1e-6) {
        await notify(tx, {
          playerId: locked.playerId,
          kind: 'colony_loyalty_warning',
          at: clock.now(),
          /*
            THE EVENT IS THE IDENTITY, and `refId` being a uuid column is why.

            It was null, which PostgreSQL treats as distinct from every other null — so a
            redelivered event (worker killed between COMMIT and `complete()`, reaper
            returns the row) wrote the warning a second time. Keying on the world instead
            would have gone too far the other way: the unique index is (player, kind,
            refId), so one world could only ever warn ONCE in a season and the reader
            would never see 25% or 10%. One event fires one threshold, so the event id is
            exactly the grain this needs.
          */
          refId: event.id,
          payload: {
            planetId,
            planetName: locked.name,
            loyalty: Math.round(loyalty),
            faults: activeCount,
            minutesLeft: Math.round(minutesUntilLoyaltyZero(loyalty, activeCount) ?? 0),
          },
        });
      }
      await scheduleLoyaltyWatch(tx, {
        seasonId: event.seasonId,
        planetId,
        loyalty,
        activeCount,
        now: clock.now(),
      });
      return;
    }

    await secedeColony(tx, planetId, clock.now(), event.id);
  });
};

/**
 * THE COLONY STOPS BEING ANYBODY'S.
 *
 * Deliberately NOT `transferPlanetControl`: that primitive hands a world from one
 * commander to another and every line of it assumes a new owner exists. This is the
 * other shape, the one D179 deleted, and the differences are the whole of it — a
 * caretaker row has to be created, the garrison changes hands while the fleet does not,
 * and nobody gains anything.
 *
 * WHAT IT IS NOT IS A SCORE EVENT. D2: Dominion is exactly zero-sum and only combat
 * generates it. Neglect took this world from its commander and gave it to no one, so
 * crediting anybody would be creating score from nothing. What the commander loses is
 * WEALTH, which the world stops counting the moment it stops being theirs.
 */
export async function secedeColony(
  tx: Tx,
  planetId: string,
  now: Date,
  notificationRefId: string,
  cause: 'SECESSION' | 'ABANDONED' = 'SECESSION',
): Promise<boolean> {
  const [initial] = await tx.select({ kind: planets.kind }).from(planets).where(eq(planets.id, planetId));
  if (initial?.kind !== 'COLONY') return false;
  await prepareMonumentOriginChange(tx, planetId);
  const [world] = await tx.select().from(planets).where(eq(planets.id, planetId)).for('update');
  if (!world?.controllerPlayerId || world.kind !== 'COLONY') return false;
  const owner = world.controllerPlayerId;
  if (cause === 'SECESSION') await recordLegacyColonyLoss(tx, planetId, owner, notificationRefId);
  // The moon pays its holder up to the last instant the colony was theirs (plan §3.3).
  await settleWorldMoonAsterium(tx, planetId, now, { newHolder: true });

  /*
    WHAT HAPPENS TO THE FLEET DEPENDS ON HOW THE WORLD WAS LOST. Owner 2026-11-18 (S19c):

    · SECESSION — loyalty ran out. The mobile fleet standing on the colony and the ships
      waiting in its Repair Station are LOST with it. Neglecting a colony is a risk the
      commander can see coming (the loyalty gauge warns them), so it carries a price.
    · ABANDONED — the commander let it go on purpose. The fleet comes home exactly as
      before: giving a world up is a decision, never a punishment. Its Prospectors alone
      are lost with it (owner, 2026-12-02; the sheet says so before the hold).

    Either way the guns are bolted to the ground and stay as the caretaker's garrison, and
    ONLY standing rows are touched. A fleet in the air is stored against its origin with its
    mission as the location and still belongs to its commander — `safeHomePlanet` lands it
    somewhere that is still theirs (V22, owner 2026-11-19: the existing landing rule).
  */
  // Both bodies: a fleet standing on the world's moon shares the planet fleet's fate (§6.16).
  const standing = await tx.select().from(units)
    .where(and(eq(units.planetId, planetId), inArray(units.location, [PLANET_LOCATION, MOON_LOCATION])));
  let mobile = standing.filter((row) => !HULLS[row.hull].ground && row.count > 0);
  let docked = await tx.select().from(units)
    .where(and(eq(units.planetId, planetId), like(units.location, dockLocation('%'))));
  const lost: Fleet = {};
  if (cause === 'SECESSION') {
    for (const row of [...mobile, ...docked]) {
      if (row.count > 0) lost[row.hull] = (lost[row.hull] ?? 0) + row.count;
    }
    if (mobile.length > 0) {
      await tx.delete(units).where(and(
        eq(units.planetId, planetId),
        inArray(units.location, [PLANET_LOCATION, MOON_LOCATION]),
        inArray(units.hull, mobile.map((row) => row.hull)),
      ));
    }
    if (docked.length > 0) {
      await tx.delete(units)
        .where(and(eq(units.planetId, planetId), like(units.location, dockLocation('%'))));
    }
    // The damage ledger of ships that no longer exist; their repair orders close with the queue below.
    await tx.delete(shipDamageLots).where(eq(shipDamageLots.planetId, planetId));
    await recordShipLoss(tx, { seasonId: world.seasonId, playerId: owner, sourcePlanetId: planetId, fleet: lost, now });
  } else {
    /*
      THE PROSPECTORS ARE LOST WITH THE WORLD (owner, 2026-12-02). Every other ship still comes home;
      a mining craft belongs to the world it was built for, and flying it home let a commander stack
      craft past their capital's ceiling by building them on colonies and letting the colonies go.
      Mining blocks abandonment, so none is away: these are the ones standing, on the moon or docked.
    */
    const prospectors = await tx.delete(units)
      .where(and(eq(units.planetId, planetId), eq(units.hull, 'PROSPECTOR')))
      .returning({ count: units.count });
    await tx.delete(shipDamageLots)
      .where(and(eq(shipDamageLots.planetId, planetId), eq(shipDamageLots.hull, 'PROSPECTOR')));
    const prospectorsLost = prospectors.reduce((sum, row) => sum + row.count, 0);
    await recordShipLoss(tx, { seasonId: world.seasonId, playerId: owner, sourcePlanetId: planetId,
      fleet: { PROSPECTOR: prospectorsLost }, now });
    mobile = mobile.filter((row) => row.hull !== 'PROSPECTOR');
    docked = docked.filter((row) => row.hull !== 'PROSPECTOR');
    if (mobile.length > 0) {
      /*
        THE CAPITAL, READ HERE RATHER THAN THROUGH `ownership.capitalPlanet`.

        That module now imports `faults`, which imports this one — and a three-module cycle
        that happens to work because every entry point is a hoisted function declaration is
        a cycle waiting for somebody to add a const. The query is four lines and this is the
        only thing in the file that wanted it.
      */
      const [home] = await tx.select({ id: planets.id }).from(planets)
        .where(and(eq(planets.controllerPlayerId, owner), eq(planets.kind, 'CAPITAL')));
      if (!home) return false;
      for (const row of mobile) {
        await tx.insert(units)
          .values({ planetId: home.id, ownerPlayerId: owner, hull: row.hull, location: PLANET_LOCATION, count: row.count, damage: row.damage })
          .onConflictDoUpdate({
            target: [units.planetId, units.hull, units.location],
            set: { count: sql`${units.count} + ${row.count}`, damage: sql`${units.damage} || ${JSON.stringify(row.damage)}::jsonb` },
          });
      }
      await tx.delete(units).where(and(
        eq(units.planetId, planetId),
        inArray(units.location, [PLANET_LOCATION, MOON_LOCATION]),
        inArray(units.hull, mobile.map((row) => row.hull)),
      ));
    }
    /*
      THE REPAIR STATION GOES WITH THE FLEET. Kalıcı gemi hasarı (plan D7): a damaged ship
      waiting for repair is the commander's fleet too, so it lands in their capital's dock
      with its damage — never left behind for the caretaker. A repair running here is
      cancelled below with the rest of the world's queue, and the lot simply waits again.
    */
    if (docked.length > 0) {
      const [home] = await tx.select({ id: planets.id }).from(planets)
        .where(and(eq(planets.controllerPlayerId, owner), eq(planets.kind, 'CAPITAL')));
      if (!home) return false;
      await tx.update(units).set({ planetId: home.id })
        .where(and(eq(units.planetId, planetId), like(units.location, dockLocation('%'))));
      // Waiting again, and tied to no order of the world left behind: a link kept to this
      // world's (cancelled) order would block the day its queue is cleared.
      await tx.update(shipDamageLots).set({ planetId: home.id, repairOrderId: null })
        .where(eq(shipDamageLots.planetId, planetId));
    }
  }
  await tx.update(units).set({ ownerPlayerId: null })
    .where(and(eq(units.planetId, planetId), eq(units.location, PLANET_LOCATION)));

  // The actor's figures become an immutable segment, exactly as a conquest closes them.
  if (world.statsOwnerPlayerId !== null) {
    await tx.insert(seasonTelemetrySegments).values({
      seasonId: world.seasonId,
      playerId: world.statsOwnerPlayerId,
      sourcePlanetId: planetId,
      telemetry: world.seasonTelemetry,
      closedAt: now,
    });
  }

  /*
    THE CARETAKER ROW — AND THE TIMER THAT MAKES IT MEAN ANYTHING.

    The state row alone was not enough and the gap was invisible: `reinforceNeutral` is
    what keeps a caretaker world whole, and it only ever runs off a `neutral_reinforce`
    event. Written without one, a fallen colony would sit there with whatever
    emplacements its old commander happened to leave and NEVER re-arm — strictly softer
    than a neutral world seeded at season start, and farmable rather than claimable: raid
    it once and nothing ever stands back up.

    Tier 1 has no `reinforcementMinutes` and gets no timer, exactly as a seeded tier 1
    does. A small world that falls stays a small world that fell.
  */
  const [core] = await tx.select().from(buildings)
    .where(and(eq(buildings.planetId, planetId), eq(buildings.type, 'CORE')));
  const tier = tierForCore(core?.level ?? 0);
  const template = MULTI_WORLD.neutral[tier];
  const nextReinforcementAt = template.reinforcementMinutes === null
    ? null
    : new Date(now.getTime() + template.reinforcementMinutes * 60_000);
  await tx.insert(neutralPlanetState).values({
    planetId,
    tier,
    // Deterministic from the world, so a re-run of anything reads the same profile.
    profileSeed: hashSeed('secession', planetId) % 2_147_483_647,
    nextReinforcementAt,
    economyAnchorAt: now,
    abandoned: cause === 'ABANDONED',
  }).onConflictDoNothing();
  if (nextReinforcementAt) {
    await schedule(tx, {
      seasonId: world.seasonId,
      kind: 'neutral_reinforce',
      refId: planetId,
      payload: { expectedAt: nextReinforcementAt.toISOString() },
      resolveAt: nextReinforcementAt,
    });
  }

  await tx.update(planets).set({
    kind: 'NEUTRAL',
    controllerPlayerId: null,
    equippedSkinId: null,
    statsOwnerPlayerId: null,
    protectedUntil: null,
    disruptedUntil: null,
    recoveryUntil: null,
    faultProtectedUntil: null,
    loyalty: FAULT.loyaltyMax,
    pendingLeakAlloy: 0,
    pendingLeakCrystal: 0,
    pendingLeakDeuterium: 0,
    lastTickAt: now,
    clanBonus: 0,
    honorProductionShare: 0,
    seasonTelemetry: {
      produced: { alloy: 0, crystal: 0, deuterium: 0 },
      productiveSeconds: 0,
      shipsBuilt: {},
    },
  }).where(eq(planets.id, planetId));

  /*
    THE QUEUE IS ABANDONED, NOT REFUNDED. What it cost was spent out of this world's own
    store, and the store went with the world. Paying it back into a capital that never
    held it would make losing a colony profitable on the turn it happened.
  */
  const abandoned = await tx.update(buildOrders).set({ status: 'CANCELLED' })
    .where(and(eq(buildOrders.planetId, planetId), eq(buildOrders.status, 'BUILDING')))
    .returning({ id: buildOrders.id });
  /*
    AND THEIR COMPLETIONS CLOSE WITH THEM, the way `cancelBuildOrder` closes its own. Left
    live, each one woke on a world with no commander: `loadLocked` refused the handler
    five times, then refused the abandon, and that throw stranded the rest of the batch.
  */
  if (abandoned.length > 0) {
    await tx.update(scheduledEvents).set({ status: 'done', claimedAt: null }).where(and(
      eq(scheduledEvents.kind, 'build_complete'),
      inArray(scheduledEvents.refId, abandoned.map((order) => order.id)),
      inArray(scheduledEvents.status, ['pending', 'processing']),
    ));
  }

  const faultRows = await tx.select({ id: planetFaults.id }).from(planetFaults)
    .where(eq(planetFaults.planetId, planetId));
  if (faultRows.length > 0) {
    /*
      Repair events point at FAULT ids, not at the planet id used by the other three
      fault timers. Deleting only planet-addressed events left every in-flight repair
      behind as a future no-op, contrary to secession's full teardown contract.
    */
    await tx.delete(scheduledEvents).where(and(
      eq(scheduledEvents.kind, 'fault_repair_complete'),
      inArray(scheduledEvents.refId, faultRows.map((fault) => fault.id)),
      ne(scheduledEvents.status, 'done'),
    ));
  }
  await tx.delete(planetFaults).where(eq(planetFaults.planetId, planetId));
  await tx.delete(scheduledEvents).where(and(
    eq(scheduledEvents.refId, planetId),
    ne(scheduledEvents.status, 'done'),
    inArray(scheduledEvents.kind, ['fault_spawn', 'vault_leak_flush', 'colony_secession']),
  ));

  await refreshSensorEpoch(tx, planetId, now);
  await notify(tx, {
    playerId: owner,
    kind: 'colony_lost',
    at: now,
    // One LOSS, not one planet for all time. The same event may be redelivered and
    // must dedupe; the same world may legitimately be lost again after recapture.
    refId: notificationRefId,
    payload: { planetId, planetName: world.name, cause, ...(cause === 'SECESSION' ? { lostShips: fleetCount(lost) } : {}) },
  });

  /*
    A SECEDED WORLD HAS NO COMMANDER ON IT, so a clan aiming at it is aiming at
    nobody. Same rule as a capture: only an operation that has not launched yet.
  */
  await revalidateClanWarTargetPlanet(tx, planetId, now);
  // Klan Savunma Desteği: nobody is left to defend; waves from here re-anchor.
  await reanchorMonumentOrigin(tx, planetId);
  if (cause === 'SECESSION') await loseSupportAtWorld(tx, { planetId, planetName: world.name, now });
  await releaseSupportForWorldChange(tx, { planetId, now });
  await observeHonorOwner(tx, owner, now);
  return true;
}
