import { landOnBase } from '../services/v2/homecoming.js';
import { openOrbit } from '../services/v2/raids.js';
import { RAID_COMING_KIND, RAID_FOUGHT_KIND, scheduleDefenderPush, sendDefenderPush } from '../services/v2/defenderPush.js';
import { RAID_APPROACH_PAYLOAD_KIND, RAID_AUTO_FOUGHT_KIND, RAID_ORBIT_LAST_KIND, RAID_ORBIT_READY_KIND, sendAutoFoughtPush, sendRaidApproachPush, sendRaidOrbitPush } from '../services/v2/raidPush.js';
import { settleBaseAt } from '../services/v2/base.js';
import { hasBaseSignals, resolveSignalArrival, resolveSignalReturn, resolveSignalSpawn } from '../services/v2/signal.js';
import { z } from 'zod';
import { MOON_LOCATION, PLANET_LOCATION } from '../services/unitLocation.js';
import { settleAdWatchLater } from '../services/ads/adWatches.js';
import { prepareBattleReplay, persistBattleReplay } from '../services/battleReplay.js';
import { shipReadyNotice } from '../services/arenaReady.js';
import { finishArenaTeamSeason } from '../services/arenaTeams.js';
import { commanderPvpBalance } from '../services/pvpBalance.js';
import { and, asc, eq, inArray, isNotNull, isNull, lte, ne, sql } from 'drizzle-orm';
import {
  activeBattleFleet,
  baseApplies,
  FAULT,
  probeSpeed,
  defendedTransfer,
  battleDominion,
  bookBattle,
  capLoadToSurvivors,
  combatValue,
  computeLoot,
  deuteriumOf,
  missionPaceOf,
  raidableStock,
  fleetCargo,
  fleetCount,
  fleetEntries,
  fleetSpeedMult,
  fleetValue,
  fleetTravelExact,
  garrisonOf,
  distance,
  massClass,
  radarRange,
  radarRevealsOrigin,
  seededFrom,
  DEBRIS,
  HULLS,
  NON_COMBATANT_HULLS,
  SEASON,
  SERVERS,
  seasonRankRewardProgram,
  escapeAllowed,
  fleetEscapeMinimumApplies,
  ESCAPE,
  resolveRaid,
  settleWreck,
  soloStack,
  shipDamageApplies,
  hpRadiationApplies,
  partitionCombatFleet,
  shipCanFight,
  shieldHp,
  selectSeasonReward,
  honorResourceValue,
  travelExact,
  vaultProtects,
  type Fleet,
  type Resources,
  missionSuppressesRadarWarning,
} from '@astera/rules';
import { BASE_EMP_MINUTES, earlyWarningMinutes, probeSpeedMult, settleDoc } from '@astera/rules/base2d';
import { addMinutes, type Clock } from '../clock.js';
import { attributeLegacyColonyLoss, recordPlayerLegacyFact, settleLegacyAttack } from '../services/legacyEvents.js';
import { importLegacyArchive, preserveLegacySeasonEvents } from '../services/legacyArchive.js';
import { deferLegacyRefresh } from '../services/legacy.js';
import type { Db, Tx } from '../db/client.js';
import {
  accounts,
  battleReports,
  botProfiles,
  buildings,
  buildOrders,
  clanMemberships,
  clanScoreEvents,
  clanWarContributions,
  clanWarMissions,
  clanWarOperations,
  clans,
  debrisFields,
  clanWarDominionEvents,
  clanSupportBattleResults,
  clanSupportDominionEvents,
  clanSupportWaves,
  dominionEvents,
  monumentBattleParticipants,
  monumentBattles,
  galaxyEvents,
  intergalacticConvoyRuns,
  miningRuns,
  missions,
  moonMoves,
  neutralPlanetState,
  planets,
  players,
  probeReports,
  researchOrders,
  pirateRaids,
  unknownSignals,
  unknownSignalState,
  tradeRuns,
  scheduledEvents,
  seasonResults,
  seasonRewardEntitlements,
  seasonCycles,
  seasonTelemetrySegments,
  seasons,
  shards,
  strategicAssets,
  strategicImpacts,
  strategicInterceptions,
  synthesisJobs,
  v2Bases,
  type SeasonStatsSnapshot,
} from '../db/schema.js';
import {
  loadLocked,
  lockSeason,
  orbitOf,
  recomputePlayerWealth,
  recomputeWealth,
  saveResources,
  setUnits,
} from '../services/planet.js';
import { grantRecoveryShield, permanentFleetCost } from '../services/attackProtection.js';
import { honorDefenceNavy } from '../services/honorNavy.js';
import { settlePlanetHonor } from '../services/honorPlanetBattle.js';
import { sealHonor } from '../services/honorSeason.js';
import { breakFaults, defenceOnline, onFaultSpawn, onVaultLeakFlush } from '../services/faults.js';
import { onFaultRepairComplete } from '../services/faultRepair.js';
import { onColonySecession, rescheduleLoyaltyWatch } from '../services/loyalty.js';
import { emptySeasonStats } from '../services/seasonArchive.js';
import { buildGalaxyRecord } from '../services/galaxyRecord.js';
import { clearMissionUnits, fleetOfMission } from '../services/mission.js';
import { resolvePirateArrival, resolvePirateReturn } from '../services/pirateRaid.js';
import { resolveUnknownSignalArrival, resolveUnknownSignalExpire, resolveUnknownSignalReturn, resolveUnknownSignalSpawn } from '../services/unknownSignal.js';
import {
  clanWarEscrowPlanetIds,
  resolveClanWarExpiry,
  resolveClanWarLeg,
} from '../services/clanWar.js';
import { resolveClanSupportLeg, resolveSupportExpiry } from '../services/clanSupport.js';
import { resolveTradeArrival, resolveTradeReturn } from '../services/trade.js';
import {
  resolveIntergalacticConvoyArrival,
  resolveIntergalacticConvoyReturn,
} from '../services/intergalacticConvoyRaid.js';
import { techOf } from '../services/researchState.js';
import { applyResearchCompletion } from '../services/research.js';
import {
  instrumentLevels,
  levelOf,
  rememberVisitedWorld,
  rememberWorld,
  interceptProbe,
  resolveProbe,
} from '../services/intel.js';
import {
  LEAD_TOLERANCE,
  inboundRadarLead,
  nextInboundRadarCheck,
  wakeStrategicInterceptions,
} from '../services/radar.js';
import { resolveMiningArrival, resolveMiningReturn } from '../services/mining.js';
import { announceUnlocks, notify } from '../services/notifications.js';
import { raiseClanAlarm } from '../services/clanAlarm.js';
import { creditVictoryWreck } from '../services/clanTreasury.js';
import { armPaidAlert, settlePaidAlert } from '../services/notificationCenter.js';
import {
  publicDominionLeader,
  publicControlTransferIdentity,
  publicPlanetIdentity,
  recordGalaxyEvent,
} from '../services/chronicle.js';
import { publish, publishShard } from '../stream/bus.js';
import { fleetChangesWatch, publishWatchChanges } from '../services/watchEvents.js';
import { wipeAllServers } from '../services/servers.js';
import { asteroidHourPayloadSchema, openAsteroidHour } from '../services/asteroidSpawn.js';
import { schedule, type EventRow } from './queue.js';
import { resolveNewcomerHour } from '../services/newcomerHour.js';
import {
  applyDeathStarStrike,
  endOccupation,
  endRecovery,
  finishDeathStarBuild,
} from '../services/strategic.js';
import { releaseStrike, resolveSettlement, resolveTransfer } from '../services/movement.js';
import { flightWitness, settleMissionRadiation, tellRadiationLoss } from '../services/radiation.js';
import {
  fireInterception,
  interceptOwedShot,
  interceptionLeg,
  nextCheckAt,
  triggerAt,
} from '../services/strategicInterception.js';
import { lockWorlds, safeHomePlanet } from '../services/ownership.js';
import { observeHonorOwner } from '../services/honorReference.js';
import { monumentOriginCapitals, prepareMonumentOriginChange } from '../services/monumentOwnership.js';
import { closeSeasonMonuments } from '../services/monumentSeasonClose.js';
import { closeSeasonRadiationBombs } from '../services/radiationBomb.js';
import { warnRadiationBombById } from '../services/radiationBombWarning.js';
import {
  reinforceNeutral,
  resolveNeutralBattle,
  returnAttackUntouched,
} from '../services/neutral.js';
import { dockDamaged, dockNotice, landShips, shipsIn } from '../services/shipDamage.js';
import { admiralForFlight, admiralHomeward, escortedBattle, finishAdmiralLeg, recordAdmiralBattle, reportAdmirals } from '../services/admiral.js';
import { admiralBonuses, withAdmiral } from '@astera/rules/arena';
import { applyBuildCompletion } from '../services/buildQueue.js';
import {
  allocateClanLoot,
  lockClanBattleScore,
  recordClanBattleScore,
} from '../services/clanLoot.js';
import {
  assertClanDominionLedgers,
  assertDominionLedgers,
  dominionScore,
} from '../services/dominion.js';
import { adminPlayerIdsInSeason } from '../services/admin.js';
import {
  flyingAlloy,
  flyingCrystal,
  flyingDeuterium,
  flyingValue,
  applyDelta,
  identityOfPlanet,
  lockLedgers,
  saveLedger,
} from '../services/battleSettlement.js';
import {
  defenderCountOf,
  foughtStations,
  lineOf,
  lockStationsAt,
  notifyLiftedSupporters,
  notifySupporters,
  settleStations,
  standStations,
  stationAdmirals,
  supportFactorOf,
  supportLossOf,
  supporterIdsOf,
  writeDefenderResults,
} from '../services/defenderLine.js';
import { resolveClanAid } from '../services/clanAid.js';
import { processGalaxyEventLifecycle } from '../services/galaxyEvents.js';
import { isHostileMission } from '../services/flight.js';
import { resolveNeutralCensus } from '../services/season.js';
import { onMonumentArrival, onMonumentLoss, onMonumentProbe, onMonumentRespawn } from './monumentHandlers.js';
import { onPlanetRadiationBoundary, onRadiationBombArrival, onRadiationBombIntercept, onRadiationBombInterceptImpact } from './radiationBombHandlers.js';
import { announceGateReady, landMoonMove, landOnMoon, landingBodyOf } from '../services/moonMovement.js';
import { moonsOf } from '../services/moon.js';
import { readHomeHealth, writeHomeHealth } from '../services/homeHealth.js';
import { settleEmptyMoon } from '../services/moonBattle.js';
import { settleMoonBirth } from '../services/moonBirth.js';
import { settleSynthesisJob } from '../services/synthesis.js';

export interface HandlerContext {
  db: Db;
  clock: Clock;
  /** Out-of-band operator identities never participate in the competitive ledger. */
  adminUsernames?: ReadonlySet<string>;
}

export type Handler = (ctx: HandlerContext, event: EventRow) => Promise<void>;

/**
 * Claim a mission for resolution, exactly once.
 *
 * Returns null if another worker already resolved it. This is what makes event
 * handling idempotent: an event delivered twice does nothing the second time,
 * so a crashed-and-retried worker cannot double-resolve a battle.
 */
async function claimMission(tx: Tx, missionId: string, eventResolveAt: Date) {
  const rows = await tx
    .update(missions)
    .set({ status: 'resolved' })
    .where(and(
      eq(missions.id, missionId),
      eq(missions.status, 'in_flight'),
      /*
        A CLAIMED ARRIVAL CAN OUTLIVE THE ETA IT WAS CLAIMED FOR. A transfer recall
        replaces its queue row, but the worker may already hold the deleted row in
        memory. The persisted ETA is authoritative: an event from before that ETA
        cannot settle the mission, even after its transaction resumes.
      */
      lte(missions.arriveAt, eventResolveAt),
    ))
    .returning();
  return rows[0] ?? null;
}

/** Lock every Dominion ledger in one stable player-id order. */
/* ── a probe battery's shot ────────────────────────────────── */

/**
 * A PROBE MEETS A BATTERY OUT ON ITS APPROACH (owner playtest, 2026-11-24).
 *
 * The event carries the point on the drawn leg; `interceptProbe` reads the battery at the
 * event's instant and rolls the probe's one roll. Shot down, the mission ends here and its
 * arrival event finds nothing to claim. The defender's gathered notice is written with the
 * shot; the sender hears it under the probe's own kind, because this is the answer that
 * craft was sent for.
 */
export const onProbeDefence: Handler = async ({ db, clock }, event) => {
  const missionId = event.refId;
  if (!missionId) throw new Error('probe_defence without refId');
  const vec = z.object({ x: z.number(), y: z.number(), z: z.number() });
  const { hitAt, from, ...point } = vec.extend({ hitAt: z.number(), from: vec }).parse(event.payload);
  await db.transaction(async (tx) => {
    await lockSeason(tx, event.seasonId);
    const shot = await interceptProbe(tx, {
      missionId, firedAt: event.resolveAt, hitAt: new Date(hitAt), point, from, now: clock.now(),
    });
    if (!shot) return;
    const { mission, target } = shot;
    await publishShard(tx, mission.seasonId, 'arrival');
    const scouted = await identityOfPlanet(tx, mission.targetPlanetId);
    await notify(tx, {
      playerId: mission.ownerPlayerId,
      kind: 'probe_report',
      payload: {
        shotDown: true,
        targetPlanetId: mission.targetPlanetId,
        targetUsername: scouted?.username ?? 'someone',
        targetPlanetName: target.name,
        ...(scouted?.clanTag ? { targetClanTag: scouted.clanTag } : {}),
      },
      at: clock.now(),
      refId: mission.id,
    });
    if (target.controllerPlayerId) {
      await armPaidAlert(tx, {
        seasonId: mission.seasonId,
        playerId: target.controllerPlayerId,
        kind: 'probe_detected',
        refId: missionId,
        now: clock.now(),
        payload: { targetPlanetId: target.id, targetPlanetName: target.name },
      });
      await announceUnlocks(tx, target.controllerPlayerId, clock.now());
    }
  });
};

/* ── mission arrival ────────────────────────────────────────── */

/**
 * An attacking fleet lands.
 *
 * Everything below happens in ONE transaction: combat, loot, disruption, both
 * ledgers, the report, and the return leg. Either all of it happened or none of
 * it did — there is no state in which a fleet has fought but not come home.
 */
