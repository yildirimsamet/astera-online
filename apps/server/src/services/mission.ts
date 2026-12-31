import { assertBaseRaid, assertRocketHome, assertTargetFree, quickRaidsOf } from './v2/raidRules.js';
import { scheduleRaidOrbitPushes } from './v2/raidPush.js';
import { assertPiratesStay } from './v2/pirates.js';
import { bodyLocation } from './unitLocation.js';
import { dispatchProvenance } from './commandOrigin.js';
import { and, eq, gt, isNotNull, sql } from 'drizzle-orm';
import {
  ABUSE,
  MULTI_WORLD,
  canAttack,
  distance,
  allowedPaces,
  exposureMinutes,
  isMissionPace,
  engagementEndsAt,
  fleetCount,
  UNAIDED,
  fleetSpeed,
  fleetSpeedMult,
  fleetTravelExact,
  maxRadarRange,
  honorLaunchFuel,
  missionFuel,
  type Fleet,
  type HonorBenefitTier,
  type HullId,
  HULLS,
  COMBAT_HULLS,
  splitHealthFleet,
  missionSuppressesRadarWarning,
  type CapsuleId,
  type WorldBody,
  baseApplies,
} from '@astera/rules';
import { EARLY_WARNING_MAX_MINUTES, capsulesCount, commanderHome, raidFuelCost, raidMinutes, raidSpeedMult, settleCapsules, settleDoc, takeCapsules, type CapsuleCounts } from '@astera/rules/base2d';
import type { BattleCommander } from '@astera/rules/siege2d';
import { addMinutes, type Clock } from '../clock.js';
import type { Db, Tx } from '../db/client.js';
import {
  battleReports,
  buildings,
  missions,
  planets,
  players,
  seasons,
  units,
  v2Bases,
} from '../db/schema.js';
import { assertFreeBay } from './flight.js';
import { assertFuel } from './fuel.js';
import { assertPersonalRaidAvailable } from './personalRaid.js';
import {
  assertSeasonOpenThrough,
  assertWorldOperational,
  GameError,
  loadLocked,
  saveResources,
  setUnits,
} from './planet.js';
import { assertLandsOutsideMaintenance } from './maintenanceWindow.js';
import {
  TIER_BAND_REFUSAL,
  assertAttackProtections,
  assertTierBand,
  assertWorldAttackable,
} from './attackProtection.js';
import { techOf } from './researchState.js';
import { schedule } from '../worker/queue.js';
import { publishReward, publishShard } from '../stream/bus.js';
import { pendingThreads, type PendingThread } from './session.js';
import { inboundRadarLead } from './radar.js';
import { loadPlanetViewData, buildPlanetResult, type PlanetView } from './planetView.js';
import { lockWorlds } from './ownership.js';
import { prepareClanAttack, recordClanAttack } from './clanCombat.js';
import { fleetChangesWatch, publishWatchChanges } from './watchEvents.js';
import { assertRadiationSafe } from './radiation.js';
import { assertOutsideSilentSpace, markProgress } from './waitingRoom.js';
import { readHomeHealth, takeHomeHealth } from './homeHealth.js';
import { assertMoonTarget } from './moon.js';
import { assertMoonShipsFree } from './moonMovement.js';
import { commitHonor } from './honorCommitment.js';
import { assertHonorBenefitsQuote, readHonorBenefits } from './honorBenefits.js';
import { commitLegacyAttack } from './legacyEvents.js';
import { attachAdmiral, prepareAdmiral } from './admiral.js';
import { assertMissionCapsules, consumeCapsulesForMission } from './synthesis.js';

export interface LaunchResult {
  missionId: string;
  arriveAt: Date;
  /** Minutes the origin planet is left weakened — the line the UI leads with. */
  exposureMinutes: number;
  homeDefenceAfter: number;
  /**
   * THE FLEET IS DRAWN ON THE FRAME THE ANSWER LANDS. D53.
   *
   * A launch used to answer with four numbers, and the squadron did not appear on
   * the disc until a second request came back with it — so the most committed act
   * in the game, the one thing that cannot be recalled, was followed by the disc
   * doing nothing for a round trip.
   *
   * Both lists come back instead, built inside the launching transaction and so
   * identical in shape to the payloads they replace in the cache: `pending`
   * because it holds the new flight, `planet` because the ships have left the home
   * stack and a bay is now in use.
   */
  pending: PendingThread[];
  planet: PlanetView;
}

