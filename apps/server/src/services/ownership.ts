import { standingSql } from './unitLocation.js';
import { and, count, eq, inArray, isNull, like, or } from 'drizzle-orm';
import { FAULT, colonyCapacity, coreTier, dockLocation } from '@astera/rules';
import type { Clock } from '../clock.js';
import type { Db, Queryable, Tx } from '../db/client.js';
import {
  buildings,
  missions,
  neutralPlanetState,
  planets,
  players,
  scheduledEvents,
  seasonTelemetrySegments,
  units,
} from '../db/schema.js';
import { GameError, lockSeason } from './planet.js';
import { refreshSensorEpoch } from './sensorHistory.js';
import { revalidateClanWarTargetPlanet } from './clanWar.js';
import { releaseSupportForWorldChange } from './clanSupport.js';
import { armFaults } from './faults.js';
import { prepareMonumentOriginChange, reanchorMonumentOrigin } from './monumentOwnership.js';
import { observeHonorOwner } from './honorReference.js';
import { honorProductionShareFrom, readHonorBenefits } from './honorBenefits.js';
import { stopUnknownSignalSchedule } from './unknownSignalSchedule.js';
import { settleWorldMoonAsterium } from './synthesis.js';

export interface CommanderWorld {
  playerId: string;
  seasonId: string;
  planetId: string;
  kind: 'CAPITAL' | 'COLONY';
}

export interface CommanderTopology {
  playerId: string;
  seasonId: string;
  capitalPlanetId: string;
  planetIds: string[];
}

/**
 * The small caller-specific prefix shared by the galaxy and traffic reads.
 *
 * One joined query replaces the old capital lookup followed by an owned-world
 * lookup. That distinction is material during a shard broadcast: hundreds of
 * callers wake together, and every avoidable round trip occupies a pool slot
 * while the next one waits.
 */
export async function commanderTopology(
  db: Queryable,
  accountId: string,
): Promise<CommanderTopology> {
  const rows = await db
    .select({
      playerId: players.id,
      seasonId: players.seasonId,
      planetId: planets.id,
      kind: planets.kind,
    })
    .from(players)
    .innerJoin(planets, eq(planets.controllerPlayerId, players.id))
    .where(eq(players.accountId, accountId));
  const first = rows[0];
  const capital = rows.find((row) => row.kind === 'CAPITAL');
  if (!first || !capital) throw new GameError('NO_PLANET', 'Join a galaxy first', 404);
  return {
    playerId: first.playerId,
    seasonId: first.seasonId,
    capitalPlanetId: capital.planetId,
    planetIds: rows.map((row) => row.planetId),
  };
}

export async function commanderForAccount(
  db: Queryable,
  accountId: string,
): Promise<{ playerId: string; seasonId: string }> {
  const [row] = await db
    .select({ playerId: players.id, seasonId: players.seasonId })
    .from(players)
    .where(eq(players.accountId, accountId))
    .limit(1);
  if (!row) throw new GameError('NO_PLANET', 'Join a galaxy first', 404);
  return row;
}

export async function capitalPlanet(
  db: Queryable,
  playerId: string,
): Promise<typeof planets.$inferSelect> {
  const [capital] = await db
    .select()
    .from(planets)
    .where(and(eq(planets.controllerPlayerId, playerId), eq(planets.kind, 'CAPITAL')))
    .limit(1);
  if (!capital) throw new GameError('NO_CAPITAL', 'Commander has no capital', 409);
  return capital;
}

/** `commanderForAccount` then `capitalPlanet`, in one read and with their refusals (capacity item M). */
export async function capitalIdForAccount(db: Queryable, accountId: string): Promise<string> {
  const [row] = await db
    .select({ playerId: players.id, capitalId: planets.id })
    .from(players)
    .leftJoin(planets, and(eq(planets.controllerPlayerId, players.id), eq(planets.kind, 'CAPITAL')))
    .where(eq(players.accountId, accountId))
    .limit(1);
  if (!row) throw new GameError('NO_PLANET', 'Join a galaxy first', 404);
  if (!row.capitalId) throw new GameError('NO_CAPITAL', 'Commander has no capital', 409);
  return row.capitalId;
}