export const onMissionArrival: Handler = async ({ db, clock, adminUsernames = new Set() }, event) => {
  const missionId = event.refId;
  if (!missionId) throw new Error('mission_arrival without refId');

  await db.transaction(async (tx) => {
    const season = await lockSeason(tx, event.seasonId);
    // An attack on a base is not fought on arrival: the fleet takes up orbit and stays a flight until it is.
    if (baseApplies(season.rulesetVersion) && await openOrbit(tx, missionId, event.resolveAt)) return;
    const mission = await claimMission(tx, missionId, event.resolveAt);
    if (!mission) return; // already resolved, or this queue row was superseded

    /**
     * THE WHOLE GALAXY WATCHES A FLIGHT END. D53.
     *
     * Every branch below ends a leg that somebody else could see: a raid resolving
     * into a debris field, a probe going home, a squadron landing. All of it is
     * public and all of it used to arrive on a twenty-second poll — which, for a
     * raid, meant the bombardment finished and the squadron then hung over the
     * world it had already destroyed until a timer happened along.
     *
     * Published on the CLAIM rather than at the end, for the reason the claim
     * exists: a redelivered event finds the mission already resolved, claims
     * nothing, returns here, and must not send three hundred clients to refetch a galaxy
     * that has not changed. And it is inside the transaction, so a resolution that
     * rolls back is never announced.
     */
    await publishShard(tx, mission.seasonId, 'arrival');
    if (fleetChangesWatch(mission.fleet)) {
      await publishWatchChanges(tx, [mission.originPlanetId, mission.targetPlanetId]);
    }

    // Every arrival may touch both endpoints; an acquisition also serializes on
    // its commander's immutable capital. Take all of them in one stable order.
    const [ownerCapital] = await tx
      .select({ id: planets.id })
      .from(planets)
      .where(and(
        eq(planets.controllerPlayerId, mission.ownerPlayerId),
        eq(planets.kind, 'CAPITAL'),
      ));
    const jointEscrowPlanetIds = mission.kind === 'clan_war'
      ? await clanWarEscrowPlanetIds(tx, mission.id)
      : [];
    const [originChangeTarget] = mission.kind === 'death_star'
      ? await tx.select({ kind: planets.kind }).from(planets).where(eq(planets.id, mission.targetPlanetId)) : [];
    const preparesMonumentOrigin = originChangeTarget?.kind === 'COLONY';
    const monumentCapitals = preparesMonumentOrigin
      ? await monumentOriginCapitals(tx, mission.targetPlanetId) : [];
    const lockedPlanetIds = [...new Set([
      mission.originPlanetId,
      mission.targetPlanetId,
      ...(ownerCapital ? [ownerCapital.id] : []),
      ...jointEscrowPlanetIds,
      ...monumentCapitals,
    ])].sort();
    for (const id of lockedPlanetIds) {
      await tx.select({ id: planets.id }).from(planets).where(eq(planets.id, id)).for('update');
    }
    if (preparesMonumentOrigin) await prepareMonumentOriginChange(tx, mission.targetPlanetId);

    /*
      A JOINT WAR LEG IS DISPATCHED BEFORE EVERY GENERIC BRANCH. Klan Ortak Savaşı.

      `mission_kind` carries one value for all four legs — which leg this actually
      is lives in `clan_war_missions` — so the relation is consulted first and the
      operation's own resolver takes it from there. Placed ahead of the ordinary
      branches deliberately: a clan-war mission must never fall through into the
      generic attack, transfer or return handling, each of which would settle it
      as something it is not.
    */
    if (mission.kind === 'clan_war') {
      await resolveClanWarLeg(tx, mission, clock.now(), adminUsernames);
      return;
    }
    /*
      KLAN SAVUNMA DESTEĞİ: both legs of a support wave, ahead of every generic branch
      for the same reason as the joint war — neither is a transfer, a raid or a return.
    */
    if (mission.kind === 'clan_support') {
      await resolveClanSupportLeg(tx, mission, clock.now());
      return;
    }

    if (mission.kind === 'death_star') {
      const [earlierImpact] = await tx
        .select({ id: missions.id })
        .from(missions)
        .where(and(
          eq(missions.kind, 'death_star'),
          eq(missions.status, 'in_flight'),
          eq(missions.targetPlanetId, mission.targetPlanetId),
          eq(missions.arriveAt, mission.arriveAt),
          sql`${missions.id} < ${mission.id}`,
        ))
        .limit(1);
      if (earlierImpact) {
        throw new Error(`death star ${mission.id} is waiting for ${earlierImpact.id}`);
      }
    }

    if (mission.kind === 'death_star') {
      /*
        A SHOT A LATE QUEUE STILL OWES COMES FIRST. If the weapon stood in a ring
        or a Telescope's sight with a charge ready before this instant, it died
        there and never arrives — see `interceptOwedShot`. On a punctual worker
        the event already fired and this mission never reached here in flight.
      */
      if (await interceptOwedShot(tx, mission, clock.now())) return;
      const result = await applyDeathStarStrike(tx, mission, clock.now(), adminUsernames);
      const outcome = result.outcome;
      await tx.insert(strategicImpacts).values({
        seasonId: mission.seasonId,
        missionId: mission.id,
        attackerPlayerId: mission.ownerPlayerId,
        defenderPlayerId: result.previousPlayerId,
        targetPlanetId: mission.targetPlanetId,
        outcome,
        damage: result.damage,
        destroyedFleet: result.destroyedFleet,
        destroyedResources: result.destroyedResources,
        levelChanges: result.levelChanges,
        destroyedOrders: result.destroyedOrders,
        shieldDestroyed: result.shieldDestroyed,
        loyaltyBefore: result.loyaltyBefore,
        loyaltyAfter: result.loyaltyAfter,
        createdAt: clock.now(),
      }).onConflictDoNothing({ target: strategicImpacts.missionId });
      await tx
        .update(strategicAssets)
        .set({ status: 'CONSUMED' })
        .where(and(
          eq(strategicAssets.missionId, mission.id),
          eq(strategicAssets.status, 'LAUNCHED'),
        ));
      await observeHonorOwner(tx, mission.ownerPlayerId, clock.now());
      /*
        A COLONY'S LOYALTY RIDES ON THE NEWS (owner, 2026-10-01), so a commander who never
        opens the report still learns their colony is slipping — or gone — from the bell.
      */
      const loyalty = result.loyaltyBefore === null || result.loyaltyAfter === null
        ? {}
        : { loyalty: { before: result.loyaltyBefore, after: result.loyaltyAfter } };
      const silence = baseApplies(season.rulesetVersion) ? { silentMinutes: BASE_EMP_MINUTES } : {};
      await notify(tx, {
        playerId: mission.ownerPlayerId,
        kind: 'death_star_result',
        payload: { outcome, targetPlanetId: mission.targetPlanetId, ...loyalty, ...silence },
        at: clock.now(),
        refId: mission.id,
      });
      if (outcome === 'CAPTURED') {
        await notify(tx, {
          playerId: mission.ownerPlayerId,
          kind: 'colony_captured',
          payload: { targetPlanetId: mission.targetPlanetId },
          at: clock.now(),
          refId: mission.id,
        });
      }
      if (result.previousPlayerId && result.previousPlayerId !== mission.ownerPlayerId) {
        await notify(tx, {
          playerId: result.previousPlayerId,
          kind: outcome === 'CAPTURED' ? 'colony_lost' : 'death_star_result',
          payload: { outcome, targetPlanetId: mission.targetPlanetId, ...loyalty, ...silence },
          at: clock.now(),
          refId: mission.id,
        });
      }
      const [impactWorld] = await tx
        .select({ name: planets.name, kind: planets.kind })
        .from(planets)
        .where(eq(planets.id, mission.targetPlanetId));
      // A moon's crack is not galaxy news; its breaking is written by `explodeMoon` (V49).
      if (impactWorld && mission.targetBody === 'PLANET' && outcome !== 'MOON_CRACKED' && outcome !== 'MOON_DESTROYED') {
        await recordGalaxyEvent(tx, {
          seasonId: mission.seasonId,
          kind: 'death_star_impact',
          refId: mission.id,
          subjectPlanetId: mission.targetPlanetId,
          payload: {
            planetName: impactWorld.name,
            outcome,
            capturable: impactWorld.kind !== 'CAPITAL',
          },
          occurredAt: clock.now(),
        });
      }
      if (outcome === 'CAPTURED') {
        const captured = await publicControlTransferIdentity(tx, mission.targetPlanetId);
        if (captured) {
          await recordGalaxyEvent(tx, {
            seasonId: mission.seasonId,
            kind: 'control_transfer',
            refId: mission.id,
            subjectPlanetId: mission.targetPlanetId,
            payload: captured,
            occurredAt: clock.now(),
          });
        }
      }

      /**
       * AND THE CRAFT SAW THE WORLD IT REACHED. D151.
       *
       * Written after the strike so the attacker remembers the world with its
       * Aegis drained. No ownership or sensor topology changes on EMP impact.
       */
      await rememberVisitedWorld(tx, {
        observerPlayerId: mission.ownerPlayerId,
        targetPlanetId: mission.targetPlanetId,
        seasonId: mission.seasonId,
        seenAt: clock.now(),
      });

      await publishShard(tx, mission.seasonId, outcome === 'CAPTURED' ? 'control' : 'impact');
      if (mission.targetBody === 'MOON') await publishShard(tx, mission.seasonId, 'moons');
      return;
    }

    if (mission.kind === 'transfer') {
      const outcome = await resolveTransfer(tx, mission, clock.now(), season.rulesetVersion);
      // A cloud took every ship: `radiation_lost` said so, and nothing was rerouted.
      if (outcome === 'REROUTED_CAPACITY' || outcome === 'REROUTED_OWNERSHIP') {
        // The world that closed its doors: a recalled flight was landing where it LEFT from.
        // Self-review 2026-09-23, R8.
        const landingPlanetId = mission.recalledAt !== null
          ? mission.originPlanetId
          : mission.targetPlanetId;
        const [target] = await tx
          .select({ name: planets.name })
          .from(planets)
          .where(eq(planets.id, landingPlanetId));
        await notify(tx, {
          playerId: mission.ownerPlayerId,
          kind: 'fleet_returned',
          payload: {
            trip: 'transfer_rerouted',
            reason: outcome === 'REROUTED_CAPACITY' ? 'CAPACITY' : 'OWNERSHIP',
            craft: fleetCount(mission.fleet),
            targetPlanetId: landingPlanetId,
            targetPlanetName: target?.name ?? 'an unknown world',
          },
          at: clock.now(),
          refId: mission.id,
        });
      }
      await publishShard(tx, mission.seasonId, 'transfer');
      return;
    }

    if (mission.kind === 'clan_transfer') {
      await resolveClanAid(tx, mission, clock.now(), season.rulesetVersion);
      await publishShard(tx, mission.seasonId, 'transfer');
      return;
    }

    if (mission.kind === 'settlement') {
      const outcome = await resolveSettlement(tx, mission, clock.now(), season.rulesetVersion);
      // Settlers a cloud finished are not a lost race: nothing is returning and the charge is
      // already home, so `radiation_lost` is the only word (plan F9).
      if (outcome !== 'LOST') {
        await notify(tx, {
          playerId: mission.ownerPlayerId,
          kind: outcome === 'CAPTURED' ? 'settlement_success' : 'settlement_lost',
          payload: { targetPlanetId: mission.targetPlanetId },
          at: clock.now(),
          refId: mission.id,
        });
      }
      if (outcome === 'CAPTURED') {
        const captured = await publicControlTransferIdentity(tx, mission.targetPlanetId);
        if (captured) {
          await recordGalaxyEvent(tx, {
            seasonId: mission.seasonId,
            kind: 'control_transfer',
            refId: mission.id,
            subjectPlanetId: mission.targetPlanetId,
            payload: captured,
            occurredAt: clock.now(),
          });
        }
      }
      /**
       * AND THE SETTLERS SAW THE ROCK THEY REACHED. D151.
       *
       * The interesting outcome here is the one that FAILED. A settlement whose
       * claim window closed under it is rerouted home having flown all the way to
       * a world somebody else now holds — and "who beat me to it" is precisely the
       * question the commander is left with. On a capture this is inert, because a
       * world you hold resolves without any record at all.
       *
       * A `transfer` and a `clan_transfer` are deliberately NOT here: one lands on
       * your own world and the other on a teammate's, whose identity and worlds
       * D114 already publishes live to the whole clan. Neither is a look at
       * anything the fog was hiding.
       */
      // Settlers a cloud finished never reached the rock, so they saw nothing of it.
      if (outcome !== 'LOST') {
        await rememberVisitedWorld(tx, {
          observerPlayerId: mission.ownerPlayerId,
          targetPlanetId: mission.targetPlanetId,
          seasonId: mission.seasonId,
          seenAt: clock.now(),
        });
      }

      await publishShard(tx, mission.seasonId, outcome === 'CAPTURED' ? 'control' : 'transfer');
      return;
    }

    if (mission.kind === 'return') {
      // A return leg travels BACKWARDS: its origin is the planet that was raided
      // and its target is the attacker's home, which is where the ships live.
      await settleReturn(tx, mission, mission.targetPlanetId, clock.now(), season.rulesetVersion);
      return;
    }

    /*
      A RAID THAT TURNED LANDS AT HOME AND FIGHTS NOTHING. K8.

      Stored forwards — origin home, target the world it was flying at — and its ships still
      parked under the mission at home, so it settles exactly like a return leg with nothing in
      the hold. No battle, no report, no loot; the owner is told it is back from the world it
      turned away from.
    */
    if (mission.kind === 'attack' && mission.recalledAt !== null) {
      await settleReturn(tx, mission, mission.originPlanetId, clock.now(), season.rulesetVersion, mission.targetPlanetId);
      return;
    }

    if (mission.kind === 'probe') {
      /**
       * A probe coming home.
       *
       * Nothing is measured on this leg — the snapshot was taken when it arrived.
       * All that happens here is that the answer becomes readable, which is the
       * point of making it fly back at all: the intel is a round trip, so scouting
       * is a commitment rather than a purchase.
       */
      if (mission.parentMissionId) {
        const deliveredAt = clock.now();
        const [delivered] = await tx
          .update(probeReports)
          .set({ deliveredAt })
          .where(and(
            eq(probeReports.missionId, mission.parentMissionId),
            isNull(probeReports.deliveredAt),
          ))
          .returning();
        // Nothing came back means a redelivery of an event already handled; the
        // report was marked delivered the first time and its owner already told.
        if (!delivered) return;
        const [probeLaunch] = await tx.select({ departAt: missions.departAt }).from(missions)
          .where(eq(missions.id, delivered.missionId));
        if (probeLaunch) await recordPlayerLegacyFact(tx, delivered.observerPlayerId, mission.seasonId, 'PROBES',
          `probe:${delivered.missionId}`, probeLaunch.departAt);

        if (delivered.silhouette) {
          await rememberWorld(tx, {
            observerPlayerId: delivered.observerPlayerId,
            targetPlanetId: delivered.targetPlanetId,
            seasonId: mission.seasonId,
            source: 'PROBE',
            reportId: delivered.id,
            silhouette: delivered.silhouette,
            // The record is what the probe SAW at the far world, not when the
            // return craft finally reached home. `createdAt` is that observation
            // instant; `deliveredAt` only gates when the player may read it.
            seenAt: delivered.createdAt,
          });
        }

        /**
         * THE INTEL HAS LANDED, AND SAYING SO IS THE POINT. D45.
         *
         * This branch used to set a timestamp and stop. A probe is the most
         * deliberate purchase in the game — alloy, a flight bay, a round trip, and
         * the risk of being caught — and the moment its answer became readable was
         * the one moment nothing was published: no notification, no stream event,
         * so not even the intel panel refreshed for a player who had it open.
         * "The information is the game", and the information arrived in silence.
         */
        const scouted = await identityOfPlanet(tx, delivered.targetPlanetId);
        // An abandoned base has nobody to identify, but it has a name.
        const [world] = scouted ? [] : await tx.select({ name: planets.name }).from(planets).where(eq(planets.id, delivered.targetPlanetId));
        await notify(tx, {
          playerId: delivered.observerPlayerId,
          kind: 'probe_report',
          payload: {
            targetPlanetId: delivered.targetPlanetId,
            targetUsername: scouted?.username ?? 'someone',
            targetPlanetName: scouted?.planetName ?? world?.name ?? 'an unknown world',
            ...(scouted?.clanTag ? { targetClanTag: scouted.clanTag } : {}),
            // Their radar caught it. The intel screen says so too; this is the
            // first time the player finds out, and it decides whether they are
            // expected.
            detected: delivered.detected,
          },
          at: deliveredAt,
          refId: mission.parentMissionId,
        });
        return;
      }

      /*
        Seeded from the mission id like combat, so a report — and whether it was
        detected — can be re-derived from its inputs.

        The BEARING is not read here any more. `resolveProbe` writes it to
        `scan_events`, which is the row `readRadarLog` gates from Radar L2; it used
        to be copied into the notification payload as well, where nothing gated it
        at all. One fact, one surface, one gate.
      */
      const { detected } = await resolveProbe(
        tx,
        mission,
        clock.now(),
        seededFrom(missionId),
      );
      if (detected) {
        const [target] = await tx
          .select()
          .from(planets)
          .where(eq(planets.id, mission.targetPlanetId));
        if (target?.controllerPlayerId) {
          /**
           * THE BEARING IS NOT IN THIS PAYLOAD, AND IT USED TO BE.
           *
           * The comment here said the bearing was carried and "what the player is
           * shown is decided at read time by their radar level". The read-time
           * gate was never written: `/api/notifications` returns `payload` raw, so
           * a Radar 1 defender could read the compass direction straight off the
           * API while `readRadarLog` — the surface that SELLS it from L2 — was
           * carefully returning null. Fog enforced in the UI is not enforced.
           *
           * It is not redacted here either, because there is nothing to redact:
           * the bearing belongs to the radar log, which is gated correctly and is
           * where the notification already sends the reader. One fact, one surface,
           * one gate. `scan_events` still records it for that log.
           */
          await notify(tx, {
            playerId: target.controllerPlayerId,
            kind: 'scan_detected',
            payload: {},
            at: clock.now(),
            refId: missionId,
          });
          await armPaidAlert(tx, {
            seasonId: mission.seasonId,
            playerId: target.controllerPlayerId,
            kind: 'probe_detected',
            refId: missionId,
            now: clock.now(),
            payload: { targetPlanetId: target.id, targetPlanetName: target.name },
          });
          // "Was someone poking at me?" — the feeling that opens the Radar, and
          // the one that opens the Veil. Design Law #2.
          await announceUnlocks(tx, target.controllerPlayerId, clock.now());
        }
      }

      // The trip home. Symmetric, because a probe is the same craft going the
      // other way — and it is scheduled inside the same transaction as the
      // snapshot, so a report can never exist with no way to reach its owner.
      const [probeOriginBase] = await tx.select({ doc: v2Bases.doc }).from(v2Bases).where(eq(v2Bases.planetId, mission.originPlanetId));
      const probeTechs = probeOriginBase ? settleDoc(probeOriginBase.doc, mission.departAt.getTime()).tree : undefined;
      const home = travelExact(mission.distance, probeSpeed(season.rulesetVersion) * probeSpeedMult(probeTechs));
      const backAt = addMinutes(clock.now(), home);
      const [ret] = await tx
        .insert(missions)
        .values({
          // A return leg is already paid for: fuel is charged in full at the outbound launch.
          fuelPaid: 0,
          seasonId: mission.seasonId,
          kind: 'probe',
          ownerPlayerId: mission.ownerPlayerId,
          originPlanetId: mission.targetPlanetId,
          targetPlanetId: mission.originPlanetId,
          fleet: {},
          distance: mission.distance,
          departAt: clock.now(),
          arriveAt: backAt,
          parentMissionId: mission.id,
        })
        .returning();
      await schedule(tx, {
        seasonId: mission.seasonId,
        kind: 'mission_arrival',
        refId: ret!.id,
        resolveAt: backAt,
      });
      return;
    }

    /*
      RADYASYON FIRST. Plan §3.5.4.

      The dose the wing took on the way in is settled before it does anything here — before
      it fights, before it finds a shield and turns round — so it arrives as what it is.
      A wing leaves home whole (I1) and takes one dose, so a cloud finishes all of it or
      none of it: one it finished never struck (D13), and nobody but its commander hears.
    */
    const dosed = await settleMissionRadiation(tx, mission, {
      storagePlanetId: mission.originPlanetId,
      observedAt: clock.now(),
      rulesetVersion: season.rulesetVersion,
    });
    const flown = dosed.mission;
    await tellRadiationLoss(tx, flightWitness(flown), dosed, clock.now());
    if (fleetCount(dosed.destroyed) > 0 && fleetCount(dosed.fleet) === 0) {
      await releaseStrike(tx, mission.id);
      await admiralHomeward(tx, 'mission', mission, null, clock.now());
      return;
    }

    const [targetWorld] = await tx
      .select({
        kind: planets.kind,
        controllerPlayerId: planets.controllerPlayerId,
        recoveryUntil: planets.recoveryUntil,
        protectedUntil: planets.protectedUntil,
      })
      .from(planets)
      .where(eq(planets.id, mission.targetPlanetId));
    if (!targetWorld) throw new Error('attack target vanished');
    // Ownership can change after launch. A fleet that reaches a world its own
    // commander now controls has no opponent and therefore no score exchange;
    // send it home intact instead of fighting itself or poisoning the retry queue.
    if (targetWorld.controllerPlayerId === mission.ownerPlayerId) {
      await returnAttackUntouched(tx, flown, clock);
      return;
    }
    if (
      (targetWorld.recoveryUntil !== null && targetWorld.recoveryUntil > clock.now())
      || (targetWorld.protectedUntil !== null && targetWorld.protectedUntil > clock.now())
    ) {
      await returnAttackUntouched(tx, flown, clock);
      /**
       * AND THE CRAFT SAW THE WORLD IT REACHED. D151.
       *
       * A squadron that finds a shield standing and turns round still CROSSED the
       * distance and still sat in that orbit. It is also the arrival where the
       * record matters most: "it was protected" is the answer to "why did nothing
       * happen", and a map that went on showing a pre-flight snapshot would leave
       * the commander with no way to reach it.
       */
      await rememberVisitedWorld(tx, {
        observerPlayerId: mission.ownerPlayerId,
        targetPlanetId: mission.targetPlanetId,
        seasonId: mission.seasonId,
        seenAt: clock.now(),
      });
      return;
    }
    /*
      AY: A RAID AIMED AT THE MOON (S2/S6, plan §6.9). If the moon broke up on the way, or the world fell
      neutral (nobody holds its moon, V42), there is nothing to fight and the wing turns home whole.
    */
    const onMoon = flown.targetBody === 'MOON';
    if (onMoon && (targetWorld.kind === 'NEUTRAL' || (await moonsOf(tx, [mission.targetPlanetId])).length === 0)) {
      await returnAttackUntouched(tx, flown, clock);
      return;
    }
    if (targetWorld.kind === 'NEUTRAL') {
      await resolveNeutralBattle(tx, flown, clock, season.rulesetVersion);
      /**
       * AND THE CRAFT SAW THE WORLD IT REACHED. D151.
       *
       * A rock is a world like any other here: the fleet was there, and what it
       * found — the tier's development, the claim window it may just have opened —
       * is what the disc has to draw until somebody looks again.
       */
      await rememberVisitedWorld(tx, {
        observerPlayerId: mission.ownerPlayerId,
        targetPlanetId: mission.targetPlanetId,
        seasonId: mission.seasonId,
        seenAt: clock.now(),
      });
      return;
    }

    if (!targetWorld.controllerPlayerId) {
      throw new Error('player attack target has no controller');
    }
    /*
      KLAN SAVUNMA DESTEĞİ: the clanmates' waves standing at this world, locked after the
      world and before any clan or player row — the one order (`defenderLine.ts`). An admin
      among their commanders makes the battle unscored: their ships set the host's factor.
    */
    // Clan support stands on the planet line only and never climbs to the moon (S29).
    const stationWaves: Awaited<ReturnType<typeof lockStationsAt>> = onMoon ? [] : await lockStationsAt(tx, {
      hostPlanetId: mission.targetPlanetId,
      rulesetVersion: season.rulesetVersion,
    });
    const supporterIds = supporterIdsOf(stationWaves);
    const adminPlayerIds = await adminPlayerIdsInSeason(
      tx,
      mission.seasonId,
      adminUsernames,
    );
    const scoreEligible =
      !adminPlayerIds.has(mission.ownerPlayerId)
      && !adminPlayerIds.has(targetWorld.controllerPlayerId)
      && supporterIds.every((id) => !adminPlayerIds.has(id));
    // Clan management takes a clan row before its player rows. Pre-lock the
    // score snapshots in stable order, then take player ledgers, so the shared
    // cross-system rows follow season→planet→clan→player and cannot form a cycle.
    if (scoreEligible) await lockClanBattleScore(tx, mission.id);
    // Launches already hold their sorted planet rows before player state. This
    // remains after every clan row above, and every player is locked by id, so a
    // launch cannot hold one half of the order while settlement holds the other.
    // Different colonies of one defender meet here and cannot overwrite scores.
    // A supporter's ledger never moves (owner, 2026-10-02), but `settleStations` writes their
    // row (wealth): it is taken here, in the one id order, never late after the attacker's.
    const lockedLedgers = await lockLedgers(tx, [
      mission.ownerPlayerId,
      targetWorld.controllerPlayerId,
      ...supporterIds,
    ]);
    const attackerLedger = lockedLedgers.get(mission.ownerPlayerId);
    const defenderLedger = lockedLedgers.get(targetWorld.controllerPlayerId);
    if (!attackerLedger || !defenderLedger) {
      throw new Error('battle controller changed before its player lock');
    }
    const leaderBefore = await publicDominionLeader(tx, mission.seasonId, adminPlayerIds);
    const before = attackerLedger.taken - attackerLedger.lost;
    const defenderBefore = defenderLedger.taken - defenderLedger.lost;

    const defender = await loadLocked(tx, mission.targetPlanetId, clock);
    const pvpBalance = await commanderPvpBalance(tx, defender.playerId);
    const attackerHomeId = await safeHomePlanet(tx, mission.ownerPlayerId, mission.originPlanetId);
    const attackerOrbit = await orbitOf(tx, attackerHomeId);

    const attackingFleet = await fleetOfMission(tx, mission.originPlanetId, missionId);
    if (fleetCount(attackingFleet) === 0) return;

    // Fighting hulls at home plus the emplacements, and the mining craft in
    // neither. `garrisonOf` is the single definition every battle surface reads.
    /*
      TWO SIDES, TWO MOMENTS. T8 · T9.

      The attacker's ladders were snapshotted onto the mission when they committed
      it; the defender's are read now, at the fight. An attacker who finished a
      doctrine mid-flight does not get it, and a defender who did does — which is
      the only reading under which each figure belongs to a decision somebody
      actually made.
    */
    const attackerTech = mission.tech ?? {};
    const defenderTech = await techOf(tx, defender.playerId);
    /*
      KOMUTA MERKEZİNDE KESİNTİ: THE DOME IS DARK AND THE GUNS DO NOT FIRE.
      Koloni arızaları, `CORE_OUTAGE`.

      The ships standing at home still fight — a crew does not need the Core to fly.
      What the Core runs is the Aegis and the fire control on the emplacements, and
      with it out both are simply absent from the line.

      THE GROUND GOES BACK AS IT CAME, and the block below is where that is done.
      `defenderSurvivors[hull] ?? 0` reads "not in the battle" as "annihilated", which
      is right for a gun that fought and lost and catastrophic for one that never
      fired: an outage would DESTROY a world's whole defensive line rather than
      silence it for one raid. `NON_COMBATANT_HULLS` pays for exactly the same branch
      one line up, for exactly the same reason.
    */
    const defenceDark = !defenceOnline(defender.faults, defender.empUntil, defender.now);
    /*
      AY: ONLY THE MOON'S SHIPS (S21). No ground guns, no Aegis, no support; the planet's fleet is a
      different body and stays out of it, as the moon's fleet stays out of a planet battle.
    */
    const moonLine = onMoon ? await readHomeHealth(tx, defender.planetId, 'MOON') : null;
    const lineFleet = moonLine?.fleet ?? defender.homeFleet;
    const lineDamage = moonLine?.damage ?? defender.homeDamage;
    const groundLine = onMoon || defenceDark ? {} : defender.ground;
    const homePartition = partitionCombatFleet(lineFleet, lineDamage);
    const defenders = garrisonOf(homePartition.eligible, groundLine);
    if (onMoon && fleetCount(defenders) === 0) {
      await settleEmptyMoon(tx, { mission: flown, defender, attackingFleet, clock });
      return;
    }
    /*
      TAKTİK GERİ ÇEKİLME. Owner decision, 2026-09-23 (`escape.ts`).

      Seeded from the mission id: any report can be re-derived from its inputs, which
      makes battles auditable and bug reports reproducible — and a raid the ships ran
      from is resolved twice from that same seed, once standing and once without them.
      The tank read here is the one the lift burns from; a season dealt before the
      rule never runs.
    */
    const stations = await standStations(tx, {
      waves: stationWaves,
      host: defender,
      rulesetVersion: season.rulesetVersion,
      now: defender.now,
    });
    const defenceNavy = await honorDefenceNavy(tx, mission.seasonId, [defender.playerId, ...supporterIds]);
    // Y9: the commander ship beside the wing lends its bonus; it is not a unit and is never hit.
    const escort = await admiralForFlight(tx, 'mission', missionId);
    const replayAttackers = [{ ...soloStack(attackingFleet, withAdmiral({ tech: attackerTech }, escort), flown.damage ?? undefined), contributionId: missionId, playerId: mission.ownerPlayerId }];
    const replayCapture = prepareBattleReplay(replayAttackers, [{ stackId: 'host', playerId: defender.playerId, fleet: defenders,
      tech: { tech: defenderTech }, damage: homePartition.damage.filter(lot => !NON_COMBATANT_HULLS.includes(lot.hull)) }, ...stations.map(station => station.stack)]);
    const raid = resolveRaid({
      recording: replayCapture.recording,
      // What the wing arrived with in damage (radiation on the way in); null when whole.
      stacks: replayAttackers,
      line: defenders,
      homeDamage: homePartition.damage.filter((lot) => !NON_COMBATANT_HULLS.includes(lot.hull)),
      maintenance: true,
      shield: defenceDark || onMoon ? 0 : defender.shield,
      rng: () => seededFrom(missionId),
      defender: { tech: defenderTech },
      deuterium: defender.deuterium,
      // From ruleset 15 the world's posture decides; before it, the season's rule. The moon is the
      // last stop: no Tactical Retreat from it (S55).
      escape: !onMoon && escapeAllowed(season.rulesetVersion, defender.defencePosture),
      minimumCombatShips: fleetEscapeMinimumApplies(season.rulesetVersion)
        ? ESCAPE.minimumCombatShips : 0,
      support: stations.map((station) => station.stack),
      hostPlayerId: defender.playerId,
      preciseDamage: hpRadiationApplies(season.rulesetVersion),
    });
    const result = raid.result;
    /*
      THE HOST'S OWN PART OF THE LINE. With no wave standing it IS the whole line; with
      waves, the aggregate also holds clanmates' ships, which must never be written into
      the host's home or dock — each wave's survivors go back to its own row below.
    */
    const hostOutcome = result.defenders[0]!;
    // F1: a line that lifted together leaves every wave untouched; the guns' battle is the one booked.
    const fought = foughtStations(stations, raid.escape);
    const defenderCount = defenderCountOf(fought);
    const escaped: Fleet = raid.escape?.kind === 'ESCAPED' ? raid.escape.ships : {};
    const liftFuel = raid.escape?.kind === 'ESCAPED' ? raid.escape.fuel : 0;
    // The line that actually stood — the guns alone when the ships ran.
    const stood: Fleet = {};
    for (const [hull, count] of fleetEntries(defenders)) {
      if ((escaped[hull] ?? 0) === 0) stood[hull] = count;
    }

    // Defender: survivors, plus whatever salvages out of the wreckage.
    const defenderHome: Fleet = {};
    for (const [hull, standing] of fleetEntries(lineFleet)) {
      /**
       * A CRAFT THAT NEVER ENTERED THE BATTLE IS CARRIED ACROSS BY HAND.
       *
       * It is absent from `defenderSurvivors` because it was absent from the
       * defending line, and `?? 0` reads that absence as annihilation — so the
       * change that stops a raid killing miners would, without this branch,
       * delete every one of them on every raid instead. The rule and its
       * bookkeeping have to move together.
       *
       * AND SO IS A SHIP THAT LIFTED OFF. The escape resolves the raid against the
       * guns alone, so the ships are exactly as absent from its survivors as a
       * Prospector — and would be deleted by the same `?? 0`.
       */
      defenderHome[hull] = NON_COMBATANT_HULLS.includes(hull) || (escaped[hull] ?? 0) > 0
        ? standing
        : (hostOutcome.survivors[hull] ?? 0) + (homePartition.excluded[hull] ?? 0);
    }
    for (const [hull, standing] of fleetEntries(onMoon ? {} : defender.ground)) {
      defenderHome[hull] = defenceDark
        ? standing
        : (hostOutcome.survivors[hull] ?? 0) + (result.defenceSalvage[hull] ?? 0);
    }
    await setUnits(tx, defender.planetId, defenderHome, onMoon ? MOON_LOCATION : PLANET_LOCATION);
    /*
      KALICI GEMİ HASARI. Owner decision K1, 2026-09-29.

      Defender survivors keep their wounds in the home hangar. Raiders carry their
      wounds through the return leg and land without healing or automatic docking.
      Seasons predating persistent damage still do not retain new battle wounds.
    */
    const damageRule = shipDamageApplies(season.rulesetVersion);
    const attackerDamage = damageRule ? result.attackerDamage : [];
    // The whole line's, for the report; host and support wounds stay with their owners.
    const defenderDamage = damageRule ? result.defenderDamage : [];
    const survivorLots = damageRule ? [...hostOutcome.survivorDamage, ...lineDamage.filter((lot) =>
      NON_COMBATANT_HULLS.includes(lot.hull) || (escaped[lot.hull] ?? 0) > 0 || !shipCanFight(lot))] : [];
    // A moon has no Repair Station: its wounded stay on it, as hopped ships do (V9).
    let defenderDock: Awaited<ReturnType<typeof dockDamaged>> = { autoRepaired: [], docked: [] };
    if (onMoon) await writeHomeHealth(tx, defender.planetId, defenderHome, survivorLots, 'MOON');
    else defenderDock = await dockDamaged(tx, { planetId: defender.planetId, ownerPlayerId: defender.playerId, lots: survivorLots, at: defender.now });
    await settleStations(tx, { stations: fought, outcomes: result.defenders, damageRule, now: defender.now, battle: escortedBattle('defence', result) });

    /**
     * Two piles, two exposures (D16).
     *
     * Storage is taken in full above the vault floor; ore still uncollected in the
     * works is taken at `COMBAT.lootBufferShare` and the vault does not reach it at
     * all. `computeLoot` reports the split precisely because this code has to debit
     * two different columns — deriving one from the other would silently overdraw
     * whichever pile happened to be smaller.
     */
    /*
      THE LIFT IS BURNED BEFORE THE RAIDER LOADS. The ships took off as the wing
      arrived, so the deuterium they flew on was gone before anything reached a hold;
      what the raider can take is what the tank held after. `resolveRaid` already
      refused the lift to a tank that could not pay it, so this never goes negative.
    */
    // A moon holds no stores: a moon battle takes nothing home (S21).
    const exposedStock = onMoon ? { alloy: 0, crystal: 0, deuterium: 0 } : {
      alloy: defender.alloy,
      crystal: defender.crystal,
      deuterium: defender.deuterium - liftFuel,
    };
    const exposedBuffer = onMoon ? { alloy: 0, crystal: 0, deuterium: 0 } : {
      alloy: defender.bufferAlloy,
      crystal: defender.bufferCrystal,
      deuterium: defender.bufferDeuterium,
    };
    const vaultFloor = vaultProtects(
      defender.buildings.VAULT,
      defender.buildings.REFINERY,
      defender.buildings.EXTRACTOR,
      defender.buildings.DEUTERIUM_PLANT,
    );
    const loot = computeLoot(
      exposedStock,
      exposedBuffer,
      vaultFloor,
      result.grade,
      // The ATTACKER's holds: it is their fleet carrying it home. T8.
      fleetCargo(activeBattleFleet(result.attackerSurvivors, result.attackerRetreated), attackerTech),
      pvpBalance,
    );
    /**
     * Dense Fuel Cells is discovered by a real PvP lesson, not a counter. D94.
     * Re-price the same exposed piles with effectively unlimited cargo; if more
     * was legally available than came home, cargo capacity changed the outcome.
     * This remains true even when proportional rounding leaves one unit unused.
     */
    const uncappedLoot = computeLoot(
      exposedStock,
      exposedBuffer,
      vaultFloor,
      result.grade,
      Number.MAX_SAFE_INTEGER,
      pvpBalance,
    );
    /**
     * THE CEILING THIS WORLD COULD HAVE BEEN MADE TO GIVE UP. 2026-09-14.
     *
     * DECISIVE with the hold taken out of the question — the exact figure a probe
     * reports (`intel.ts`) and the exact denominator the recovery shield is decided
     * against. Read from the SAME pre-battle snapshot the debit below uses, because
     * it cannot be recomputed afterwards: the stores have been emptied, and the
     * vault floor and the works exposure move underneath it with every tick.
     *
     * NOT `uncappedLoot`, which is quoted at the grade the battle actually reached.
     * A PARTIAL raid is supposed to sit at half of this, and measuring it against
     * its own share would make every PARTIAL look total.
     */
    const raidableBefore = raidableStock(
      exposedStock,
      exposedBuffer,
      vaultFloor,
      'DECISIVE',
      pvpBalance,
    );
    const cargoLimited =
      uncappedLoot.alloy + uncappedLoot.crystal + uncappedLoot.deuterium
      > loot.alloy + loot.crystal + loot.deuterium;
    const shieldAbsorbed = result.rounds.reduce((sum, round) => sum + round.shieldAbsorbed, 0);

    if (!onMoon) await saveResources(tx, defender.planetId, {
      alloy: defender.alloy - loot.fromStock.alloy,
      crystal: defender.crystal - loot.fromStock.crystal,
      deuterium: exposedStock.deuterium - loot.fromStock.deuterium,
      bufferAlloy: defender.bufferAlloy - loot.fromBuffer.alloy,
      bufferCrystal: defender.bufferCrystal - loot.fromBuffer.crystal,
      bufferDeuterium: defender.bufferDeuterium - loot.fromBuffer.deuterium,
      shield: result.shieldLeft,
    });

    /**
     * AND A DEFEAT HEAVY ENOUGH BUYS THE DEFENDER SIX HOURS. Owner instruction,
     * 2026-09-14.
     *
     * HERE, INSIDE THE BATTLE'S OWN TRANSACTION, with both player rows already held
     * `FOR UPDATE` by `lockLedgers` in id order — the same rows in the same order a
     * launch takes. That is what makes "attacking and protected at once" impossible
     * rather than unlikely: a commander cannot be granted a window on one connection
     * while spending it on another.
     *
     * AFTER THE DEBIT AND BEFORE THE REPORT, so the report can carry both halves of
     * the audit trail — what the loss was measured against, and what it bought.
     */
    /*
      WHAT THE DEFENDER IS ACTUALLY OUT, IN THE TWO CURRENCIES A BATTLE SPENDS.

      The ore is what flew away; the fleet is what stopped existing. Ground defence
      rebuilds most of itself from its own wreckage (`defenceSalvage`), so the
      gross loss would price Bastions the defender still owns — the shield reads
      the PERMANENT loss, which is the same figure Dominion is scored on.
    */
    // The host's own permanent loss: a clanmate's wave dying does not shield the host.
    const fleetLost = permanentFleetCost(hostOutcome.losses, result.defenceSalvage);
    const recovery = await grantRecoveryShield(tx, {
      playerId: defender.playerId,
      planetId: defender.planetId,
      balance: pvpBalance,
      lootLost: { alloy: loot.alloy, crystal: loot.crystal, deuterium: loot.deuterium },
      fleetLost,
      now: defender.now,
    });
    const recoveryShieldUntil = recovery.until;
    /*
      A DEFEAT HEAVY ENOUGH TO EARN A SHIELD ALSO BREAKS THE COLONY. Owner instruction:
      *"kalkan verilmesine sebep olmuş kadar bir saldırı yemişse ... en az 2 tane arıza
      rastgele eklensin."*

      Keyed on `earned`, not on `until`: the shield is refused to a defender with a raid of
      their own in the air and to a server-played commander, and neither refusal made the
      blow any lighter. A capital, a colony below the gate and a world with nothing left to
      break all come back silent from `breakFaults`.

      Idempotent through `claimMission` above: a redelivered arrival never gets here, and
      the draw is seeded from the mission so a replayed resolution breaks the same things.
    */
    // A moon battle leaves the planet's buildings alone (V44), as a Death Star on the moon does (S36).
    const colonyFaults = recovery.earned && !onMoon
      ? await breakFaults(tx, {
        seasonId: mission.seasonId,
        planetId: defender.planetId,
        now: defender.now,
        count: FAULT.attackFaults,
        seed: `attack:${missionId}`,
        lane: 'ATTACK',
        // Told in this battle's report below rather than as notifications. Owner decision.
        announce: false,
      })
      : [];

    const loyaltyLoss = defender.kind === 'COLONY'
      ? FAULT.battleLoyaltyLoss[result.grade]
      : 0;
    if (loyaltyLoss > 0) {
      await tx.update(planets)
        .set({ loyalty: Math.max(0, defender.loyalty - loyaltyLoss) })
        .where(eq(planets.id, defender.planetId));
      await rescheduleLoyaltyWatch(tx, {
        seasonId: mission.seasonId,
        planetId: defender.planetId,
        now: defender.now,
      });
      if (defender.loyalty > 0 && defender.loyalty - loyaltyLoss <= 0) {
        await attributeLegacyColonyLoss(tx, defender.planetId, [mission.ownerPlayerId]);
      }
    }

    const dominionBreakdown = scoreEligible
      ? battleDominion(
          loot.alloy + loot.crystal + loot.deuterium,
          result,
          season.rulesetVersion,
        )
      : null;
    /*
      A SUPPORTED LINE MOVES ONLY ITS HOST. Klan Savunma Desteği, owner 2026-10-02.

      The base transfer is the ordinary one. The support multiplies the HOST'S OWN fight by line
      power ÷ host power, at most ×5 — a host who loses loses ×D, one who wins gains ÷D — and
      the supporters' lost ships are added at face value, never multiplied (`defendedTransfer`,
      owner decision (b)). No supporter's ledger moves. One defender is the ordinary battle,
      booked exactly as it always was.
    */
    const supportedLine = defenderCount > 1;
    const hostPower = combatValue(defenders);
    const dominionSwing = dominionBreakdown === null
      ? 0
      : supportedLine
        ? defendedTransfer(
          dominionBreakdown.transfer,
          supportLossOf(fought, result.defenders),
          1,
          supportFactorOf(hostPower, fought),
        )
        : dominionBreakdown.transfer;
    const defenderDominionSwing = -dominionSwing;
    if (scoreEligible && !supportedLine) {
      bookBattle(
        attackerLedger,
        defenderLedger,
        loot.alloy + loot.crystal + loot.deuterium,
        result,
        season.rulesetVersion,
      );
    }
    if (scoreEligible && supportedLine) {
      applyDelta(attackerLedger, dominionSwing);
      applyDelta(defenderLedger, defenderDominionSwing);
    }
    if (
      attackerLedger.taken - attackerLedger.lost - before !== dominionSwing
      || defenderLedger.taken - defenderLedger.lost - defenderBefore !== defenderDominionSwing
    ) {
      throw new Error('Dominion ledger movement disagrees with its battle breakdown');
    }
    if (scoreEligible) {
      await saveLedger(tx, attackerLedger);
      await saveLedger(tx, defenderLedger);
      await recordClanBattleScore(tx, {
        missionId: mission.id,
        seasonId: mission.seasonId,
        attackerDelta: dominionSwing,
        defenderDelta: defenderDominionSwing,
        at: defender.now,
      });
      if (
        before !== attackerLedger.taken - attackerLedger.lost
        || defenderBefore !== defenderLedger.taken - defenderLedger.lost
      ) {
        await publishShard(tx, mission.seasonId, 'score');
      }
    }

    /**
     * PRICED HERE RATHER THAN AT THE INSERT BELOW, SO THE REPORT CAN CARRY IT.
     *
     * It is a pure function of the two loss lists, so computing it early moves
     * nothing: the debris row still uses this same figure a few lines down. What
     * it buys is a report that can say what the fight left in orbit — which is
     * the one consequence of a battle that belongs to whoever gets there first.
     *
     * AND THE COLLECTORS TAKE THEIR SHARE BEFORE IT IS ANYBODY'S. D200. The
     * attacker's surviving Garbage Collectors lift from the wreck at this instant —
     * the instant their return leg departs — and `settleWreck` hands back what is
     * left as the public field. Split the way the hulls were priced, so each
     * recovered material keeps the composition of the craft that actually died.
     */
    const totalRaw = flyingValue(result.attackerLosses) + flyingValue(result.defenderLosses);
    const made = totalRaw * DEBRIS.share;
    // Ay V16, S44: the moon's roll reads the whole wreck, before the collectors and the clan purse.
    const moonBorn = await settleMoonBirth(tx, { planetId: defender.planetId, missionId, wreck: made, now: defender.now });
    const share = (raw: number): number => (totalRaw > 0 ? made * (raw / totalRaw) : 0);
    const { salvage, field: settled } = settleWreck(
      {
        alloy: share(flyingAlloy(result.attackerLosses) + flyingAlloy(result.defenderLosses)),
        crystal: share(flyingCrystal(result.attackerLosses) + flyingCrystal(result.defenderLosses)),
        deuterium: share(
          flyingDeuterium(result.attackerLosses) + flyingDeuterium(result.defenderLosses),
        ),
      },
      activeBattleFleet(result.attackerSurvivors, result.attackerRetreated),
    );
    /*
      E4 ZAFER KASASI (F2). A line that clanmates stood in and held pays half of what it left
      in orbit into the host's clan purse, to the cap; the rest is the public field as ever.
    */
    let wreck = settled;
    let clanPurse: Resources | null = null;
    if (wreck && fought.length > 0 && result.grade === 'REPELLED') {
      const victory = await creditVictoryWreck(tx, {
        hostPlayerId: defender.playerId, seasonId: mission.seasonId, field: wreck, now: defender.now,
      });
      const left = victory.field;
      clanPurse = victory.purse;
      wreck = left.alloy + left.crystal + left.deuterium >= DEBRIS.minimum ? left : null;
    }
    const wreckValue = wreck ? wreck.alloy + wreck.crystal + wreck.deuterium : 0;
    const lifted = salvage.alloy + salvage.crystal + salvage.deuterium > 0;

    const [reportRow] = await tx.insert(battleReports).values({
      seasonId: mission.seasonId,
      missionId,
      appliedCapsules: mission.appliedCapsules,
      attackerPlayerId: mission.ownerPlayerId,
      defenderPlayerId: defender.playerId,
      targetPlanetId: defender.planetId,
      targetKind: 'PLAYER',
      targetBody: flown.targetBody,
      admirals: [...reportAdmirals('attack', escort), ...stationAdmirals(fought)],
      defenderCount,
      grade: result.grade,
      rounds: result.rounds,
      // Totals only: the split is for debiting the defender, not for the record.
      loot: { alloy: loot.alloy, crystal: loot.crystal, deuterium: loot.deuterium },
      attackerLosses: result.attackerLosses,
      defenderLosses: result.defenderLosses,
      // The two rosters that were on the board. Each side is shown only its own.
      attackerFleet: attackingFleet,
      // The whole line that stood — the host's and every clanmate wave's.
      defenderFleet: lineOf(stood, fought),
      defenceSalvage: result.defenceSalvage,
      attackerDamage,
      defenderDamage,
      colonyFaults,
      fleetEscape: raid.escape,
      /** Historical reports retain this field, but PvP no longer stops production. */
      disruptedMinutes: 0,
      // Below `DEBRIS.minimum` no field is written at all, so the report says
      // none rather than advertising wreckage nobody can fly out and collect.
      wreckValue,
      clanPurse,
      salvage,
      cargoLimited,
      shieldAbsorbed,
      dominionSwing,
      dominionRuleVersion: dominionBreakdown?.rulesetVersion ?? null,
      dominionLootValue: dominionBreakdown?.lootValue ?? null,
      dominionAttackerLossValue: dominionBreakdown?.attackerLossValue ?? null,
      dominionDefenderLossValue: dominionBreakdown?.defenderPermanentLossValue ?? null,
      dominionRawExchange: dominionBreakdown?.rawExchange ?? null,
      dominionEligible: scoreEligible,
      /*
        THE RECOVERY SHIELD'S AUDIT TRAIL. 2026-09-14.

        `raidableBefore` is the denominator the grant was decided against and cannot
        be recomputed from a resolved battle; `recoveryShieldUntil` is what it
        bought, or null when the thresholds were not met — or when the defender had
        a raid of their own in the air. Neither reaches the API: `readBattleReports`
        builds its payload field by field, and telling an attacker how much MORE was
        there is a disclosure the fog does not make.
      */
      raidableBefore: Math.round(raidableBefore),
      recoveryLossHours: recovery.hours,
      pvpBalance,
      recoveryShieldUntil,
      createdAt: defender.now,
    }).returning({ id: battleReports.id });
    if (!reportRow) throw new Error('battle report insert returned no row');
    await persistBattleReplay(tx, { source: { kind: 'BATTLE', id: reportRow.id }, seasonId: mission.seasonId, capture: replayCapture, result,
      context: { environment: onMoon ? 'MOON' : 'PLANET', aegisCapacity: onMoon ? 0 : shieldHp(defender.effectiveInstruments.AEGIS ?? 0), defenceOffline: defenceDark, escape: raid.escape, control: null }, at: defender.now });
    await notifyLiftedSupporters(tx, {
      missionId,
      hostPlanetId: defender.planetId,
      hostPlanetName: defender.name,
      stations,
      escape: raid.escape,
      now: defender.now,
    });
    if (supportedLine) {
      /*
        A SUPPORTED LINE KEEPS ITS OWN JOURNAL. `dominion_events` holds one attacker and
        one defender and insists the transfer is the raw exchange; this battle moved
        several defenders by a corrected transfer, so each of them is a row here and the
        season's ledger audit reads both tables.
      */
      await writeDefenderResults(tx, {
        seasonId: mission.seasonId,
        reportId: reportRow.id,
        host: {
          playerId: defender.playerId,
          outcome: hostOutcome,
          power: hostPower,
          lootLost: { alloy: loot.alloy, crystal: loot.crystal, deuterium: loot.deuterium },
        },
        stations: fought,
        outcomes: result.defenders,
        hostDelta: scoreEligible ? defenderDominionSwing : 0,
        now: defender.now,
      });
      if (scoreEligible && dominionBreakdown) {
        await tx.insert(clanSupportDominionEvents).values([
          {
            seasonId: mission.seasonId,
            missionId,
            reportId: reportRow.id,
            playerId: mission.ownerPlayerId,
            role: 'ATTACKER' as const,
            rulesetVersion: season.rulesetVersion,
            attackerCount: 1,
            defenderCount,
            baseExchange: dominionBreakdown.transfer,
            adjustedTransfer: dominionSwing,
            delta: dominionSwing,
            createdAt: defender.now,
          },
          {
            seasonId: mission.seasonId,
            missionId,
            reportId: reportRow.id,
            playerId: defender.playerId,
            role: 'DEFENDER' as const,
            rulesetVersion: season.rulesetVersion,
            attackerCount: 1,
            defenderCount,
            baseExchange: dominionBreakdown.transfer,
            adjustedTransfer: dominionSwing,
            delta: defenderDominionSwing,
            createdAt: defender.now,
          },
        ]);
      }
      await notifySupporters(tx, {
        missionId,
        reportId: reportRow.id,
        grade: result.grade,
        hostPlanetId: defender.planetId,
        hostPlanetName: defender.name,
        stations: fought,
        outcomes: result.defenders,
        attackerLost: fleetCount(result.attackerLosses),
        now: defender.now,
      });
    } else {
      await tx.insert(dominionEvents).values({
        seasonId: mission.seasonId,
        missionId,
        attackerPlayerId: mission.ownerPlayerId,
        defenderPlayerId: defender.playerId,
        rulesetVersion: season.rulesetVersion,
        eligible: scoreEligible,
        lootValue: dominionBreakdown?.lootValue ?? null,
        attackerLossValue: dominionBreakdown?.attackerLossValue ?? null,
        defenderLossValue: dominionBreakdown?.defenderPermanentLossValue ?? null,
        rawExchange: dominionBreakdown?.rawExchange ?? null,
        transfer: dominionSwing,
        createdAt: defender.now,
      });
    }

    // The attacking stack is gone from the origin either way; survivors become a
    // new return mission, and the dead simply cease to exist.
    /**
     * THE WRECKAGE. D32.
     *
     * A share of every non-ground hull destroyed on BOTH sides, left at the
     * defender's coordinates for anyone to come and take. Ground units are excluded
     * because they already have `defenceSalvage` — counting them here would return
     * about 85% of a defender's losses and make a fortress profit from being
     * attacked.
     *
     * `!HULLS[id].ground` rather than `MOBILE_HULLS` membership, and the filter
     * stays that way even though a Prospector no longer defends: it is the LOSSES
     * that are priced here, and a craft that was never in the line never appears
     * in them. Narrowing this to `MOBILE_HULLS` would drop a hull the day one is
     * added that is neither ground nor attack-legal.
     *
     * WEALTH, NEVER DOMINION. Nothing here touches a ledger — wreckage was not
     * taken FROM anybody, so crediting it to the ladder would create score from
     * nothing and break the zero-sum guarantee D2 rests on.
     *
     * `wreck` is priced above the battle report, which carries the same figure —
     * after the collectors, so the field and the report name the same remainder.
     */
    let wreckFieldId: string | null = null;
    if (wreck) {
      const [row] = await tx
        .insert(debrisFields)
        .values({
          seasonId: mission.seasonId,
          planetId: defender.planetId,
          body: onMoon ? 'MOON' : 'PLANET',
          // Stored beside the anchor, so a void field and a world field are read
          // through the same three columns. D150.
          x: defender.x,
          y: defender.y,
          z: defender.z,
          missionId,
          alloy: wreck.alloy,
          crystal: wreck.crystal,
          deuterium: wreck.deuterium,
          createdAt: defender.now,
        })
        .returning({ id: debrisFields.id });
      wreckFieldId = row?.id ?? null;
    }

    // The defender's own HUD counts the window down and every disc in the galaxy
    // draws their worlds as PROTECTED, so the reads move immediately rather than on
    // the next minute's poll.
    if (recoveryShieldUntil) await publishShard(tx, mission.seasonId, 'protection');

    await clearMissionUnits(tx, mission.originPlanetId, missionId);
    await recordAdmiralBattle(tx, 'mission', missionId, escortedBattle('attack', result));
    let returnId: string | null = null;

    if (fleetCount(result.attackerSurvivors) > 0) {
      /**
       * THE BEACON APPLIES TO THE TRIP HOME TOO. D25 said "out and back".
       *
       * `launchAttack` passes `fleetSpeedMult(origin.orbit)`; this called the
       * two-argument form, so `boost` defaulted to 1 and a raid flew out 1.3× faster
       * and came home at walking pace. The satellite costs 11,000 alloy and 3,500
       * crystal, the card copy promises the round trip, and `packages/sim` already
       * prices the return leg WITH the multiplier — so the simulator was valuing a
       * benefit the server did not deliver, which is the mirror image of the
       * standing rule that it must not price what it refuses to simulate.
       *
       * It reads the ATTACKER's orbit, which is where the beacon is. Reading the
       * mission's own origin would be wrong on a return leg: a return row is stored
       * with its two ends swapped (D28), so `originPlanetId` is the world that was
       * raided.
       */
      /*
        AND AT THE PACE IT WENT OUT. Owner decision, 2026-10-06: "Bacakların eşit yarı yarıya
        bölünmesi lazım" — a slow raid comes home as slowly as it flew, so the round trip the
        launch sheet quoted is the one flown.
      */
      const home = fleetTravelExact(
        mission.distance,
        result.attackerSurvivors,
        { boost: fleetSpeedMult(attackerOrbit), tech: attackerTech, pace: missionPaceOf(mission.pace) },
      ) * (escort ? admiralBonuses(escort.ship, escort.level).time : 1);
      const arriveAt = addMinutes(defender.now, home);
      const [ret] = await tx
        .insert(missions)
        .values({
          // A return leg is already paid for: fuel is charged in full at the outbound launch.
          fuelPaid: 0,
          seasonId: mission.seasonId,
          kind: 'return',
          ownerPlayerId: mission.ownerPlayerId,
          originPlanetId: mission.targetPlanetId,
          targetPlanetId: mission.originPlanetId,
          // Back between the same two bodies it flew out between (S34).
          originBody: mission.targetBody,
          targetBody: mission.originBody,
          fleet: result.attackerSurvivors,
          loot: { alloy: loot.alloy, crystal: loot.crystal, deuterium: loot.deuterium },
          // Beside the loot, never inside it: wreck is Wealth, not an exchange. D200.
          salvage: lifted ? salvage : null,
          // Judged on landing, not in the air. Kalıcı gemi hasarı.
          damage: attackerDamage.length > 0 ? attackerDamage : null,
          tech: mission.tech,
          distance: mission.distance,
          pace: missionPaceOf(mission.pace),
          departAt: defender.now,
          arriveAt,
          // Links safely docked loot back to the immutable D114 launch roster.
          parentMissionId: mission.id,
        })
        .returning();
      await setUnits(
        tx,
        mission.originPlanetId,
        result.attackerSurvivors,
        ret!.id,
        mission.ownerPlayerId,
      );
      await schedule(tx, {
        seasonId: mission.seasonId,
        kind: 'mission_arrival',
        refId: ret!.id,
        resolveAt: arriveAt,
      });
      returnId = ret!.id;
    }
    await admiralHomeward(tx, 'mission', mission, returnId, defender.now);

    // A raid moves stock and destroys units on both sides, so both Wealth figures
    // are stale the moment it resolves — and Wealth gates who may attack whom.
    await recomputeWealth(tx, defender.planetId, clock.now());
    await recomputePlayerWealth(tx, mission.ownerPlayerId, clock.now());

    const [attackerIdentity, defenderIdentity] = await Promise.all([
      identityOfPlanet(tx, attackerHomeId),
      identityOfPlanet(tx, defender.planetId),
    ]);

    if (defenderIdentity) {
      await recordGalaxyEvent(tx, {
        seasonId: mission.seasonId,
        kind: 'bombardment',
        refId: missionId,
        subjectPlanetId: defender.planetId,
        payload: {
          planetName: defenderIdentity.planetName,
          commanderName: defenderIdentity.username,
        },
        occurredAt: defender.now,
      });
      if (wreckFieldId) {
        await recordGalaxyEvent(tx, {
          seasonId: mission.seasonId,
          kind: 'wreck_formed',
          refId: wreckFieldId,
          subjectPlanetId: defender.planetId,
          payload: {
            planetName: defenderIdentity.planetName,
            commanderName: defenderIdentity.username,
          },
          occurredAt: defender.now,
        });
      }
    }

    const leaderAfter = await publicDominionLeader(tx, mission.seasonId, adminPlayerIds);
    if (leaderAfter && leaderAfter.planetId !== leaderBefore?.planetId) {
      await recordGalaxyEvent(tx, {
        seasonId: mission.seasonId,
        kind: 'dominion_leader',
        refId: missionId,
        subjectPlanetId: leaderAfter.planetId,
        payload: {
          planetName: leaderAfter.planetName,
          commanderName: leaderAfter.commanderName,
        },
        occurredAt: defender.now,
      });
    }

    /**
     * BOTH SIDES ARE TOLD. D45.
     *
     * Only the defender used to be. An attacker learned the outcome of their own
     * raid when the survivors got home carrying the loot — and if there were no
     * survivors there was nothing to come home, so the single most expensive thing
     * that can happen to a player produced no notification, no stream event, and
     * therefore not even a refetch: they watched the bombardment and the screen
     * simply never changed. Measured, on a fleet annihilated by ground defence.
     *
     * The battle report has always held the detail. What was missing was anybody
     * being told it exists.
     */
    await notify(tx, {
      playerId: defender.playerId,
      kind: 'raided',
      payload: {
        ...(attackerIdentity
          ? {
              originPlanetId: attackerHomeId,
              originUsername: attackerIdentity.username,
              originPlanetName: attackerIdentity.planetName,
              ...(attackerIdentity.clanTag
                ? { originClanTag: attackerIdentity.clanTag }
                : {}),
            }
          : {}),
        grade: result.grade,
        ...(onMoon ? { targetBody: 'MOON' } : {}),
        ...(moonBorn ? { moonBorn: true } : {}),
        lootAlloy: loot.alloy,
        lootCrystal: loot.crystal,
        lootDeuterium: loot.deuterium,
        unitsLost: fleetCount(hostOutcome.losses),
        // What holding the line cost them. Already in the defender's own battle
        // report, so this reveals nothing new — it lets "you repelled a raid" say
        // what the raid paid, which is the difference between a fact and a result.
        theirLosses: fleetCount(result.attackerLosses),
        // Taktik geri çekilme: the ships ran, or would have and the tank was dry.
        ...(raid.escape
          ? { escape: raid.escape.kind, escapeShips: fleetCount(raid.escape.ships) }
          : {}),
        // Kalıcı gemi hasarı: what the Repair Station did with the line's part-hit ships.
        ...dockNotice(defenderDock),
        /** Kept in the payload for older clients; new raids never stop the works. */
        disruptedMinutes: 0,
      },
      at: defender.now,
      refId: missionId,
    });

    await notify(tx, {
      playerId: mission.ownerPlayerId,
      kind: 'raid_result',
      payload: {
        grade: result.grade,
        ...(onMoon ? { targetBody: 'MOON' } : {}),
        ...(moonBorn ? { moonBorn: true } : {}),
        targetPlanetId: defender.planetId,
        targetUsername: defenderIdentity?.username ?? 'someone',
        targetPlanetName: defender.name,
        ...(defenderIdentity?.clanTag ? { targetClanTag: defenderIdentity.clanTag } : {}),
        lootAlloy: loot.alloy,
        lootCrystal: loot.crystal,
        lootDeuterium: loot.deuterium,
        // Only when something was lifted: a raid with no collector reads as it always did.
        ...(lifted
          ? {
              salvageAlloy: salvage.alloy,
              salvageCrystal: salvage.crystal,
              salvageDeuterium: salvage.deuterium,
            }
          : {}),
        unitsLost: fleetCount(result.attackerLosses),
        shipsHome: fleetCount(result.attackerSurvivors),
        // Flying home damaged; the Repair Station judges them when they land.
        ...(attackerDamage.length > 0 ? { damaged: shipsIn(attackerDamage) } : {}),
        dominion: dominionSwing,
        // That the line emptied, and nothing about what it held. See `reports.ts`.
        ...(raid.escape?.kind === 'ESCAPED' ? { targetFled: true } : {}),
      },
      at: defender.now,
      refId: missionId,
    });

    // "Where did his fleet go?" — the first battle, won or lost, is what opens the
    // Telescope; being on the receiving end is what opens the Radar. Design Law #2,
    // which until now was computed and never announced to anyone.
    /**
     * AND THE CRAFT SAW THE WORLD IT REACHED. D151.
     *
     * THE CASE THE WHOLE DECISION WAS ABOUT. A commander who has just fought over
     * a world knows whose flag is on it, how developed it is and what is in its
     * orbit — and until D151 the map refused to keep any of it, so the disc went
     * on drawing a probe record from three owners ago. The defender gets nothing
     * from this: sight is bought by GOING somewhere, and being attacked tells you
     * who came, never what their home looks like.
     */
    await rememberVisitedWorld(tx, {
      observerPlayerId: mission.ownerPlayerId,
      targetPlanetId: mission.targetPlanetId,
      seasonId: mission.seasonId,
      seenAt: defender.now,
    });

    await announceUnlocks(tx, mission.ownerPlayerId, defender.now);
    await announceUnlocks(tx, defender.playerId, defender.now);
    const nothing = { alloy: 0, crystal: 0, deuterium: 0 };
    await settlePlanetHonor(tx, { source: 'WORLD', seasonId: mission.seasonId, missionId,
      hostPlanetId: defender.planetId, hostPlayerId: defender.playerId, at: defender.now, adminUsernames,
      attack: [{ id: mission.ownerPlayerId, sent: attackingFleet,
        active: partitionCombatFleet(attackingFleet, flown.damage).eligible,
        losses: result.attackerLosses, rebuilt: {}, lootLost: nothing }],
      defence: result.defenders.map(outcome => {
        const host = outcome.stackId === 'host';
        const station = host ? undefined : stations.find(row => row.wave.id === outcome.stackId);
        if (!host && !station) throw new Error('Honor defender has no authoritative station');
        return { id: host ? defender.playerId : station!.wave.senderPlayerId,
          defenceNavy: defenceNavy.get(host ? defender.playerId : station!.wave.senderPlayerId),
          sent: outcome.sent, active: outcome.sent, losses: outcome.losses,
          rebuilt: host ? result.defenceSalvage : {}, lootLost: host ? loot : nothing };
      }),
      shieldCapacity: onMoon ? 0 : shieldHp(defender.effectiveInstruments.AEGIS ?? 0), shieldAbsorbed: result.shieldProtectedArmed ?? 0,
    });
    await settleLegacyAttack(tx, { seasonId: mission.seasonId, sourceKey: `world:${mission.id}`,
      defenders: [defender.playerId, ...supporterIds], at: defender.now });
  });
};

