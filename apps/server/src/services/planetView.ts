import { isAway, MOON_LOCATION } from './unitLocation.js';
import { commanderPvpBalance } from './pvpBalance.js';
import { and, asc, desc, eq, gt, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import {
  faultsPossible,
  hasFault,
  minutesUntilLoyaltyZero,
  repairCost,
  radiationBombLevel,
  partitionCombatFleet,
  INSTRUMENT_IDS,
  PROBE_DEFENCE,
  settleProbeBattery,
  SHIELD,
  SATELLITE_IDS,
  buildingCost,
  alloyRate,
  collectorCap,
  crackLimit,
  crystalRate,
  deuteriumCollectorCap,
  deuteriumRate,
  deuteriumStorageCap,
  dockFree,
  dominion,
  effectiveCracks,
  gateCapacity,
  groundLoad,
  groundSlots,
  hangarCapacity,
  hangarCeiling,
  hangarLoad,
  instrumentCost,
  productionMult,
  planetSkinById,
  satelliteCost,
  satelliteSlots,
  scanPierces,
  scanRange,
  shieldHp,
  baseApplies,
  storageCap,
  vaultProtects,
  SILENT_SPACE,
  silentSpaceDueAt,
  type BuildingId,
  type Fleet,
  type HpDamageLot,
  clanDefenseApplies,
} from '@astera/rules';
import type { Clock } from '../clock.js';
import type { Tx } from '../db/client.js';
import { batchReads } from '../db/readBatch.js';
import { V2_STRATEGIC_WEAPONS_ENABLED, econWithTech, storageCapacity } from '@astera/rules/base2d';
import { buildOrders, galaxyEventOccurrences, intergalacticConvoyRuns, moonMoves, moons, players, probeBatteries, probeShots, strategicAssets, v2Bases } from '../db/schema.js';
import { baysFor } from './flight.js';
import { loadPlanetViewStates, type LockedPlanet } from './planet.js';
import { asTech, buildResearchView, loadResearchViewData, type ResearchInsight } from './researchState.js';
import { dockLotsFor, dockView, shipsOfLots } from './shipDamage.js';
import { colonyStanding } from './ownership.js';
import { buildDefencePostureView } from './defencePosture.js';
import { activeClanMembership } from './clanCombat.js';
import { clanSupportBayViews } from './clanSupportView.js';
import { workshopRadiationFor } from './workshop.js';
import { readHonorPlayerPolicy } from './honorBenefits.js';
import {
  activeResearchOrders,
  researchOrderView,
} from './researchQueue.js';

/**
 * Capture private response facts under the existing transaction locks, then render
 * without a database handle. Mutation callers must capture AFTER their writes;
 * reusing their arithmetic LockedPlanet can omit changed units or queue rows.
 */
type StrategicRow = typeof strategicAssets.$inferSelect;

const PAD_RANK: Record<StrategicRow['status'], number> = {
  READY: 0,
  BUILDING: 1,
  PAUSED: 2,
  LAUNCHED: Number.MAX_SAFE_INTEGER,
  CONSUMED: Number.MAX_SAFE_INTEGER,
};

/**
 * THE ORDER A PAD FLIES IN. T11.
 *
 * What can launch first, then what finishes first: READY before BUILDING before
 * PAUSED, each by the instant it became (or will become) ready. The stockpile
 * puts two weapons on one pad, so "the weapon" is no longer a single row — and
 * the NEWEST row, which is what this used to report, is exactly the wrong one:
 * a second weapon queued behind a ready one hid it from its owner and from the
 * strike control that reads the head of this list.
 */
function padOrder(a: StrategicRow, b: StrategicRow): number {
  const rank = (row: StrategicRow) => PAD_RANK[row.status];
  const when = (row: StrategicRow) => row.status === 'PAUSED'
    ? row.remainingSeconds ?? 0
    : (row.readyAt ?? row.startedAt).getTime();
  return rank(a) - rank(b) || when(a) - when(b) || a.id.localeCompare(b.id);
}

const strategicView = (row: StrategicRow) => ({
  id: row.id,
  status: row.status,
  readyAt: row.readyAt,
  remainingSeconds: row.remainingSeconds,
});

function departureOf(
  player: Pick<typeof players.$inferSelect, 'lastProgressAt' | 'joinedAt' | 'mainEnteredAt' | 'silentSpaceResetAt' | 'newcomerShieldUntil'> | undefined,
  p: Pick<LockedPlanet, 'silentSpace' | 'seasonEndsAt' | 'vacationUntil' | 'rulesetVersion'>,
): Date | null {
  // A v2 base leaves only after three days unopened (`v2/silentSpace.ts`), so whoever reads this is not leaving.
  if (!player || p.silentSpace || p.vacationUntil || baseApplies(p.rulesetVersion)) return null;
  const at = silentSpaceDueAt({
    lastProgressAt: player.lastProgressAt?.getTime() ?? null,
    resetAt: player.silentSpaceResetAt?.getTime(),
    joinedAt: player.joinedAt.getTime(),
    mainEnteredAt: (player.mainEnteredAt ?? player.joinedAt).getTime(),
    newcomerShieldUntil: player.newcomerShieldUntil?.getTime() ?? null,
  });
  return at < p.seasonEndsAt.getTime() ? new Date(at) : null;
}

/** What a world's pad and interceptor bay show. */
const PAD_HARDWARE = or(
  and(inArray(strategicAssets.type, ['DEATH_STAR', 'INTERCEPTOR']),
    inArray(strategicAssets.status, ['BUILDING', 'PAUSED', 'READY'])),
  and(inArray(strategicAssets.type, ['RADIATION_BOMB_L1', 'RADIATION_BOMB_L2', 'RADIATION_BOMB_L3']),
    inArray(strategicAssets.status, ['BUILDING', 'PAUSED', 'READY', 'LAUNCHED'])),
);

/**
 * A run at the convoy occurrence that is up at `now`: THIS WORLD HAS ALREADY SPENT ITS
 * ONE STRIKE. D201.
 *
 * A world may strike each occurrence exactly once, ever (a unique index on
 * `(planet_id, occurrence_id)`), and a crossing lasts three hours while a round trip
 * rarely lasts one. Publishing only `convoyLaunchLocked`, which clears the moment the
 * fleet lands, re-armed a control with nothing left to spend and answered the commit
 * with `CONVOY_ALREADY_RAIDED`. A rule the player cannot SEE is not a usable rule (D124),
 * so the state travels with the world: one boolean about the convoy that is public now.
 */
const convoyStruck = (now: Date) => and(
  // An abandoned outbound run released its ration; the control stays live.
  isNull(intergalacticConvoyRuns.abandonedAt),
  lte(galaxyEventOccurrences.startsAt, now),
  gt(galaxyEventOccurrences.endsAt, now),
);

/** Shared only across worlds in one transaction, never across requests or writes. */
async function loadCommanderViewData(tx: Tx, p: LockedPlanet, insight?: (playerId: string) => Promise<ResearchInsight>) {
  const [[player], researchData, researchQueue, colonies, membership, honor, pvpBalance] = await Promise.all([
    tx.select().from(players).where(eq(players.id, p.playerId)),
    loadResearchViewData(tx, p.playerId, insight),
    activeResearchOrders(tx, p.playerId),
    colonyStanding(tx, p.playerId),
    clanDefenseApplies(p.rulesetVersion) ? activeClanMembership(tx, p.playerId) : null,
    readHonorPlayerPolicy(tx, p.seasonId, p.playerId),
    commanderPvpBalance(tx, p.playerId),
  ]);
  const queuedResearch = new Map(researchData.rows.map(row => [row.projectId, row.level]));
  for (const order of researchQueue) {
    queuedResearch.set(order.projectId, Math.max(queuedResearch.get(order.projectId) ?? 0, order.level));
  }
  return { playerId: p.playerId, seasonId: p.seasonId, player, researchData, researchQueue,
    colonies, pvpBalance, hasMembership: membership !== null, queuedResearch, benefits: honor.benefits, honorTacticalCredit: honor.tacticalCredit };
}

/**
 * EVERY WORLD OF ONE COMMANDER, READ ONLY, ONE READ PER TABLE. Scaling plan F1.4 (M9).
 *
 * What a world's view captures, read for all of them at once: four worlds cost what
 * one does. In the caller's order, from one clock instant; the first world brings the
 * commander and the rest must belong to the same one.
 */
export async function loadPlanetViewsData(tx: Tx, planetIds: readonly string[], clock: Clock,
  options: { lock?: boolean; insight?: (playerId: string) => Promise<ResearchInsight> } = {}) {
  if (planetIds.length === 0) return [];
  const now = clock.now();
  const states = await loadPlanetViewStates(tx, planetIds, { now: () => now }, options);
  const head = states[0]!.planet;
  const ids = states.map(state => state.planet.planetId);
  const rows = <T extends { planetId: string }>(all: readonly T[], id: string) => all.filter(row => row.planetId === id);
  const [commander, assets, queued, active, spent, dockLots, flight, clanSupport, workshop, moonRows, pendingMoonMoves, batteries, bases] = await Promise.all([
    loadCommanderViewData(tx, head, options.insight),
    tx.select().from(strategicAssets).where(and(inArray(strategicAssets.planetId, ids), PAD_HARDWARE))
      .orderBy(desc(strategicAssets.startedAt), desc(strategicAssets.id)),
    tx.select().from(buildOrders)
      .where(and(inArray(buildOrders.planetId, ids), eq(buildOrders.status, 'BUILDING')))
      .orderBy(asc(buildOrders.queue), asc(buildOrders.slot)),
    tx.select({ id: intergalacticConvoyRuns.id, planetId: intergalacticConvoyRuns.planetId })
      .from(intergalacticConvoyRuns)
      .where(and(inArray(intergalacticConvoyRuns.planetId, ids), ne(intergalacticConvoyRuns.status, 'done'))),
    tx.select({ id: intergalacticConvoyRuns.id, planetId: intergalacticConvoyRuns.planetId })
      .from(intergalacticConvoyRuns)
      .innerJoin(galaxyEventOccurrences, eq(galaxyEventOccurrences.id, intergalacticConvoyRuns.occurrenceId))
      .where(and(inArray(intergalacticConvoyRuns.planetId, ids), convoyStruck(head.now))),
    dockLotsFor(tx, new Map(states.map(state => [state.planet.planetId, state.unitRows]))),
    baysFor(tx, states.map(state => ({ id: state.planet.planetId, coreLevel: state.planet.buildings.CORE }))),
    clanSupportBayViews(tx, { hangarLevels: new Map(states.map(state => [state.planet.planetId, state.planet.buildings.HANGAR])),
      rulesetVersion: head.rulesetVersion, at: head.now }),
    workshopRadiationFor(tx, states[0]!.season, head.now, states.map(state => ({ row: state.row, hardware: {
      coreLevel: state.buildingRows.find(row => row.type === 'CORE')?.level ?? 0,
      aegisLevel: state.satelliteRows.find(row => row.type === 'AEGIS')?.level ?? 0,
      coreOffline: state.faultRows.some(row => row.kind === 'CORE_OUTAGE'),
    } }))),
    tx.select().from(moons).where(inArray(moons.planetId, ids)),
    tx.select().from(moonMoves).where(and(
      eq(moonMoves.status, 'PENDING'),
      or(inArray(moonMoves.fromPlanetId, ids), inArray(moonMoves.toPlanetId, ids)),
    )).orderBy(asc(moonMoves.arriveAt)),
    // The battery and the probes it shot down in the notice window, in one read (2026-11-24).
    tx.select({
      row: probeBatteries,
      recentShots: sql<number>`(select count(*)::int from ${probeShots} where ${probeShots.targetPlanetId} = ${probeBatteries.planetId}
        and ${probeShots.shotAt} > ${new Date(now.getTime() - PROBE_DEFENCE.noticeWindowMinutes * 60_000).toISOString()}::timestamptz)`,
    }).from(probeBatteries).where(inArray(probeBatteries.planetId, ids)),
    baseApplies(head.rulesetVersion) ? tx.select({ planetId: v2Bases.planetId, doc: v2Bases.doc }).from(v2Bases).where(inArray(v2Bases.planetId, ids)) : [],
  ]);
  const moonByPlanet = new Map(moonRows.map((row) => [row.planetId, row]));
  return states.map(({ planet: p, unitRows, faultRows }) => ({
    p, commander, unitRows, faultRows,
    assets: rows(assets, p.planetId),
    queued: rows(queued, p.planetId),
    activeConvoy: active.find(run => run.planetId === p.planetId),
    spentConvoy: spent.find(run => run.planetId === p.planetId),
    dockLots: dockLots.get(p.planetId) ?? [],
    flight: flight.get(p.planetId)!,
    clanSupport: clanSupport.get(p.planetId) ?? null,
    workshopIrradiated: workshop.get(p.planetId) ?? false,
    moonRow: moonByPlanet.get(p.planetId) ?? null,
    moonMoveRows: pendingMoonMoves.filter((m) => m.fromPlanetId === p.planetId || m.toPlanetId === p.planetId),
    probeBattery: batteries.find((battery) => battery.row.planetId === p.planetId) ?? null,
    /** What the base standing on this world holds at most (`baseApplies`): its storages are the world's. */
    baseStores: bases.filter((base) => base.planetId === p.planetId).map((base) => storageCapacity(econWithTech(base.doc)))[0] ?? null,
  }));
}

export type PlanetViewData = Awaited<ReturnType<typeof loadPlanetViewsData>>[number];

/**
 * A MUTATION'S ANSWER: the world as a GET reads it. Scaling plan F1.4.
 *
 * The mutation already ticked and settled the world under its own lock, so the view
 * takes no season lock and writes nothing. It keeps the world's row lock: a world the
 * mutation did not hold (the capital after a colony is abandoned) cannot change under
 * it between its reads.
 */
export async function loadPlanetViewData(tx: Tx, planetId: string, clock: Clock): Promise<PlanetViewData> {
  return (await batchReads(() => loadPlanetViewsData(tx, [planetId], clock, { lock: true })))[0]!;
}

/** Apply to the transaction promise, so rendering never prolongs its world locks. */
export function buildPlanetResult<T extends { planet: PlanetViewData }>(result: T) {
  const { planet, ...rest } = result;
  return { ...rest, planet: buildPlanetView(planet) };
}

/** No queries or writes: safe to run after the capturing transaction commits. */
export function buildPlanetView(data: PlanetViewData) {
  const { p, commander, assets, queued, activeConvoy, spentConvoy, unitRows, faultRows,
    dockLots, flight, clanSupport, workshopIrradiated, moonRow, moonMoveRows, probeBattery, baseStores } = data;
  const { player, researchData, researchQueue, colonies, hasMembership, queuedResearch, benefits, honorTacticalCredit } = commander;
  const pad = assets.filter(row => row.type === 'DEATH_STAR').toSorted(padOrder);
  const interceptors = assets.filter(row => row.type === 'INTERCEPTOR').toSorted(padOrder);
  const owned: Fleet = {};
  const fleetAway: Fleet = {};
  const moonFleet: Fleet = {};
  const moonDamage: HpDamageLot[] = [];
  for (const row of unitRows) {
    owned[row.hull] = (owned[row.hull] ?? 0) + row.count;
    if (row.count > 0 && isAway(row.location)) {
      fleetAway[row.hull] = (fleetAway[row.hull] ?? 0) + row.count;
    }
    if (row.count > 0 && row.location === MOON_LOCATION) {
      moonFleet[row.hull] = (moonFleet[row.hull] ?? 0) + row.count;
      if (row.damage.length > 0) moonDamage.push(...row.damage);
    }
  }
  const moon = moonRow ? (() => {
    const dockUsed = hangarLoad(moonFleet);
    const inboundBulk = moonMoveRows
      .filter((m) => m.toPlanetId === p.planetId && (m.kind === 'HOP_UP' || m.kind === 'JUMP'))
      .reduce((sum, m) => sum + hangarLoad(m.fleet), 0);
    return {
      rarity: moonRow.rarity,
      origin: moonRow.origin,
      cracks: effectiveCracks({ cracks: moonRow.cracks, lastHitAtMs: moonRow.lastHitAt?.getTime() ?? null }, p.now.getTime()),
      crackLimit: crackLimit(moonRow.rarity),
      lastHitAt: moonRow.lastHitAt?.toISOString() ?? null,
      gateReadyAt: moonRow.gateReadyAt?.toISOString() ?? null,
      closedUntil: moonRow.closedUntil?.toISOString() ?? null,
      visualSeed: moonRow.visualSeed,
      fleet: moonFleet,
      fleetDamage: moonDamage,
      fleetCombatReady: partitionCombatFleet(moonFleet, moonDamage).eligible,
      dockUsed,
      dockCapacity: gateCapacity(moonRow.rarity),
      dockFree: dockFree(moonRow.rarity, dockUsed, inboundBulk),
      scanRange: scanRange(moonRow.rarity),
      scanPierces: scanPierces(moonRow.rarity),
      // Where the moon's Asteryum stands (owner 2026-11-25); the client counts on from here with the rules.
      asterium: {
        syncedAt: moonRow.asteriumSyncedAt.toISOString(),
        fraction: moonRow.asteriumFraction,
        produced: moonRow.asteriumProduced,
      },
      moves: moonMoveRows.map((m) => ({
        id: m.id,
        kind: m.kind,
        fromPlanetId: m.fromPlanetId,
        toPlanetId: m.toPlanetId,
        fleet: m.fleet,
        departAt: m.departAt.toISOString(),
        arriveAt: m.arriveAt.toISOString(),
      })),
    };
  })() : null;
  const research = buildResearchView(p, researchData, queuedResearch);
  /**
   * THE RATES THE ECONOMY ACTUALLY RUNS AT — Foundry included. D52a.
   *
   * `advanceEconomy` fills the works to `collectorCap(rate × productionMult)` and
   * `collect` fills storage to `storageCap(rate × productionMult)`, and every
   * figure below used to be computed from the BARE rate. With a Foundry in orbit
   * (×1.06) the real ceiling is six per cent above the published one, so
   * `bufferAlloy` legitimately exceeded `bufferAlloyCap` — the Works widget pinned
   * at 100% and Signals announced "the works have stopped, production is being
   * thrown away" while production was in fact still running. Storage read over
   * 100% of its stated cap after a collect, for the same reason.
   *
   * It also under-sold the satellite it exists to price: a player who had just
   * bought a Foundry saw the same per-hour figure they had before.
   *
   * One boosted rate, used for all six. `productionMult` is the single source —
   * anything that derives a cap or a rate from a level must go through it.
   */
  const boost = productionMult(p.orbit);
  const nominalPerHourAlloy = alloyRate(p.buildings.REFINERY) * boost;
  const nominalPerHourCrystal = crystalRate(p.buildings.EXTRACTOR) * boost;
  /**
   * The floor is HOURS OF PRODUCTION, so it needs the producing levels as well as
   * the Vault's. It reads the unboosted rate on purpose: a Foundry lifts the store
   * without lifting the floor, so a bigger planet is slightly more exposed.
   */
  // What the plant makes, boosted like everything else the works produce. T5.
  const nominalPerHourDeuterium = deuteriumRate(p.buildings.DEUTERIUM_PLANT) * boost;
  /*
    THE VIEW PUBLISHES WHAT IS RUNNING, NOT WHAT THE HARDWARE COULD MAKE.

    `advanceEconomy` has always applied the outage, but these three figures stayed
    nominal. The browser projects the Works from them between reads, so it visibly
    manufactured ore the server would never credit and kept the inflow animation
    running over a dark refinery. Capacity remains nominal below: repairing a plant
    resumes the same vessels; an outage does not shrink them.
  */
  // D212: Silent Space halves what runs; every ceiling below keeps reading the rated figure.
  // F2 Ortak Ocak & Honor Tier -4: run on top, exactly as the tick applies them.
  const pace = (p.vacationUntil ? 0 : p.silentSpace ? SILENT_SPACE.productionPace : 1) * (1 + p.clanBonus) * (1 + p.honorProductionShare);
  const perHourAlloy = hasFault(p.faults, 'REFINERY_OUTAGE') ? 0 : nominalPerHourAlloy * pace;
  const perHourCrystal = hasFault(p.faults, 'EXTRACTOR_OUTAGE') ? 0 : nominalPerHourCrystal * pace;
  const perHourDeuterium = hasFault(p.faults, 'PLANT_OUTAGE') ? 0 : nominalPerHourDeuterium * pace;

  const vaultCapacity = baseStores ? { alloy: 0, crystal: 0, deuterium: 0 } : vaultProtects(
    p.buildings.VAULT,
    p.buildings.REFINERY,
    p.buildings.EXTRACTOR,
    p.buildings.DEUTERIUM_PLANT,
  );
  const vaultProtected = {
    alloy: Math.min(Math.floor(p.alloy), vaultCapacity.alloy),
    crystal: Math.min(Math.floor(p.crystal), vaultCapacity.crystal),
    deuterium: Math.min(Math.floor(p.deuterium), vaultCapacity.deuterium),
  };
  const shieldMax = shieldHp(p.effectiveInstruments.AEGIS ?? 0);
  const aegisLevel = p.faults.includes('CORE_OUTAGE') ? 0 : p.effectiveInstruments.AEGIS ?? 0;
  const blockedUntil = Math.max(p.empUntil?.getTime() ?? 0, p.shieldRegenAt?.getTime() ?? 0);
  const protection = aegisLevel > 0 && p.shield >= 1 && blockedUntil <= p.now.getTime() ? aegisLevel : 0;
  const restoresAt = protection > 0 || aegisLevel === 0 ? null : new Date(Math.max(p.now.getTime(), blockedUntil,
    p.recoveryUntil?.getTime() ?? 0, p.vacationUntil?.getTime() ?? 0)
    + Math.ceil(Math.max(0, 1 - p.shield) / (shieldMax * SHIELD.regenPerHour) * 3600000));
  return {
    planet: {
      id: p.planetId,
      // The economy was advanced under this world's lock at this instant.
      snapshotAt: p.now,
      name: p.name,
      skinId: p.equippedSkinId ? planetSkinById(p.equippedSkinId)?.id ?? null : null,
      kind: p.kind,
      position: { x: p.x, y: p.y, z: p.z },
      alloy: Math.floor(p.alloy),
      crystal: Math.floor(p.crystal),
      deuterium: Math.floor(p.deuterium),
      alloyCap: baseStores?.ALLOY ?? storageCap(nominalPerHourAlloy, p.buildings.VAULT),
      crystalCap: baseStores?.CRYSTAL ?? storageCap(nominalPerHourCrystal, p.buildings.VAULT),
      deuteriumCap: baseStores?.DEUTERIUM ?? deuteriumStorageCap(
        nominalPerHourDeuterium,
        nominalPerHourCrystal,
        p.buildings.VAULT,
      ),
      alloyPerHour: Math.round(perHourAlloy),
      nominalAlloyPerHour: Math.round(nominalPerHourAlloy),
      /*
        THE RATE THE HUD WAS HARD-CODING TO ZERO. T5.

        `StatusBar` printed `rate={0}` for deuterium because the resource had no
        production — true then, false since the refinery. Left alone, a commander
        with a plant watches the figure climb while the readout beside it says
        nothing is being made, and the "full in ..." warning every other resource
        gets can never fire.
      */
      deuteriumPerHour: Math.round(perHourDeuterium),
      crystalPerHour: Math.round(perHourCrystal),
      nominalCrystalPerHour: Math.round(nominalPerHourCrystal),
      nominalDeuteriumPerHour: Math.round(nominalPerHourDeuterium),
      /**
       * The works: what is waiting to be collected, and the ceiling it stops at
       * (D16). Both are needed on the client, because the interface has to say
       * "full in 3h 20m" before it can say "FULL — you are wasting 160/h", and
       * only the second of those is a reason to open the game right now.
       */
      bufferAlloy: Math.floor(p.bufferAlloy),
      bufferCrystal: Math.floor(p.bufferCrystal),
      bufferDeuterium: Math.floor(p.bufferDeuterium),
      bufferAlloyCap: collectorCap(nominalPerHourAlloy),
      bufferCrystalCap: collectorCap(nominalPerHourCrystal),
      bufferDeuteriumCap: deuteriumCollectorCap(
        nominalPerHourDeuterium,
        nominalPerHourCrystal,
      ),
      /**
       * WHAT IS ACTUALLY SAFE, AS ONE FIGURE. D61.
       *
       * The floor is a pair now, and the screen asks a single question: how much of
       * what I am holding can nobody take. That is `min(held, floor)` on each side
       * added together — not the floor itself, which would claim protection over
       * crystal a planet does not have.
       *
       * It also makes the arithmetic the interface was already doing correct.
       * `PlanetHero` reads `alloy + crystal - vaultFloor` as the exposed amount;
       * against a single flat floor that OVERSTATED the risk, because the rule
       * deducted that floor from each resource and the screen deducted it once.
       */
      vaultFloor:
        vaultProtected.alloy + vaultProtected.crystal + vaultProtected.deuterium,
      /** Exact per-resource protection. The aggregate above remains for old verdict logic. */
      vaultProtected,
      vaultCapacity,
      shield: Math.floor(p.shield),
      shieldMax,
      shieldRegenAt: p.shieldRegenAt,
      radiationProtectionHpPerMinute: protection,
      radiationProtectionLevel: aegisLevel,
      radiationProtectionRestoresAt: restoresAt,
      shieldPerHour: p.vacationUntil ? 0 : Math.round(shieldMax * SHIELD.regenPerHour),
      disruptedUntil: p.disruptedUntil,
      recoveryUntil: p.recoveryUntil,
      empUntil: p.empUntil,
      protectedUntil: p.protectedUntil,
      /**
       * THE STRUCK WORLD WORKS DOUBLE UNTIL THIS INSTANT. 2026-09-16.
       *
       * Null the moment it has passed, so a surface never has to compare it to a
       * clock to decide whether to draw the boost — and the works projection on the
       * client reads the same instant to fill the vessels at the boosted pace.
       */
      productionBoostUntil: p.recoveryBoostUntil !== null && p.recoveryBoostUntil > p.now
        ? p.recoveryBoostUntil
        : null,
      signalBoostUntil: p.signalBoostUntil !== null && p.signalBoostUntil > p.now ? p.signalBoostUntil : null,
      /** Kuruluş Saati's end while it runs, null once it has passed: alloy and crystal at five-fold until then. */
      newcomerBoostUntil: p.newcomerBoostUntil !== null && p.newcomerBoostUntil > p.now ? p.newcomerBoostUntil : null,
      /**
       * NO TRANSFER MAY LEAVE THIS WORLD UNTIL THIS INSTANT. Faz 2A.3.
       *
       * Published so the transfer sheet can say so BEFORE the commander packs a squadron. A rule
       * that only ever appears as a refusal on commit is a rule the player learns by losing a
       * decision to it, and this one fires at exactly the moment they are in a hurry.
       *
       * Null once it has passed, like the boost above it, so no surface compares it to a clock.
       */
      transferReadyAt: p.transferReadyAt !== null && p.transferReadyAt > p.now
        ? p.transferReadyAt
        : null,
    },
    pvpBalance: commander.pvpBalance,
    buildings: p.buildings,
    nextCosts: Object.fromEntries(
      (Object.keys(p.buildings) as BuildingId[]).map((b) => [b, buildingCost(b, p.buildings[b])]),
    ),
    /** The four on the ground, with their levels. D25. */
    instruments: p.instruments,
    effectiveInstruments: p.effectiveInstruments,
    /**
     * What the next level of each instrument costs, priced by the server.
     *
     * The client could compute this — `instrumentCost` is a pure function it
     * already imports — but every other price on this payload is authoritative
     * and a screen that mixes the two is one modifier away from showing a number
     * the purchase endpoint will refuse.
     */
    instrumentCosts: Object.fromEntries(
      INSTRUMENT_IDS.map((i) => [i, instrumentCost(i, p.instruments[i] ?? 0)]),
    ),
    /** What is in orbit, and how much room there is. D25. */
    orbit: p.storedOrbit,
    effectiveOrbit: p.orbit,
    orbitSlots: satelliteSlots(p.buildings.CORE),
    satelliteCosts: Object.fromEntries(SATELLITE_IDS.map((sat) => [sat, satelliteCost(sat)])),
    /** Two immediate seasonal projects; discovery is derived, never stored. D93/D94. */
    research,
    /** The Core that gates and times research on EVERY world: the capital's. D209. */
    researchCore: colonies.capitalCore,
    /** One commander lane, identical whichever controlled world funded the view. */
    researchQueue: researchQueue.map(order => ({ ...researchOrderView(order), pausedAt: p.vacationUntil ?? undefined })),
    /**
     * WHAT IS BROKEN, AND WHAT PUTTING IT RIGHT COSTS. Koloni arızaları.
     *
     * Reuse the rows captured while advancing the economy under the world lock.
     *
     * THE PRICE IS SERVER-SIDE, like every other price on this payload. The client
     * imports `repairCost` and could work it out, but a surface that mixes computed
     * and authoritative figures is one modifier away from quoting a number the repair
     * endpoint will refuse.
     */
    faultProtectedUntil: p.kind === 'COLONY' ? p.faultProtectedUntil : null,
    faults: faultRows
      .map((fault) => ({
        id: fault.id,
        kind: fault.kind,
        startedAt: fault.startedAt,
        cost: repairCost(fault.kind, p.buildings.CORE),
        /**
         * NULL UNTIL SOMEBODY PAYS, and it never goes back to null. There is no cancel:
         * the strip draws three lanes and none of them carries a way out.
         */
        repair: fault.repairReadyAt && fault.repairSlot !== null
          ? { slot: fault.repairSlot, readyAt: fault.repairReadyAt }
          : null,
      })),
    /**
     * HOW MUCH OF THIS WORLD IS STILL YOURS, and how long that lasts.
     *
     * Capitals have no loyalty. Every colony may lose it in battle, including those
     * below the Core fault gate.
     *
     * `minutesLeft` is the half that makes it a DECISION rather than a readout. The
     * commander does not need to know they are at 34%; they need to know they have
     * eleven hours, because that is the figure "do I fix this now or after work" is
     * answered with. Null while nothing is falling.
     */
    loyalty: p.kind === 'COLONY'
      ? {
          value: p.loyalty,
          minutesLeft: p.vacationUntil ? null : minutesUntilLoyaltyZero(p.loyalty, faultsPossible({
            kind: p.kind,
            coreLevel: p.buildings.CORE,
            plantLevel: p.buildings.DEUTERIUM_PLANT,
          }) ? p.faults.length : 0),
        }
      : null,
    /** Absolute instants keep every client on the same queue clock. D4. */
    queues: {
      CONSTRUCTION: queued
        .filter((order) => order.queue === 'CONSTRUCTION' && order.kind !== 'RESEARCH')
        .map(order => buildOrderView(order, p.vacationUntil)),
      YARD: queued.filter((order) => order.queue === 'YARD').map(order => buildOrderView(order, p.vacationUntil)),
      /** The Repair Station's own lane, beside the yard. Kalıcı gemi hasarı. */
      REPAIR: queued.filter((order) => order.queue === 'REPAIR').map(order => buildOrderView(order, p.vacationUntil)),
    },
    /** The head of `deathStars`: the weapon that can fly soonest. */
    strategic: pad[0] ? strategicView(pad[0]) : null,
    /** Every weapon on this world's pad, in `padOrder`. Up to the stockpile's two. T11. */
    deathStars: pad.map(strategicView),
    /** Compatibility head plus the complete two-charge battery. */
    interceptor: interceptors[0] ? strategicView(interceptors[0]) : null,
    interceptors: interceptors.map(strategicView),
    /**
     * THE PROBE BATTERY AS STORED (2026-11-24). The client counts the live charges from it
     * with `probeBatteryCharges`, so the refill ring moves without a refetch. Null: none built.
     */
    probeBattery: probeBattery ? probeBatteryView(probeBattery.row, probeBattery.recentShots, p.now) : null,
    radiationBombsAvailable: (!baseApplies(p.rulesetVersion) || V2_STRATEGIC_WEAPONS_ENABLED)
      && !!p.radiationBombStartsAt && p.radiationBombStartsAt <= p.now,
    radiationBombs: assets.flatMap(row => {
      const level = radiationBombLevel(row.type);
      return level === null ? [] : [{ ...strategicView(row), level }];
    }),
    colonies,
    moon,
    fleet: p.homeFleet,
    fleetDamage: p.homeDamage,
    workshopRadiation: workshopIrradiated,
    fleetCombatReady: partitionCombatFleet(p.homeFleet, p.homeDamage).eligible,
    ground: p.ground,
    /**
     * Your own craft that are currently off the planet.
     *
     * `fleet` is what is standing on the ground, so it is the wrong number to
     * count anything a player OWNS against — and `PROSPECTOR.max` is a rule about
     * ownership. Without this the build sheet would offer another Prospector to
     * somebody whose two were away mining, and the server would refuse it: a
     * control that lies about what it will do.
     *
     * Yours only, and no fog question arises — it is your own planet's units.
     */
    fleetAway,
    /**
     * Your own ships waiting in the Repair Station. Kalıcı gemi hasarı.
     *
     * Owned, so every ownership count on the client (the Hangar room, the Prospector
     * cap) must add them — but neither standing at home nor away, so they are in
     * neither of the two fields above.
     */
    fleetDocked: shipsOfLots(dockLots),
    /**
     * THE REPAIR STATION: what waits in the dock and what repairing it costs. Priced
     * here, like the fault repairs above, so the screen never quotes a figure the repair
     * endpoint would refuse.
     */
    dock: dockView(dockLots, p.buildings.SHIPYARD, asTech(new Map(research.map((row) => [row.id, row.level])))),
    /**
     * How much this planet has in the air, and how much it may. D28.
     *
     * Counted here rather than derived on the client, because the client cannot
     * see other people's craft and would have to guess — and because the count is
     * captured under the same planet lock that `assertFreeBay` reads under.
     */
    flight,
    convoyLaunchLocked: activeConvoy !== undefined,
    convoyOccurrenceSpent: spentConvoy !== undefined,
    /**
     * SILENT SPACE, FROM BOTH SIDES OF THE DOOR. D212.
     *
     * `silentSpace` closes the fight and farm controls before they are pressed and explains
     * the halved rates above. `silentSpaceAt` is when a main-galaxy commander leaves if they
     * order nothing until then; null inside Silent Space and when the season closes first.
     */
    silentSpace: p.silentSpace,
    vacationUntil: p.vacationUntil,
    silentSpaceAt: departureOf(player, p),
    /**
     * BOTH CEILINGS AND BOTH LOADS. T4 · T4b.
     *
     * Sent so the order screen can refuse a hull BEFORE it is pressed. A control
     * that offers a ship the server will reject is a control that lies about what
     * it does, and the Prospector cap already established the shape: the client
     * greys the option and prints the figures rather than discovering the rule
     * through a toast.
     *
     * The load is counted over every unit row this world owns — `fleet` is only
     * what is standing on the ground, and the ceiling is a rule about ownership.
     * Without that, a world whose guns were somehow away would be offered room it
     * does not have. `hangarCeiling` is the tallest Hangar this Core allows, so the
     * screen can tell "raise the Hangar" from "raise the Core first".
     */
    capacity: {
      hangar: hangarCapacity(p.buildings.HANGAR),
      hangarUsed: hangarLoad(owned),
      hangarCeiling: hangarCeiling(p.buildings.CORE),
      ground: groundSlots(p.buildings.CORE),
      groundUsed: groundLoad(owned),
    },
    /**
     * WHETHER THE COMMANDER HOLDING THIS WORLD IS NEW. Owner instruction.
     *
     * A world claimed through the Academy carries the step it was claimed at;
     * every world that existed before onboarding, and every established
     * commander's, carries null. The client uses it for one thing — whether the
     * written coaching card applies at all (`SituationGuide`) — and it has to come
     * from here rather than from the device, because a device flag would put the
     * beginner's card in front of a season-old commander on a new phone.
     */
    academyStep: p.academyStep,
    /**
     * THE RULE SET THIS WORLD'S SEASON WAS DEALT. Taktik geri çekilme, 2026-09-23.
     *
     * The Defend tab states the fleet-escape threshold only in a season that has the
     * rule, and it reads that here — off its own world — rather than asking for a
     * second payload the planet screen otherwise never needs.
     */
    rulesetVersion: p.rulesetVersion,
    /**
     * THE TWO DEFENCE TOGGLES. Klan Savunma Desteği, owner K4 · 2026-10-01.
     *
     * Null in a season dealt before the rule — the retreat there is automatic and
     * there is nothing to choose. `supportLocked` says why the support toggle is
     * greyed, so the page can tell the commander rather than just refuse.
     */
    defencePosture: buildDefencePostureView({
      posture: p.defencePosture,
      rulesetVersion: p.rulesetVersion,
    }, hasMembership),
    /**
     * THE HANGAR'S "KLAN DESTEĞİ" BAY: what clanmates have standing here or flying in,
     * and the room it has (the world's own Hangar room, owner K1). Null before ruleset 15.
     */
    clanSupport,
    score: {
      wealth: player?.wealth ?? 0,
      dominion: dominion({
        taken: player?.dominionTaken ?? 0,
        lost: player?.dominionLost ?? 0,
      }),
    },
    honorBenefits: benefits,
    honorTacticalCredit,
  };
}

/** Transaction-supplied callers (including durable idempotent responses) render inside their transaction. */
export async function planetView(tx: Tx, planetId: string, clock: Clock) {
  return buildPlanetView(await loadPlanetViewData(tx, planetId, clock));
}

function buildOrderView(order: typeof buildOrders.$inferSelect, pausedAt: Date | null = null) {
  return {
    id: order.id,
    queue: order.queue,
    slot: order.slot,
    kind: order.kind,
    subject: order.subject,
    count: order.count,
    startedAt: order.startedAt,
    finishesAt: order.readyAt,
    pausedAt: pausedAt ?? undefined,
    cost: order.cost,
  };
}

export type PlanetView = Awaited<ReturnType<typeof planetView>>;

/**
 * THE PROBE BATTERY, WITH AN UPGRADE THAT HAS LANDED FOLDED IN (owner, 2026-11-24: levels).
 * The client counts live charges from `charges`/`chargedAt` at `level`, so the refill moves
 * without a refetch; `upgradeLevel` is set only while an upgrade is still running.
 */
function probeBatteryView(row: typeof probeBatteries.$inferSelect, recentShots: number, now: Date) {
  const settled = settleProbeBattery({
    level: row.level, charges: row.charges, chargedAt: row.chargedAt.getTime(),
    upgradeLevel: row.upgradeLevel, upgradeReadyAt: row.upgradeReadyAt?.getTime() ?? null,
  }, now.getTime());
  return {
    startedAt: row.startedAt,
    readyAt: row.readyAt,
    level: settled.level,
    charges: settled.stock.charges,
    chargedAt: new Date(settled.stock.chargedAt),
    upgradeLevel: settled.upgrading ? row.upgradeLevel : null,
    upgradeStartedAt: settled.upgrading ? row.upgradeStartedAt : null,
    upgradeReadyAt: settled.upgrading ? row.upgradeReadyAt : null,
    /** Probes it shot down in the notice window: the battery seen working. */
    recentShots,
  };
}
