import { PLANET_LOCATION, awaySql, isAway } from './unitLocation.js';
import { dispatchProvenance } from './commandOrigin.js';
import { commanderPvpBalance } from './pvpBalance.js';
import { recordLegacyActivity } from './legacy.js';
import { recordPlayerLegacyFact } from './legacyEvents.js';
import { spatialHistory } from './spatialHistory.js';
import { onScenarioPlanetProbed } from './newcomerScenario.js';
import { isNull, and, desc, eq, gt, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
  baseApplies,
  COMBAT_RESEARCH_PROJECTS,
  FEATURE_FLAGS,
  PROBE,
  probeCostFor,
  probeSpeed,
  partitionCombatFleet,
  isDockLocation,
  DEATH_STAR,
  bearingBetween,
  clanDefenseApplies,
  detectChance,
  probeCatchChance,
  probeCatchRoll,
  probeShotMoment,
  fuzzBand,
  computeLoot,
  engagementEndsAt,
  scaleNeutralDeuteriumLoot,
  vaultProtects,
  probeAccuracy,
  distance,
  fleetCount,
  combatValue,
  classReading,
  researchReading,
  garrisonOf,
  unarmedCount,
  radarRevealsBearing,
  radarRevealsOrigin,
  telescopeCooldownHours,
  telescopeReading,
  telescopeSeed,
  telescopeSlots,
  telescopeWatchRange,
  travelExact,
  withinTelescopeRange,
  seededFrom,
  type Bearing,
  type Vec3,
  type FleetStatus,
  type HullId,
  INSTRUMENT_IDS,
  type InstrumentId,
  type InstrumentLevels,
  type TelescopeReading,
  SILENT_SPACE,
  alertPrice,
  centerReading,
  centerStatus,
  type CenterReading,
  supportAccepted,
  probeRetargetMinutes,
  BASE_PROBE_RETARGET_MINUTES,
} from '@astera/rules';
import { SHIP_TYPES, fleetReading, probeSpeedMult, settleDoc, type BaseReading } from '@astera/rules/base2d';
import { clanLevelOf } from './clanPerks.js';
import { addMinutes, minutesSince, type Clock } from '../clock.js';
import type { Db, Queryable, Tx } from '../db/client.js';
import {
  accounts,
  buildings,
  missions,
  neutralPlanetState,
  notificationCenters,
  planets,
  players,
  planetFaults,
  probeReports,
  probeWorldMemories,
  satellites,
  scanEvents,
  seasons,
  shards,
  strategicAssets,
  units,
  watches,
  type ProbeSupportReading,
  probeBatteries,
  v2Bases,
  v2ProbeLayouts,
} from '../db/schema.js';
import { standingSupportAt } from './clanSupportView.js';
import { activeClanMembership } from './clanCombat.js';
import { effectivePosture } from './defencePosture.js';
import { announceUnlocks } from './notifications.js';
import { commanderDeuteriumPerHour, freeAlertsUntil } from './notificationCenter.js';
import {
  assertSeasonOpenThrough,
  assertWorldOperational,
  GameError,
  buildingLevelsOf,
  economyAt,
  hardwareOf,
  loadLocked,
  loyaltyAt,
  orbitFromRows,
  saveResources,
} from './planet.js';
import { assertCommanderStaying } from './attackProtection.js';
import { neutralStanding } from './neutral.js';
import { schedule } from '../worker/queue.js';
import { publishReward, publishShard, publishWorldMemory } from '../stream/bus.js';
import { researchLevels } from './researchState.js';
import { publicWorlds, silhouetteOf } from './publicGalaxy.js';
import { lockWorlds } from './ownership.js';
import { assertClanHostilityAllowed, lockClanPlayers } from './clanCombat.js';
import { moonRarityOf, moonWatchStatus, probeMoon, seasonHasMoons, type MoonWatchStatus } from './moon.js';
import { probeBatteryAt, shootDownProbe } from './probeDefence.js';
import { probeBase, topLevel } from './v2/base.js';
import { tellClanOfDeed } from './v2/deeds.js';

/* ── satellite levels ───────────────────────────────────────── */

export async function instrumentLevels(
  tx: Queryable,
  planetIds: readonly string[],
): Promise<Map<string, InstrumentLevels>> {
  const out = new Map<string, InstrumentLevels>();
  if (planetIds.length === 0) return out;
  const [rows, coreRows, baseRows] = await Promise.all([
    tx.select().from(satellites).where(inArray(satellites.planetId, [...planetIds])),
    tx.select({ planetId: buildings.planetId, level: buildings.level })
      .from(buildings)
      .where(and(inArray(buildings.planetId, [...planetIds]), eq(buildings.type, 'CORE'))),
    tx.select({ planetId: planets.id, rulesetVersion: seasons.rulesetVersion }).from(planets)
      .innerJoin(seasons, eq(seasons.id, planets.seasonId)).where(inArray(planets.id, [...planetIds])),
  ]);
  // A base season has no Uplink: its Radar Station stands on its own (owner 2026-12-03).
  const baseWorlds = new Set(baseRows.filter((row) => baseApplies(row.rulesetVersion)).map((row) => row.planetId));
  const coreByPlanet = new Map(coreRows.map((row) => [row.planetId, row.level]));
  const activeUplink = new Set<string>();
  for (const planetId of planetIds) {
    const core = coreByPlanet.get(planetId) ?? 0;
    const active = orbitFromRows(rows.filter((row) => row.planetId === planetId), core);
    if (active.includes('UPLINK')) activeUplink.add(planetId);
  }
  for (const r of rows) {
    // The table also holds orbit satellites (D25); those carry no level anyone
    // reads, and a row naming something retired belongs to neither list.
    if (!KNOWN_INSTRUMENTS.has(r.type)) continue;
    const entry = out.get(r.planetId) ?? {};
    const core = coreByPlanet.get(r.planetId) ?? 0;
    const gated = (r.type === 'TELESCOPE' || r.type === 'RADAR') && !activeUplink.has(r.planetId) && !baseWorlds.has(r.planetId);
    entry[r.type as InstrumentId] = gated ? 0 : Math.min(r.level, core);
    out.set(r.planetId, entry);
  }
  return out;
}

const KNOWN_INSTRUMENTS = new Set<string>(INSTRUMENT_IDS);

export const levelOf = (
  levels: Map<string, InstrumentLevels>,
  planetId: string,
  type: InstrumentId,
): number => levels.get(planetId)?.[type] ?? 0;

/* ── ground truth: is their fleet home? ─────────────────────── */

export interface FleetTruth {
  status: FleetStatus;
  /** Wall-clock time the fleet is expected back, if it is out. */
  expectedHomeAt: Date | null;
}

/**
 * The single most valuable fact in the game.
 *
 * "Away" means literally that: units belonging to this planet are not at home.
 * Anything cleverer — a percentage threshold, a value comparison — would make the
 * telescope lie in edge cases, and the whole design rests on this signal being
 * true-but-hard-to-obtain rather than approximate.
 */
export async function fleetTruthFor(
  tx: Queryable,
  planetIds: readonly string[],
  now: Date,
): Promise<Map<string, FleetTruth>> {
  const out = new Map<string, FleetTruth>();
  for (const id of planetIds) out.set(id, { status: 'HOME', expectedHomeAt: null });
  if (planetIds.length === 0) return out;

  const away = await tx
    .select({ planetId: units.planetId })
    .from(units)
    .where(
      and(
        inArray(units.planetId, [...planetIds]),
        awaySql(units.location),
        gt(units.count, 0),
        /**
         * A Prospector is not a fleet. D19.
         *
         * The telescope sells exactly one fact — is the COMBAT fleet home — and a
         * mining craft leaving must not make a planet read `AWAY`. Without this
         * line, sending a Prospector at a passing rock would advertise a planet as
         * undefended while its whole garrison sat there, and the most valuable
         * signal in the game would quietly become approximate.
         */
        ne(units.hull, 'PROSPECTOR'),
        /**
         * NOR IS A SHIP IN THE REPAIR STATION. Kalıcı gemi hasarı.
         *
         * It has not left: it is on the world and cannot fly. Counting it would make a
         * world whose whole garrison stands at home read AWAY because one damaged hull
         * waits for repair — the same lie the Prospector line above exists to prevent.
         * (`awaySql` above already leaves docked rows out.)
         */
      ),
    )
    .groupBy(units.planetId);

  if (away.length === 0) return out;
  const awayIds = away.map((r) => r.planetId);
  for (const id of awayIds) out.set(id, { status: 'AWAY', expectedHomeAt: null });

  // Expected return: a return leg already exists, or an outbound attack will
  // become one after it lands. Only shown at FULL clarity.
  const inFlight = await tx
    .select()
    .from(missions)
    .where(and(inArray(missions.originPlanetId, awayIds), eq(missions.status, 'in_flight')));
  const returning = await tx
    .select()
    .from(missions)
    .where(and(inArray(missions.targetPlanetId, awayIds), eq(missions.status, 'in_flight')));

  for (const m of returning) {
    if (m.kind !== 'return') continue;
    const cur = out.get(m.targetPlanetId);
    if (cur && (!cur.expectedHomeAt || m.arriveAt < cur.expectedHomeAt)) {
      out.set(m.targetPlanetId, { status: 'AWAY', expectedHomeAt: m.arriveAt });
    }
  }
  for (const m of inFlight) {
    if (m.kind !== 'attack') continue;
    const cur = out.get(m.originPlanetId);
    if (!cur || cur.expectedHomeAt) continue;
    // A raid that turned (K8) is already on its way home: it lands at `arriveAt`.
    if (m.recalledAt !== null) {
      out.set(m.originPlanetId, { status: 'AWAY', expectedHomeAt: m.arriveAt });
      continue;
    }
    // It has not turned around yet. Since 2026-10-06 the way back is flown at the pace the raid
    // went out at, so the return leg is as long as the outbound one, after the engagement.
    const outbound = m.arriveAt.getTime() - m.departAt.getTime();
    const back = new Date(engagementEndsAt(m.arriveAt.getTime()) + outbound);
    out.set(m.originPlanetId, { status: 'AWAY', expectedHomeAt: back });
  }

  void now;
  return out;
}