/** A surviving fleet reaches home: ships rejoin the garrison, loot lands in the vault. */

/**
 * Resource value of the hulls in a fleet that are NOT ground emplacements.
 *
 * Derived from `Hull.ground` rather than from `MOBILE_HULLS`, which excludes the
 * Prospector — and a Prospector at home is part of the defence and really can be
 * destroyed. A destroyed ship is wreckage whatever it was built for; the only
 * exclusion the rule wants is the one that already has a salvage mechanism.
 */
async function settleReturn(
  tx: Tx,
  mission: typeof missions.$inferSelect,
  homePlanetId: string,
  at: Date,
  rulesetVersion: number,
  /** The world the fleet is back from. A return leg flies backwards, so by default its origin. */
  fromPlanetId: string = mission.originPlanetId,
): Promise<void> {
  // The mission's original home may have changed controller while the fleet was
  // away. Ownership follows `mission.ownerPlayerId`; delivery follows that
  // commander's still-owned world, falling back to the immutable capital.
  const storagePlanetId = homePlanetId;
  const destinationPlanetId = await safeHomePlanet(tx, mission.ownerPlayerId, homePlanetId);
  /*
    RADYASYON ON THE WAY HOME, then the landing. Plan §3.5 and D9.

    A wing coming home can lose some and land the rest — the fight wore its ships down
    unevenly — and what it carried is cut to the holds that made it, BEFORE the clan is
    dealt its share, so the clan is dealt what landed. All of it lost is all of it gone.
  */
  const dosed = await settleMissionRadiation(tx, mission, { storagePlanetId, rulesetVersion, observedAt: at });
  const flown = dosed.mission;
  await tellRadiationLoss(tx, flightWitness(flown), dosed, at);
  const returning = dosed.fleet;
  const whole = (load: Resources | null): Resources | null =>
    load === null ? null : { alloy: load.alloy, crystal: load.crystal, deuterium: deuteriumOf(load) };
  const carried = fleetCount(dosed.destroyed) > 0
    ? capLoadToSurvivors({ loot: whole(flown.loot), salvage: whole(flown.salvage) }, returning, flown.tech ?? {})
    : { loot: flown.loot, salvage: flown.salvage };
  await clearMissionUnits(tx, storagePlanetId, mission.id);
  await finishAdmiralLeg(tx, at, 'mission', mission.id, fleetCount(returning));
  // Nothing landed: the hold went with the last ship, and `radiation_lost` said so (v2 Commander Ships still land).
  if (fleetCount(returning) === 0 && fleetCount(dosed.destroyed) > 0 && !mission.commander) return;
  /*
    AY S34: HOME TO THE BODY IT LEFT. A wing that left from the moon lands back on it while the moon stands,
    its dock has room and the world is still the commander's; anything else comes down on the planet.
  */
  const onBase = baseApplies(rulesetVersion);
  const toMoon = !onBase && landingBodyOf(mission) === 'MOON' && destinationPlanetId === homePlanetId
    && await landOnMoon(tx, { planetId: destinationPlanetId, ownerPlayerId: mission.ownerPlayerId, fleet: returning, damage: flown.damage, at });
  // The Repair Station judges whatever the wing carried out of its battle. Kalıcı gemi hasarı.
  const dockReport = toMoon || onBase ? { autoRepaired: [], docked: [] } : await landShips(tx, {
    planetId: destinationPlanetId,
    ownerPlayerId: mission.ownerPlayerId,
    fleet: returning,
    damage: flown.damage,
    at,
    radiationAt: mission.arriveAt,
  });

  const landedLoot = onBase ? await landOnBase(tx, destinationPlanetId, returning, flown.damage, carried.loot, at, flown.battleCapsules)
    : carried.loot ? await allocateClanLoot(tx, { ...flown, loot: carried.loot }, at) : null;
  /**
   * AND THE WRECK THE COLLECTORS LIFTED, WHOLE. D200.
   *
   * Never through `allocateClanLoot`. The clan's docked share is a share of what a
   * raid took FROM a commander (D114); this was lifted off a public wreck, so it is
   * the flying commander's and lands in their store beside the loot.
   */
  const salvage = carried.salvage;
  if (!onBase && (landedLoot || salvage)) {
    await tx
      .update(planets)
      .set({
        alloy: sql`${planets.alloy} + ${(landedLoot?.alloy ?? 0) + (salvage?.alloy ?? 0)}`,
        crystal: sql`${planets.crystal} + ${(landedLoot?.crystal ?? 0) + (salvage?.crystal ?? 0)}`,
        deuterium: sql`${planets.deuterium} + ${
          (landedLoot ? deuteriumOf(landedLoot) : 0) + (salvage ? deuteriumOf(salvage) : 0)
        }`,
      })
      .where(eq(planets.id, destinationPlanetId));
  }

  await recomputeWealth(tx, destinationPlanetId, at);

  const [planet] = await tx.select().from(planets).where(eq(planets.id, destinationPlanetId));
  if (planet?.controllerPlayerId === mission.ownerPlayerId) {
    const from = await identityOfPlanet(tx, fromPlanetId);
    await notify(tx, {
      playerId: mission.ownerPlayerId,
      kind: 'fleet_returned',
      payload: {
        // THE DISCRIMINANT. D45. Three different things come home under this one
        // kind and the client has to tell them apart before it can read a single
        // field — a mining run's payload has no `ships` in it and never did.
        trip: 'raid',
        // Turned before it struck (K8): no battle was fought, so it is not "empty-handed".
        ...(mission.recalledAt !== null ? { recalled: true } : {}),
        ships: fleetCount(returning),
        fromPlanetId,
        fromUsername: from?.username ?? null,
        fromPlanetName: from?.planetName ?? null,
        ...(from?.clanTag ? { fromClanTag: from.clanTag } : {}),
        lootAlloy: landedLoot?.alloy ?? 0,
        lootCrystal: landedLoot?.crystal ?? 0,
        lootDeuterium: landedLoot ? deuteriumOf(landedLoot) : 0,
        ...(salvage
          ? {
              salvageAlloy: salvage.alloy,
              salvageCrystal: salvage.crystal,
              salvageDeuterium: deuteriumOf(salvage),
            }
          : {}),
        ...dockNotice(dockReport),
      },
      at,
      refId: mission.id,
    });
  }
}