/** Lock every world touched by a mutation in the global season → sorted planet order. */
export async function lockWorlds(
  tx: Tx,
  planetIds: string[],
  options: { requireLive?: boolean } = {},
): Promise<Map<string, typeof planets.$inferSelect>> {
  const unique = [...new Set(planetIds)].sort();
  const rows = await tx.select().from(planets).where(inArray(planets.id, unique));
  if (rows.length !== unique.length) {
    throw new GameError('PLANET_NOT_FOUND', 'One of those worlds no longer exists', 404);
  }
  const seasonIds = new Set(rows.map((world) => world.seasonId));
  if (seasonIds.size !== 1) {
    throw new GameError('CROSS_SEASON', 'Those worlds are in different galaxies', 403);
  }
  await lockSeason(tx, rows[0]!.seasonId, options.requireLive ?? true);
  const locked: (typeof planets.$inferSelect)[] = [];
  for (const id of unique) {
    const [world] = await tx.select().from(planets).where(eq(planets.id, id)).for('update');
    if (!world) throw new GameError('PLANET_NOT_FOUND', 'One of those worlds no longer exists', 404);
    if (world.seasonId !== rows[0]!.seasonId) {
      throw new GameError('PLACEMENT_CHANGED', 'Your galaxy changed; refresh and try again', 409);
    }
    locked.push(world);
  }
  // Return the rows read under the locks. Controller and resource state may have
  // changed between the discovery query and our turn in the lock queue.
  return new Map(locked.map((world) => [world.id, world]));
}

export const ownedPlanets = (db: Queryable, playerId: string) => db
  .select()
  .from(planets)
  .where(eq(planets.controllerPlayerId, playerId));

export async function ownedPlanet(
  db: Queryable,
  accountId: string,
  planetId: string,
): Promise<CommanderWorld> {
  const commander = await commanderForAccount(db, accountId);
  const [world] = await db
    .select({ id: planets.id, kind: planets.kind, seasonId: planets.seasonId })
    .from(planets)
    .where(and(eq(planets.id, planetId), eq(planets.controllerPlayerId, commander.playerId)))
    .limit(1);
  if (!world || world.kind === 'NEUTRAL' || world.kind === 'PIRATE') {
    throw new GameError('PLANET_NOT_OWNED', 'You do not control that world', 403);
  }
  if (world.seasonId !== commander.seasonId) {
    throw new GameError('CROSS_SEASON', 'That world is in another galaxy', 403);
  }
  return {
    playerId: commander.playerId,
    seasonId: commander.seasonId,
    planetId: world.id,
    kind: world.kind,
  };
}

export interface ColonyStanding {
  /** The capital's Command Core: the only Core colony slots are counted from. D209. */
  capitalCore: number;
  colonies: number;
  reservations: number;
  capacity: number;
}

/**
 * One batched statement of colony standing. The settlement guard and the neutral
 * census both read this function, so a reservation can never count in one place
 * and disappear in the other.
 */
export async function colonyStandings(
  tx: Queryable,
  playerIds: readonly string[],
): Promise<Map<string, ColonyStanding>> {
  const ids = [...new Set(playerIds)];
  if (ids.length === 0) return new Map();
  const controlled = await tx
    .select({ playerId: planets.controllerPlayerId, planetId: planets.id, kind: planets.kind })
    .from(planets)
    .where(inArray(planets.controllerPlayerId, ids));
  const capitalIds = controlled
    .filter((world) => world.kind === 'CAPITAL' && world.playerId !== null)
    .map((world) => world.planetId);
  const [cores, reserved] = await Promise.all([
    capitalIds.length === 0
      ? Promise.resolve([])
      : tx
          .select({ planetId: buildings.planetId, level: buildings.level })
          .from(buildings)
          .where(and(inArray(buildings.planetId, capitalIds), eq(buildings.type, 'CORE'))),
    tx
      .select({ playerId: missions.ownerPlayerId, n: count() })
      .from(missions)
      .where(and(
        inArray(missions.ownerPlayerId, ids),
        eq(missions.status, 'in_flight'),
        or(
          eq(missions.kind, 'settlement'),
          and(eq(missions.kind, 'death_star'), eq(missions.deathStarCapture, true)),
        ),
      ))
      .groupBy(missions.ownerPlayerId),
  ]);
  const coreByPlanet = new Map(cores.map((row) => [row.planetId, row.level]));
  const reservationsByPlayer = new Map(reserved.map((row) => [row.playerId, row.n]));
  const worldsByPlayer = new Map<string, typeof controlled>();
  for (const world of controlled) {
    if (world.playerId === null) continue;
    const worlds = worldsByPlayer.get(world.playerId) ?? [];
    worlds.push(world);
    worldsByPlayer.set(world.playerId, worlds);
  }
  return new Map(ids.map((playerId) => {
    const worlds = worldsByPlayer.get(playerId) ?? [];
    const capital = worlds.find((world) => world.kind === 'CAPITAL');
    const capitalCore = capital === undefined ? 0 : (coreByPlanet.get(capital.planetId) ?? 0);
    return [playerId, {
      capitalCore,
      colonies: worlds.filter((world) => world.kind === 'COLONY').length,
      reservations: reservationsByPlayer.get(playerId) ?? 0,
      capacity: colonyCapacity(capitalCore),
    }];
  }));
}