/* ── telescope ──────────────────────────────────────────────── */

export interface WatchView {
  observerPlanetId: string;
  slot: number;
  targetPlanetId: string;
  targetName: string;
  ownerName: string;
  reading: TelescopeReading;
  /**
   * THE MOON ROW (S40), only in a galaxy with moons. It shares the planet row's fog: where the Veil hides
   * the planet's fleet, it hides the moon's too.
   */
  moon?: MoonWatchStatus | 'UNKNOWN';
  /** When this slot may be re-pointed. Null means now. D18. */
  cooldownUntil: Date | null;
}

/**
 * Assign a telescope slot.
 *
 * THREE GATES, not one (D18). Slots come from telescope level, and on top of that
 * the target has to be within range and the slot has to be off cooldown.
 *
 * All three are enforced HERE, server-side, for the same reason the clarity
 * gradient is: the shipped version had only the slot check, so a Telescope L1
 * could read the fleet status of every planet in the galaxy in thirty seconds by
 * moving its single slot down the list. That is not a fog, it is a button, and it
 * made the entire clarity gradient optional.
 */
export async function assignWatch(
  db: Db,
  observerPlanetId: string,
  targetPlanetId: string,
  slot: number,
  clock: Clock,
  expectedPlayerId?: string,
): Promise<{ slot: number; targetPlanetId: string; cooldownUntil: Date | null }> {
  if (observerPlanetId === targetPlanetId) {
    throw new GameError('SELF_WATCH', 'You already know what your own fleet is doing');
  }

  return db.transaction(async (tx) => {
    await lockWorlds(tx, [observerPlanetId, targetPlanetId]);
    const observer = await loadLocked(tx, observerPlanetId, clock, { expectedPlayerId });
    const level = observer.effectiveInstruments.TELESCOPE ?? 0;
    if (level < 1) throw new GameError('NO_TELESCOPE', 'Install a Telescope first', 403);

    const slots = telescopeSlots(level);
    if (!Number.isInteger(slot) || slot < 0 || slot >= slots) {
      throw new GameError('BAD_SLOT', `Telescope L${level} can watch ${slots} planet(s)`, 400, {
        level,
        slots,
      });
    }

    const [target] = await tx.select().from(planets).where(eq(planets.id, targetPlanetId));
    if (!target) throw new GameError('PLANET_NOT_FOUND', 'No such planet', 404);
    if (target.seasonId !== observer.seasonId) {
      throw new GameError('CROSS_SEASON', 'That planet is in another galaxy');
    }

    const reach = distance(observer, target);
    if (!withinTelescopeRange(level, reach)) {
      const effectiveReach = telescopeWatchRange(level);
      throw new GameError(
        'OUT_OF_RANGE',
        `Telescope L${level} reaches ${Math.round(effectiveReach)} units; that world is ${Math.round(reach)} away`,
        400,
        { level, reach: Math.round(effectiveReach), distance: Math.round(reach) },
      );
    }

    const [existing] = await tx
      .select()
      .from(watches)
      .where(and(eq(watches.observerPlanetId, observer.planetId), eq(watches.slot, slot)));

    // Re-pointing at what the slot already watches is a no-op, not a purchase.
    // Charging a day's cooldown for a double-tap would be indefensible.
    if (existing?.targetPlanetId === targetPlanetId && existing.detachedAt === null) {
      return { slot, targetPlanetId, cooldownUntil: existing.cooldownUntil };
    }

    /**
     * One target, one answer per commander.
     *
     * INTERMITTENT is a deterministic uncertainty roll per assignment window. A
     * second slot aimed at the same target created a second independent roll, so
     * several slots turned one confirmation chance into near certainty without improving an
     * instrument. The target world is already row-locked above; assignments from
     * two controlled worlds therefore serialize on the same lock and cannot race
     * this check.
     */
    const [duplicate] = await tx
      .select({ observerPlanetId: watches.observerPlanetId, slot: watches.slot })
      .from(watches)
      .innerJoin(planets, and(
        eq(planets.id, watches.observerPlanetId),
        eq(planets.controllerPlayerId, observer.playerId),
      ))
      .where(and(
        eq(watches.observerPlayerId, observer.playerId),
        eq(watches.targetPlanetId, targetPlanetId),
        isNull(watches.detachedAt),
      ))
      .limit(1);
    if (duplicate) {
      throw new GameError(
        'TARGET_ALREADY_WATCHED',
        'Another Telescope slot is already watching that world',
        409,
      );
    }

    const now = observer.now;
    if (existing?.cooldownUntil && existing.cooldownUntil > now) {
      const minutes = Math.ceil((existing.cooldownUntil.getTime() - now.getTime()) / 60_000);
      throw new GameError(
        'SLOT_COOLING',
        `That slot is still realigning — ${String(minutes)} minutes left`,
        409,
        { minutes },
      );
    }

    /**
     * Filling an EMPTY slot is free; moving an occupied one costs the cooldown.
     *
     * The price is changing your mind, not looking — so a player who has just
     * installed their first telescope is never made to wait before using it, and a
     * player who wants to sweep the galaxy pays for every step of the sweep.
     */
    const cooldownUntil = existing
      ? addMinutes(now, telescopeCooldownHours(level) * 60)
      : null;

    await tx
      .insert(watches)
      .values({
        observerPlayerId: observer.playerId,
        observerPlanetId: observer.planetId,
        slot,
        targetPlanetId,
        cooldownUntil,
      })
      // Re-pointing a slot discards its confirmation history — you are looking at
      // something new, so nothing is "last confirmed" about it.
      .onConflictDoUpdate({
        target: [watches.observerPlanetId, watches.slot],
        set: { targetPlanetId, detachedAt: null, lastStatus: null, lastConfirmedAt: null, cooldownUntil },
      });

    // "I can't tell if he's rich." Pointing a telescope at somebody is the moment
    // the Explorer becomes worth having, and it is where Design Law #2 says to
    // announce it. Guarded by `unlocksSeen`, so re-pointing announces nothing.
    await announceUnlocks(tx, observer.playerId, now);

    return { slot, targetPlanetId, cooldownUntil };
  });
}

/**
 * Read every telescope this player has pointed at something.
 *
 * The gradient is applied HERE, server-side. The response never contains the true
 * status when clarity does not permit it — a modified client has nothing to strip.
 */