/* ── radar warning ──────────────────────────────────────────── */

/**
 * "Incoming fleet · lands in 9 min."
 *
 * The highest-value notification in the game: it converts a passive loss into an
 * active decision, because the player can still spend their stock, launch their
 * own fleet out, or stand and fight.
 *
 * THE DEFENDER'S RADAR IS READ HERE, AT THE MOMENT OF FIRING. D45.
 *
 * It used to be read at launch and frozen into the event's payload, which broke
 * the ladder in both directions:
 *
 *   · A defender with no radar had no event scheduled at all, so installing one
 *     while a fleet was in the air bought nothing — while `pendingThreads`, which
 *     reads the live level, put "inbound fleet" on their strip. One fact, two
 *     surfaces, opposite answers.
 *   · A defender who went Radar 3 → 5 mid-flight was warned with an L3 payload:
 *     no size, no composition, for a rung they had already paid for.
 *
 * Every raid now schedules one warning at the widest crossing any radar could
 * catch it at, and this handler hops down `RADAR_RANGES` until the reach the
 * defender has actually earned matches where the fleet actually is. D9 is
 * untouched: the warning still fires when the fleet crosses in, never at launch,
 * and a wider reach can never be bought retroactively — a radar installed with the
 * fleet already four minutes out warns at four minutes.
 *
 * D49 TURNED THE RUNGS FROM MINUTES INTO DISTANCES. The conversion back to a
 * warning instant uses the exact visual leg, including surface departure and
 * orbital arrival, because that is the only way the drawn shell and alert agree.
 */