/**
 * Launch an attack. IRREVERSIBLE — there is no recall.
 *
 * Units move from `home` to a row keyed by the mission id, so they are still
 * owned by the planet (and still counted in Wealth) but are demonstrably not
 * defending it. The mission's `fleet` jsonb is a snapshot for the battle report;
 * the `units` rows remain the single source of truth for ownership.
 */
export async function launchAttack(
  db: Db,
  originPlanetId: string,
  targetPlanetId: string,
  requested: Fleet,
  clock: Clock,
  expectedPlayerId?: string,
  /**
   * THE COMMANDER HAS BEEN TOLD THIS SPENDS THEIR OWN SHIELD, AND SAID YES. D183.
   *
   * Owner instruction: *"Kişi kendisi saldırı yapmak isterse uyarı verilir ve kabul
   * ederse kalkanı kalkar."* The shield is a POSITION rather than a gift — firing
   * gives it up — and a position spent without being offered is a position the
   * player did not choose to spend. So the launch refuses once with
   * `SHIELD_WOULD_DROP`, the surface asks, and the answer comes back here.
   *
   * It is not client-authored state: it grants nothing and decides nothing. It is
   * the player saying they have read the price.
   */
  acknowledgeShieldLoss?: boolean,
  /**
   * HOW FAST THE COMMANDER WANTS THIS TO ARRIVE. Owner decision, 2026-09-21.
   *
   * Omitted is full speed, which is what every launch flew before the choice existed. It is
   * validated against `allowedPaces` rather than merely against the ladder, because the ceiling
   * depends on THIS flight: the slowest rung is a legal choice for a neighbour and an illegal one
   * for a world across the disc.
   */
  pace?: number,
  /** The commander has read what radiation on this route would take (plan D10). */
  acknowledgeRadiation = false,
  adminUsernames: ReadonlySet<string> = new Set(),
  /** The commander ship flies with this raid (Y9): it lends its class bonus and never fights. */
  admiral = false,
  /** Which body of the target world the raid is aimed at (Ay S2/S6); switchable until it lands (S13). */
  targetBody: WorldBody = 'PLANET',
  /** The body the wing leaves from (S34): a moon's ships raid as the planet's do; fuel is the planet's (S49). */
  originBody: WorldBody = 'PLANET',
  /** Sentez capsules pressed onto this raid (plan 2026-11-24 §3.5); priced from the fleet below. */
  capsules: readonly CapsuleId[] = [],
  /** Optional Honor tier quoted to the client; mismatch rejects with 409 HONOR_QUOTE_CHANGED. */
  expectedHonorTier?: HonorBenefitTier,
  /** v2 battle capsules carried out with the raid fleet (G7). */
  battleCapsules?: CapsuleCounts,
  /** v2 Commander Ship participation toggle (default true when unlocked & home; false leaves it parked). */
  includeCommander?: boolean,
): Promise<LaunchResult> {
  if (originPlanetId === targetPlanetId) {
    throw new GameError('SELF_ATTACK', 'You cannot attack your own planet');
  }
  assertMissionCapsules('attack', capsules);
  // Structure first, semantics second: fleetCount() drops non-positive entries,
  // so checking it first would report a malformed request as an empty one.
  for (const [hull, n] of Object.entries(requested) as [HullId, number][]) {
    if (!Number.isInteger(n) || n < 0) {
      throw new GameError('BAD_FLEET', `Bad ship count for ${hull}`, 400, { hull });
    }
  }
  if (fleetCount(requested) === 0) {
    throw new GameError('EMPTY_FLEET', 'Send at least one ship');
  }

  // Reject role violations before opening a transaction. Besides preserving the
  // specific client-facing error, this makes malformed service calls as cheap as
  // route-level schema failures and keeps support-only checks away from storage.
  for (const [hull, n] of Object.entries(requested) as [HullId, number][]) {
    if (n === 0) continue;
    if (HULLS[hull].ground) {
      throw new GameError('GROUND_UNIT', `${HULLS[hull].name}s cannot travel`, 400, { hull });
    }
    if (hull === 'PROSPECTOR') {
      throw new GameError('NOT_A_WARSHIP', 'Prospectors mine; they do not raid');
    }
  }
  if (!COMBAT_HULLS.some((hull) => (requested[hull] ?? 0) > 0)) {
    throw new GameError('NOT_A_WARSHIP', 'An attack needs at least one combat hull', 400);
  }

  return db.transaction(async (tx) => {
    await lockWorlds(tx, [originPlanetId, targetPlanetId]);
    const origin = await loadLocked(tx, originPlanetId, clock, { expectedPlayerId });
    assertWorldOperational(origin);
    assertOutsideSilentSpace(origin);
    if (originBody === 'MOON') await assertMoonTarget(tx, { id: originPlanetId, seasonId: origin.seasonId, kind: origin.kind });
    const source = originBody === 'MOON'
      ? await readHomeHealth(tx, originPlanetId, 'MOON')
      : { fleet: origin.homeFleet, damage: origin.homeDamage };
    if (originBody === 'MOON') await assertMoonShipsFree(tx, originPlanetId, source.fleet, requested);

    for (const [hull, n] of Object.entries(requested) as [HullId, number][]) {
      if ((source.fleet[hull] ?? 0) < n) {
        throw new GameError('NOT_ENOUGH_SHIPS', `Not enough ${hull} at home`, 400, { hull });
      }
    }
    try { splitHealthFleet(source.fleet, source.damage, requested, true); }
    catch (error) {
      if (!(error instanceof RangeError)) throw error;
      throw new GameError('NOT_ENOUGH_COMBAT_READY_SHIPS', 'Ships at 5% HP or below cannot join a combat mission', 409);
    }
    /*
      CAN THIS WING MOVE AT ALL — a question research cannot answer. D180.

      `UNAIDED.tech` deliberately: propulsion is a MULTIPLIER, so it can never lift
      a zero, and a ground-only or empty fleet is immobile at every rung of the
      ladder. Asked before the commander's research is loaded, and correct there.
      The pace that the arrival is actually built from reads the real tech below.
    */
    if (fleetSpeed(requested, UNAIDED.tech) <= 0) {
      throw new GameError('IMMOBILE_FLEET', 'That fleet cannot travel');
    }

    const [target] = await tx.select().from(planets).where(eq(planets.id, targetPlanetId));
    if (!target) throw new GameError('PLANET_NOT_FOUND', 'No such planet', 404);
    if (target.seasonId !== origin.seasonId) {
      throw new GameError('CROSS_SEASON', 'That planet is in another galaxy');
    }

    /**
     * ONE FLEET PER TARGET AT A TIME. Owner decision.
     *
     * Counted under the origin planet's lock, so two launches racing each other
     * cannot both see a clear board.
     *
     * Both legs count, and that is the point: sending a second wave while the first
     * is still in the air — or still coming home — turns a raid into a stream, which
     * defeats the bash limit (three hits per twelve hours is meaningless if all
     * three land in the same minute) and removes the decision the exposure window
     * exists to create. Commit, then wait to find out. That is the game.
     */
    // Bays first: "you have nothing free" is a truer refusal than "not at that
    // target", and it is the one the player can act on. D28.
    await assertFreeBay(tx, originPlanetId, origin.buildings.CORE, origin.faults);

    const alreadyOut = await tx
      .select({ id: missions.id })
      .from(missions)
      .where(
        and(
          eq(missions.status, 'in_flight'),
          eq(missions.kind, 'attack'),
          eq(missions.originPlanetId, originPlanetId),
          eq(missions.targetPlanetId, targetPlanetId),
        ),
      )
      .limit(1);

    const comingBack = await tx
      .select({ id: missions.id })
      .from(missions)
      .where(
        and(
          eq(missions.status, 'in_flight'),
          eq(missions.kind, 'return'),
          // A return leg flies backwards: its origin is the planet that was raided.
          eq(missions.originPlanetId, targetPlanetId),
          eq(missions.targetPlanetId, originPlanetId),
        ),
      )
      .limit(1);

    if (alreadyOut.length > 0 || comingBack.length > 0) {
      throw new GameError(
        'FLEET_ALREADY_COMMITTED',
        'You already have a fleet committed to that planet',
        409,
      );
    }

    const [me] = await tx.select().from(players).where(eq(players.id, origin.playerId));
    if (!me) throw new GameError('PLAYER_NOT_FOUND', 'No such player', 404);
    assertWorldAttackable(target, origin.now);
    if (targetBody === 'MOON') await assertMoonTarget(tx, target);
    const [them] = target.controllerPlayerId
      ? await tx.select().from(players).where(eq(players.id, target.controllerPlayerId))
      : [];
    if (target.kind !== 'NEUTRAL' && target.kind !== 'PIRATE' && !them) {
      throw new GameError('PLAYER_NOT_FOUND', 'No such player', 404);
    }

    /**
     * THE FIRST DAY IS SAFE, AND SO IS THE HOUR AFTER A BEATING. D183 · 2026-09-14.
     *
     * TWO REFUSALS, AND THE TARGET'S COMES FIRST. Accepting the loss of your own
     * shield to hit somebody who cannot be hit would spend a day of protection for
     * nothing: the launch is refused either way, and the honest refusal is the one
     * about them.
     *
     * BOTH ARE RAISED BEFORE ANYTHING IS SPENT — no fuel debited, no bay taken, no
     * ships off the stack — for the same reason D168's band is: a refusal that costs
     * something is a punishment for asking a question.
     *
     * THE SHIELD IS SPENT, NOT PAUSED, AND BOTH ARE SPENT TOGETHER. Writing null
     * rather than a past instant is what makes "has this commander committed to the
     * war" a presence rather than a date comparison, and it is why the first day
     * never comes back. The recovery window goes with it in the same update: a
     * commander who fires has committed, and keeping half a shield by owning two
     * kinds of it is not a position anybody should be able to hold.
     *
     * NEUTRAL WORLDS ARE OUTSIDE IT ENTIRELY. There is no commander to protect and
     * none to charge — a caretaker world is scenery with a garrison, and settling
     * is not the reaching-out this rule is about.
     */
    const onBase = baseApplies(origin.rulesetVersion);
    let avengesRaidId: string | null = null;
    if (onBase) {
      avengesRaidId = await assertBaseRaid(tx, originPlanetId, targetPlanetId, origin.now, { revenge: true });
      await assertRocketHome(tx, originPlanetId, origin.now);
      await assertTargetFree(tx, targetPlanetId);
    }
    else await assertAttackProtections(tx, {
      attackerPlayerId: me.id,
      defenderPlayerId: target.kind === 'NEUTRAL' ? null : (them?.id ?? null),
      now: origin.now,
      acknowledgeShieldLoss: acknowledgeShieldLoss ?? false,
    });

    /**
     * THE BAND IS MEASURED ON THE TWO COMMANDERS, AND IT IS ASKED FIRST. D168.
     *
     * Not on the pad and not on the target: `peakCoreLevels` reads the tallest
     * Core each side holds anywhere, because a planet-measured band is bought off
     * with an undeveloped colony (see `canAttack`). Both readings are UNLOCKED on
     * purpose — a Core upgrade landing in the same instant can only move a
     * commander one level, the tier is a three-level bucket, and locking another
     * commander's worlds here would introduce exactly the two-planet lock ordering
     * the architecture rules forbid.
     *
     * IT RUNS BEFORE `prepareClanAttack` FOR TWO REASONS. The refusal it produces
     * is permanent, and `prepareClanAttack` raises the temporary one — a player
     * told to wait out a twelve-hour bash window that will not make the fight
     * legal is sent away and comes back for the same no. And it takes advisory
     * locks on both commanders and both clans, which is work nobody should pay for
     * on a launch that was never going to be allowed.
     *
     * WHAT THIS COSTS, STATED BECAUSE D127 REMOVED THE BAND FOR IT: development is
     * private, so this is a rule the player cannot fully check before committing.
     * The refusal is therefore raised BEFORE anything is spent — no fuel is
     * debited, no bay is taken, no ships leave the stack — and the client is told
     * which rule refused. The surface half lives in the client: the dossier's
     * development row states the caller's own tier and the range it reaches, and
     * `lib/band.ts` disables the launch when the disc already proves the refusal.
     */
    let preparedClanAttack: Awaited<ReturnType<typeof prepareClanAttack>> | null = null;
    if (!onBase && target.kind !== 'NEUTRAL' && them) {
      const { attackerPeak, defenderPeak } = await assertTierBand(tx, me.id, them.id);
      await assertPersonalRaidAvailable(tx, {
        attackerPlayerId: me.id, defenderPlayerId: them.id,
        attackerPeak, defenderPeak, now: origin.now,
      });

      const [ruleset] = await tx.select({ version: seasons.rulesetVersion })
        .from(seasons).where(eq(seasons.id, origin.seasonId));
      let personalRecent: number;
      if ((ruleset?.version ?? 0) >= MULTI_WORLD.clanRulesetVersion) {
        preparedClanAttack = await prepareClanAttack(tx, {
          seasonId: origin.seasonId,
          attackerPlayerId: me.id,
          targetPlayerId: them.id,
          now: origin.now,
        });
        personalRecent = preparedClanAttack.personalRecent;
      } else {
        // Ruleset-v2 seasons retain their report-time bash semantics. D114 is a
        // fresh-season boundary and must not alter fights already under way.
        const since = addMinutes(origin.now, -ABUSE.bashWindowMinutes);
        const [recent] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(battleReports)
          .where(and(
            eq(battleReports.attackerPlayerId, me.id),
            eq(battleReports.defenderPlayerId, them.id),
            gt(battleReports.createdAt, since),
          ));
        personalRecent = recent?.n ?? 0;
      }
      /*
        THE SAME FUNCTION AGAIN, NOW THAT THE COUNT IS KNOWN. The band is asked
        twice and answers the same both times; what this call adds is the bash
        limit, and it is asked THROUGH `canAttack` rather than compared here so
        the rule keeps one statement. `prepareClanAttack` raises its own
        `BASH_LIMIT` on the clan path before this is reached.
      */
      const gate = canAttack(
        { playerId: me.id, peakCoreLevel: attackerPeak },
        { playerId: them.id, peakCoreLevel: defenderPeak },
        personalRecent,
      );
      if (!gate.ok) {
        const params = gate.reason === 'BASH_LIMIT'
          ? { limit: ABUSE.bashLimit, hours: ABUSE.bashWindowMinutes / 60 }
          : undefined;
        throw new GameError(gate.reason ?? 'FORBIDDEN', describeRefusal(gate.reason), 403, params);
      }
    }

    const dist = distance(origin, target);
    /**
     * THE ROUND TRIP, PAID BEFORE IT LEAVES. T6 — owner instruction.
     *
     * Both legs, at launch, because a fleet in the air has no access to a store.
     * A one-way budget is not a cheaper raid, it is a stranded fleet — and P3 says
     * a launched fleet cannot be recalled, so there is no way back out of that.
     *
     * NO SYSTEM PATH EVER ASKS FOR MORE AND NO CANCELLATION EVER GIVES ANY BACK.
     * A rerouted leg may fly further than the one that was paid for, and
     * `abandon()` hands back units without a refund; both are system faults rather
     * than player decisions, and charging or refunding for them would make the
     * quote on this screen a lie. Written here because it is the kind of asymmetry
     * somebody tidies up later without knowing why it was chosen.
     */
    /**
     * THE PACE IS CHECKED AGAINST THIS FLIGHT, NOT AGAINST THE LADDER, AND BEFORE THE TANK.
     *
     * `allowedPaces` answers both questions at once — is this a rung at all, and does it land
     * inside the ceiling — so the two refusals stay distinguishable to the surface while sharing
     * one source of truth. It runs ahead of `assertFuel` because an order that was never legal
     * should not come back as "you cannot afford it": the commander would go and buy deuterium.
     */
    const requestedCapsules = battleCapsules && Object.values(battleCapsules).some((n) => n !== 0) ? battleCapsules : undefined;
    if (requestedCapsules && !onBase) {
      throw new GameError('BAD_CAPSULES', 'Battle capsules are not available in this season', 400);
    }
    const [originBase] = onBase
      ? (requestedCapsules || includeCommander !== false)
        ? await tx.select({ accountId: v2Bases.accountId, km: v2Bases.km, doc: v2Bases.doc, version: v2Bases.version }).from(v2Bases).where(eq(v2Bases.planetId, originPlanetId)).for('update')
        : await tx.select({ accountId: v2Bases.accountId, km: v2Bases.km, doc: v2Bases.doc, version: v2Bases.version }).from(v2Bases).where(eq(v2Bases.planetId, originPlanetId))
      : [];
    const originSettled = originBase ? settleDoc(originBase.doc, origin.now.getTime()) : undefined;
    const originTechs = originSettled?.tree;
    let carriedCommander: BattleCommander | null = null;
    if (onBase && includeCommander !== false && originSettled) {
      const ship = commanderHome(originSettled);
      const [away] = ship
        ? await tx.select({ id: missions.id }).from(missions).where(and(
          eq(missions.ownerPlayerId, origin.playerId), eq(missions.status, 'in_flight'), isNotNull(missions.commander),
        )).limit(1)
        : [];
      if (includeCommander === true) {
        if (!ship) throw new GameError('COMMANDER_LOCKED', 'No Commander Ship stands on the runway', 409);
        if (away) throw new GameError('COMMANDER_AWAY', 'Commander Ship is already away on a raid', 409);
      }
      if (!away) carriedCommander = ship;
    }
    const mods = { boost: fleetSpeedMult(origin.orbit) * raidSpeedMult(originTechs), tech: await techOf(tx, origin.playerId) };
    const chosenPace = pace ?? 1;
    if (!isMissionPace(chosenPace)) {
      throw new GameError('BAD_PACE', 'that is not a flight speed this fleet can be set to', 400);
    }
    if (!allowedPaces(dist, requested, mods).includes(chosenPace)) {
      throw new GameError(
        'PACE_TOO_SLOW',
        'at that speed the fleet would be in the air past the twelve-hour ceiling',
        400,
      );
    }

    // Reserved here, after every refusal above and before anything is spent; a refusal below rolls it back.
    const escort = await prepareAdmiral(tx, origin, admiral);
    const benefits = await readHonorBenefits(tx, origin.seasonId, origin.playerId);
    if (expectedHonorTier !== undefined) assertHonorBenefitsQuote(benefits, expectedHonorTier);
    const plainFuel = raidFuelCost(missionFuel(requested, dist, 2, 'HOSTILE', chosenPace), originTechs);
    const fuel = honorLaunchFuel(plainFuel, benefits, escort?.bonuses.fuel ?? 1);
    // A raid carries no hold on the way out, so the whole store is the tank.
    assertFuel(fuel, origin.deuterium);
    // The Beacon in orbit, if there is one. D25.
    const tech = mods.tech;
    const escortTime = escort?.bonuses.time ?? 1;
    const travel = fleetTravelExact(dist, requested, { ...mods, pace: chosenPace }) * escortTime;
    // A commander's first raids on abandoned bases fly in a minute (owner 2026-12-26); the return takes as long as the way out.
    const oneWay = originBase
      ? raidMinutes(travel, { neutral: target.kind === 'NEUTRAL', pace: chosenPace, left: await quickRaidsOf(tx, originBase) })
      : travel;
    const arriveAt = addMinutes(origin.now, oneWay);
    if (target.kind === 'PIRATE') await assertPiratesStay(tx, targetPlanetId, arriveAt);
    // Nothing hostile lands in a planned maintenance window (F0.9, K7).
    await assertLandsOutsideMaintenance(tx, [arriveAt]);
    // A fleet takes up orbit over a base the moment it arrives; any other raid is settled after its engagement.
    const resolveAt = onBase ? arriveAt : new Date(engagementEndsAt(arriveAt.getTime()));
    // Home at the same pace it went out (owner, 2026-10-06): the round trip is two equal legs.
    const homeward = oneWay;
    const homeAt = addMinutes(resolveAt, homeward);
    await assertRadiationSafe(tx, {
      seasonId: origin.seasonId, from: origin, to: target, departAt: origin.now, arriveAt,
      fleet: requested, tech, acknowledged: acknowledgeRadiation,
      damage: splitHealthFleet(source.fleet, source.damage, requested, true).selectedDamage,
      path: [
        { from: origin, to: target, startMs: origin.now.getTime(), endMs: arriveAt.getTime() },
        { from: target, to: target, startMs: arriveAt.getTime(), endMs: resolveAt.getTime() },
        { from: target, to: origin, startMs: resolveAt.getTime(), endMs: homeAt.getTime() },
      ],
    });
    /**
     * THE ENGAGEMENT. D44.
     *
     * The fleet is over the target at `arriveAt`; the battle is settled ten
     * seconds later. Only the RESOLUTION moves — `arriveAt` is what both sides
     * read, what the radar counts down to, and what the client flies the craft
     * against, and moving it would have quietly rewritten the ETA of every raid
     * in the game to pay for a piece of theatre.
     *
     * The mission stays `in_flight` across the window, which is the honest state:
     * the ships are committed, nothing is decided, and every guard that reads
     * `in_flight` — one fleet per target, the flight bay, the reaper — keeps
     * holding for exactly as long as the fleet is actually there.
     */
    // The survivors fly home at the pace that went out (owner, 2026-10-06), so the season's end
    // is measured on that same slow way back.
    assertSeasonOpenThrough(origin, homeAt);
    const applied = await consumeCapsulesForMission(tx, {
      playerId: origin.playerId, seasonId: origin.seasonId, kind: 'attack', fleet: requested, capsules, now: origin.now,
    });
    let carriedCapsules: CapsuleCounts | null = null;
    if (requestedCapsules) {
      if (!originBase) throw new GameError('NOT_ENOUGH_CAPSULES', 'Not enough capsules ready', 400);
      const settledCaps = settleCapsules(originBase.doc, origin.now.getTime());
      const taken = takeCapsules(settledCaps, requestedCapsules);
      if (!taken.ok) throw new GameError(taken.code, 'Not enough capsules ready', 400);
      if (capsulesCount(taken.taken) > 0) {
        carriedCapsules = taken.taken;
        await tx.update(v2Bases).set({ doc: taken.doc, version: originBase.version + 1, updatedAt: origin.now })
          .where(eq(v2Bases.accountId, originBase.accountId));
      }
    }

    const [mission] = await tx
      .insert(missions)
      .values({
        ...dispatchProvenance(origin.now, origin.playerId, origin.seasonId),
        fuelPaid: fuel,
        seasonId: origin.seasonId,
        kind: 'attack',
        /*
          FROZEN HERE, READ AT THE BATTLE. T9.

          What this commander had researched when they committed, never what they
          finished while the fleet was in the air. The defender's doctrines are
          read at the moment of the fight instead — the same asymmetry the radar
          already has, and the same reason: every figure belongs to the moment its
          own decision was made.
        */
        tech,
        ownerPlayerId: origin.playerId,
        originPlanetId,
        targetPlanetId,
        fleet: requested,
        originBody,
        targetBody,
        distance: dist,
        pace: chosenPace,
        departAt: origin.now,
        arriveAt,
        appliedCapsules: applied,
        avengesRaidId,
        ...(carriedCapsules ? { battleCapsules: carriedCapsules } : {}),
        ...(carriedCommander ? { commander: carriedCommander } : {}),
      })
      .returning();
    // The auto-attack switch as the launch showed it is written down: a fleet out without it left before there was one (`fleetAttacksAlone`).
    if (originBase) {
      await tx.update(v2Bases).set({ doc: sql`jsonb_set(${v2Bases.doc}, '{autoAttack}', 'true')`, version: sql`${v2Bases.version} + 1`, updatedAt: origin.now })
        .where(and(eq(v2Bases.accountId, originBase.accountId), sql`${v2Bases.doc} -> 'autoAttack' is null`));
    }
    await attachAdmiral(tx, escort?.id, 'mission', mission!.id);
    await markProgress(tx, origin.playerId, origin.now); // D212

    if (them && preparedClanAttack) {
      await recordClanAttack(tx, {
        ...preparedClanAttack,
        missionId: mission!.id,
        seasonId: origin.seasonId,
        attackerPlayerId: me.id,
        targetPlayerId: them.id,
        now: origin.now,
      });
    }

    // Move the ships off the home stack, in the same transaction.
    const carriedDamage = await takeHomeHealth(tx, originPlanetId, requested, origin.now, true, originBody);
    await tx.update(missions).set({ damage: carriedDamage.length ? carriedDamage : null }).where(eq(missions.id, mission!.id));
    const remaining: Fleet = { ...source.fleet };
    for (const [hull, n] of Object.entries(requested) as [HullId, number][]) {
      remaining[hull] = (remaining[hull] ?? 0) - n;
    }
    await setUnits(tx, originPlanetId, remaining, bodyLocation(originBody));
    await setUnits(tx, originPlanetId, requested, mission!.id);
    // Burned in the same transaction the ships leave in. T6.
    if (fuel > 0) {
      await saveResources(tx, originPlanetId, {
        alloy: origin.alloy,
        crystal: origin.crystal,
        deuterium: origin.deuterium - fuel,
      });
    }

    await schedule(tx, {
      seasonId: origin.seasonId,
      kind: 'mission_arrival',
      refId: mission!.id,
      resolveAt,
    });
    if (onBase) {
      await scheduleRaidOrbitPushes(tx, {
        seasonId: origin.seasonId,
        missionId: mission!.id,
        arriveAt,
      });
    }

    /**
     * THE RADAR WARNING IS SCHEDULED FOR EVERY RAID, AND ITS LEVEL IS READ LATER. D45.
     *
     * D9 is unchanged: the warning fires at `arriveAt − lead`, never at launch.
     * What changed is WHOSE LEVEL decides the lead, and when it is read.
     *
     * This used to read the target's radar here and freeze the answer into the
     * event's payload, which was wrong in both directions and measurably so. A
     * defender with no radar got no event at all, so buying one while a fleet was
     * in the air bought nothing — while `pendingThreads`, which reads the live
     * level, put "inbound fleet" on their strip. Two surfaces, one fact, opposite
     * answers. And a defender who raised Radar 3 → 5 mid-flight was warned with an
     * L3 payload: no size estimate, no composition, for a ladder rung they had
     * already paid for.
     *
     * So the event is now scheduled at the earliest instant ANY radar could fire —
     * the moment the drawn fleet crosses inside the WIDEST reach the ladder sells — and
     * `onRadarWarning` reads the level at the moment it runs, hopping down
     * `RADAR_RANGES` if the defender has not earned the reach it is holding. One
     * event per raid instead of one per radar-equipped target; at 351 worlds that
     * distinction is load-bearing.
     *
     * D49 MADE THAT INSTANT DEPEND ON THIS FLEET. A radar is a circle now, so when
     * a raid crosses it is a function of the leg and of the speed the attacker
     * chose — which is the entire point, and why the widest crossing is computed
     * here rather than being one constant subtracted from every arrival.
     */
    const [radarTargetCore] = await tx
      .select({ level: buildings.level })
      .from(buildings)
      .where(and(eq(buildings.planetId, targetPlanetId), eq(buildings.type, 'CORE')))
      .limit(1);
    const maxLead = inboundRadarLead(maxRadarRange(), {
      from: origin,
      to: target,
      originCoreLevel: origin.buildings.CORE,
      targetCoreLevel: radarTargetCore?.level ?? 1,
      oneWayMinutes: oneWay,
    }) + (onBase ? EARLY_WARNING_MAX_MINUTES : 0);
    const warnAt = addMinutes(arriveAt, -maxLead);
    // Sessiz İtki: no warning is ever booked, so nothing downstream can ring (plan §3.5, K8).
    if (!missionSuppressesRadarWarning(applied)) {
      await schedule(tx, {
        seasonId: origin.seasonId,
        kind: 'radar_warning',
        refId: mission!.id,
        resolveAt: warnAt > origin.now ? warnAt : origin.now,
      });
    }

    /**
     * AND THE GALAXY IS TOLD, THE MOMENT IT LEAVES. D53.
     *
     * A departure is public — it has been since D24 — and until now it reached
     * everybody else on a twenty-second poll. A short hop had covered a fifth of
     * its leg before anybody but its owner knew it existed, which is precisely how
     * a galaxy of fifty real people comes to read as empty.
     *
     * The payload names no world, no owner and no heading; it says a launch
     * happened here, and every client goes and reads `/api/traffic` — the same
     * fog-enforced query the poll was going to read anyway, sooner.
     */
    await publishShard(tx, origin.seasonId, 'launch');
    await publishReward(tx, origin.playerId);
    if (fleetChangesWatch(requested)) await publishWatchChanges(tx, [originPlanetId]);

    await commitHonor(tx, { seasonId: origin.seasonId, source: 'WORLD', id: mission!.id,
      attack: [me.id], defence: them ? [them.id] : [], at: origin.now, adminUsernames });
    await commitLegacyAttack(tx, { seasonId: origin.seasonId, sourceKey: `world:${mission!.id}`,
      attackers: [me.id], defenders: them ? [them.id] : [], at: origin.now });

    const homeDefenceAfter =
      fleetCount(remaining) + fleetCount(origin.ground);

    return {
      missionId: mission!.id,
      arriveAt,
      // Out and home at the chosen pace: two equal legs (owner, 2026-10-06).
      exposureMinutes: exposureMinutes(oneWay, homeward),
      homeDefenceAfter,
      /**
       * Built by the SAME function the GET route uses, deliberately. A hand-rolled
       * thread here would be a second definition of a shape the disc interpolates
       * against, and the first time the two drifted the squadron would jump the
       * moment the next refetch landed.
       */
      pending: await pendingThreads(tx, originPlanetId, origin.now),
      planet: await loadPlanetViewData(tx, originPlanetId, clock),
    };
  }).then(buildPlanetResult);
}

function describeRefusal(reason?: string): string {
  switch (reason) {
    case 'BASH_LIMIT':
      return 'You have hit this planet too many times recently';
    case 'SELF':
      return 'You cannot attack your own planet';
    case 'TIER_BAND':
    case 'TIER_BAND_WEAK':
      return TIER_BAND_REFUSAL[reason];
    default:
      return 'You cannot attack that planet';
  }
}

/** Ships belonging to a mission, read from the authoritative units rows. */
export async function fleetOfMission(tx: Tx, planetId: string, missionId: string): Promise<Fleet> {
  const rows = await tx
    .select()
    .from(units)
    .where(and(eq(units.planetId, planetId), eq(units.location, missionId)));
  const fleet: Fleet = {};
  for (const r of rows) if (r.count > 0) fleet[r.hull] = r.count;
  return fleet;
}

export async function clearMissionUnits(tx: Tx, planetId: string, missionId: string): Promise<void> {
  await tx.delete(units).where(and(eq(units.planetId, planetId), eq(units.location, missionId)));
}