export async function readTelescopes(
  db: Db,
  playerId: string,
  clock: Clock,
): Promise<WatchView[]> {
  const observerPlanet = alias(planets, 'watch_observer');
  const rows = await db
    .select({
      watch: watches,
      observer: observerPlanet,
      planet: planets,
      owner: accounts.displayName,
    })
    .from(watches)
    .innerJoin(observerPlanet, eq(watches.observerPlanetId, observerPlanet.id))
    .innerJoin(planets, eq(watches.targetPlanetId, planets.id))
    .leftJoin(players, eq(planets.controllerPlayerId, players.id))
    .leftJoin(accounts, eq(players.accountId, accounts.id))
    .where(and(
      eq(watches.observerPlayerId, playerId),
      // A watch belongs to the commander, not to a world forever. If that world
      // changes hands, its former controller must stop receiving live readings.
      eq(observerPlanet.controllerPlayerId, playerId),
      isNull(watches.detachedAt),
      eq(observerPlanet.seasonId, planets.seasonId),
    ));

  if (rows.length === 0) return [];

  const [me] = await db.select().from(players).where(eq(players.id, playerId));
  if (!me) throw new GameError('PLAYER_NOT_FOUND', 'No such player', 404);
  const [season] = await db.select().from(seasons).where(eq(seasons.id, me.seasonId));
  if (!season) throw new GameError('NO_PLANET', 'Join a galaxy first', 404);

  const now = clock.now();
  const nowMinutes = minutesSince(season.startsAt, now);
  const observerIds = [...new Set(rows.map((r) => r.watch.observerPlanetId))];
  const targetIds = rows.map((r) => r.planet.id);
  const levels = await instrumentLevels(db, [...observerIds, ...targetIds]);

  /**
   * STORED AIM IS NOT CURRENT AUTHORISATION.
   *
   * Watches deliberately survive temporary hardware loss so restoring an Uplink
   * restores the commander's chosen targets. The stored rows therefore cannot be
   * returned blindly: current effective level, current slot count, current season
   * and current distance are all rechecked on every read. Otherwise lowering a
   * Core, losing an Uplink, shrinking a Telescope or losing the observer world
   * would leave an old row leaking live fleet truth indefinitely.
   */
  const eligibleRows = rows.filter((row) => {
    const level = levelOf(levels, row.watch.observerPlanetId, 'TELESCOPE');
    return row.observer.seasonId === me.seasonId
      && row.planet.seasonId === me.seasonId
      && level >= 1
      && row.watch.slot >= 0
      && row.watch.slot < telescopeSlots(level)
      && withinTelescopeRange(level, distance(row.observer, row.planet));
  });
  if (eligibleRows.length === 0) return [];

  /**
   * Repair the read boundary for rows created before target uniqueness existed.
   * Keep the strongest eligible instrument; stable world/slot tiebreakers make
   * repeated reads choose the same assignment. The hidden legacy slot can then be
   * re-pointed normally, while it can never buy a second uncertainty roll.
   */
  eligibleRows.sort((a, b) => {
    const byLevel = levelOf(levels, b.watch.observerPlanetId, 'TELESCOPE')
      - levelOf(levels, a.watch.observerPlanetId, 'TELESCOPE');
    if (byLevel !== 0) return byLevel;
    const byWorld = a.watch.observerPlanetId.localeCompare(b.watch.observerPlanetId);
    return byWorld !== 0 ? byWorld : a.watch.slot - b.watch.slot;
  });
  const seenTargets = new Set<string>();
  const eligible = eligibleRows.filter((row) => {
    if (seenTargets.has(row.planet.id)) return false;
    seenTargets.add(row.planet.id);
    return true;
  });

  const truth = await fleetTruthFor(db, eligible.map((r) => r.planet.id), now);
  const moonRows = await seasonHasMoons(db, me.seasonId)
    ? await moonWatchStatus(db, eligible.map((r) => r.planet.id))
    : null;
  const views: WatchView[] = [];
  const confirmations: {
    observerPlanetId: string;
    slot: number;
    targetPlanetId: string;
    status: Exclude<FleetStatus, 'UNKNOWN'>;
    confirmedAt: Date;
  }[] = [];
  for (const row of eligible) {
    const myTelescope = levelOf(levels, row.watch.observerPlanetId, 'TELESCOPE');
    const target = row.planet;
    const veil = levelOf(levels, target.id, 'VEIL');
    const t = truth.get(target.id) ?? { status: 'HOME' as const, expectedHomeAt: null };

    const sinceConfirmed = row.watch.lastConfirmedAt
      ? Math.max(0, (now.getTime() - row.watch.lastConfirmedAt.getTime()) / 60_000)
      : 0;
    const eta = t.expectedHomeAt
      ? Math.max(0, Math.round((t.expectedHomeAt.getTime() - now.getTime()) / 60_000))
      : null;

    const reading = telescopeReading(
      myTelescope,
      veil,
      t.status,
      sinceConfirmed,
      eta,
      // Stable within its window: refreshing cannot improve the answer.
      // Slots are world-local. Two colonies can both own slot zero, so the world
      // id is part of the watch identity; seeding from player+slot correlated
      // otherwise independent watches and made their fog change in lockstep.
      telescopeSeed(`${row.watch.observerPlanetId}:${String(row.watch.slot)}`, nowMinutes),
    );

    if (reading.status !== 'UNKNOWN') {
      const confirmedAt = addMinutes(now, -reading.staleMinutes);
      /**
       * A READ THAT WRITES, THROTTLED TO WHAT THE READ ACTUALLY MEANS. D52.
       *
       * At CLEAR and FULL `staleMinutes` is always zero, so `confirmedAt` is always
       * `now` and this fired on EVERY call — which was tolerable while `/api/galaxy`
       * only refetched on window focus, and stopped being tolerable when it started
       * polling so that a reading labelled `live` is actually live. One row per
       * watched world per request, per player.
       *
       * The column exists so the INTERMITTENT and DEGRADED tiers can say how many
       * MINUTES old a reading is. A quarter of a minute of granularity is invisible
       * in every arithmetic that reads it — `staleness()` renders anything under a
       * minute as "live" — and it drops the write rate by whatever the poll interval
       * happens to be.
       */
      const advance = confirmedAt.getTime() - (row.watch.lastConfirmedAt?.getTime() ?? -Infinity);
      if (advance >= CONFIRM_GRANULARITY_MS) {
        confirmations.push({
          observerPlanetId: row.watch.observerPlanetId,
          slot: row.watch.slot,
          targetPlanetId: target.id,
          status: reading.status,
          confirmedAt,
        });
      }
    }

    views.push({
      observerPlanetId: row.watch.observerPlanetId,
      slot: row.watch.slot,
      targetPlanetId: target.id,
      targetName: target.name,
      ownerName: row.owner ?? `Neutral ${target.name}`,
      reading,
      ...(moonRows ? { moon: reading.status === 'UNKNOWN' ? 'UNKNOWN' as const : moonRows.get(target.id) ?? 'NONE' } : {}),
      cooldownUntil: row.watch.cooldownUntil,
    });
  }
  if (confirmations.length > 0) {
    const values = sql.join(confirmations.map(confirmation => sql`(
      ${confirmation.observerPlanetId}::uuid, ${confirmation.slot}::integer,
      ${confirmation.targetPlanetId}::uuid, ${confirmation.status}::text,
      ${confirmation.confirmedAt.toISOString()}::timestamptz
    )`), sql`, `);
    // One round trip for every slot. Lock in primary-key order, then recheck the
    // assignment and throttle so a concurrent retarget/read cannot corrupt history.
    await db.execute(sql`
      WITH observed (observer_planet_id, slot, target_planet_id, status, confirmed_at) AS (
        VALUES ${values}
      ), confirmed AS MATERIALIZED (
        SELECT w.observer_planet_id, w.slot, observed.status, observed.confirmed_at
          FROM watches AS w
          JOIN observed ON w.observer_planet_id = observed.observer_planet_id AND w.slot = observed.slot
         WHERE w.observer_player_id = ${playerId}::uuid
           AND w.target_planet_id = observed.target_planet_id
           AND w.detached_at IS NULL
           AND (w.last_confirmed_at IS NULL OR w.last_confirmed_at <= observed.confirmed_at
             - ${CONFIRM_GRANULARITY_MS}::double precision * interval '1 millisecond')
         ORDER BY w.observer_planet_id, w.slot
         FOR UPDATE OF w
      )
      UPDATE watches AS w
         SET last_status = confirmed.status, last_confirmed_at = confirmed.confirmed_at
        FROM confirmed
       WHERE w.observer_planet_id = confirmed.observer_planet_id AND w.slot = confirmed.slot
    `);
  }
  return views;
}

/** How much a confirmation has to move before it is worth a write. See above. */
const CONFIRM_GRANULARITY_MS = 15_000;

/* ── explorer ───────────────────────────────────────────────── */

export interface ProbeLaunch {
  missionId: string;
  arriveAt: Date;
  flightMinutes: number;
}

/**
 * Send a probe. Costs alloy and time, and MAY be detected.
 *
 * This is the decision the whole information layer exists to create: strike blind
 * now, or spend seven minutes to know — and accept that knowing may announce you.
 */