/**
 * A SENTEZ BATCH'S LAST CAPSULE IS DUE (plan 2026-11-24 §3.4). The event names the batch, not the
 * commander, so a cancelled batch's event finds nothing and a later batch is left alone.
 */
export const onSynthesisComplete: Handler = async ({ db, clock }, event) => {
  const jobId = event.refId;
  if (!jobId) throw new Error('synthesis_complete without refId');
  await db.transaction(async (tx) => {
    const [job] = await tx.select({ playerId: synthesisJobs.playerId }).from(synthesisJobs).where(eq(synthesisJobs.id, jobId));
    if (job) await settleSynthesisJob(tx, job.playerId, clock.now(), jobId);
  });
};

export const onRadarWarning: Handler = async ({ db, clock }, event) => {
  const missionId = event.refId;
  if (!missionId) throw new Error('radar_warning without refId');

  await db.transaction(async (tx) => {
    const [mission] = await tx.select().from(missions).where(eq(missions.id, missionId));
    if (!mission) { await warnRadiationBombById(tx, missionId, clock.now()); return; }
    // Nothing to warn about if it already landed or was somehow cancelled.
    if (mission.status !== 'in_flight') return;
    // Sessiz İtki: no warning, clan alarm or paid alert, even from a stray event (plan 2026-11-24 §3.5).
    if (missionSuppressesRadarWarning(mission.appliedCapsules)) return;
    const [joint] = mission.kind === 'clan_war'
      ? await tx
          .select({ leg: clanWarMissions.leg, clanTag: clanWarOperations.clanTag })
          .from(clanWarMissions)
          .innerJoin(clanWarOperations, eq(clanWarOperations.id, clanWarMissions.operationId))
          .where(eq(clanWarMissions.missionId, mission.id))
          .limit(1)
      : [];
    if (!isHostileMission(mission, joint?.leg)) return;

    const now = clock.now();
    const remaining = (mission.arriveAt.getTime() - now.getTime()) / 60_000;
    // Already over the target: the engagement window keeps the mission in flight
    // for ten more seconds, and a warning that arrives with the fleet is noise.
    if (remaining <= 0) return;

    const [target] = await tx.select().from(planets).where(eq(planets.id, mission.targetPlanetId));
    if (!target) return;

    const [[origin], coreRows, levels, [targetBase]] = await Promise.all([
      tx.select().from(planets).where(eq(planets.id, mission.originPlanetId)),
      tx.select({ planetId: buildings.planetId, level: buildings.level })
        .from(buildings)
        .where(and(
          inArray(buildings.planetId, [mission.originPlanetId, mission.targetPlanetId]),
          eq(buildings.type, 'CORE'),
        )),
      instrumentLevels(tx, [target.id]),
      tx.select({ doc: v2Bases.doc }).from(v2Bases).where(eq(v2Bases.planetId, target.id)),
    ]);
    if (!origin) return;
    const radarLevel = levelOf(levels, target.id, 'RADAR');
    const early = earlyWarningMinutes(targetBase ? settleDoc(targetBase.doc, now.getTime()).tree : undefined);
    const coreByPlanet = new Map(coreRows.map((row) => [row.planetId, row.level]));
    /**
     * The whole leg, so a reach in units can be turned into minutes of notice.
     *
     * The endpoints and current public Core tiers define the same shortened leg
     * the client draws. The warning fires when the visible fleet crosses the shell.
     */
    const oneWay = (mission.arriveAt.getTime() - mission.departAt.getTime()) / 60_000;
    const leg = {
      from: { x: origin.x, y: origin.y, z: origin.z },
      to: { x: target.x, y: target.y, z: target.z },
      originCoreLevel: coreByPlanet.get(origin.id) ?? 1,
      targetCoreLevel: coreByPlanet.get(target.id) ?? 1,
      oneWayMinutes: oneWay,
    };
    const baseLead = inboundRadarLead(radarRange(radarLevel), leg);
    const lead = baseLead > 0 ? baseLead + early : 0;

    /**
     * Not yet — or never.
     *
     * `TOLERANCE` absorbs the sub-second gap between the instant this was
     * scheduled for and the instant the worker actually claimed it. Without it a
     * check armed for `arriveAt − 12` that fires 40 ms late reads 11.999 minutes
     * remaining against a 12-minute lead, decides the defender has not earned it,
     * and silently demotes a Radar 5 warning to the 8-minute rung.
     */
    if (lead <= 0 || remaining > lead + LEAD_TOLERANCE) {
      const next = nextInboundRadarCheck(remaining - early, leg);
      if (next !== null) {
        await schedule(tx, {
          seasonId: mission.seasonId,
          kind: 'radar_warning',
          refId: missionId,
          resolveAt: addMinutes(mission.arriveAt, -(inboundRadarLead(next, leg) + early)),
        });
      }
      return;
    }

    if (!target.controllerPlayerId) return;
    /*
      AND NEVER BOTH THINGS AT ONCE. T10.

      The interception resolves first and closes the mission, so by the time this
      runs a destroyed weapon is no longer `in_flight` — but redelivery can bring
      this handler back with a stale row in hand. Telling a defender that something
      is coming, beside the news that it is already wreckage, is the interface
      contradicting itself at the one moment it matters most.
    */
    const [live] = await tx
      .select({ status: missions.status })
      .from(missions)
      .where(eq(missions.id, missionId));
    if (live?.status !== 'in_flight') return;
    // Y9: a commander ship escorting the raid is named on the warning (owner 2026-10-25).
    const escort = await admiralForFlight(tx, 'mission', mission.id);
    const warning: Record<string, unknown> = {
        ...(escort ? { admiral: { ship: escort.ship, level: escort.level } } : {}),
        /**
         * THE INSTANT, not only the countdown. D39, applied to a notification.
         *
         * `etaMinutes` is measured from the moment this row was written, so a
         * notification read an hour later still claimed "ETA 12 min" — a live
         * countdown frozen at the moment it stopped being true. The client reads
         * `arriveAt` against its own clock and puts the line into the past tense
         * once the fleet has landed. The defender already has this instant on
         * their pending strip; the radar ladder sells whether and how early you
         * are warned, never the precision of the clock.
         */
        arriveAt: mission.arriveAt.toISOString(),
        etaMinutes: Math.max(0, Math.round(remaining)),
        /**
         * WHICH OF THE DEFENDER'S WORLDS IT IS AIMED AT.
         *
         * Not a radar product — the radar ladder sells the ATTACKER's side, and
         * this is the recipient's own world. It was missing, so a commander with
         * four worlds got "incoming, twelve minutes" and no way to know where to
         * move the garrison. The pending strip carries the same fact.
         */
        targetPlanetName: target.name,
        // Ay S24: "incoming · to your MOON". The defender's own body, like the world's name above.
        ...(mission.targetBody === 'MOON' ? { targetBody: 'MOON' } : {}),
        // L4 buys a coarse mass band. Exact composition (and therefore any exact
        // count derivable from it) begins at L5.
        ...(radarLevel >= 4 ? { mass: massClass(mission.fleet) } : {}),
        // A NAME, never the id. Every other L5 reveal in the game sends the
        // planet's name (`readRadarLog`); this one sent a raw uuid, which is why
        // nothing ever displayed it and L5 read exactly like L4.
        ...(radarRevealsOrigin(radarLevel)
          ? {
              fleet: mission.fleet,
              ...(joint?.leg === 'COMBINED_ATTACK'
                ? { originUsername: 'Klan Filosu', originClanTag: joint.clanTag }
                : await identityOfPlanet(tx, mission.originPlanetId).then((origin) =>
                    origin
                      ? {
                          originPlanetId: mission.originPlanetId,
                          originUsername: origin.username,
                          originPlanetName: origin.planetName,
                          ...(origin.clanTag ? { originClanTag: origin.clanTag } : {}),
                        }
                      : {},
                  )),
            }
          : {}),
    };
    await notify(tx, {
      playerId: target.controllerPlayerId,
      kind: mission.kind === 'death_star' ? 'strategic_incoming' : 'incoming_fleet',
      payload: warning,
      at: now,
      refId: missionId,
    });
    // F2 Klan Alarmı: the same warning, to the clanmates who could send support.
    if (mission.kind !== 'death_star') {
      await raiseClanAlarm(tx, {
        seasonId: mission.seasonId,
        missionId,
        arriveAt: mission.arriveAt,
        host: { playerId: target.controllerPlayerId, planetId: target.id, posture: target.defencePosture },
        warning,
        now,
      });
    }
    // A v2 base hears it from its radar at once, free (owner 2026-12-24).
    if (targetBase) {
      await scheduleDefenderPush(tx, RAID_COMING_KIND, { seasonId: mission.seasonId, missionId, at: now });
      return;
    }
    // Bildirim Merkezi: the radar has it now; the paid push leaves at the commander's lead.
    await armPaidAlert(tx, {
      seasonId: mission.seasonId,
      playerId: target.controllerPlayerId,
      kind: mission.kind === 'death_star' ? 'incoming_strategic' : 'incoming_attack',
      refId: missionId,
      now,
      arriveAt: mission.arriveAt,
      payload: { targetPlanetId: target.id, targetPlanetName: target.name },
    });
  });
};