/**
 * HOW MANY COLONIES THIS COMMANDER MAY HOLD, AND HOW MANY THEY DO.
 *
 * Slots are counted off the CAPITAL's Core and nothing else (D209, owner
 * instruction). It read the tallest Core the commander controlled anywhere, so a
 * caretaker world that arrived at Core 8 opened the second slot one upgrade later —
 * development nobody built, the same free Core D209 took away from research.
 */
export async function colonyStanding(tx: Queryable, playerId: string): Promise<ColonyStanding> {
  return (await colonyStandings(tx, [playerId])).get(playerId) ?? {
    capitalCore: 0,
    colonies: 0,
    reservations: 0,
    capacity: 0,
  };
}

/**
 * Serialize acquisitions on the permanent capital row. Season is locked first,
 * and every caller then locks its target planets in ascending id order.
 */
export async function assertColonyCapacity(
  tx: Tx,
  playerId: string,
  seasonId: string,
): Promise<ColonyStanding> {
  await lockSeason(tx, seasonId);
  const capital = await capitalPlanet(tx, playerId);
  await tx.select({ id: planets.id }).from(planets).where(eq(planets.id, capital.id)).for('update');
  const standing = await colonyStanding(tx, playerId);
  if (standing.colonies + standing.reservations >= standing.capacity) {
    throw new GameError('COLONY_CAP', 'Your Command Core cannot hold another colony', 409, {
      capacity: standing.capacity,
    });
  }
  return standing;
}

export interface TransferControlInput {
  targetPlanetId: string;
  newPlayerId: string;
  expectedControllerPlayerId: string | null;
  now: Date;
  protectedUntil: Date;
}

/**
 * Shared atomic ownership primitive for settlement and the second strategic hit.
 *
 * ONE COMMANDER, ONE GALAXY — ENFORCED HERE, WHERE THE WRITE HAPPENS.
 *
 * The invariant has been stated as "DB-enforced" since D97, and at this seam it
 * was not enforced anywhere. `planets` has a unique index for one capital per
 * player and a check tying `kind` to the controller, and nothing at all saying a
 * colony must be in the same season as its owner — so this primitive would
 * cheerfully hand a commander in one galaxy a world in another.
 *
 * WHAT THAT PRODUCES IS A WORLD THAT EXISTS AND CANNOT BE SEEN. `commanderTopology`
 * joins on `controllerPlayerId` alone, so the cross-season world lands in
 * `planetIds` and appears in `/api/planets` — the worlds list shows it, the world
 * selector offers it. `publicWorlds` filters by the caller's season, so the disc
 * never draws it and every surface built on the galaxy payload behaves as though
 * it does not exist. Found by a dev tool that picked "the nearest unclaimed world"
 * without a season filter; the tool was wrong, and so was the absence of anything
 * here to stop it.
 *
 * Both real callers derive their target from a mission and are almost certainly
 * safe today. That is an argument for the guard being cheap, not for leaving the
 * primitive able to write a state no reader can cope with.
 */