export async function launchProbe(
  db: Db,
  originPlanetId: string,
  targetPlanetId: string,
  clock: Clock,
  expectedPlayerId?: string,
): Promise<ProbeLaunch> {
  if (originPlanetId === targetPlanetId) {
    throw new GameError('SELF_PROBE', 'You already know what is on your own planet');
  }

  return db.transaction(async (tx) => {
    await lockWorlds(tx, [originPlanetId, targetPlanetId]);
    const origin = await loadLocked(tx, originPlanetId, clock, { expectedPlayerId });
    assertWorldOperational(origin);
    const cost = probeCostFor(origin.rulesetVersion, origin.buildings.CORE);
    if (origin.alloy < cost.alloy || origin.crystal < cost.crystal) {
      throw new GameError('INSUFFICIENT_RESOURCES', 'Not enough resources for a probe', 400, {
        context: 'probe',
      });
    }

    const [target] = await tx.select().from(planets).where(eq(planets.id, targetPlanetId));
    if (!target) throw new GameError('PLANET_NOT_FOUND', 'No such planet', 404);
    if (target.seasonId !== origin.seasonId) {
      throw new GameError('CROSS_SEASON', 'That planet is in another galaxy');
    }
    // A pirate fleet hides nothing: there is nothing to probe.
    if (target.kind === 'PIRATE') throw new GameError('NOT_A_TARGET', 'There is nothing to probe there', 409);
    if (target.vacationUntil && target.vacationUntil > origin.now) throw new GameError('TARGET_VACATION', 'That commander is on vacation.', 409);
    if (target.controllerPlayerId) {
      await assertCommanderStaying(tx, target.controllerPlayerId);
      await lockClanPlayers(tx, [origin.playerId, target.controllerPlayerId]);
      await assertClanHostilityAllowed(
        tx,
        origin.playerId,
        target.controllerPlayerId,
        origin.now,
      );
    }

    /**
     * FIVE SECONDS BEFORE THE SAME WORLD MAY BE PROBED AGAIN.
     *
     * The target row is already locked by `lockWorlds`, so concurrent taps from
     * two colonies under the same commander serialize before this read. The first
     * committed launch is therefore always visible to the second.
     *
     * MEASURED FROM THE LAUNCH. `departAt` is the instant of the decision, so the
     * five seconds are the same for a neighbour and for a world on the far rim;
     * dating it from the report would charge distance twice, once in the flight
     * and again in the cooldown.
     *
     * CANCELLED FLIGHTS ARE EXCLUDED. `sweepStranded` and `abandon()` mark a probe
     * whose event row was lost as `cancelled` and refund nothing — charging a wait
     * for a look the game itself failed to deliver would make a server fault cost
     * the player their turn.
     */
    const retarget = probeRetargetMinutes(origin.rulesetVersion);
    const cooldownFrom = addMinutes(origin.now, -retarget);
    const [recent] = await tx
      .select({ departAt: missions.departAt })
      .from(missions)
      .where(
        and(
          eq(missions.kind, 'probe'),
          isNull(missions.parentMissionId),
          eq(missions.ownerPlayerId, origin.playerId),
          eq(missions.targetPlanetId, targetPlanetId),
          inArray(missions.status, ['in_flight', 'resolved']),
          gt(missions.departAt, cooldownFrom),
        ),
      )
      .orderBy(desc(missions.departAt))
      .limit(1);
    if (recent) {
      const readyAt = addMinutes(recent.departAt, retarget);
      throw new GameError(
        'PROBE_COOLDOWN',
        'That world was probed too recently',
        409,
        {
          // A CODE PLUS ITS FIGURES, never a finished sentence (D55). The client
          // counts down against the instant; seconds are the fallback for a
          // surface that only has room for a number.
          until: readyAt.toISOString(),
          seconds: Math.max(1, Math.ceil((readyAt.getTime() - origin.now.getTime()) / 1000)),
        },
      );
    }

    const [originBase] = baseApplies(origin.rulesetVersion)
      ? await tx.select({ doc: v2Bases.doc }).from(v2Bases).where(eq(v2Bases.planetId, originPlanetId))
      : [];
    const originTechs = originBase ? settleDoc(originBase.doc, origin.now.getTime()).tree : undefined;
    const dist = distance(origin, target);
    const flightMinutes = travelExact(dist, probeSpeed(origin.rulesetVersion) * probeSpeedMult(originTechs));
    const arriveAt = addMinutes(origin.now, flightMinutes);
    assertSeasonOpenThrough(origin, addMinutes(arriveAt, flightMinutes));

    await saveResources(tx, originPlanetId, {
      alloy: origin.alloy - cost.alloy,
      crystal: origin.crystal - cost.crystal,
      deuterium: origin.deuterium,
    });

    const [mission] = await tx
      .insert(missions)
      .values({
        ...dispatchProvenance(origin.now, origin.playerId, origin.seasonId),
        // A probe is bought with alloy and crystal; it burns no deuterium.
        fuelPaid: 0,
        seasonId: origin.seasonId,
        kind: 'probe',
        ownerPlayerId: origin.playerId,
        originPlanetId,
        targetPlanetId,
        fleet: {},
        distance: dist,
        departAt: origin.now,
        arriveAt,
      })
      .returning();

    await schedule(tx, {
      seasonId: origin.seasonId,
      kind: 'mission_arrival',
      refId: mission!.id,
      resolveAt: arriveAt,
    });
    if (baseApplies(origin.rulesetVersion)) await tellClanOfDeed(tx, origin.playerId);

    /*
      A BATTERY'S SHOT, OUT ON THE APPROACH (owner playtests, 2026-11-24/25). A held world whose
      battery will stand by then gets one event when it opens fire, `fireLeadSeconds` before its
      last round reaches the craft `reachRadii` target radii out. Whether it fires is read then
      (`interceptProbe`); every screen hears of it while the craft still flies.
    */
    const [battery] = target.controllerPlayerId
      ? await tx.select({ readyAt: probeBatteries.readyAt }).from(probeBatteries).where(eq(probeBatteries.planetId, targetPlanetId))
      : [];
    if (battery) {
      const [originCore, targetCore] = await Promise.all([buildingLevelsOf(tx, originPlanetId), buildingLevelsOf(tx, targetPlanetId)]);
      const shot = probeShotMoment(origin, target, originCore.CORE, targetCore.CORE, origin.now.getTime(), arriveAt.getTime());
      if (battery.readyAt.getTime() <= shot.fireAt) {
        await schedule(tx, {
          seasonId: origin.seasonId,
          kind: 'probe_defence',
          refId: mission!.id,
          resolveAt: new Date(shot.fireAt),
          payload: { x: shot.point.x, y: shot.point.y, z: shot.point.z, hitAt: shot.at, from: shot.firePoint },
        });
      }
    }

    /**
     * A PROBE IS A CRAFT IN THE AIR, AND THE DISC SHOWS IT. D53.
     *
     * `galaxyTraffic` publishes it as a `probe` contact to everyone but its owner,
     * so the galaxy is told the same way a raid is. What it is NOT told is who
     * launched it or where it is going — a contact carries a bearing window and
     * nothing else, and "probing is loud" stays a fact the TARGET is told by their
     * own instruments, never one the disc gives away.
     */
    await publishShard(tx, origin.seasonId, 'launch');
    await publishReward(tx, origin.playerId);

    await recordLegacyActivity(tx, origin.playerId, origin.now);
    await recordPlayerLegacyFact(tx, origin.playerId, origin.seasonId, 'PROBES', `probe:${mission!.id}`, origin.now);
    await onScenarioPlanetProbed(tx, origin.playerId, origin.now);
    return { missionId: mission!.id, arriveAt, flightMinutes };
  });
}

/**
 * THE NEWEST LOOK PER TARGET, FOR ONE COMMANDER. D127 · D151.
 *
 * The complete Intel-centre history stays in `probe_reports`; this follows one
 * materialized row per target, so its work is bounded by remembered worlds rather
 * than by every probe the commander has ever sent.
 *
 * THE SILHOUETTE IS READ FROM THE MEMORY ROW, NOT JOINED FROM A REPORT. It used
 * to be an `innerJoin` on `probe_reports`, which made the record structurally
 * unable to come from anything but a probe — and a fleet that had just fought in
 * a world's orbit is a look by any definition the rest of this file uses.
 */
export interface WorldMemory {
  silhouette: NonNullable<typeof probeWorldMemories.$inferSelect['silhouette']>;
  seenAt: Date;
}
export type RememberedWorlds = ReadonlyMap<string, WorldMemory>;

export async function rememberedWorlds(
  db: Queryable,
  observerPlayerId: string,
): Promise<RememberedWorlds> {
  const rows = await db
    .select({
      targetPlanetId: probeWorldMemories.targetPlanetId,
      silhouette: probeWorldMemories.silhouette,
      seenAt: probeWorldMemories.seenAt,
    })
    .from(probeWorldMemories)
    .where(and(eq(probeWorldMemories.observerPlayerId, observerPlayerId), isNull(probeWorldMemories.invalidatedAt)));

  const out = new Map<string, WorldMemory>();
  for (const row of rows) {
    out.set(row.targetPlanetId, { silhouette: row.silhouette, seenAt: row.seenAt });
  }
  return out;
}

/**
 * ONE COMMANDER'S RECORD OF ONE WORLD, WRITTEN OR REPLACED. D127 · D151.
 *
 * THE ONLY WRITER, and that is the point of it existing. The probe path and every
 * arrival path go through here, so "the newest look wins" is decided once instead
 * of by whichever caller was written last — and a new craft that reaches a world
 * cannot record a memory that behaves differently from the two that already do.
 *
 * NEWEST WINS, AND THE TIE-BREAK MAY NOT BE NULL. The predicate used to compare
 * `(seen_at, report_id)` as a row, which is deterministic only while every row has
 * a report: a battle record carries none, SQL row comparison against NULL is NULL,
 * and a fresh battle would silently have failed to replace an ancient probe.
 * `coalesce` to a sortable text makes the second term total.
 */
export async function rememberWorld(
  tx: Tx,
  input: {
    observerPlayerId: string;
    targetPlanetId: string;
    seasonId: string;
    seenAt: Date;
    /** `SCAN`: a Gözcü saw the world on a route (Ay S53). */
    source: 'PROBE' | 'BATTLE' | 'SCAN';
    reportId?: string;
    /** Provided by the probe, which reads more than a silhouette. */
    silhouette?: NonNullable<typeof probeWorldMemories.$inferSelect['silhouette']>;
  },
): Promise<void> {
  /*
    BUILT FROM THE SAME PROJECTION THE GALAXY IS, narrowed to one world, so a
    record and a live reading can never disagree about what a world looks like.
    A caller that already holds a richer silhouette — the probe, which also brings
    home doctrines and the interceptor pad — passes its own.
  */
  let silhouette = input.silhouette;
  if (!silhouette) {
    const [outside] = await publicWorlds(tx, input.seasonId, input.seenAt, [input.targetPlanetId]);
    if (!outside) return;
    // A battle sees the moon over the world it fought at (S53).
    const moonRarity = await moonRarityOf(tx, input.targetPlanetId);
    silhouette = { ...silhouetteOf(outside), ...(moonRarity ? { moonRarity } : {}) };
  }

  await tx
    .insert(probeWorldMemories)
    .values({
      observerPlayerId: input.observerPlayerId,
      targetPlanetId: input.targetPlanetId,
      reportId: input.reportId ?? null,
      source: input.source,
      silhouette,
      seenAt: input.seenAt,
    })
    .onConflictDoUpdate({
      target: [probeWorldMemories.observerPlayerId, probeWorldMemories.targetPlanetId],
      set: {
        invalidatedAt: null,
        reportId: sql`excluded.report_id`,
        source: sql`excluded.source`,
        silhouette: sql`excluded.silhouette`,
        seenAt: sql`excluded.seen_at`,
      },
      // Two arrivals may land at the same instant. The tuple makes the winner
      // newest-first and deterministic on ties, with no NULL in either term.
      setWhere: sql`(excluded.seen_at, coalesce(excluded.report_id::text, ''))
        > (${probeWorldMemories.seenAt}, coalesce(${probeWorldMemories.reportId}::text, ''))`,
    });

  // The map this commander reads is a player-keyed projection. A record written
  // into a warm cache is a record the player does not have until a TTL expires.
  await publishWorldMemory(tx, input.observerPlayerId);
}