/**
 * A squadron meets its rock. D19.
 *
 * The whole claim happens inside one transaction under a lock on the claim row,
 * which is what makes the race honest: two squadrons landing in the same second
 * are serialised, and the second reads a total that already includes the first.
 */
export const onMiningArrival: Handler = async ({ db }, event) => {
  const runId = event.refId;
  if (!runId) throw new Error('mining_arrival without refId');
  await db.transaction(async (tx) => {
    await lockSeason(tx, event.seasonId);
    // Replay the meeting at the instant the queue promised, not when a delayed
    // worker happened to wake up. `resolveMiningArrival` derives ore decay,
    // claim timestamps and the whole return leg from this value; using wall time
    // here charged every minute of server downtime to the player's flight.
    await resolveMiningArrival(tx, runId, event.resolveAt);
  });
};

/** A squadron gets home and unloads into storage. */
export const onMiningReturn: Handler = async ({ db, clock }, event) => {
  const runId = event.refId;
  if (!runId) throw new Error('mining_return without refId');
  await db.transaction(async (tx) => {
    await lockSeason(tx, event.seasonId);
    const delivered = await resolveMiningReturn(tx, runId, clock);
    if (!delivered) return; // already settled by another worker

    const [run] = await tx.select().from(miningRuns).where(eq(miningRuns.id, runId));
    if (!run) return;
    // Where it came down, which is not always where it left (`landRunLocked`).
    if (delivered.planetId === null || delivered.playerId === null) return;
    await recomputeWealth(tx, delivered.planetId, clock.now());
    /**
     * Reuses `fleet_returned` rather than inventing a kind: from the player's side
     * this IS craft coming home with cargo.
     *
     * IT CARRIES `trip`, AND THAT IS NOT COSMETIC. D45. This payload named its
     * discriminant `kind`, which collided with the notification's own `kind`, and
     * it shared none of its fields with the raid payload the client parsed. So the
     * parse failed on every single mining and harvest return and the client fell
     * back to "Your fleet is home." — no ore, no waste, nothing. A drill flew for
     * forty minutes and reported a sentence.
     *
     * `wasted` is the part that matters most and the part that had never once been
     * displayed: ore mined and then thrown away because the works were already
     * full is exactly the lesson D31 exists to teach, and it was being taught in
     * silence.
     */
    await notify(tx, {
      playerId: delivered.playerId,
      kind: 'fleet_returned',
      payload: {
        trip: run.recalledAt !== null
          ? 'mining_recalled'
          : run.debrisFieldId === null ? 'mining' : 'harvest',
        craft: delivered.craft,
        alloy: Math.round(delivered.delivered.alloy),
        crystal: Math.round(delivered.delivered.crystal),
        deuterium: Math.round(delivered.delivered.deuterium),
        wastedAlloy: Math.round(delivered.wasted.alloy),
        wastedCrystal: Math.round(delivered.wasted.crystal),
        wastedDeuterium: Math.round(delivered.wasted.deuterium),
      },
      at: clock.now(),
      refId: runId,
    });
  });
};

/** Publish an act at its scheduled instant, even if a worker claims it slightly late. */
export const onSeasonAct: Handler = async ({ db }, event) => {
  const act = SEASON.actBoundaries.find(
    (candidate) => event.payload?.act === candidate.id,
  );
  if (!act || event.refId !== event.seasonId) throw new Error('season_act has invalid input');
  await db.transaction(async (tx) => {
    await lockSeason(tx, event.seasonId);
    await recordGalaxyEvent(tx, {
      seasonId: event.seasonId,
      kind: 'season_act',
      refId: `${event.seasonId}:${act.id}`,
      subjectPlanetId: null,
      payload: { act: act.id },
      occurredAt: event.resolveAt,
    });
  });
};

/* ── season freeze ─────────────────────────────────────────── */