export async function transferPlanetControl(
  tx: Tx,
  input: TransferControlInput,
): Promise<{ previousPlayerId: string | null; planetId: string }> {
  await prepareMonumentOriginChange(tx, input.targetPlanetId);
  // The moon's Asteryum up to now is the old holder's; the captor's starts here (plan §3.3).
  await settleWorldMoonAsterium(tx, input.targetPlanetId, input.now, { newHolder: true });
  const [pair] = await tx
    .select({
      planetSeason: planets.seasonId,
      playerSeason: players.seasonId,
      controllerPlayerId: planets.controllerPlayerId,
      statsOwnerPlayerId: planets.statsOwnerPlayerId,
      telemetry: planets.seasonTelemetry,
    })
    .from(planets)
    .innerJoin(players, eq(players.id, input.newPlayerId))
    .where(eq(planets.id, input.targetPlanetId));
  if (!pair) throw new GameError('TARGET_CHANGED', 'That world changed first', 409);
  if (pair.planetSeason !== pair.playerSeason) {
    throw new GameError('WRONG_GALAXY', 'That world is in another galaxy', 409);
  }

  if (
    input.expectedControllerPlayerId !== null
    && pair.controllerPlayerId === input.expectedControllerPlayerId
    && pair.statsOwnerPlayerId === input.expectedControllerPlayerId
  ) {
    await tx.insert(seasonTelemetrySegments).values({
      seasonId: pair.planetSeason,
      playerId: input.expectedControllerPlayerId,
      sourcePlanetId: input.targetPlanetId,
      telemetry: pair.telemetry,
      closedAt: input.now,
    });
  }

  const nextHonorShare = honorProductionShareFrom(await readHonorBenefits(tx, pair.planetSeason, input.newPlayerId));
  const expected = input.expectedControllerPlayerId === null
    ? isNull(planets.controllerPlayerId)
    : eq(planets.controllerPlayerId, input.expectedControllerPlayerId);
  const rows = await tx
    .update(planets)
    .set({
      controllerPlayerId: input.newPlayerId,
      equippedSkinId: null,
      kind: 'COLONY',
      recoveryUntil: null,
      // A boost is the defeated commander's compensation, never the new owner's dowry.
      recoveryBoostUntil: null,
      protectedUntil: input.protectedUntil,
      disruptedUntil: null,
      lastTickAt: input.now,
      statsOwnerPlayerId: input.newPlayerId,
      // F2 Ortak Ocak: reset to 0 on transfer; Honor Tier -4: immediately apply the new owner's share.
      clanBonus: 0,
      honorProductionShare: nextHonorShare,
      /*
        A WORLD THAT CHANGES HANDS STARTS ITS LOYALTY AGAIN. Koloni arızaları.

        WITHOUT THIS, TAKING A COLONY COULD BE A TRAP. Loyalty is a relationship between a
        world and the commander who neglected it; carried across, a colony captured at 8%
        would secede from the commander who just paid a Death Star for it, within the
        hour, for something they had no part in and no warning of.

        THE FAULTS THEMSELVES ARE DELIBERATELY KEPT. The world really is broken and the
        new owner really does have to put it right — that is the prize arriving with its
        problems, which is the whole shape of a neglected colony being worth taking.
      */
      loyalty: FAULT.loyaltyMax,
      seasonTelemetry: {
        produced: { alloy: 0, crystal: 0, deuterium: 0 },
        productiveSeconds: 0,
        shipsBuilt: {},
      },
    })
    .where(and(eq(planets.id, input.targetPlanetId), expected))
    .returning({ id: planets.id });
  if (rows.length === 0) throw new GameError('TARGET_CHANGED', 'That world changed first', 409);
  await reanchorMonumentOrigin(tx, input.targetPlanetId);

  await tx.delete(neutralPlanetState).where(eq(neutralPlanetState.planetId, input.targetPlanetId));
  /*
    A CARETAKER'S GUARD STANDS DOWN; IT IS NEVER HANDED OVER. D209.
    A claim only opens once the guard has fallen, but a guard that re-armed after it
    (or a claim set by an operator) must not become the settler's free fleet. Only
    rows nobody owns are the caretaker's.
  */
  if (input.expectedControllerPlayerId === null) {
    await tx.delete(units).where(and(
      eq(units.planetId, input.targetPlanetId),
      isNull(units.ownerPlayerId),
    ));
  }
  await tx
    .update(units)
    .set({ ownerPlayerId: input.newPlayerId })
    .where(and(
      eq(units.planetId, input.targetPlanetId),
      // A ship waiting in the Repair Station stands on the world like any other. Kalıcı gemi hasarı.
      or(standingSql(units.location), eq(units.hull, 'PROSPECTOR'), like(units.location, dockLocation('%'))),
    ));
  /*
    THE OLD OWNER'S COUNTDOWN IS THEIRS AND DIES WITH THE HANDOVER, and the new owner's
    world has to start ageing on its own. A settled world is the case that needs the
    second half: nothing else would ever arm it, because the only other place that does
    is a Core reaching the gate, and a world taken at Core 12 is already past it.
  */
  await tx.delete(scheduledEvents).where(and(
    eq(scheduledEvents.kind, 'colony_secession'),
    eq(scheduledEvents.refId, input.targetPlanetId),
    eq(scheduledEvents.status, 'pending'),
  ));
  const [core] = await tx.select({ level: buildings.level }).from(buildings)
    .where(and(eq(buildings.planetId, input.targetPlanetId), eq(buildings.type, 'CORE')));
  if (coreTier(core?.level ?? 0) > 3) await stopUnknownSignalSchedule(tx, input.newPlayerId, pair.planetSeason);
  await armFaults(tx, {
    seasonId: pair.planetSeason,
    planetId: input.targetPlanetId,
    kind: 'COLONY',
    coreLevel: core?.level ?? 0,
    now: input.now,
  });

  await refreshSensorEpoch(tx, input.targetPlanetId, input.now);
  /*
    A CLAN AIMING AT THIS WORLD IS AIMING AT SOMEBODY WHO IS NO LONGER ON IT.

    Only an operation that has NOT launched is cancelled; a combined strike already
    in the air keeps the ordinary in-flight semantics of any other raid. The hook is
    a speed-up rather than the authority — `clanWar` re-checks the target on every
    read and every mutation — but without it a clan would go on staging fuel toward
    a target that cannot be hit.
  */
  await revalidateClanWarTargetPlanet(tx, input.targetPlanetId, input.now);
  // Klan Savunma Desteği: the waves there go home, the waves from there re-anchor.
  await releaseSupportForWorldChange(tx, { planetId: input.targetPlanetId, now: input.now });
  for (const playerId of [...new Set([input.newPlayerId, ...(input.expectedControllerPlayerId ? [input.expectedControllerPlayerId] : [])])].sort()) {
    await observeHonorOwner(tx, playerId, input.now);
  }
  return { previousPlayerId: input.expectedControllerPlayerId, planetId: input.targetPlanetId };
}