/**
 * A CRAFT OF THIS COMMANDER'S REACHED THAT WORLD, SO THEY HAVE SEEN IT. D151.
 *
 * Called from every arrival that puts an owned craft at another world — a raid, a
 * raid that bounces off protection, a battle with a rock, a strategic strike. The
 * fleet is eyes: it crossed the distance, it was in that orbit, and what the map
 * draws afterwards has to be what it found rather than what a probe saw before it.
 *
 * WHAT IT DOES NOT CARRY is as deliberate as what it does. `silhouetteOf` is the
 * OUTSIDE of a world — flag, development, orbital hardware, dome. The two readings
 * only a probe takes (combat doctrine and the interceptor pad) are not here and
 * must not be inferred: a raid is not a scan, and a record that quietly grew a
 * doctrine list nobody flew for would be the fog leaking through its own door.
 */
export const rememberVisitedWorld = async (
  tx: Tx,
  input: { observerPlayerId: string; targetPlanetId: string; seasonId: string; seenAt: Date },
): Promise<void> => rememberWorld(tx, { ...input, source: 'BATTLE' });

/**
 * THE WORLD AS A RAID LANDING NOW WOULD FIND IT, WITHOUT TOUCHING IT. D199.
 *
 * A row holds the economy as it was last written, and between writes the works go
 * on producing and the Aegis goes on charging. The probe used to read the row as it
 * lay: a world nobody had touched for five hours reported five-hour-old ore, and
 * the raid that followed — which does tick the world — found more than the report
 * said could be there. A probe is a look, not an act, so it locks nothing and
 * writes nothing: it computes what the battle's own tick would write.
 */
export async function standingAt(tx: Tx, target: typeof planets.$inferSelect, now: Date) {
  if (target.kind === 'NEUTRAL') {
    const { alloy, crystal, deuterium, shield } = await neutralStanding(tx, target, now);
    return {
      alloy,
      crystal,
      deuterium,
      bufferAlloy: target.bufferAlloy,
      bufferCrystal: target.bufferCrystal,
      bufferDeuterium: target.bufferDeuterium,
      shield,
    };
  }
  const [[season], levels, hardwareRows, faultRows] = await Promise.all([
    tx.select({ startsAt: seasons.startsAt, endsAt: seasons.endsAt, status: seasons.status, role: shards.role,
      tempoStartsAt: seasons.tempoStartsAt })
      .from(seasons).innerJoin(shards, eq(shards.id, seasons.shardId)).where(eq(seasons.id, target.seasonId)),
    buildingLevelsOf(tx, target.id),
    tx.select().from(satellites).where(eq(satellites.planetId, target.id)),
    /*
      WHAT IS BROKEN THERE, BECAUSE A PROBE READS THE SAME ECONOMY THE OWNER DOES.

      `economyAt` advances the target to `now` to price the report, and without this it
      would advance it as though every works were running — so a scout of a world whose
      refinery has been dark for six hours would come home with six hours of alloy that
      does not exist. The intel layer is the one thing in this game that must not be
      wrong about a number somebody paid to learn.

      It does NOT disclose the fault itself. This is the stock calculation; what a probe
      is entitled to SEE is decided by the report, and nothing here adds a line to it.
    */
    tx.select().from(planetFaults).where(eq(planetFaults.planetId, target.id)),
  ]);
  if (!season) throw new Error('probe target belongs to a missing season');
  const leak = faultRows.find((row) => row.kind === 'VAULT_LEAK');
  return economyAt(
    target,
    levels,
    hardwareOf(hardwareRows, levels),
    season,
    now,
    faultRows.map((row) => row.kind),
    /*
      SPENT = WHAT REACHED ORBIT PLUS WHAT IS ON ITS WAY, exactly as `loadLocked` reads
      it. Passing only the pending pile would let the probe's arithmetic overrun the
      ceiling and quote a world poorer than it is.
    */
    leak
      ? {
        alloy: leak.leakedAlloy + target.pendingLeakAlloy,
        crystal: leak.leakedCrystal + target.pendingLeakCrystal,
        deuterium: leak.leakedDeuterium + target.pendingLeakDeuterium,
      }
      : undefined,
    // D212: a Silent Space world's works run at half pace, and the report must say so.
    season.role === 'WAITING' ? SILENT_SPACE.productionPace : 1,
    // F2 Ortak Ocak & Honor Tier -4: the shares frozen on the world at its last write, as the owner's tick applies them.
    target.clanBonus,
    target.honorProductionShare,
  ).state;
}

/**
 * The Shipyard a probe was built in: its level supplies both the probe's accuracy and its stealth against a battery. A
 * base's stands in its own document; the old game's building table holds nothing for it, which made every probe a Shipyard
 * 0's (2026-12-27). `unseen`: its stealth where no battery is ready. A base's probe has none there (owner 2026-12-27): a
 * Radar stands under its rivals' Shipyards at every level, so counting them left one probe in twenty noticed.
 */
async function shipyardOf(tx: Tx, planetId: string): Promise<{ shipyard: number; unseen: number }> {
  const [base] = await tx.select({ doc: v2Bases.doc }).from(v2Bases).where(eq(v2Bases.planetId, planetId));
  if (base) return { shipyard: topLevel(base.doc.econ.buildings, 'SHIPYARD'), unseen: 0 };
  const shipyard = (await buildingLevelsOf(tx, planetId)).SHIPYARD;
  return { shipyard, unseen: shipyard };
}

/** The two worlds of a flight that looks at the far one, and what it reads it with. */
async function lookAlong(tx: Tx, mission: typeof missions.$inferSelect) {
  const [origin] = await tx.select().from(planets).where(eq(planets.id, mission.originPlanetId));
  const [target] = await tx.select().from(planets).where(eq(planets.id, mission.targetPlanetId));
  if (!origin || !target) throw new Error('a look references a missing planet');

  const levels = await instrumentLevels(tx, [target.id]);
  const veil = levelOf(levels, target.id, 'VEIL');
  const radar = levelOf(levels, target.id, 'RADAR');

  const { shipyard, unseen } = await shipyardOf(tx, mission.originPlanetId);
  // The battery is read at the ARRIVAL for the report, so a late worker changes nothing.
  const battery = await probeBatteryAt(tx, target, radar, mission.arriveAt);
  return { mission, origin, target, radar, unseen, battery, accuracy: probeAccuracy(shipyard, veil) };
}
type Look = Awaited<ReturnType<typeof lookAlong>>;

/** Snapshot the target and write both sides of the event. Called by the worker. */
export async function resolveProbe(
  tx: Tx,
  mission: typeof missions.$inferSelect,
  now: Date,
  rng: () => number,
): Promise<{ detected: boolean; bearing: Bearing }> {
  const look = await lookAlong(tx, mission);
  const { origin, target, radar, unseen } = look;

  /*
    ONE ROLL PER MISSION (`probeCatchRoll`, a stream of its own). A probe battery has
    already had its shot out on the approach (`interceptProbe`): a probe that reached the
    world got past it, and the same roll now meets today's detection. Caught by an armed
    battery there meant shot down; here it only means seen.
  */
  const detected = probeCatchRoll(mission.id) < detectChance(radar, unseen);
  const bearing = bearingBetween(target, origin);
  await writeLook(tx, look, now, rng, { by: 'PROBE', detected });

  // The target's radar log always gets a row; what the target may READ from it is
  // decided at read time by their radar level, never here.
  await tx.insert(scanEvents).values({
    targetPlanetId: target.id,
    originPlanetId: origin.id,
    detected,
    bearing,
    createdAt: now,
  });

  return { detected, bearing };
}

/**
 * A RAID IS A LOOK TOO (owner 2026-12-26): the fleet stood over the base, so its commander is left with what a probe
 * would have brought home, as the base stood when the raid ended (`now`). It is theirs at once (nothing has to fly it
 * back), no radar logs a probe, and the ships left at home are counted: they were on the field, not read by an instrument.
 */
export async function recordRaidLook(tx: Tx, missionId: string, now: Date): Promise<void> {
  const [mission] = await tx.select().from(missions).where(eq(missions.id, missionId));
  if (!mission) throw new Error(`raid flight ${missionId} is missing`);
  const report = await writeLook(tx, await lookAlong(tx, mission), now, seededFrom(mission.id, 0x4a1d_100), { by: 'RAID' });
  await rememberWorld(tx, {
    observerPlayerId: mission.ownerPlayerId,
    targetPlanetId: mission.targetPlanetId,
    seasonId: mission.seasonId,
    seenAt: now,
    source: 'BATTLE',
    reportId: report.id,
    ...(report.silhouette ? { silhouette: report.silhouette } : {}),
  });
}