/** Freeze one galaxy and preserve the identity/story that survives its world. D85. */
async function freezeSeason(
  { db, clock, adminUsernames = new Set() }: HandlerContext,
  seasonId: string,
  event: EventRow | null,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [season] = await tx
      .select()
      .from(seasons)
      .where(eq(seasons.id, seasonId))
      .for('update');
    if (!season || season.status === 'frozen' || season.status === 'wiped') return;
    if (season.status !== 'live') throw new Error(`season ${seasonId} is ${season.status}`);
    if (event !== null && clock.now().getTime() < season.endsAt.getTime()) {
      throw new Error(`season_end for ${seasonId} fired before endsAt`);
    }
    const [seasonShard] = await tx
      .select({ role: shards.role })
      .from(shards)
      .where(eq(shards.id, season.shardId))
      .limit(1);
    if (!seasonShard) throw new Error(`season ${seasonId} has no shard`);

    if (event !== null) {
      // Recovery guard for pre-D85 rows and same-instant worker ordering. Delete
      // this processing event and replace it atomically; EventWorker's later
      // `complete()` update simply finds no old row.
      const [[missionCount], [miningCount], [buildCount], [strategicCount], [researchCount], [pirateCount], [tradeCount], [convoyCount], [clanWarCount], [supportCount], [signalCount], [moonMoveCount]] = await Promise.all([
      tx
        .select({ n: sql<number>`count(*)::int` })
        .from(missions)
        .where(and(eq(missions.seasonId, seasonId), eq(missions.status, 'in_flight'))),
      tx
        .select({ n: sql<number>`count(*)::int` })
        .from(miningRuns)
        .where(and(eq(miningRuns.seasonId, seasonId), ne(miningRuns.status, 'done'))),
      tx
        .select({ n: sql<number>`count(*)::int` })
        .from(buildOrders)
        .innerJoin(planets, eq(planets.id, buildOrders.planetId))
        .where(and(eq(planets.seasonId, seasonId), eq(buildOrders.status, 'BUILDING'))),
      tx
        .select({ n: sql<number>`count(*)::int` })
        .from(strategicAssets)
        .innerJoin(planets, eq(planets.id, strategicAssets.planetId))
        .where(and(
          eq(planets.seasonId, seasonId),
          inArray(strategicAssets.status, ['BUILDING', 'PAUSED']),
        )),
      tx.select({ n: sql<number>`count(*)::int` }).from(researchOrders)
        .innerJoin(players, eq(players.id, researchOrders.playerId))
        .where(and(eq(players.seasonId, seasonId), eq(researchOrders.status, 'BUILDING'))),
      tx.select({ n: sql<number>`count(*)::int` }).from(pirateRaids)
        .where(and(eq(pirateRaids.seasonId, seasonId), ne(pirateRaids.status, 'done'))),
      tx.select({ n: sql<number>`count(*)::int` }).from(tradeRuns)
        .where(and(eq(tradeRuns.seasonId, seasonId), ne(tradeRuns.status, 'done'))),
      tx.select({ n: sql<number>`count(*)::int` }).from(intergalacticConvoyRuns)
        .where(and(
          eq(intergalacticConvoyRuns.seasonId, seasonId),
          ne(intergalacticConvoyRuns.status, 'done'),
        )),
      tx.select({ n: sql<number>`count(*)::int` }).from(clanWarContributions)
        .where(and(
          eq(clanWarContributions.seasonId, seasonId),
          inArray(clanWarContributions.status,
            ['OUTBOUND', 'STAGED', 'RECALL_ORDERED', 'IN_BATTLE', 'RETURNING']),
        )),
      // A clan support wave still out — its stay is clipped to come home before the end.
      tx.select({ n: sql<number>`count(*)::int` }).from(clanSupportWaves)
        .where(and(
          eq(clanSupportWaves.seasonId, seasonId),
          inArray(clanSupportWaves.status, ['OUTBOUND', 'STATIONED', 'RETURNING']),
        )),
      tx.select({ n: sql<number>`count(*)::int` }).from(unknownSignals)
        .where(and(eq(unknownSignals.seasonId, seasonId), inArray(unknownSignals.status, ['outbound', 'returning', 'recalled']))),
      tx.select({ n: sql<number>`count(*)::int` }).from(moonMoves)
        .where(and(eq(moonMoves.seasonId, seasonId), eq(moonMoves.status, 'PENDING'))),
      ]);
      if (
        (missionCount?.n ?? 0) > 0
        || (miningCount?.n ?? 0) > 0
        || (buildCount?.n ?? 0) > 0
        || (strategicCount?.n ?? 0) > 0
        || (researchCount?.n ?? 0) > 0
        || (pirateCount?.n ?? 0) > 0
        || (tradeCount?.n ?? 0) > 0
        || (convoyCount?.n ?? 0) > 0
        || (clanWarCount?.n ?? 0) > 0
        || (supportCount?.n ?? 0) > 0
        || (signalCount?.n ?? 0) > 0
        || (moonMoveCount?.n ?? 0) > 0
      ) {
        await tx.delete(scheduledEvents).where(eq(scheduledEvents.id, event.id));
        await schedule(tx, {
          seasonId,
          kind: 'season_end',
          refId: seasonId,
          resolveAt: new Date(clock.now().getTime() + 1_000),
        });
        return;
      }
    }

    const capturedThrough = event === null
      ? new Date(Math.min(clock.now().getTime(), season.endsAt.getTime()))
      : season.endsAt;
    await finishArenaTeamSeason(tx, { now: () => capturedThrough }, seasonId);
    await closeSeasonRadiationBombs(tx, seasonId, capturedThrough);
    await closeSeasonMonuments(tx, { seasonId, cutoff: capturedThrough, adminUsernames: [...adminUsernames] });
    // E12 / §6.17: settle any pending moon moves on forced freeze (hops land; jumps cancel so ships stay home).
    const pendingMoonMoves = await tx
      .select({ id: moonMoves.id, kind: moonMoves.kind })
      .from(moonMoves)
      .where(and(eq(moonMoves.seasonId, seasonId), eq(moonMoves.status, 'PENDING')));
    for (const move of pendingMoonMoves) {
      if (move.kind === 'JUMP') {
        await tx.update(moonMoves).set({ status: 'CANCELLED' }).where(eq(moonMoves.id, move.id));
      } else {
        await landMoonMove(tx, move.id, capturedThrough);
      }
    }
    const ownedWorlds = await tx
      .select({ id: planets.id })
      .from(planets)
      .where(and(eq(planets.seasonId, seasonId), isNotNull(planets.controllerPlayerId)));
    const boundaryClock: Clock = { now: () => capturedThrough };
    for (const world of ownedWorlds) {
      await loadLocked(tx, world.id, boundaryClock, { requireLive: false });
    }

    const allRoster = await tx
      .select({
        playerId: players.id,
        accountId: players.accountId,
        joinedAt: players.joinedAt,
        taken: players.dominionTaken,
        lost: players.dominionLost,
        commanderName: accounts.displayName,
        countryCode: accounts.countryCode,
        planetName: planets.name,
      })
      .from(players)
      .innerJoin(accounts, eq(players.accountId, accounts.id))
      .innerJoin(
        planets,
        and(eq(planets.controllerPlayerId, players.id), eq(planets.kind, 'CAPITAL')),
      )
      .where(eq(players.seasonId, seasonId));
    const adminPlayerIds = await adminPlayerIdsInSeason(tx, seasonId, adminUsernames);
    const roster = allRoster.filter((player) => !adminPlayerIds.has(player.playerId));
    const cycleSeasons = tx.select({ id: seasons.id }).from(seasons).where(eq(seasons.cycleId, season.cycleId));
    const [
      scoreEvents,
      jointWarEvents,
      reports,
      supportShares,
      impacts,
      clanRows,
      clanEvents,
      membershipRows,
      telemetryRows,
      telemetrySegments,
      miningRows,
      convoyRows,
      botRows,
      chronicleRows,
      worldRows,
      monumentShares,
    ] = await Promise.all([
      tx.select({
        attackerPlayerId: dominionEvents.attackerPlayerId,
        defenderPlayerId: dominionEvents.defenderPlayerId,
        dominionSwing: dominionEvents.transfer,
        dominionRuleVersion: dominionEvents.rulesetVersion,
        dominionLootValue: dominionEvents.lootValue,
        dominionAttackerLossValue: dominionEvents.attackerLossValue,
        dominionDefenderLossValue: dominionEvents.defenderLossValue,
        dominionRawExchange: dominionEvents.rawExchange,
        dominionEligible: dominionEvents.eligible,
      }).from(dominionEvents).where(inArray(dominionEvents.seasonId, cycleSeasons)),
      tx.select({ playerId: clanWarDominionEvents.playerId, delta: clanWarDominionEvents.delta })
        .from(clanWarDominionEvents).where(inArray(clanWarDominionEvents.seasonId, cycleSeasons))
        // Klan Savunma Desteği: a supported raid's per-commander journal, never in `dominion_events`.
        .then(async (joint) => [
          ...joint,
          ...await tx.select({ playerId: clanSupportDominionEvents.playerId, delta: clanSupportDominionEvents.delta })
            .from(clanSupportDominionEvents).where(inArray(clanSupportDominionEvents.seasonId, cycleSeasons)),
          ...await tx.select({ playerId: monumentBattleParticipants.playerId, delta: monumentBattleParticipants.dominionDelta })
            .from(monumentBattleParticipants).where(inArray(monumentBattleParticipants.seasonId, cycleSeasons)),
        ]),
      tx.select().from(battleReports).where(inArray(battleReports.seasonId, cycleSeasons)),
      tx.select({
        reportId: clanSupportBattleResults.reportId,
        playerId: clanSupportBattleResults.playerId,
        role: clanSupportBattleResults.role,
        power: clanSupportBattleResults.power,
        losses: clanSupportBattleResults.losses,
      }).from(clanSupportBattleResults).where(inArray(clanSupportBattleResults.seasonId, cycleSeasons)),
      tx.select().from(strategicImpacts).where(inArray(strategicImpacts.seasonId, cycleSeasons)),
      tx.select({
        id: clans.id,
        name: clans.name,
        tag: clans.tag,
        taken: clans.dominionTaken,
        lost: clans.dominionLost,
        createdAt: clans.createdAt,
      }).from(clans).where(and(eq(clans.seasonId, seasonId), isNull(clans.disbandedAt))),
      tx.select({
        clanId: clanScoreEvents.clanId,
        dominionDelta: clanScoreEvents.dominionDelta,
      }).from(clanScoreEvents).where(eq(clanScoreEvents.seasonId, seasonId)),
      tx.select({ playerId: clanMemberships.playerId, clanId: clanMemberships.clanId })
        .from(clanMemberships)
        .where(and(eq(clanMemberships.seasonId, seasonId), isNull(clanMemberships.leftAt))),
      tx.select({
        playerId: planets.statsOwnerPlayerId,
        telemetry: planets.seasonTelemetry,
      }).from(planets).where(and(
        inArray(planets.seasonId, cycleSeasons),
        isNotNull(planets.statsOwnerPlayerId),
      )),
      tx.select({
        playerId: seasonTelemetrySegments.playerId,
        telemetry: seasonTelemetrySegments.telemetry,
      }).from(seasonTelemetrySegments).where(inArray(
        seasonTelemetrySegments.seasonId,
        cycleSeasons,
      )),
      tx.select().from(miningRuns).where(inArray(miningRuns.seasonId, cycleSeasons)),
      tx.select().from(intergalacticConvoyRuns)
        .where(inArray(intergalacticConvoyRuns.seasonId, cycleSeasons)),
      tx.select({ accountId: botProfiles.accountId }).from(botProfiles),
      tx.select({
        seasonId: galaxyEvents.seasonId,
        kind: galaxyEvents.kind,
        refId: galaxyEvents.refId,
        subjectPlanetId: galaxyEvents.subjectPlanetId,
        payload: galaxyEvents.payload,
      }).from(galaxyEvents).where(eq(galaxyEvents.seasonId, seasonId)),
      tx.select({ id: planets.id, name: planets.name })
        .from(planets)
        .where(eq(planets.seasonId, seasonId)),
      tx.select({ participant: monumentBattleParticipants, battle: monumentBattles }).from(monumentBattleParticipants)
        .innerJoin(monumentBattles, eq(monumentBattleParticipants.battleId, monumentBattles.id))
        .where(inArray(monumentBattleParticipants.seasonId, cycleSeasons)),
    ]);
    assertDominionLedgers(roster, scoreEvents, season.rulesetVersion, jointWarEvents);
    assertClanDominionLedgers(
      clanRows.map((clan) => ({ clanId: clan.id, taken: clan.taken, lost: clan.lost })),
      clanEvents,
      season.rulesetVersion,
    );
    const identity = new Map(allRoster.map((row) => [row.playerId, row]));
    const ranked = [...roster].sort((a, b) => {
      const left = dominionScore(a.taken, a.lost);
      const right = dominionScore(b.taken, b.lost);
      return left === right
        ? a.joinedAt.getTime() - b.joinedAt.getTime() || a.playerId.localeCompare(b.playerId)
        : right > left ? 1 : -1;
    });
    const rankedClans = [...clanRows].sort((a, b) => {
      const left = dominionScore(a.taken, a.lost);
      const right = dominionScore(b.taken, b.lost);
      return left === right
        ? a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id)
        : right > left ? 1 : -1;
    });
    const clanRecapById = new Map(rankedClans.map((clan, index) => [clan.id, {
      name: clan.name,
      tag: clan.tag,
      finalRank: index + 1,
      dominion: dominionScore(clan.taken, clan.lost),
      topThree: index < 3,
    }]));
    const clanIdByPlayer = new Map(membershipRows.map((membership) => [
      membership.playerId,
      membership.clanId,
    ]));
    const botAccountIds = new Set(botRows.map((bot) => bot.accountId));
    // Bots hold their Honor places like Dominion ones; `earned` below skips their prizes.
    const honorRanks = await sealHonor(tx, { seasonId, at: capturedThrough,
      playerIds: roster.map(player => player.playerId) });
    const honorByPlayer = new Map(honorRanks?.map(row => [row.actor, row]) ?? []);
    /*
      THE SEASON'S ROWS, INDEXED BY COMMANDER ONCE INSTEAD OF RESCANNED PER HEAD.
      2026-09-15.

      Every figure below is built inside `ranked.map`, so a table read here is
      walked once per commander. That is affordable for battle reports — a season
      has thousands — and it is not for `mining_runs`, which is one row per drill
      launched by anybody all season and is read across the whole CYCLE: at 300
      seats the scan is quadratic in the two largest tables the freeze touches,
      inside the one transaction that holds `seasons FOR UPDATE` and every planet
      lock in the galaxy. The freeze is already the longest transaction the worker
      runs; it must not also be the one that grows with the square of the roster.

      Indexing changes no figure: the filters below are equality on the owner plus
      the same per-row conditions, and a row with no owner belonged to nobody.
    */
    const byPlayer = <T>(rows: readonly T[], owner: (row: T) => string | null): Map<string, T[]> => {
      const grouped = new Map<string, T[]>();
      for (const row of rows) {
        const id = owner(row);
        if (id === null) continue;
        const bucket = grouped.get(id);
        if (bucket) bucket.push(row);
        else grouped.set(id, [row]);
      }
      return grouped;
    };
    // The live counters and the closed hand-over segments are one list per
    // commander; freeze reads them the same way and must not join them per head.
    const telemetryByPlayer = byPlayer(
      [...telemetryRows, ...telemetrySegments],
      (row) => row.playerId,
    );
    const miningByPlayer = byPlayer(miningRows, (run) => run.ownerPlayerId);
    const convoyByPlayer = byPlayer(convoyRows, (run) => run.ownerPlayerId);
    const strikesTakenBy = byPlayer(impacts, (impact) => impact.defenderPlayerId);
    const supportSharesByPlayer = byPlayer(supportShares, (row) => row.playerId);
    const monumentLines = byPlayer(monumentShares, (row) => row.battle.id);
    // A neutral garrison has no personal defence row. Operator PvP still has one.
    const monumentPvp = monumentShares.filter((row) => monumentLines.get(row.battle.id)?.some((entry) => entry.participant.side === 'DEFENCE'));
    const monumentsByPlayer = byPlayer(monumentPvp, (row) => row.participant.playerId);
    const linePowerByReport = new Map<string, number>();
    for (const row of supportShares) {
      linePowerByReport.set(row.reportId, (linePowerByReport.get(row.reportId) ?? 0) + row.power);
    }
    const [cycle] = await tx
      .select({ rewardProgramVersion: seasonCycles.rewardProgramVersion })
      .from(seasonCycles)
      .where(eq(seasonCycles.id, season.cycleId))
      .limit(1);
    const rewardProgram = seasonRankRewardProgram(cycle?.rewardProgramVersion ?? 0);

    const [shard] = await tx.select().from(shards).where(eq(shards.id, season.shardId));
    const shardLabel = shard?.name === ''
      ? shard.code
      : (shard?.name ?? shard?.code ?? 'the galaxy');
    const values = ranked.map((player, index) => {
      /*
        KLAN SAVUNMA DESTEĞİ. A supported report's `defender_*` columns are the whole line;
        each defender — the host and every supporter — counts their OWN losses and the
        share of the raider's losses their power brought (the K6 weight), and a supporter
        counts the battle as a defence of their own.
      */
      const mySupportShares = new Map(
        (supportSharesByPlayer.get(player.playerId) ?? []).map((row) => [row.reportId, row]),
      );
      const mine = reports.filter((report) => report.targetKind === 'PLAYER' && (
        report.attackerPlayerId === player.playerId || report.defenderPlayerId === player.playerId
        || mySupportShares.has(report.id)
      ));
      const myMonuments = monumentsByPlayer.get(player.playerId) ?? [];
      const defenderPart = (report: (typeof reports)[number]) => {
        const share = mySupportShares.get(report.id);
        if (report.defenderCount <= 1 || !share) {
          return { losses: report.defenderLosses, dealt: fleetValue(report.attackerLosses) };
        }
        const line = linePowerByReport.get(report.id) ?? 0;
        const weight = line > 0 ? share.power / line : (share.role === 'HOST' ? 1 : 0);
        return { losses: share.losses, dealt: fleetValue(report.attackerLosses) * weight };
      };
      const rivalCounts = new Map<string, number>();
      let damageDealt = 0;
      let damageTaken = 0;
      let attacks = 0;
      let defences = 0;
      let biggest: { value: number; opponentName: string } | null = null;
      for (const report of mine) {
        const attacking = report.attackerPlayerId === player.playerId;
        const opponentId = attacking ? report.defenderPlayerId : report.attackerPlayerId;
        if (opponentId === null) continue;
        rivalCounts.set(opponentId, (rivalCounts.get(opponentId) ?? 0) + 1);
        if (attacking) {
          attacks++;
          damageDealt += fleetValue(report.defenderLosses);
          damageTaken += fleetValue(report.attackerLosses);
          const value = report.loot.alloy + report.loot.crystal + deuteriumOf(report.loot);
          const opponentName = identity.get(opponentId)?.commanderName ?? 'Unknown commander';
          if (!biggest || value > biggest.value) biggest = { value, opponentName };
        } else {
          defences++;
          const part = defenderPart(report);
          damageDealt += part.dealt;
          damageTaken += fleetValue(part.losses);
        }
      }
      for (const impact of impacts) {
        if (impact.attackerPlayerId === player.playerId) damageDealt += impact.damage;
        if (impact.defenderPlayerId === player.playerId) damageTaken += impact.damage;
      }
      for (const { participant, battle } of myMonuments) {
        const line = monumentLines.get(battle.id) ?? [];
        const ownSide = line.filter((row) => row.participant.side === participant.side);
        const enemies = line.filter((row) => row.participant.side !== participant.side);
        const sidePower = ownSide.reduce((sum, row) => sum + combatValue(row.participant.fleet), 0);
        const sideValue = ownSide.reduce((sum, row) => sum + fleetValue(row.participant.fleet), 0);
        const weight = sidePower > 0 ? combatValue(participant.fleet) / sidePower
          : sideValue > 0 ? fleetValue(participant.fleet) / sideValue : 0;
        damageDealt += enemies.reduce((sum, row) => sum + fleetValue(row.participant.losses), 0) * weight;
        damageTaken += fleetValue(participant.losses);
        if (participant.side === 'ATTACK') attacks++;
        else defences++;
        for (const enemy of enemies) rivalCounts.set(enemy.participant.playerId, (rivalCounts.get(enemy.participant.playerId) ?? 0) + 1);
        if (participant.side === 'ATTACK' && (!biggest || participant.lootDeuterium > biggest.value)) {
          const opponentId = enemies.map((row) => row.participant.playerId).sort()[0];
          biggest = { value: participant.lootDeuterium, opponentName: opponentId === undefined ? 'Unknown commander'
            : identity.get(opponentId)?.commanderName ?? 'Unknown commander' };
        }
      }
      // F2 E3: the watches stood for clanmates, and how many of those raids were repelled.
      const watches = mine.filter((report) => mySupportShares.get(report.id)?.role === 'SUPPORT');
      const support = watches.length > 0
        ? { stood: watches.length, held: watches.filter((report) => report.grade === 'REPELLED').length }
        : null;
      const rivalEntry = [...rivalCounts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
      const rival = rivalEntry
        ? { commanderName: identity.get(rivalEntry[0])?.commanderName ?? 'Unknown commander', battles: rivalEntry[1] }
        : null;
      const dominion = dominionScore(player.taken, player.lost);
      const finalRank = index + 1;
      const honorResult = honorByPlayer.get(player.playerId);
      const primaryRank = honorResult?.rank ?? finalRank;
      const meritsTitle = honorRanks === null || (honorResult?.honor ?? 0) > 0;
      const title = meritsTitle && primaryRank === 1
        ? `Sovereign of ${shardLabel}`
        : meritsTitle && primaryRank <= 3 ? 'Vanguard'
          : (honorRanks === null ? dominion : honorResult?.honor ?? 0) > 0 ? 'Conqueror' : 'Commander';
      const playerClanId = clanIdByPlayer.get(player.playerId);
      const clan = playerClanId ? clanRecapById.get(playerClanId) ?? null : null;
      const stats: SeasonStatsSnapshot = emptySeasonStats();
      if (season.statsVersion !== 1) {
        stats.coverage = { kind: 'partial', reason: 'TELEMETRY_CUTOVER' };
      }
      {
        stats.competition.battles = mine.length + myMonuments.length;
        stats.competition.attacks = attacks;
        stats.competition.defences = defences;
        stats.competition.damageDealt = damageDealt;
        stats.competition.damageTaken = damageTaken;
        for (const report of mine) {
          const attacking = report.attackerPlayerId === player.playerId;
          if (attacking) {
            stats.competition.playerLoot.alloy += report.loot.alloy;
            stats.competition.playerLoot.crystal += report.loot.crystal;
            stats.competition.playerLoot.deuterium += deuteriumOf(report.loot);
          }
          const losses = attacking ? report.attackerLosses : defenderPart(report).losses;
          for (const [hull, count] of fleetEntries(losses)) {
            if (HULLS[hull].ground || count <= 0) continue;
            stats.competition.shipsLostByHull[hull] =
              (stats.competition.shipsLostByHull[hull] ?? 0) + count;
            stats.competition.shipsLost += count;
          }
        }
        for (const impact of strikesTakenBy.get(player.playerId) ?? []) {
          for (const [hull, count] of fleetEntries(impact.destroyedFleet)) {
            if (HULLS[hull].ground || count <= 0) continue;
            stats.competition.shipsLostByHull[hull] =
              (stats.competition.shipsLostByHull[hull] ?? 0) + count;
            stats.competition.shipsLost += count;
          }
        }
        for (const { participant } of myMonuments) {
          stats.competition.playerLoot.deuterium += participant.lootDeuterium;
          for (const [hull, count] of fleetEntries(participant.losses)) {
            if (HULLS[hull].ground || count <= 0) continue;
            stats.competition.shipsLostByHull[hull] = (stats.competition.shipsLostByHull[hull] ?? 0) + count;
            stats.competition.shipsLost += count;
          }
        }
        for (const row of telemetryByPlayer.get(player.playerId) ?? []) {
          stats.economy.produced.alloy += row.telemetry.produced.alloy;
          stats.economy.produced.crystal += row.telemetry.produced.crystal;
          stats.economy.produced.deuterium += row.telemetry.produced.deuterium;
          stats.economy.productiveSeconds += row.telemetry.productiveSeconds;
          for (const [hull, count] of fleetEntries(row.telemetry.shipsBuilt)) {
            if (HULLS[hull].ground || count <= 0) continue;
            stats.competition.shipsBuiltByHull[hull] =
              (stats.competition.shipsBuiltByHull[hull] ?? 0) + count;
            stats.competition.shipsBuilt += count;
          }
          // Lost with a seceding colony (S43): a loss on the record, never a battle.
          for (const [hull, count] of fleetEntries(row.telemetry.shipsLost ?? {})) {
            if (HULLS[hull].ground || count <= 0) continue;
            stats.competition.shipsLostByHull[hull] = (stats.competition.shipsLostByHull[hull] ?? 0) + count;
            stats.competition.shipsLost += count;
          }
        }
        for (const run of miningByPlayer.get(player.playerId) ?? []) {
          if (run.targetKind !== 'asteroid' || run.homeAt === null) continue;
          stats.exploration.asteroidRuns++;
          stats.exploration.asteroidMined.alloy += run.minedAlloy;
          stats.exploration.asteroidMined.crystal += run.minedCrystal;
          stats.exploration.asteroidMined.deuterium += run.minedDeuterium;
        }
        for (const run of convoyByPlayer.get(player.playerId) ?? []) {
          if (run.abandonedAt !== null || run.resourceReward === null) continue;
          stats.exploration.convoyAttempts++;
          if (
            run.resourceReward.alloy + run.resourceReward.crystal
              + run.resourceReward.deuterium > 0
            || fleetCount(run.awardedFleet ?? {}) > 0
          ) stats.exploration.convoySuccesses++;
          if (run.status === 'done') {
            stats.exploration.convoyDelivered.alloy += run.resourceReward.alloy;
            stats.exploration.convoyDelivered.crystal += run.resourceReward.crystal;
            stats.exploration.convoyDelivered.deuterium += run.resourceReward.deuterium;
          }
        }
      }
      return {
        seasonId,
        cycleId: season.cycleId,
        accountId: player.accountId,
        finalRank,
        dominion,
        honorScore: honorByPlayer.get(player.playerId)?.honor ?? null,
        honorRank: honorByPlayer.get(player.playerId)?.rank ?? null,
        damageDealt,
        damageTaken,
        rivalName: rival?.commanderName ?? null,
        biggestRaid: biggest?.value ?? 0,
        title,
        recap: {
          commanderName: player.commanderName,
          countryCode: player.countryCode,
          planetName: player.planetName,
          battles: mine.length + myMonuments.length,
          attacks,
          defences,
          rival,
          biggestRaid: biggest,
          ...(support ? { support } : {}),
          clan,
        },
        statsVersion: stats.version,
        stats,
        averageEligible: !botAccountIds.has(player.accountId),
        createdAt: clock.now(),
      };
    });
    if (values.length > 0) {
      await tx.insert(seasonResults).values(values).onConflictDoNothing();
    }
    const galaxyRecord = buildGalaxyRecord({
      seasonId,
      ranked,
      rankedClans,
      reports,
      events: chronicleRows,
      worlds: worldRows,
    });
    // WAITING is Silent Space: it preserves inactive commanders but is not a
    // season they entered or a ladder that pays into the next competitive world.
    if ((rewardProgram || honorRanks) && seasonShard.role !== 'WAITING') {
      /*
        A PLACE MAY BE EMPTY, BUT IT MAY NEVER MOVE.

        Bots compete on the same public ladder as everybody else. They cannot
        receive persistent power, and zero-Dominion commanders have not earned a
        prize, but removing either BEFORE assigning tiers promoted everybody below
        them: the public #2 received the #1 package while the live reward card
        truthfully called it the #2 place. First bind every tier to its global
        rank, then omit recipients who cannot collect it. A bot winner therefore
        leaves first prize unclaimed; it does not rewrite the race after it ends.
      */
      const honorByAccount = new Map(roster.map(player => [player.accountId, honorByPlayer.get(player.playerId)]));
      const earned = values.flatMap(row => {
        if (botAccountIds.has(row.accountId)) return [];
        const tier = rewardProgram && row.dominion >= rewardProgram.minimumDominion
          ? rewardProgram.tiers.find(candidate => candidate.place === row.finalRank) : undefined;
        const honor = honorByAccount.get(row.accountId);
        const zero = { alloy: 0, crystal: 0, deuterium: 0 };
        const selected = selectSeasonReward(tier?.reward ?? zero, honor?.reward ?? zero);
        if (honorResourceValue(selected.reward) === 0) return [];
        const place = selected.ranking === 'HONOR' ? honor?.rank : tier?.place;
        if (place === undefined) throw new Error('Missing selected season reward rank');
        return [{ row, ...selected, place }];
      });
      if (earned.length > 0) {
        await tx.insert(seasonRewardEntitlements).values(earned.map(({ row, ranking, reward, place }) => {
          return {
            sourceCycleId: season.cycleId,
            sourceSeasonId: seasonId,
            accountId: row.accountId,
            displayRank: ranking === 'HONOR' ? row.honorRank! : row.finalRank,
            rewardPlace: place,
            ranking,
            ...reward,
            programVersion: rewardProgram?.version ?? 1,
            createdAt: clock.now(),
          };
        })).onConflictDoNothing();
      }
    }
    await tx.update(unknownSignals).set({ status: 'expired' }).where(and(eq(unknownSignals.seasonId, seasonId), eq(unknownSignals.status, 'open')));
    await tx.update(unknownSignalState).set({ nextAt: null }).where(eq(unknownSignalState.seasonId, seasonId));
    await tx.update(seasons).set({
      status: 'frozen',
      closedAt: capturedThrough,
      endReason: event === null ? 'FORCED_WIPE' : 'SCHEDULED_END',
      galaxyRecord,
    }).where(eq(seasons.id, seasonId));
    await preserveLegacySeasonEvents(tx, seasonId, capturedThrough);
    await importLegacyArchive(tx, seasonId, capturedThrough);
    const legacyOwners = await tx.execute<{ accountId: string }>(sql`
      SELECT account_id AS "accountId" FROM legacy_facts WHERE season_id = ${seasonId}
      UNION SELECT account_id FROM legacy_activity_days WHERE season_id = ${seasonId}
      UNION SELECT account_id FROM legacy_participation WHERE season_id = ${seasonId}
      UNION SELECT account_id FROM legacy_monument_intervals WHERE season_id = ${seasonId}
    `);
    for (const owner of legacyOwners) deferLegacyRefresh(tx, owner.accountId, capturedThrough);
    await publishShard(tx, seasonId, 'season');
  });
}

export const onSeasonEnd: Handler = async (ctx, event) => {
  const seasonId = event.refId ?? event.seasonId;
  if (seasonId !== event.seasonId) throw new Error('season_end refId does not match its season');
  await freezeSeason(ctx, seasonId, event);
};

/** Seal a live season through now before an operator removes its world rows. */
export async function forceSeasonEnd(ctx: HandlerContext, seasonId: string): Promise<void> {
  await freezeSeason(ctx, seasonId, null);
}

/** Fifteen minutes after the snapshot, replace every galaxy in one commit. D88. */
export const onSeasonRollover: Handler = async ({ db, clock }, event) => {
  const seasonId = event.refId ?? event.seasonId;
  if (seasonId !== event.seasonId) {
    throw new Error('season_rollover refId does not match its season');
  }

  const result = await wipeAllServers(
    db,
    clock,
    {
      // A predecessor row records what that season admitted. It must never pin
      // the next world to a legacy 50-seat cap or resurrect retired ordinals.
      count: SERVERS.count,
      capacity: SERVERS.capacity,
    },
    { eventSeasonId: seasonId, requireAllFrozen: true },
  );
  if (!result.deferred) return;

  // A late season-end event must finish first. Replace this claimed event rather
  // than mutating it back to pending; `complete()` then safely finds no old row.
  await db.transaction(async (tx) => {
    const [source] = await tx
      .select({ status: seasons.status })
      .from(seasons)
      .where(eq(seasons.id, seasonId))
      .for('update');
    if (!source || source.status === 'wiped') return;
    await tx.delete(scheduledEvents).where(eq(scheduledEvents.id, event.id));
    await schedule(tx, {
      seasonId,
      kind: 'season_rollover',
      refId: seasonId,
      resolveAt: new Date(clock.now().getTime() + 1_000),
    });
  });
};

export const onDeathStarReady: Handler = async ({ db, clock }, event) => {
  if (!event.refId || typeof event.payload?.expectedReadyAt !== 'string') return;
  await db.transaction(async (tx) => {
    await lockSeason(tx, event.seasonId);
    const [asset] = await tx.select({ planetId: strategicAssets.planetId }).from(strategicAssets).where(eq(strategicAssets.id, event.refId!));
    if (!asset) return;
    await lockWorlds(tx, [asset.planetId]);
    const ready = await finishDeathStarBuild(tx, event.refId!, event.payload!.expectedReadyAt as string);
    const planetId = ready[0]?.planetId;
    if (!planetId) return;
    if (ready[0]?.type === 'INTERCEPTOR') {
      await wakeStrategicInterceptions(tx, planetId, new Date(event.payload!.expectedReadyAt as string));
    }
    const [world] = await tx
      .select({ playerId: planets.controllerPlayerId })
      .from(planets)
      .where(eq(planets.id, planetId));
    if (world?.playerId) {
      await observeHonorOwner(tx, world.playerId, clock.now());
      await publish(tx, world.playerId, 'death_star_ready');
    }
  });
};