/*
  `releasePlanetControl` STOOD HERE AND IS GONE. D179.

  It was the other half of D167: a colony whose commander did not answer a Death
  Star strike inside its recovery window was handed back to NOBODY — neutral again,
  buildings and stock standing, open to whoever settled it first. Its only caller
  was `endRecovery`.

  D179 removed the deadline on the owner's instruction, so nothing releases a world
  any more and there is no second caller waiting for it. `transferPlanetControl`
  above remains the only way a world changes hands, and a raid is the only thing
  that calls it.
*/

/** Return destination for an owner whose former home world changed hands. */
export async function safeHomePlanet(
  tx: Queryable,
  ownerPlayerId: string,
  preferredPlanetId: string,
): Promise<string> {
  const [preferred] = await tx
    .select({ id: planets.id })
    .from(planets)
    .where(and(eq(planets.id, preferredPlanetId), eq(planets.controllerPlayerId, ownerPlayerId)));
  return preferred?.id ?? (await capitalPlanet(tx, ownerPlayerId)).id;
}

/** The API needs a transaction-safe list and does not trust arbitrary ids. */
export async function planetsForAccount(db: Db, accountId: string, _clock: Clock) {
  const commander = await commanderForAccount(db, accountId);
  const worlds = await ownedPlanets(db, commander.playerId);
  return {
    playerId: commander.playerId,
    seasonId: commander.seasonId,
    capitalPlanetId: worlds.find((world) => world.kind === 'CAPITAL')?.id ?? null,
    planets: worlds,
  };
}