/** Read the target as it stands and write the report. A probe's waits for the craft to come home; a raid's is delivered at once. */
async function writeLook(
  tx: Tx,
  { mission, target, battery, accuracy }: Look,
  now: Date,
  rng: () => number,
  taken: { by: 'PROBE'; detected: boolean } | { by: 'RAID' },
) {
  const unitRows = await tx.select().from(units).where(eq(units.planetId, target.id));
  const home: Record<string, number> = {};
  let presentCount = 0;
  let anyAway = false;
  for (const u of unitRows) {
    if (u.count <= 0) continue;
    if (u.location === PLANET_LOCATION) {
      home[u.hull] = (home[u.hull] ?? 0) + u.count;
      presentCount += u.count;
    } else if (isDockLocation(u.location)) {
      // Workshop ships are physically here, but never belong to the defending line.
      presentCount += u.count;
    } else if (isAway(u.location)) {
      anyAway = true;
    }
  }
  const homeFleet = home as Partial<Record<HullId, number>>;

  // The ore and the charge as they stand at this instant, not as the row lay. D199.
  const standing = await standingAt(tx, target, now);
  /**
   * WHAT A RAID COULD TAKE, NOT WHAT THE WORLD IS HOLDING. Owner report:
   * *"gezegende 50k kaynak gözüküyor ama dalıyom 300 alloy alıyorum. Böyle
   * saçmalık olmaz. Yağmalanabilir kaynak aralığını vermeli."*
   *
   * This fuzzed `alloy + crystal` — the whole pile — and three rules stand between
   * that figure and what a fleet flies home with: the vault floor is untouchable,
   * the grade takes a SHARE rather than the remainder, and uncollected ore is
   * exposed at only half that again while the vault does not cover it at all. On a
   * developed world the floor alone is most of the store, so the reported number
   * and the delivered number were never the same quantity — and a reading that
   * cannot be compared to the outcome it predicts is not intelligence.
   *
   * `computeLoot` runs with the hold taken out of the question, then a neutral's
   * tier-specific D haircut is applied through the same helper as battle resolution.
   * Thus this figure and the haul cannot drift. The hold stays out on purpose: it is a fact about the
   * attacker, and a probe that folded it in would report a different world to two
   * commanders.
   *
   * DECISIVE is the grade quoted, because it is the ceiling — the most this world
   * can be made to give up. A PARTIAL takes proportionally less and the player
   * already knows which of the two they are flying for.
   */
  const targetBuildings = await buildingLevelsOf(tx, target.id);
  let uncappedLoot = computeLoot(
    { alloy: standing.alloy, crystal: standing.crystal, deuterium: standing.deuterium },
    {
      alloy: standing.bufferAlloy,
      crystal: standing.bufferCrystal,
      deuterium: standing.bufferDeuterium,
    },
    vaultProtects(
      targetBuildings.VAULT,
      targetBuildings.REFINERY,
      targetBuildings.EXTRACTOR,
      targetBuildings.DEUTERIUM_PLANT,
    ),
    'DECISIVE', Number.MAX_SAFE_INTEGER,
    target.kind === 'NEUTRAL' || target.controllerPlayerId === null
      ? undefined
      : await commanderPvpBalance(tx, target.controllerPlayerId),
  );
  if (target.kind === 'NEUTRAL') {
    const [state] = await tx.select({ tier: neutralPlanetState.tier }).from(neutralPlanetState)
      .where(eq(neutralPlanetState.planetId, target.id));
    // A KM 1 abandoned base (tier 0, owner 2026-12-26) stands only on a base server, whose reading is the base itself (`probeBase` below).
    const tier = state?.tier === 0 ? 1 : state?.tier;
    if (tier !== 1 && tier !== 2 && tier !== 3) {
      throw new Error('neutral probe target lost its valid tier');
    }
    uncappedLoot = scaleNeutralDeuteriumLoot(uncappedLoot, tier);
  }
  const raidable = uncappedLoot.alloy + uncappedLoot.crystal + uncappedLoot.deuterium;
  // A raid stood over what a probe estimates (owner 2026-12-26): its bands are closed on the count.
  const band = (value: number, draw: () => number) => (taken.by === 'RAID' ? { low: Math.round(value), high: Math.round(value) } : fuzzBand(value, accuracy, draw));
  const stock = band(raidable, rng);
  /**
   * THE DEUTERIUM SHARE OF THE SAME FIGURE, FOR EVERY COMMANDER. D166.
   *
   * Owner instruction, and the gate it removes could not have been kept honestly:
   * The raidable total above sums ALL THREE resources, so the deuterium was already
   * inside the headline band. A commander without `ISOTOPE_SPECTROMETRY` was
   * reading it through the total, and one who had bought the project saw the same
   * ore twice — once in the band, once on its own line, and was sizing a hold
   * against a number that counted it twice.
   *
   * IT IS THE RAIDABLE SHARE, NOT THE TANK, and that is the other half of the fix.
   * This used to publish `target.deuterium` — the whole store — beside a band that
   * means "what a fleet could carry away", so the one line a commander read for
   * deuterium was measuring a different quantity from every other figure on the
   * screen. `computeLoot` is the single definition of exposure and both now read
   * it.
   *
   * A separate deterministic roll keeps this field from perturbing the other bands
   * or the detection roll, exactly as it did while it was gated.
   */
  const raidableDeuterium = uncappedLoot.deuterium;
  const deuteriumStock = band(raidableDeuterium, seededFrom(mission.id, 0x1d50_70e));
  /*
    THE DEFENCE BAND IS THE FORCE, NOT THE FURNITURE. D183, owner report against the
    launch sheet's own comparison: *"Yük gemisi ekliyorum gücüm artıyor ama yük
    gemilerinin saldırısı 0. Saçma değil mi?"*

    The same question lives on this side of the wire. `fleetValue` priced a world's
    defence off every hull standing there, so a hangar of Atlases and a pair of
    Prospectors read as a fortress and a probe sold that reading for fifty alloy.
    `combatValue` counts what can fire, which is what a raid actually meets — and it
    is the same quantity `ForceCompare` now measures the attacking wing in, so the
    two numbers on that screen are finally one comparison.

    THE SIZE BAND STILL COUNTS EVERY CRAFT, deliberately. "How many ships are
    there" is a different question from "how much of it shoots", and a probe that
    reported five hulls at a world holding eleven would be hiding the transports
    rather than pricing them.
  */
  const ready = partitionCombatFleet(homeFleet, unitRows.filter(row => row.location === PLANET_LOCATION).flatMap(row => row.damage)).eligible;
  const defence = band(combatValue(ready), rng);
  const size = band(presentCount, rng);
  /*
    THE THREE READINGS THAT TURN A FIREPOWER FIGURE INTO A FIGHT. D199.

    Firepower alone could not say whether a wing was the right size: the counter
    cycle moves a fight about as far as full research does, a charged Aegis further
    than either, and a hangar of transports holds off a raid that reads as facing
    nothing. So the probe also reads the SHAPE of what fires (gated by the same
    accuracy, so the Veil buys a wall its privacy), the Aegis charge at arrival and
    the unarmed hulls standing in the line.

    Each band draws from its own seeded stream, like the deuterium above, so the
    bands a report already carried and the detection roll below are untouched.
  */
  const line = garrisonOf(ready, {});
  const shape = classReading(line, accuracy, seededFrom(mission.id, 0xc1a_55e));
  const shield = fuzzBand(standing.shield, accuracy, seededFrom(mission.id, 0x5e1d_0a));
  const unarmed = fuzzBand(unarmedCount(line), accuracy, seededFrom(mission.id, 0x0a4_3ed));
  /*
    KLAN SAVUNMA DESTEĞİ (owner K9). The posture is a setting, read exactly; the clanmates'
    ships standing there are a reading of their own beside the home fleet's, fuzzed by the
    same accuracy on streams of their own, so not one band above moved when this arrived.
    Only a world taking support can hold any, so every other posture reports none. The posture
    read is the one in effect: outside a clan the door is shut whatever the setting (F1).
  */
  const [targetSeason] = await tx.select({ rulesetVersion: seasons.rulesetVersion }).from(seasons)
    .where(eq(seasons.id, target.seasonId));
  const targetMembership = target.kind !== 'NEUTRAL' && target.controllerPlayerId !== null
    && clanDefenseApplies(targetSeason?.rulesetVersion ?? 0)
    ? await activeClanMembership(tx, target.controllerPlayerId)
    : undefined;
  const postureRead = targetMembership !== undefined
    ? effectivePosture(target.defencePosture, targetMembership !== null)
    : null;
  // F2 E5: the rung the target's clan has bought, read like the posture — a setting, exact.
  const clanLevelRead = targetMembership ? await clanLevelOf(tx, targetMembership.clanId) : null;
  let supportRead: ProbeSupportReading | null = null;
  if (postureRead !== null && supportAccepted(postureRead) && target.controllerPlayerId !== null) {
    const standingSupport = await standingSupportAt(tx, {
      hostPlanetId: target.id,
      hostPlayerId: target.controllerPlayerId,
    });
    supportRead = {
      supporters: standingSupport.supporters,
      defence: fuzzBand(combatValue(standingSupport.fleet), accuracy, seededFrom(mission.id, 0x5a9_d1e)),
      fleetSize: fuzzBand(fleetCount(standingSupport.fleet), accuracy, seededFrom(mission.id, 0x5a9_517)),
      classReading: standingSupport.supporters > 0
        ? classReading(standingSupport.fleet, accuracy, seededFrom(mission.id, 0x5a9_c1a))
        : null,
    };
  }
  /*
    THE WEAPON, AND ONLY THE WEAPON. T12.

    This read predates the interception charge sharing the table, and untyped it
    reported the exact opposite of the truth: a defender loading the charge that
    would shoot a Death Star down came home on the report as BUILDING one. The
    interceptor flag a few queries below has always been typed; this one had no
    reason to be until D139 put a second kind of asset in the table.
  */
  /*
    AND EVERY WEAPON, NOT THE FIRST ROW. T11.

    The stockpile puts two on one pad, and an unordered `LIMIT 1` could meet the
    one still building before the one that can fly — telling an attacker they had
    an hour when they had none. Any ready weapon makes the pad READY.
  */
  const pad = await tx
    .select({ status: strategicAssets.status })
    .from(strategicAssets)
    .where(and(
      eq(strategicAssets.planetId, target.id),
      eq(strategicAssets.type, 'DEATH_STAR'),
      inArray(strategicAssets.status, ['BUILDING', 'PAUSED', 'READY']),
    ));
  /*
    AND A BLURRY LOOK AT AN EMPTY PAD IS NOT A GAP.
    `FEATURE_FLAGS.STRATEGIC_CRAFTING_ENABLED`.

    `UNKNOWN` means "your probe was not sharp enough to tell", and it is honest
    only while a pad could be holding something. With crafting off nobody can
    START one, so for every world in the galaxy the blurry answer and the sharp
    answer are the same answer — and the difference is not cosmetic, because the
    client prints `UNKNOWN` as a dossier row naming a weapon that has no forge, no
    research row and no launch control anywhere on the screen. Sub-75% accuracy is
    the COMMON case, so nearly every probe came home advertising a dead system.

    THE PAD IS STILL READ FIRST, AND THAT IS THE LOAD-BEARING PART. The build door
    is shut but `/api/death-star/launch` is not, so a weapon finished before the
    flag flipped can still fly. If one is standing there, the accuracy gate is
    doing real work again and `UNKNOWN` is the true reading — this collapses to
    NONE only when the pad is provably empty AND nobody can fill it.
  */
  const blurry = accuracy < DEATH_STAR.probeVisibilityAccuracy;
  const strategicStatus = blurry
    ? (FEATURE_FLAGS.STRATEGIC_CRAFTING_ENABLED || pad.length > 0
      ? 'UNKNOWN' as const
      : 'NONE' as const)
    : pad.some((asset) => asset.status === 'READY')
      ? 'READY' as const
      : pad.length > 0
        ? 'BUILDING' as const
        : 'NONE' as const;

  const [outside] = await publicWorlds(tx, target.seasonId, now, [target.id]);
  /*
    THE DOCTRINES RIDE HOME WITH THE SILHOUETTE. T9 · D124.

    They are not part of `silhouetteOf`, which derives from what is PUBLIC about a
    world — nothing about a commander's research is. This is the probe's own
    product: earned by flying there, frozen at the look, and stale from then on
    exactly like the rest of the record. Without it a 56% multiplier (D169) would sit
    invisibly on every battle and quietly devalue the scouting flight that the
    whole information layer is built to sell.
  */
  /*
    AS WINDOWS, combat v3 (owner 2026-10-25): no probe reads a level exactly, only a window
    holding it — two levels at the 80% ceiling. On a stream of its own, like the bands above.
  */
  const owner = target.controllerPlayerId;
  const held = owner === null ? new Map<string, number>() : await researchLevels(tx, owner);
  const research = owner === null
    ? undefined
    : researchReading(
      Object.fromEntries(COMBAT_RESEARCH_PROJECTS.map((id) => [id, held.get(id) ?? 0])),
      accuracy,
      seededFrom(mission.id, 0x7e5_ea7),
    );
  /*
    AND HOW MANY WEAPONS IT CAN SHOOT DOWN. T10 · owner, 2026-10-01.

    Read at the look and frozen with the rest of the record, like everything else
    D127 put here. It is the reading that turns a strategic strike into an
    intelligence decision rather than a purchase — and it is never public, so the
    only way to hold it is to have flown there. A COUNT, not a flag: one charge
    downs one weapon and a pad holds two or four, so the number is how many worlds
    a strike has to come from. Only READY charges: one still loading fires nothing.
  */
  const charges = owner === null ? [] : await tx
    .select({ id: strategicAssets.id })
    .from(strategicAssets)
    .where(and(
      eq(strategicAssets.planetId, target.id),
      eq(strategicAssets.type, 'INTERCEPTOR'),
      eq(strategicAssets.status, 'READY'),
    ));
  /*
    AND A COLONY'S LOYALTY. Owner, 2026-10-01: a Death Star costs a colony twenty points
    and takes it at twenty or less, so the attacker is entitled to the number that rule
    reads. As the tick would write it at this instant, and ROUNDED UP: a colony shown at
    twenty or less really is there, so the reading never promises a fall that won't come.
  */
  const loyalty = owner !== null && target.kind === 'COLONY'
    ? Math.ceil(loyaltyAt(
      target,
      await buildingLevelsOf(tx, target.id),
      (await tx.select({ id: planetFaults.id }).from(planetFaults)
        .where(eq(planetFaults.planetId, target.id))).length,
      now,
    ))
    : undefined;
  /*
    AND WHETHER A RAID WILL BE ANNOUNCED. Bildirim Merkezi, owner 2026-10-30 (decision 8):
    built or not and how many of its cheapest alert the wallet buys, read on one ladder
    that misses as often as the probe is inaccurate. The wallet itself never leaves.
  */
  const notificationCenter = owner === null ? undefined : await readCenterForProbe(tx, owner, accuracy, mission.id, now);
  /*
    AND THE MOON (S23, S53): rarity exactly, the fleet on it through this probe's band on a stream of its
    own so no band above moves, and whether a hop was under way. The rarity becomes the observer's memory.
  */
  const moon = await seasonHasMoons(tx, target.seasonId)
    ? await probeMoon(tx, target.id, (count) => fuzzBand(count, accuracy, seededFrom(mission.id, 0x300_f1e)), now)
    : undefined;
  // A base season's world is a base (G6b): the probe reads it as one. Its fleet at home is read as a band per ship type,
  // as uncertain as the readings above (owner 2026-12-16: "tahmini çalışmalı"), and its layout is kept for the scout view.
  const scouted = await probeBase(tx, target.id, mission.originPlanetId, now);
  const base: BaseReading | undefined = scouted && {
    ...scouted.report,
    ...(taken.by === 'RAID' ? { raid: true as const } : {
      fleet: fleetReading(scouted.report.fleet, (count, ship) => {
        const read = fuzzBand(count, accuracy, seededFrom(mission.id, 0xf1ee_700 + SHIP_TYPES.indexOf(ship)));
        return { low: read.low, high: read.high };
      }),
    }),
    scouted: true as const,
  };
  const silhouette = outside
    ? {
      ...silhouetteOf(outside),
      ...(base === undefined ? {} : { base }),
      ...(moon === undefined ? {} : { moon, moonRarity: moon.rarity }),
      ...(research === undefined ? {} : { research }),
      ...(owner === null ? {} : { interceptors: charges.length }),
      ...(owner === null ? {} : {
        probeBattery: battery ? { ready: battery.ready, capacity: battery.capacity } : null,
      }),
      ...(loyalty === undefined ? {} : { loyalty }),
      ...(notificationCenter === undefined ? {} : { notificationCenter }),
    }
    : null;

  const [written] = await tx.insert(probeReports).values({
    observerPlayerId: mission.ownerPlayerId,
    targetPlanetId: target.id,
    missionId: mission.id,
    accuracy,
    stock: { low: stock.low, high: stock.high },
    // Always present since D166 — the column stays nullable for the reports written
    // while it was gated behind research.
    deuteriumStock: { low: deuteriumStock.low, high: deuteriumStock.high },
    defence: { low: defence.low, high: defence.high },
    fleetSize: { low: size.low, high: size.high },
    classReading: shape,
    shield: { low: shield.low, high: shield.high },
    unarmed: { low: unarmed.low, high: unarmed.high },
    fleetHome: !anyAway,
    posture: postureRead,
    support: supportRead,
    clanLevel: clanLevelRead,
    strategicStatus,
    /**
     * WHAT THE CRAFT COULD SIMPLY SEE. D127.
     *
     * Everything above is a fuzzed band. This is exact, because it is the outside
     * of the world rather than its contents — whose flag is on it, how developed
     * it is, what is in orbit, whether a dome is up. All of it used to be on
     * `/api/galaxy` for the whole disc; D127 made it private, so this is now the
     * only way a commander learns it about a world their Telescope cannot reach.
     *
     * Built from the SAME projection the galaxy is, narrowed to one world, so a
     * probe's record and a live reading can never disagree about what a world
     * looks like.
     */
    silhouette,
    detected: taken.by === 'PROBE' && taken.detected,
    createdAt: now,
    // Written, but not readable until the craft is home. The snapshot is of this
    // instant — that is what was measured, and it is what the target's radar had
    // its chance against — but the observer learns none of it yet.
    deliveredAt: taken.by === 'PROBE' ? null : now,
  }).returning({ id: probeReports.id, silhouette: probeReports.silhouette });
  if (!written) throw new Error('report insert returned nothing');
  if (scouted) await tx.insert(v2ProbeLayouts).values({ reportId: written.id, layout: scouted.layout });
  return written;
}