export const onBuildComplete: Handler = async ({ db, clock }, event) => {
  if (!event.refId || typeof event.payload?.expectedReadyAt !== 'string') return;
  await db.transaction(async (tx) => {
    await lockSeason(tx, event.seasonId);
    const applied = await applyBuildCompletion(
      tx,
      event.refId!,
      event.payload!.expectedReadyAt as string,
      clock,
    );
    if (!applied) {
      // Migration 0047 keeps legacy completion events on their old enum value:
      // PostgreSQL cannot use a newly-added enum value until the migration
      // transaction commits. The migrated research row retains the same id and
      // expected instant, so this one-release bridge completes it safely.
      const research = await applyResearchCompletion(
        tx,
        event.refId!,
        event.payload!.expectedReadyAt as string,
        clock,
      );
      if (research) await publish(tx, research.playerId, 'research_complete');
      return;
    }
    const [owner] = await tx
      .select({ playerId: planets.controllerPlayerId })
      .from(buildOrders)
      .innerJoin(planets, eq(planets.id, buildOrders.planetId))
      .where(eq(buildOrders.id, event.refId!));
    // The absolute timer wakes an open planet screen. This event reconciles the
    // worker race and also reaches an owner who was looking elsewhere at the time.
    if (owner?.playerId) await publish(tx, owner.playerId, 'build_complete');
  });
};

export const onResearchComplete: Handler = async ({ db, clock }, event) => {
  if (!event.refId || typeof event.payload?.expectedReadyAt !== 'string') return;
  await db.transaction(async (tx) => {
    await lockSeason(tx, event.seasonId);
    const applied = await applyResearchCompletion(
      tx,
      event.refId!,
      event.payload!.expectedReadyAt as string,
      clock,
    );
    if (applied) await publish(tx, applied.playerId, 'research_complete');
  });
};

export const onRecoveryEnd: Handler = async ({ db, clock }, event) => {
  if (!event.refId || typeof event.payload?.expectedUntil !== 'string') return;
  await db.transaction(async (tx) => {
    await lockSeason(tx, event.seasonId);
    if (await endRecovery(tx, event.refId!, event.payload!.expectedUntil as string, clock.now())) {
      await publishShard(tx, event.seasonId, 'recovery');
    }
  });
};

export const onOccupationEnd: Handler = async ({ db }, event) => {
  if (!event.refId || typeof event.payload?.expectedUntil !== 'string') return;
  await db.transaction(async (tx) => {
    await lockSeason(tx, event.seasonId);
    if (await endOccupation(tx, event.refId!, event.payload!.expectedUntil as string)) {
      await publishShard(tx, event.seasonId, 'protection');
    }
  });
};

export const onNeutralReinforce: Handler = async ({ db, clock }, event) => {
  if (!event.refId || typeof event.payload?.expectedAt !== 'string') return;
  await db.transaction(async (tx) => {
    await lockSeason(tx, event.seasonId);
    const [state] = await tx
      .select({ next: neutralPlanetState.nextReinforcementAt })
      .from(neutralPlanetState)
      .where(eq(neutralPlanetState.planetId, event.refId!));
    if (state?.next?.getTime() !== new Date(event.payload!.expectedAt as string).getTime()) {
      return;
    }
    const next = await reinforceNeutral(tx, event.refId!, clock.now());
    if (next) {
      await schedule(tx, {
        seasonId: event.seasonId,
        kind: 'neutral_reinforce',
        refId: event.refId!,
        payload: { expectedAt: next.toISOString() },
        resolveAt: next,
      });
      await publishShard(tx, event.seasonId, 'world');
    }
  });
};

/** Open only the caretaker worlds justified by the latest commander standings. */
export const onNeutralCensus: Handler = async ({ db, clock }, event) => {
  const censusAtRaw = event.payload?.censusAt;
  if (event.refId !== event.seasonId || typeof censusAtRaw !== 'string') {
    throw new Error('neutral_census without a valid season reference and censusAt');
  }
  const censusAt = new Date(censusAtRaw);
  if (!Number.isFinite(censusAt.getTime())) {
    throw new Error('neutral_census with an invalid censusAt');
  }
  await db.transaction(async (tx) => {
    await resolveNeutralCensus(tx, {
      seasonId: event.seasonId,
      censusAt,
      now: clock.now(),
    });
  });
};

/**
 * THE ON-TIME SHOT. Where a weapon can be engaged, and the shot itself, live in
 * `services/strategicInterception.ts` — this wakes at each boundary the weapon
 * has not crossed yet and fires the moment it stands in a zone with a charge
 * ready. A shot the queue was too late to take here is settled by the arrival.
 */
export const onStrategicIntercept: Handler = async ({ db, clock }, event) => {
  const missionId = event.refId;
  if (!missionId) throw new Error('strategic_intercept without refId');

  await db.transaction(async (tx) => {
    await lockSeason(tx, event.seasonId, false);
    const [mission] = await tx
      .select()
      .from(missions)
      .where(eq(missions.id, missionId))
      .for('update');
    if (mission?.status !== 'in_flight' || mission.kind !== 'death_star') return;

    const now = clock.now();
    // Already over the target: the arrival owns the weapon now, and settles any
    // shot this check was too late to take (`interceptOwedShot`).
    if (mission.arriveAt.getTime() <= now.getTime()) return;

    await lockWorlds(tx, [mission.originPlanetId, mission.targetPlanetId]);
    const leg = await interceptionLeg(tx, mission);
    if (!leg) return;

    const trigger = triggerAt(leg, now);
    if (!trigger) {
      const next = nextCheckAt(leg, now);
      if (next) {
        await schedule(tx, {
          seasonId: mission.seasonId,
          kind: 'strategic_intercept',
          refId: missionId,
          resolveAt: next,
        });
      }
      return;
    }

    /*
      ONE CHARGE, AND EXACTLY ONE WEAPON MAY HAVE IT.

      Held FOR UPDATE and spent with a status guard, because two strikes crossing
      one defender's ring in the same moment are a designed play — the stockpile
      research exists to send two — and the queue is drained with `SKIP LOCKED` by a
      worker that production runs as its own service. Read without the lock, both
      handlers selected the same READY row and both wrote CONSUMED over it, and one
      charge killed two Death Stars.
    */
    const [charge] = await tx
      .select({ id: strategicAssets.id })
      .from(strategicAssets)
      .where(and(
        eq(strategicAssets.planetId, leg.target.id),
        eq(strategicAssets.type, 'INTERCEPTOR'),
        eq(strategicAssets.status, 'READY'),
      ))
      .limit(1)
      .for('update');
    if (!charge) return;
    await fireInterception(tx, leg, charge.id, now, trigger, { claimMission: true, observedAt: now });
  });
};

/** Finish the reserved interception collision and publish its durable history. */
export const onStrategicInterceptImpact: Handler = async ({ db, clock }, event) => {
  const missionId = event.refId;
  if (!missionId) throw new Error('strategic_intercept_impact without refId');

  await db.transaction(async (tx) => {
    const [interception] = await tx
      .update(strategicInterceptions)
      .set({ resolvedAt: clock.now() })
      .where(and(
        eq(strategicInterceptions.missionId, missionId),
        isNull(strategicInterceptions.resolvedAt),
      ))
      .returning();
    if (!interception) return;

    await tx.insert(strategicImpacts).values({
      seasonId: interception.seasonId,
      missionId,
      attackerPlayerId: interception.attackerPlayerId,
      defenderPlayerId: interception.defenderPlayerId,
      targetPlanetId: interception.targetPlanetId,
      outcome: 'INTERCEPTED',
      damage: 0,
      destroyedFleet: {},
    });

    const identity = await publicPlanetIdentity(tx, interception.targetPlanetId);
    const collision = {
      x: interception.collisionX,
      y: interception.collisionY,
      z: interception.collisionZ,
    };
    const targetPoint = {
      x: interception.launchX,
      y: interception.launchY,
      z: interception.launchZ,
    };
    const interceptionRangeAtImpact = distance(targetPoint, collision);
    await recordGalaxyEvent(tx, {
      seasonId: interception.seasonId,
      kind: 'strategic_intercept',
      refId: missionId,
      subjectPlanetId: interception.targetPlanetId,
      payload: {
        planetName: identity?.planetName ?? 'Unknown world',
        commanderName: identity?.commanderName ?? 'Unknown commander',
        range: interceptionRangeAtImpact,
        trigger: interception.trigger,
      },
      occurredAt: interception.impactAt,
    });
    for (const playerId of [interception.defenderPlayerId, interception.attackerPlayerId]) {
      await notify(tx, {
        playerId,
        kind: 'strategic_intercepted',
        refId: missionId,
        payload: {
          planetId: interception.targetPlanetId,
          defended: playerId === interception.defenderPlayerId,
          trigger: interception.trigger,
          range: interceptionRangeAtImpact,
        },
        at: interception.impactAt,
      });
    }
    await publishShard(tx, interception.seasonId, 'impact');
  });
};

/** The top of an hour on the dynamic asteroid field. 2026-09-16. */
export const onAsteroidHour: Handler = async ({ db, clock }, event) => {
  const payload = asteroidHourPayloadSchema.parse(event.payload);
  await openAsteroidHour(db, {
    seasonId: event.seasonId,
    hourStartsAt: new Date(payload.hourStartsAt),
    now: clock.now(),
  });
};

export const onGalaxyEventStart: Handler = async ({ db, clock }, event) => {
  if (!event.refId) throw new Error('galaxy_event_start without refId');
  await processGalaxyEventLifecycle(db, {
    occurrenceId: event.refId,
    seasonId: event.seasonId,
    lifecycle: 'start',
    processedAt: clock.now(),
  });
};

export const onGalaxyEventEnd: Handler = async ({ db, clock }, event) => {
  if (!event.refId) throw new Error('galaxy_event_end without refId');
  await processGalaxyEventLifecycle(db, {
    occurrenceId: event.refId,
    seasonId: event.seasonId,
    lifecycle: 'end',
    processedAt: clock.now(),
  });
};

/**
 * A RAID REACHES ITS PIRATE. D150.
 *
 * A thin wrapper on purpose: everything about the fight — the lock order, the
 * damage row, the payout and the mutual-annihilation branch — lives in
 * `pirateRaid.ts` beside the launch that created the row, so the two halves of one
 * feature cannot drift apart in two files.
 */
export const onPirateArrival: Handler = async ({ db, clock }, event) => {
  if (!event.refId) throw new Error('pirate_arrival without refId');
  const raidId = event.refId;
  await db.transaction(async (tx) => {
    await resolvePirateArrival(tx, raidId, clock);
  });
};

export const onPirateReturn: Handler = async ({ db, clock }, event) => {
  if (!event.refId) throw new Error('pirate_return without refId');
  const raidId = event.refId;
  await db.transaction(async (tx) => {
    await resolvePirateReturn(tx, raidId, clock);
  });
};

/**
 * A CONVOY REACHES THE MERCHANT, AND COMES HOME AGAIN. D156.
 *
 * Thin wrappers on purpose, exactly like the pirate pair above: the dock clock,
 * the return leg and the delivery all live in `trade.ts` beside the launch that
 * created the row, so the two halves of one feature cannot drift apart in two
 * files. The clock is the injected one and never database ambient time (A13).
 */
export const onTradeArrival: Handler = async ({ db, clock }, event) => {
  if (!event.refId) throw new Error('trade_arrival without refId');
  const runId = event.refId;
  await db.transaction(async (tx) => {
    await resolveTradeArrival(tx, runId, clock);
  });
};

export const onTradeReturn: Handler = async ({ db, clock }, event) => {
  if (!event.refId) throw new Error('trade_return without refId');
  const runId = event.refId;
  await db.transaction(async (tx) => {
    await resolveTradeReturn(tx, runId, clock);
  });
};

export const onConvoyArrival: Handler = async ({ db, clock }, event) => {
  if (!event.refId) throw new Error('convoy_arrival without refId');
  await db.transaction(async (tx) => {
    await resolveIntergalacticConvoyArrival(tx, event.refId!, clock);
  });
};

export const onConvoyReturn: Handler = async ({ db, clock }, event) => {
  if (!event.refId) throw new Error('convoy_return without refId');
  await db.transaction(async (tx) => {
    await resolveIntergalacticConvoyReturn(tx, event.refId!, clock);
  });
};

/**
 * A CLAN'S MARKED TARGET REACHING THE END OF ITS TWENTY-FOUR HOURS.
 *
 * The timely path. Reads and mutations finalise the same expiry inline when they
 * notice it first, and both take the operation row `FOR UPDATE`, so a redelivered
 * event, a leader cancelling in the same instant and a start racing the clock all
 * resolve to one winner.
 */
export const onClanWarExpiry: Handler = async ({ db, clock }, event) => {
  if (!event.refId) throw new Error('clan_war_expiry without refId');
  const operationId = event.refId;
  await db.transaction(async (tx) => {
    await resolveClanWarExpiry(tx, operationId, clock.now());
  });
};

/** A STATIONED SUPPORT WAVE'S TWELVE HOURS ARE UP. Klan Savunma Desteği. */
export const onClanSupportExpiry: Handler = async ({ db, clock }, event) => {
  if (!event.refId) throw new Error('clan_support_expiry without refId');
  const waveId = event.refId;
  await db.transaction(async (tx) => {
    await lockSeason(tx, event.seasonId);
    await resolveSupportExpiry(tx, waveId, clock.now());
  });
};

export const HANDLERS: Partial<Record<EventRow['kind'], Handler>> = {
  arena_ship_ready: ({ db, clock }, event) => shipReadyNotice(db, clock, event),
  unknown_signal_spawn: async ({ db, clock }, event) => {
    if (!event.refId) throw new Error('unknown_signal_spawn without player');
    await db.transaction(async tx => await hasBaseSignals(tx, event.seasonId)
      ? resolveSignalSpawn(tx, event.refId!, event.resolveAt, clock) : resolveUnknownSignalSpawn(tx, event.refId!, event.resolveAt, clock));
  },
  unknown_signal_expire: async ({ db, clock }, event) => {
    if (!event.refId) throw new Error('unknown_signal_expire without signal');
    await db.transaction(tx => resolveUnknownSignalExpire(tx, event.refId!, clock));
  },
  unknown_signal_arrival: async ({ db, clock }, event) => {
    if (!event.refId) throw new Error('unknown_signal_arrival without signal');
    await db.transaction(async tx => await hasBaseSignals(tx, event.seasonId)
      ? resolveSignalArrival(tx, event.refId!, clock) : resolveUnknownSignalArrival(tx, event.refId!, clock));
  },
  unknown_signal_return: async ({ db, clock }, event) => {
    if (!event.refId) throw new Error('unknown_signal_return without signal');
    await db.transaction(async tx => await hasBaseSignals(tx, event.seasonId)
      ? resolveSignalReturn(tx, event.refId!, clock) : resolveUnknownSignalReturn(tx, event.refId!, clock));
  },
  base_due: async ({ db, clock }, event) => {
    if (!event.refId) throw new Error('base_due without a world');
    if (event.payload?.kind === RAID_APPROACH_PAYLOAD_KIND) {
      await sendRaidApproachPush(db, clock, event.refId);
      return;
    }
    if (event.payload?.kind === RAID_ORBIT_READY_KIND || event.payload?.kind === RAID_ORBIT_LAST_KIND) {
      await sendRaidOrbitPush(db, clock, event.payload.kind, event.refId);
      return;
    }
    if (event.payload?.kind === RAID_AUTO_FOUGHT_KIND) {
      await sendAutoFoughtPush(db, clock, event.refId);
      return;
    }
    if (event.payload?.kind === RAID_COMING_KIND || event.payload?.kind === RAID_FOUGHT_KIND) {
      await sendDefenderPush(db, clock, event.payload.kind, event.refId);
      return;
    }
    await settleBaseAt(db, event.refId, clock);
  },
  radiation_bomb_arrival: onRadiationBombArrival,
  radiation_bomb_intercept: onRadiationBombIntercept,
  radiation_bomb_intercept_impact: onRadiationBombInterceptImpact,
  planet_radiation_boundary: onPlanetRadiationBoundary,
  monument_arrival: onMonumentArrival,
  monument_loss: onMonumentLoss,
  monument_respawn: onMonumentRespawn,
  monument_probe: onMonumentProbe,
  clan_war_expiry: onClanWarExpiry,
  clan_support_expiry: onClanSupportExpiry,
  mission_arrival: onMissionArrival,
  probe_defence: onProbeDefence,
  radar_warning: onRadarWarning,
  newcomer_hour: ({ db, clock }, event) => resolveNewcomerHour(db, clock, event),
  synthesis_complete: onSynthesisComplete,
  honor_penalty_sync: async ({ db, clock }, event) => {
    const playerId = event.refId;
    if (!playerId) return;
    const owned = await db.select({ id: planets.id, lastTickAt: planets.lastTickAt }).from(planets)
      .where(and(eq(planets.seasonId, event.seasonId), eq(planets.controllerPlayerId, playerId)))
      .orderBy(asc(planets.id));
    for (const world of owned) {
      const syncAt = world.lastTickAt > event.resolveAt ? clock.now() : event.resolveAt;
      const syncClock: Clock = { now: () => syncAt };
      try {
        await db.transaction(async (tx) => {
          await loadLocked(tx, world.id, syncClock, { expectedPlayerId: playerId, requireLive: false });
          await publish(tx, playerId, 'planet');
        });
      } catch (error) {
        if (error instanceof Error && error.name === 'GameError') continue;
        throw error;
      }
    }
  },
  ad_settle: async ({ db, clock }, event) => {
    if (!event.refId) throw new Error('ad_settle without refId');
    await settleAdWatchLater(db, event.refId, clock.now());
  },
  paid_alert: async ({ db, clock }, event) => {
    if (!event.refId) throw new Error('paid_alert without refId');
    await settlePaidAlert(db, clock, event.refId);
  },
  moon_move_land: async ({ db }, event) => {
    if (!event.refId) throw new Error('moon_move_land without move');
    await db.transaction((tx) => landMoonMove(tx, event.refId!, event.resolveAt));
  },
  moon_gate_ready: async ({ db }, event) => {
    if (!event.refId) throw new Error('moon_gate_ready without refId');
    const planetId = event.refId;
    await db.transaction((tx) => announceGateReady(tx, planetId, event.resolveAt, event.id));
  },
  strategic_intercept: onStrategicIntercept,
  strategic_intercept_impact: onStrategicInterceptImpact,
  mining_arrival: onMiningArrival,
  mining_return: onMiningReturn,
  pirate_arrival: onPirateArrival,
  pirate_return: onPirateReturn,
  trade_arrival: onTradeArrival,
  trade_return: onTradeReturn,
  convoy_arrival: onConvoyArrival,
  convoy_return: onConvoyReturn,
  season_end: onSeasonEnd,
  season_rollover: onSeasonRollover,
  season_act: onSeasonAct,
  death_star_ready: onDeathStarReady,
  build_complete: onBuildComplete,
  research_complete: onResearchComplete,
  recovery_end: onRecoveryEnd,
  occupation_end: onOccupationEnd,
  neutral_reinforce: onNeutralReinforce,
  neutral_census: onNeutralCensus,
  galaxy_event_start: onGalaxyEventStart,
  galaxy_event_end: onGalaxyEventEnd,
  asteroid_hour: onAsteroidHour,
  fault_spawn: onFaultSpawn,
  fault_repair_complete: onFaultRepairComplete,
  vault_leak_flush: onVaultLeakFlush,
  colony_secession: onColonySecession,
};