/**
 * A PROBE MEETS A BATTERY OUT ON ITS APPROACH (owner playtest, 2026-11-24: "biraz geriden").
 *
 * Run by the probe's `probe_defence` event, at the point `probeShotMoment` put on the leg
 * every screen draws. The same single roll the arrival reads: below the armed battery's
 * chance the probe is shot down there and the mission ends; otherwise it flies on, and
 * at its arrival that roll is already above today's detection. Null when nothing fired.
 */
export async function interceptProbe(tx: Tx, input: {
  missionId: string;
  /** When the battery opens fire: the battery and the roll are read then. */
  firedAt: Date;
  /** When its last round reaches the craft, at `point`. */
  hitAt: Date;
  point: Vec3;
  /** Where the craft was when the battery opened fire. */
  from: Vec3;
  now: Date;
}) {
  const [mission] = await tx.select().from(missions)
    .where(and(eq(missions.id, input.missionId), eq(missions.kind, 'probe'), eq(missions.status, 'in_flight')))
    .for('update');
  if (!mission) return null;
  const [origin] = await tx.select().from(planets).where(eq(planets.id, mission.originPlanetId));
  const [target] = await tx.select().from(planets).where(eq(planets.id, mission.targetPlanetId));
  if (!origin || !target) throw new Error('probe references a missing planet');
  const radar = levelOf(await instrumentLevels(tx, [target.id]), target.id, 'RADAR');
  const { shipyard } = await shipyardOf(tx, origin.id);
  const battery = await probeBatteryAt(tx, target, radar, input.firedAt);
  if (!battery || battery.armedLevel === 0) return null;
  if (probeCatchRoll(mission.id) >= probeCatchChance(radar, shipyard, battery.armedLevel)) return null;
  await tx.update(missions).set({ status: 'resolved' }).where(eq(missions.id, mission.id));
  await shootDownProbe(tx, {
    battery, mission, target, firedAt: input.firedAt, shotAt: input.hitAt, point: input.point, from: input.from,
    bearing: bearingBetween(target, origin), now: input.now,
  });
  return { mission, target };
}

/* ── radar log ──────────────────────────────────────────────── */

export interface ScanView {
  at: Date;
  /** Which of the caller's worlds was scanned. Multi-world needs to know. */
  planetId: string;
  planetName: string;
  /** Only from Radar L2, and from THAT world's radar. */
  bearing: Bearing | null;
  /** Only from Radar L5. */
  originPlanetName: string | null;
  /** Only from Radar L5, alongside the disclosed origin name. */
  originPlanetId: string | null;
  /** The world's probe battery shot this one down (2026-11-24). */
  shotDown: boolean;
}

/**
 * What a defender may read from their own radar logs.
 *
 * The filtering happens in this function, not in the client. Below L5 the origin
 * is never placed in the response at all — there is nothing for a modified client
 * to reveal.
 *
 * IT TAKES EVERY WORLD THE COMMANDER HOLDS, AND IT USED TO TAKE ONE.
 *
 * `/api/intel` passed the CAPITAL and nothing else, so a probe against a colony
 * wrote its `scan_events` row and no surface in the game ever read it: a commander
 * could be scouted on three of their four worlds and be told nothing at all. The
 * screen made it worse by labelling the capital's log with the ACTIVE world's
 * radar level, so a Radar 5 capital's history could sit behind a "you have no
 * Radar" card belonging to a different world.
 *
 * EACH ROW IS GATED BY THE RADAR OF THE WORLD IT HAPPENED TO. That is the honest
 * reading — the instrument that caught the probe is the one on the world it flew
 * at — which is why the level is looked up per row rather than once for the call.
 */
export async function readRadarLog(
  db: Db,
  planetIds: readonly string[],
  limit = 20,
): Promise<ScanView[]> {
  if (planetIds.length === 0) return [];
  const originPlanet = alias(planets, 'scan_origin');
  const [levels, rows] = await Promise.all([
    instrumentLevels(db, planetIds),
    db
      .select({
        scan: scanEvents,
        originName: originPlanet.name,
        targetName: planets.name,
      })
      .from(scanEvents)
      .innerJoin(originPlanet, eq(scanEvents.originPlanetId, originPlanet.id))
      .innerJoin(planets, eq(scanEvents.targetPlanetId, planets.id))
      .where(and(
        inArray(scanEvents.targetPlanetId, [...planetIds]),
        eq(scanEvents.detected, true),
      ))
      .orderBy(desc(scanEvents.createdAt))
      .limit(limit),
  ]);

  return rows.map((r) => {
    const radar = levelOf(levels, r.scan.targetPlanetId, 'RADAR');
    return {
      at: r.scan.createdAt,
      planetId: r.scan.targetPlanetId,
      planetName: r.targetName,
      bearing: radarRevealsBearing(radar) ? (r.scan.bearing as Bearing | null) : null,
      originPlanetName: radarRevealsOrigin(radar) ? r.originName : null,
      originPlanetId: radarRevealsOrigin(radar) ? r.scan.originPlanetId : null,
      shotDown: r.scan.shotDown,
    };
  });
}

/**
 * Only what has actually come home. A probe in flight tells you nothing yet.
 *
 * THE LIMIT HAS TO COVER WHAT THE MAP REMEMBERS. It was ten, while
 * `probe_world_memories` is unbounded — one row per world ever probed — so from
 * the eleventh world onward the galaxy drew a REMEMBERED silhouette with a
 * "seen 3h ago" stamp while the dossier beside it offered the "nobody has ever
 * looked here" gap. One surface saying two things about one world.
 *
 * Keep the recent history AND the newest delivered report for every remembered
 * target. A fixed history cap alone cannot cover a season: the five-second interval
 * allows far more than forty distinct reports, leaving a REMEMBERED
 * world on the map whose dossier had fallen out of the only readable endpoint.
 */
export async function readProbeReports(db: Db, playerId: string, limit = 40) {
  const delivered = and(
    eq(probeReports.observerPlayerId, playerId),
    isNotNull(probeReports.deliveredAt),
  );
  const recent = await db
    .select({
      report: probeReports,
      targetName: planets.name,
    })
    .from(probeReports)
    .innerJoin(planets, eq(probeReports.targetPlanetId, planets.id))
    .where(delivered)
    .orderBy(desc(probeReports.createdAt))
    .limit(limit);

  const latestByTarget = await db
    .selectDistinctOn([probeReports.targetPlanetId], {
      report: probeReports,
      targetName: planets.name,
    })
    .from(probeReports)
    .innerJoin(planets, eq(probeReports.targetPlanetId, planets.id))
    .where(delivered)
    .orderBy(probeReports.targetPlanetId, desc(probeReports.createdAt));

  const rows = [...new Map(
    [...recent, ...latestByTarget].map((row) => [row.report.id, row]),
  ).values()].toSorted(
    (a, b) => b.report.createdAt.getTime() - a.report.createdAt.getTime(),
  );
  const current = await spatialHistory(db, playerId, rows.map(row => row.report.targetPlanetId));
  return rows.map((row) => ({
    spatiallyCurrent: current(row.report.targetPlanetId, row.report.createdAt),
    ...row,
    // Identity is part of the arrival snapshot. Joining the target's current
    // controller rewrote old intelligence after a capture and leaked ownership
    // the observer had not seen.
    targetUsername: row.report.silhouette?.owner ?? 'Neutral',
  }));
}

/**
 * WHICH WORLDS THIS COMMANDER MAY NOT LOOK AT YET, AND UNTIL WHEN. D121.
 *
 * The cooldown is enforced in `launchProbe` under the planet lock, which is the
 * only place it can be. This exists so the interface does not have to find out by
 * being refused: a control that offers a launch it knows will fail is a spinner
 * where a decision should be (principle 10), and the instant is the same instant
 * the guard reads, so the two can never disagree by a rounding.
 *
 * Only rows still inside the window are returned, so the list is bounded by how
 * many targets one commander probed in the last five seconds rather than history.
 */
export async function readProbeCooldowns(
  db: Db,
  playerId: string,
  now: Date,
): Promise<{ targetPlanetId: string; readyAt: Date }[]> {
  // The widest wait any season has bounds the read; each row's own season says how long it is.
  const rows = await db
    .select({ targetPlanetId: missions.targetPlanetId, departAt: missions.departAt, rulesetVersion: seasons.rulesetVersion })
    .from(missions)
    .innerJoin(seasons, eq(seasons.id, missions.seasonId))
    .where(
      and(
        eq(missions.kind, 'probe'),
        isNull(missions.parentMissionId),
        eq(missions.ownerPlayerId, playerId),
        inArray(missions.status, ['in_flight', 'resolved']),
        gt(missions.departAt, addMinutes(now, -Math.max(PROBE.retargetCooldownMinutes, BASE_PROBE_RETARGET_MINUTES))),
      ),
    );

  // Keep one row per world and let the newest launch decide its ready instant.
  const latest = new Map<string, Date>();
  for (const row of rows) {
    const readyAt = addMinutes(row.departAt, probeRetargetMinutes(row.rulesetVersion));
    if (readyAt <= now) continue;
    const held = latest.get(row.targetPlanetId);
    if (!held || readyAt > held) latest.set(row.targetPlanetId, readyAt);
  }
  return [...latest].map(([targetPlanetId, readyAt]) => ({ targetPlanetId, readyAt }));
}

/** The centre under a probe: the truth on the ladder, then the probe's noise on its own stream. */
async function readCenterForProbe(tx: Tx, playerId: string, accuracy: number, missionId: string, now: Date): Promise<CenterReading> {
  const [center] = await tx.select({ wallet: notificationCenters.wallet }).from(notificationCenters)
    .where(eq(notificationCenters.playerId, playerId));
  const cheapest = alertPrice('incoming_attack', 'T3', await commanderDeuteriumPerHour(tx, playerId));
  const freeWeek = await freeAlertsUntil(tx, playerId, now) !== null;
  return centerReading(centerStatus(center !== undefined, center?.wallet ?? 0, cheapest, freeWeek), accuracy, seededFrom(missionId, 0xb1_1d1e));
}
