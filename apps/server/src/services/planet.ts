import { PLANET_LOCATION, awaySql } from './unitLocation.js';
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { observeHonorOwner } from './honorReference.js';
import { assertNotUnderAttack } from './v2/raidRules.js';
import { pendingRadiationImpacts, persistPlanetRadiation, projectPlanetRadiation } from './planetRadiation.js';
import { planetAnchoredSources } from './radiationSources.js';
import { refreshPlanetAegis, syncPlanetAegis } from './planetAegis.js';
import {
  BUILDING_IDS,
  INSTRUMENT_IDS,
  SATELLITE_IDS,
  SHIELD,
  FAULT,
  ECONOMY_ADJUSTMENT,
  advanceEconomy,
  advanceLoyalty,
  alloyRate,
  faultsPossible,
  crystalRate,
  deuteriumRate,
  productionMult,
  investedInInstrument,
  satelliteSlots,
  wealth,
  normalizeHpDamage,
  type HpDamageLot,
  type BuildingId,
  type BuildingLevels,
  type DefencePosture,
  type FaultKind,
  type FaultSet,
  type Fleet,
  type HullId,
  type InstrumentId,
  type InstrumentLevels,
  type PlanetEconomyState,
  type Resources,
  type SatelliteId,
  type SatelliteSet,
  HULLS,
  DEATH_STAR,
  RADIATION_BOMB,
  radiationBombLevel,
  SILENT_SPACE,
  baseApplies,
} from '@astera/rules';
import { clanRefineryColumns, clanRefineryShare } from './clanPerks.js';
import { honorProductionColumns, honorProductionShareFromColumns } from './honorBenefits.js';
import { minutesSince, type Clock } from '../clock.js';
import type { Db, Queryable, Tx } from '../db/client.js';
import { batchReads } from '../db/readBatch.js';
import {
  buildings,
  buildOrders,
  clanLootShares,
  clanWarContributions,
  missions,
  monumentShipLots,
  monumentWaves,
  planetFaults,
  planets,
  players,
  researchOrders,
  satellites,
  seasonTelemetrySegments,
  seasons,
  shards,
  strategicAssets,
  radiationBombFlights,
  units,
} from '../db/schema.js';

/**
 * The buildings that exist, as a set, for rejecting rows that name one that does
 * not.
 *
 * The Orbital Ring was retired in D22 and its rows are still in the database of
 * any season that predates the change. Reading one back into `BuildingLevels`
 * would put a key on the object that the type says cannot be there, and `wealth()`
 * iterates that object — so a decommissioned structure would keep contributing to
 * a live player's Wealth, and therefore to the rank floor that decides who may
 * attack them. Skipping unknown types is what keeps a legacy row inert.
 */
const KNOWN_BUILDINGS = new Set<string>(BUILDING_IDS);

/**
 * The two id spaces the `satellites` table holds, and why unknown rows are dropped.
 *
 * D25 split installed hardware into ground INSTRUMENTS with levels and orbit
 * SATELLITES without. Both live in one table, told apart by their id. A row naming
 * something retired — the DRILL satellite, before it became a craft — belongs to
 * neither list and is skipped, so it can never go on contributing to Wealth and
 * therefore to the rank floor that decides who may attack a player.
 */
const KNOWN_INSTRUMENTS = new Set<string>(INSTRUMENT_IDS);
const KNOWN_SATELLITES = new Set<string>(SATELLITE_IDS);

interface Installed {
  instruments: InstrumentLevels;
  orbit: SatelliteSet;
}

/** Rows to the two shapes the game reads, with anything retired left behind. */
function installedFrom(rows: readonly { type: string; level: number }[]): Installed {
  const instruments: InstrumentLevels = {};
  const orbit: SatelliteId[] = [];
  for (const row of rows) {
    if (KNOWN_INSTRUMENTS.has(row.type)) instruments[row.type as InstrumentId] = row.level;
    else if (KNOWN_SATELLITES.has(row.type)) orbit.push(row.type as SatelliteId);
  }
  return { instruments, orbit };
}

/**
 * Installed orbit rows to the effective slots opened by the current Core.
 *
 * Keeping this as the one projection matters for reads assembled without
 * `loadLocked` too: a stored satellite in a closed slot must not improve mining
 * just because that endpoint used a cheaper query shape.
 */
export function orbitFromRows(
  rows: readonly { slot: number; type: string }[],
  coreLevel: number,
): SatelliteSet {
  // A joined read can repeat a hardware row once per active flight. Collapse by
  // its real primary key before applying the slot limit.
  const bySlot = new Map<number, string>();
  for (const row of rows) {
    if (KNOWN_SATELLITES.has(row.type) && !bySlot.has(row.slot)) {
      bySlot.set(row.slot, row.type);
    }
  }
  const stored = [...bySlot]
    .toSorted(([a], [b]) => a - b)
    .map(([, type]) => type as SatelliteId);
  return stored.slice(0, satelliteSlots(coreLevel));
}

/**
 * What a world's installed rows add up to, as every read of the world sees it.
 *
 * Stored hardware is a physical slot sequence too. SQL row order is not a contract;
 * using the same projection as the effective prefix prevents Core damage from making
 * a different satellite active on different reads.
 */
export function hardwareOf(
  rows: readonly { slot: number; type: string; level: number }[],
  levels: BuildingLevels,
) {
  const { instruments } = installedFrom(rows);
  const storedOrbit = orbitFromRows(rows, Number.MAX_SAFE_INTEGER);
  const orbit = orbitFromRows(rows, levels.CORE);
  const effectiveInstruments = Object.fromEntries(
    INSTRUMENT_IDS.map((id) => [
      id,
      (id === 'TELESCOPE' || id === 'RADAR') && !orbit.includes('UPLINK')
        ? 0
        : Math.min(instruments[id] ?? 0, levels.CORE),
    ]),
  ) as InstrumentLevels;
  return { instruments, effectiveInstruments, orbit, storedOrbit };
}

/**
 * WHERE A WORLD'S ECONOMY STANDS AT `requestedNow`, COMPUTED AND NEVER WRITTEN. D199.
 *
 * `loadLocked` writes what this returns; a probe reads it and writes nothing. One
 * piece of arithmetic for both, so a report and the raid that follows it cannot
 * look at two different worlds — which they did while the probe read the row as it
 * lay, hours of production short of what the raid then found.
 *
 * A world in recovery is frozen where it stands, and a season that has ended stops
 * the clock at its end.
 */
export function economyAt(
  row: typeof planets.$inferSelect,
  levels: BuildingLevels,
  hardware: { effectiveInstruments: InstrumentLevels; orbit: SatelliteSet },
  season: Pick<typeof seasons.$inferSelect, 'startsAt' | 'endsAt' | 'status' | 'tempoStartsAt'>,
  requestedNow: Date,
  /**
   * WHAT IS BROKEN HERE, and every caller has to be able to say so.
   *
   * A probe reads this function too (`intel.ts`), and a report that quoted a stock
   * computed as though the refinery were running would be the intel layer lying about
   * something the observer paid for. Defaults to nothing broken, so a caller with no
   * fault rows to hand reads exactly the figures it always did.
   */
  faults: FaultSet = [],
  leakedSoFar?: Resources,
  /** D212: `SILENT_SPACE.productionPace` for a world in Silent Space, 1 everywhere else. */
  pace = 1,
  /** F2 Ortak Ocak: the clan's production share (`clanRefineryShare`); 0 outside a clan. */
  clanBonus = 0,
  /** Honor Tier -4 (-0.25) production penalty frozen on the world; 0 otherwise. */
  honorProductionShare = 0,
) {
  // The deadline is an economic boundary even when the worker claims the freeze
  // event late. Status remains `live` during afterglow, but production does not.
  const paused = row.vacationUntil !== null && requestedNow < row.vacationUntil;
  const now = paused ? row.vacationUntil! : requestedNow <= season.endsAt ? requestedNow : season.endsAt;
  const nowMinutes = minutesSince(season.startsAt, now);

  const recovering = row.recoveryUntil !== null && row.recoveryUntil > now;
  const economyInput = {
    refineryLevel: levels.REFINERY,
    extractorLevel: levels.EXTRACTOR,
    plantLevel: levels.DEUTERIUM_PLANT,
    vaultLevel: levels.VAULT,
    aegisLevel: hardware.effectiveInstruments.AEGIS ?? 0,
    shieldDisabledUntilMinutes: Math.max(
      row.empUntil ? minutesSince(season.startsAt, row.empUntil) : 0,
      row.shieldRegenAt ? minutesSince(season.startsAt, row.shieldRegenAt) : 0),
    production: productionMult(hardware.orbit),
    productionTempoStartsAtMinutes: season.tempoStartsAt === null ? null
      : minutesSince(season.startsAt, season.tempoStartsAt),
    recoveryBoostUntilMinutes: row.recoveryBoostUntil
      ? minutesSince(season.startsAt, row.recoveryBoostUntil)
      : null,
    signalBoostUntilMinutes: row.signalBoostUntil ? minutesSince(season.startsAt, row.signalBoostUntil) : null,
    newcomerBoostUntilMinutes: row.newcomerBoostUntil ? minutesSince(season.startsAt, row.newcomerBoostUntil) : null,
    faults,
    ...(leakedSoFar ? { leakedSoFar } : {}),
    pace,
    clanBonus,
    honorProductionShare,
  };
  const previous: PlanetEconomyState = {
    alloy: row.alloy,
    crystal: row.crystal,
    deuterium: row.deuterium,
    bufferAlloy: row.bufferAlloy,
    bufferCrystal: row.bufferCrystal,
    bufferDeuterium: row.bufferDeuterium,
    shield: row.shield,
    lastTickMinutes: minutesSince(season.startsAt, row.lastTickAt),
    disruptedUntilMinutes: row.disruptedUntil ? minutesSince(season.startsAt, row.disruptedUntil) : 0,
    // Pending leak is cumulative across every lazy tick and the tempo cutover.
    pendingLeakAlloy: row.pendingLeakAlloy,
    pendingLeakCrystal: row.pendingLeakCrystal,
    pendingLeakDeuterium: row.pendingLeakDeuterium,
  };
  // Recovery freezes production and leaks, but still advances the world's clock.
  // Historical completions can precede an already-observed tick. Recovery and
  // vacation must preserve the same monotonic clock as advanceEconomy.
  const state = paused || recovering ? { ...previous, lastTickMinutes: Math.max(previous.lastTickMinutes, nowMinutes) }
    : advanceEconomy(previous, economyInput, nowMinutes);
  const produced = {
    alloy: Math.max(0, state.bufferAlloy - row.bufferAlloy),
    crystal: Math.max(0, state.bufferCrystal - row.bufferCrystal),
    deuterium: Math.max(0, state.bufferDeuterium - row.bufferDeuterium),
  };
  const boost = economyInput.production;
  const rates = [
    alloyRate(economyInput.refineryLevel) * boost,
    crystalRate(economyInput.extractorLevel) * boost,
    deuteriumRate(economyInput.plantLevel) * boost,
  ];
  const productionSeconds = (next: typeof previous, prior: typeof previous, factor: number): number => {
    const generated = [next.bufferAlloy - prior.bufferAlloy, next.bufferCrystal - prior.bufferCrystal,
      next.bufferDeuterium - prior.bufferDeuterium];
    return Math.max(...generated.map((amount, index) => {
      const rate = (rates[index] ?? 0) * factor;
      return rate <= 0 ? 0 : Math.max(0, amount) / rate * 3_600;
    }));
  };
  const cutover = economyInput.productionTempoStartsAtMinutes;
  const legacyUntil = cutover === null ? nowMinutes : Math.min(nowMinutes, cutover);
  const before = !recovering && legacyUntil > previous.lastTickMinutes
    ? advanceEconomy(previous, economyInput, legacyUntil) : previous;
  const productiveSeconds = productionSeconds(before, previous, ECONOMY_ADJUSTMENT.producerCapacityTime)
    + productionSeconds(state, before, 1);
  return { state, now, nowMinutes, produced, productiveSeconds };
}

/** Rows to levels, with every building present at zero and nothing else present. */
export function buildingLevelsFrom(rows: readonly { type: string; level: number }[]): BuildingLevels {
  const levels = Object.fromEntries(BUILDING_IDS.map((b) => [b, 0])) as BuildingLevels;
  for (const row of rows) {
    if (!KNOWN_BUILDINGS.has(row.type)) continue;
    levels[row.type as BuildingId] = row.level;
  }
  return levels;
}

export interface LockedPlanet {
  /** Eligibility read with the existing identity query, never an extra command query. */
  returnEligible?: boolean;
  planetId: string;
  playerId: string;
  kind: 'CAPITAL' | 'COLONY';
  seasonId: string;
  seasonStart: Date;
  seasonEndsAt: Date;
  /** The rule set the season was dealt, read off the row this lock already holds. */
  rulesetVersion: number;
  /** Reuse the season row already read for active-season shielding availability. */
  monumentRadiationStartsAt?: Date | null;
  radiationBombStartsAt?: Date | null;
  moonsStartsAt?: Date | null;
  /** D212: this world is in Silent Space — no fights, no farming, works at half pace. */
  silentSpace: boolean;
  /** F2 Ortak Ocak: the clan's share on what the works make, 0 outside a clan. */
  clanBonus: number;
  /** Honor Tier -4 (-0.25) production share on what the works make, 0 otherwise. */
  honorProductionShare: number;
  vacationUntil: Date | null;
  name: string;
  equippedSkinId: string | null;
  x: number; y: number; z: number;
  /**
   * How far this world's commander got through the Academy, or null if it was
   * never claimed through one. The single server-side answer to "is this
   * commander NEW" — see `planetView`, which publishes it.
   */
  academyStep: number | null;
  /** In storage: spendable, vault-protected, fully exposed to a raid. */
  alloy: number;
  crystal: number;
  deuterium: number;
  /** In the works: not spendable until collected, exposed at half. D16. */
  bufferAlloy: number;
  bufferCrystal: number;
  bufferDeuterium: number;
  shield: number;
  shieldRegenAt: Date | null;
  disruptedUntil: Date | null;
  recoveryUntil: Date | null;
  empUntil: Date | null;
  protectedUntil: Date | null;
  /** The recovery shield's production boost on this world; see `planets.recoveryBoostUntil`. */
  recoveryBoostUntil: Date | null;
  signalBoostUntil: Date | null;
  /** Kuruluş Saati's end on a first game's capital; see `planets.newcomerBoostUntil`. */
  newcomerBoostUntil: Date | null;
  /** When this world may send a transfer out again. Faz 2A.3; see `planets.transferReadyAt`. */
  transferReadyAt: Date | null;
  /** Klan Savunma Desteği: ESCAPE / SUPPORT / HOLD. Read only from ruleset 15. */
  defencePosture: DefencePosture;
  buildings: BuildingLevels;
  /** Ground installations, with their levels. */
  instruments: InstrumentLevels;
  /** Effects after Core and active-Uplink prerequisites are applied. */
  effectiveInstruments: InstrumentLevels;
  /** What is in orbit. Presence is the whole state — D25. */
  orbit: SatelliteSet;
  /** Every installed satellite, including slots made inactive by Core damage. */
  storedOrbit: SatelliteSet;
  seasonTelemetry: (typeof planets.$inferSelect)['seasonTelemetry'];
  /**
   * WHAT IS BROKEN HERE. Koloni arızaları; empty on a capital, always.
   *
   * Loaded under the same lock as everything else, so a caller deciding whether a
   * fleet may leave reads the same instant as the caller deciding what the works
   * produced. Five of the eight are enforced by their READER rather than here — the
   * flight bay, the battle, the sensor post — and this list is what they all read.
   */
  faults: FaultKind[];
  faultProtectedUntil: Date | null;
  /**
   * 0-100 on every colony; `FAULT.loyaltyMax` on a capital.
   *
   * Already advanced to `now`, like the ore. A caller that wants "how long has this
   * world got" asks `minutesUntilLoyaltyZero` with this and `faults.length`.
   */
  loyalty: number;
  /** Units physically at home right now. Anything in flight is not here. */
  homeFleet: Fleet;
  homeDamage: HpDamageLot[];
  ground: Fleet;
  /** Minutes since season start, at the moment the lock was taken. */
  nowMinutes: number;
  now: Date;
}

/** The figures a refusal is built from, sent alongside it so it can be re-said. */
export type ErrorParams = Record<string, string | number>;

/**
 * A refusal the player is allowed to read.
 *
 * `message` is the English sentence and stays authoritative for anything that
 * cannot look the code up. `params` is the same fact taken apart: the client has
 * its own catalogue keyed by `code`, and a sentence with its numbers already
 * baked in cannot be translated after the fact — "All 4 flight bays are in use"
 * is finished English. Sending both costs one object and is what lets the same
 * refusal arrive in Turkish with the 4 still in it.
 *
 * Only interpolating errors need it. A refusal whose sentence is fixed carries no
 * params and needs none.
 */
export class GameError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
    readonly params?: ErrorParams,
  ) {
    super(message);
    this.name = 'GameError';
  }
}

/**
 * This read found a write it must make, and holds no placement lease. The gate drops the
 * attempt and answers the request again under one (`placementGate.ts`). Never reaches a client.
 */
export class LeaseRequired extends Error {}

/**
 * A WORLD'S LOYALTY AT `now`, as the tick would write it. The one reading of it:
 * `loadLocked` advances with this, and a probe reads a colony through it (2026-10-01),
 * so what a scout brings home is what the world would hold if it were touched.
 *
 * Capitals have no loyalty and read the maximum. Faults only count where a world can
 * break at all; below the gate a colony still recovers on the same clock.
 */
export function loyaltyAt(
  row: { kind: 'CAPITAL' | 'COLONY' | 'NEUTRAL'; loyalty: number; lastTickAt: Date },
  levels: { CORE: number; DEUTERIUM_PLANT: number },
  faultCount: number,
  now: Date,
): number {
  if (row.kind !== 'COLONY') return FAULT.loyaltyMax;
  const active = faultsPossible({
    kind: row.kind,
    coreLevel: levels.CORE,
    plantLevel: levels.DEUTERIUM_PLANT,
  }) ? faultCount : 0;
  return advanceLoyalty(row.loyalty, active, Math.max(0, (now.getTime() - row.lastTickAt.getTime()) / 60_000));
}

/** Mutations and launches stop for the whole exact recovery window. */
export function assertWorldOperational(planet: LockedPlanet): void {
  if (planet.vacationUntil && planet.vacationUntil > planet.now) {
    throw new GameError('VACATION_ACTIVE', 'End vacation mode before giving orders.', 409);
  }
  if (planet.kind === 'COLONY' && planet.loyalty <= 0) {
    /*
      ZERO IS ALREADY THE SECESSION BOUNDARY.

      The scheduled event performs the ownership hand-over, but a worker may claim it
      a fraction late. Without this guard, a request in that seam could launch a fleet,
      place an order or even start a repair after the lazy tick had proved the colony
      was no longer loyal. The queue remains the writer; player actions simply cannot
      step past its authoritative boundary.
    */
    throw new GameError(
      'COLONY_SECESSION_PENDING',
      'That colony has reached zero loyalty and is seceding',
      409,
    );
  }
  if (planet.recoveryUntil !== null && planet.recoveryUntil > planet.now) {
    throw new GameError('WORLD_RECOVERING', 'That world is recovering', 409, {
      until: planet.recoveryUntil.toISOString(),
    });
  }
}

/**
 * The season is always locked before a planet. D85.
 *
 * Shared locks let ordinary mutations run together but make freeze wait for every
 * one that already began. Once freeze commits, the next waiter reads `frozen` and
 * is refused before it can touch a planet row.
 */
export async function lockSeason(
  tx: Tx,
  seasonId: string,
  requireLive = true,
): Promise<typeof seasons.$inferSelect> {
  return seasonRow(tx, seasonId, requireLive, true);
}

/** The season as this transaction's snapshot has it, for a read that decides nothing under a lock. */
export function readSeason(tx: Tx, seasonId: string, requireLive = true): Promise<typeof seasons.$inferSelect> {
  return seasonRow(tx, seasonId, requireLive, false);
}

async function seasonRow(
  tx: Tx,
  seasonId: string,
  requireLive: boolean,
  lock: boolean,
): Promise<typeof seasons.$inferSelect> {
  const query = tx.select().from(seasons).where(eq(seasons.id, seasonId));
  const [season] = lock ? await query.for('share') : await query;
  if (!season) throw new GameError('SEASON_NOT_FOUND', 'No such season', 404);
  if (requireLive && season.status !== 'live') {
    throw new GameError('SEASON_FROZEN', 'That season is over', 409);
  }
  return season;
}

/** A new commitment may not leave unresolved state behind the season boundary. */
export function assertSeasonOpenThrough(planet: LockedPlanet, completesAt: Date): void {
  if (completesAt.getTime() <= planet.seasonEndsAt.getTime()) return;
  throw new GameError(
    'SEASON_ENDS_BEFORE_RETURN',
    'That squadron cannot return before the season ends',
    409,
    { endsAt: planet.seasonEndsAt.toISOString() },
  );
}

/**
 * Load a planet under a row lock and advance its continuous state to `now`.
 *
 * The lazy tick runs INSIDE the lock, which is what makes double-spending
 * impossible: a second transaction blocks here, then re-reads post-commit state
 * and fails its own affordability check.
 */
export async function loadLocked(
  tx: Tx,
  planetId: string,
  clock: Clock,
  options: { requireLive?: boolean; expectedPlayerId?: string; radiationAt?: Date } = {},
): Promise<LockedPlanet> {
  return (await loadPlanetState(tx, planetId, clock, { ...options, mutate: true })).planet;
}

/**
 * For a GET inside a read-only transaction: the same projection with no season or
 * world lock and nothing persisted. PostgreSQL refuses row locks in a read-only
 * transaction, which is why this cannot simply be `readPlanetState`.
 */
export async function readPlanetSnapshot(tx: Tx, planetId: string, clock: Clock): Promise<LockedPlanet> {
  return (await loadPlanetState(tx, planetId, clock, { requireLive: false, mutate: false, lockSeason: false })).planet;
}

/** Quotes use the same economy/loyalty projection without persisting a tick or acquiring the world row. */
export async function readPlanetState(tx: Tx, planetId: string, clock: Clock,
  options: { requireLive?: boolean; expectedPlayerId?: string } = {}): Promise<LockedPlanet> {
  return (await loadPlanetState(tx, planetId, clock, { ...options, mutate: false })).planet;
}

async function loadPlanetState(tx: Tx, planetId: string, clock: Clock,
  options: {
    requireLive?: boolean; expectedPlayerId?: string; mutate: boolean; lockSeason?: boolean; radiationAt?: Date;
  }) {
  // Resolve the parent first without locking the child, then take locks in the
  // global season → planet order. The pre-read locates a lock, not authority.
  const [identity] = await tx
    .select({ seasonId: planets.seasonId, returnEligible: sql<boolean>`exists (
      select 1 from push_devices d join players p on p.account_id = d.account_id
      join vessel_migrations m on m.player_id = p.id
      where p.id = ${planets.controllerPlayerId} and m.status = 'DONE'
        and m.completed_at > ${clock.now().toISOString()}::timestamptz - interval '7 days'
    )` })
    .from(planets)
    .where(eq(planets.id, planetId));
  if (!identity) throw new GameError('PLANET_NOT_FOUND', 'No such planet', 404);

  const season = await seasonRow(tx, identity.seasonId, options.requireLive ?? true, options.lockSeason ?? true);
  const query = tx.select().from(planets).where(eq(planets.id, planetId));
  const [row] = options.mutate ? await query.for('update') : await query;
  assertPlanetRow(row, season, options.expectedPlayerId);
  // OWNER 2026-12-11: in a battle the defender does nothing. Every command a player gives their own world comes
  // through here with `expectedPlayerId`, so the lock holds for galaxy spending too, not only for base orders.
  if (options.mutate && options.expectedPlayerId !== undefined && baseApplies(season.rulesetVersion)) await assertNotUnderAttack(tx, planetId);

  const readHardware = () => Promise.all([
    tx.select().from(buildings).where(eq(buildings.planetId, planetId)),
    tx.select().from(satellites).where(eq(satellites.planetId, planetId)),
    tx.select().from(units).where(and(eq(units.planetId, planetId),
      season.radiationBombStartsAt ? undefined : eq(units.location, PLANET_LOCATION))),
    tx.select().from(planetFaults).where(eq(planetFaults.planetId, planetId)),
    // F2 Ortak Ocak & Honor Tier -4: read fresh only by a write, which freezes them on the row.
    tx.select({ role: shards.role, ...(options.mutate
      ? { ...clanRefineryColumns(row.controllerPlayerId, clock.now()), ...honorProductionColumns(row.seasonId, row.controllerPlayerId) }
      : { clanLevel: sql<number | null>`null`, clanActive: sql<number>`0`, honorBenefitsVersion: sql<number | null>`null`, honorTotalScore: sql<number>`0` }) })
      .from(shards).where(eq(shards.id, season.shardId)),
  ]);
  const [buildingRows, satelliteRows, unitRows, faultRows, [shard]] = await batchReads(readHardware);
  const inputs: PlanetInputs = { row, season, buildingRows, satelliteRows, unitRows, faultRows,
    silentSpace: shard?.role === 'WAITING', clanBonus: row.clanBonus, honorProductionShare: row.honorProductionShare };
  const { levels, instruments, faults } = hardwareInputs(inputs);

  if (season.radiationBombStartsAt) {
    if (options.mutate) await syncPlanetAegis(tx, row, options.radiationAt ?? clock.now(),
      new Date(Math.max(season.radiationBombStartsAt.getTime(), row.lastTickAt.getTime())),
      { coreLevel: levels.CORE, aegisLevel: instruments.AEGIS ?? 0, coreOffline: faults.includes('CORE_OUTAGE') });
    const projection = await projectPlanetRadiation(tx, row, season, unitRows, options.radiationAt ?? clock.now());
    if (options.mutate) await persistPlanetRadiation(tx, row, season, unitRows, projection, clock.now());
    unitRows.splice(0, unitRows.length, ...projection.rows);
  }

  const economy = planetEconomy(inputs, clock);
  const { advanced, now, produced, productiveSeconds, loyalty } = economy;

  const written = options.mutate && advanced.lastTickMinutes !== minutesSince(season.startsAt, row.lastTickAt);
  const freshBonus = written ? clanRefineryShare(shard) : row.clanBonus;
  const freshHonorShare = options.mutate ? honorProductionShareFromColumns(shard) : row.honorProductionShare;
  const honorChanged = options.mutate && freshHonorShare !== row.honorProductionShare;
  if (written) {
    /*
      A HAND-OVER THAT DID NOT COME THROUGH `transferPlanetControl`, REPAIRED
      RATHER THAN REFUSED.

      The telemetry counter on the row belongs to ONE actor at a time, and the
      ordinary conquest path closes the old actor's segment and restarts the
      counter in the same statement. Anything else that moves `player_id` — an
      operator's SQL, a CLI, a fixture, a future writer that forgets — would leave
      the counter accumulating the new controller's production under the old
      commander's name.

      THIS USED TO THROW, AND THAT WAS THE MORE DANGEROUS ANSWER. `loadLocked` is
      the gate every screen, every launch and every worker tick passes through, so
      an exception here does not lose a statistic: it takes the world off the board
      entirely, for everyone, until somebody notices — the exact shape of the D47
      outage `schema-drift.test.ts` exists to remember. A season metric must never
      be able to do that.

      So the mismatch is closed the same way a real hand-over is: the former
      actor's accumulated figures become an immutable segment, and the counter
      restarts for whoever holds the world now. The interval being advanced right
      now is credited to the current controller, because the row records no instant
      at which control actually moved.
    */
    const formerActor = row.statsOwnerPlayerId !== null
      && row.statsOwnerPlayerId !== row.controllerPlayerId
      ? row.statsOwnerPlayerId
      : null;
    if (formerActor !== null) {
      await tx.insert(seasonTelemetrySegments).values({
        seasonId: row.seasonId,
        playerId: formerActor,
        sourcePlanetId: planetId,
        telemetry: row.seasonTelemetry,
        closedAt: row.lastTickAt,
      });
      row.seasonTelemetry = {
        produced: { alloy: 0, crystal: 0, deuterium: 0 },
        productiveSeconds: 0,
        shipsBuilt: {},
      };
    }
    row.seasonTelemetry = {
      produced: {
        alloy: row.seasonTelemetry.produced.alloy + produced.alloy,
        crystal: row.seasonTelemetry.produced.crystal + produced.crystal,
        deuterium: row.seasonTelemetry.produced.deuterium + produced.deuterium,
      },
      productiveSeconds: row.seasonTelemetry.productiveSeconds + productiveSeconds,
      shipsBuilt: row.seasonTelemetry.shipsBuilt,
    };
    await tx
      .update(planets)
      .set({
        alloy: advanced.alloy,
        crystal: advanced.crystal,
        deuterium: advanced.deuterium,
        bufferAlloy: advanced.bufferAlloy,
        bufferCrystal: advanced.bufferCrystal,
        bufferDeuterium: advanced.bufferDeuterium,
        shield: advanced.shield,
        pendingLeakAlloy: advanced.pendingLeakAlloy ?? row.pendingLeakAlloy,
        pendingLeakCrystal: advanced.pendingLeakCrystal ?? row.pendingLeakCrystal,
        pendingLeakDeuterium: advanced.pendingLeakDeuterium ?? row.pendingLeakDeuterium,
        loyalty,
        lastTickAt: now,
        statsOwnerPlayerId: row.controllerPlayerId,
        seasonTelemetry: row.seasonTelemetry,
        clanBonus: freshBonus,
        honorProductionShare: freshHonorShare,
      })
      .where(eq(planets.id, planetId));
  } else if (honorChanged) {
    await tx.update(planets).set({ honorProductionShare: freshHonorShare }).where(eq(planets.id, planetId));
  }

  // From here on the world earns the share it was just written with.
  const ahead = written || honorChanged
    ? { ...inputs, clanBonus: freshBonus, honorProductionShare: freshHonorShare }
    : inputs;
  return { planet: { ...lockedPlanetFrom(ahead, economy, clock), returnEligible: identity.returnEligible }, unitRows, faultRows };
}

/**
 * EVERY WORLD OF ONE COMMANDER, READ ONLY, ONE READ PER TABLE. Scaling plan F1.4.
 *
 * The same rows `loadPlanetState` reads one world at a time, read for all of them
 * at once, then rendered by the same arithmetic. No write and no season lock: a GET
 * holds a read-only snapshot, and a mutation's answer passes `lock` to keep the rows it
 * renders still under its writes. Every world must belong to the first one's commander
 * and galaxy, as a list read alongside one commander snapshot always required.
 */
export async function loadPlanetViewStates(tx: Tx, planetIds: readonly string[], clock: Clock,
  options: { lock?: boolean } = {}) {
  const query = tx.select().from(planets).where(inArray(planets.id, [...planetIds]));
  const rows = options.lock ? await query.for('update') : await query;
  const rowOf = new Map(rows.map(row => [row.id, row]));
  const ordered = planetIds.map(id => rowOf.get(id));
  const first = ordered[0];
  if (!first) throw new GameError('PLANET_NOT_FOUND', 'No such planet', 404);
  const season = await seasonRow(tx, first.seasonId, false, false);
  const worlds: OwnedPlanet[] = [];
  for (const row of ordered) {
    assertPlanetRow(row, season);
    if (row.controllerPlayerId !== first.controllerPlayerId) {
      throw new GameError('PLACEMENT_CHANGED', 'World ownership changed; refresh and try again', 409);
    }
    worlds.push(row);
  }
  const ids = worlds.map(world => world.id);
  const at = clock.now();
  const radiation = season.radiationBombStartsAt !== null;
  // `projectPlanetRadiation`'s first two reads, for every world at once.
  const until = new Date(Math.min(at.getTime(), (season.closedAt ?? season.endsAt).getTime()));
  const [buildingRows, satelliteRows, unitRows, faultRows, [shard], impacts, anchored] = await Promise.all([
    tx.select().from(buildings).where(inArray(buildings.planetId, ids)),
    tx.select().from(satellites).where(inArray(satellites.planetId, ids)),
    tx.select().from(units).where(inArray(units.planetId, ids)),
    tx.select().from(planetFaults).where(inArray(planetFaults.planetId, ids)),
    tx.select({ role: shards.role }).from(shards).where(eq(shards.id, season.shardId)),
    radiation ? pendingRadiationImpacts(tx, ids, until) : [],
    radiation ? planetAnchoredSources(tx, season, ids, until) : [],
  ]);
  const silentSpace = shard?.role === 'WAITING';
  const of = <T extends { planetId: string }>(all: readonly T[], id: string) => all.filter(row => row.planetId === id);
  return Promise.all(worlds.map(async row => {
    const inputs: PlanetInputs = { row, season, silentSpace, clanBonus: row.clanBonus, honorProductionShare: row.honorProductionShare,
      buildingRows: of(buildingRows, row.id), satelliteRows: of(satelliteRows, row.id),
      unitRows: of(unitRows, row.id), faultRows: of(faultRows, row.id) };
    if (radiation) {
      const projection = await projectPlanetRadiation(tx, row, season, inputs.unitRows, at, {
        pendingImpact: impacts.find(impact => impact.targetPlanetId === row.id) ?? null,
        anchored: anchored.filter(source => source.anchorId === row.id),
      });
      inputs.unitRows = projection.rows;
    }
    return { planet: lockedPlanetFrom(inputs, planetEconomy(inputs, clock), clock),
      unitRows: inputs.unitRows, faultRows: inputs.faultRows, row, season, buildingRows: inputs.buildingRows,
      satelliteRows: inputs.satelliteRows };
  }));
}

interface PlanetInputs {
  row: OwnedPlanet;
  season: typeof seasons.$inferSelect;
  buildingRows: (typeof buildings.$inferSelect)[];
  satelliteRows: (typeof satellites.$inferSelect)[];
  unitRows: (typeof units.$inferSelect)[];
  faultRows: (typeof planetFaults.$inferSelect)[];
  silentSpace: boolean;
  /** F2 Ortak Ocak: the clan's share on what this world's works make. */
  clanBonus: number;
  /** Honor Tier -4 (-0.25) production share on what this world's works make. */
  honorProductionShare: number;
}

type Planet = typeof planets.$inferSelect;
type OwnedPlanet = Planet & { controllerPlayerId: string; kind: 'CAPITAL' | 'COLONY' };

function assertPlanetRow(row: Planet | undefined, season: typeof seasons.$inferSelect,
  expectedPlayerId?: string): asserts row is OwnedPlanet {
  if (!row) throw new GameError('PLANET_NOT_FOUND', 'No such planet', 404);
  if (row.seasonId !== season.id) {
    throw new GameError('PLACEMENT_CHANGED', 'Your galaxy changed; refresh and try again', 409);
  }
  if (!row.controllerPlayerId || row.kind === 'NEUTRAL') {
    throw new GameError('PLANET_NOT_OWNED', 'That world has no commander', 403);
  }
  if (expectedPlayerId !== undefined && row.controllerPlayerId !== expectedPlayerId) {
    throw new GameError('PLANET_NOT_OWNED', 'You no longer control that world', 403);
  }
}

function hardwareInputs(inputs: PlanetInputs) {
  const levels = buildingLevelsFrom(inputs.buildingRows);
  return { levels, ...hardwareOf(inputs.satelliteRows, levels), faults: inputs.faultRows.map((fault) => fault.kind) };
}

/** No reads and no writes: the world at `clock`, from the rows it was read from. */
function planetEconomy(inputs: PlanetInputs, clock: Clock) {
  const { row, season, faultRows, unitRows, silentSpace, clanBonus, honorProductionShare } = inputs;
  const { levels, effectiveInstruments, orbit, faults } = hardwareInputs(inputs);
  /*
    THE LEAK'S OWN CEILING, and it is read off the fault rather than the world.

    `FAULT.leakTotalStores` caps what ONE occurrence may cost. A vault repaired and
    broken again is a second flood with a second budget, which is what the commander
    paid the repair for.
  */
  const leak = faultRows.find((fault) => fault.kind === 'VAULT_LEAK');
  /*
    SPENT = WHAT REACHED ORBIT + WHAT IS ON ITS WAY THERE.

    The fault row counts only what a flush has already turned into a field; the rest is
    sitting in `pending_leak_*` on this row. Passing the first without the second would
    let a leak overrun its ceiling by one flush interval every time — and the flush
    moves the figure between the two columns, so their sum is what the ceiling is
    actually about.
  */
  const leakedSoFar = leak && {
    alloy: leak.leakedAlloy + row.pendingLeakAlloy,
    crystal: leak.leakedCrystal + row.pendingLeakCrystal,
    deuterium: leak.leakedDeuterium + row.pendingLeakDeuterium,
  };

  const homeFleet: Fleet = {};
  const ground: Fleet = {};
  for (const u of unitRows) {
    if (u.count <= 0 || u.location !== PLANET_LOCATION) continue;
    (HULLS[u.hull].ground ? ground : homeFleet)[u.hull] = u.count;
  }

  const { state: advanced, now, produced, productiveSeconds } = economyAt(
    row,
    levels,
    { effectiveInstruments, orbit },
    season,
    clock.now(),
    faults,
    leakedSoFar ?? undefined,
    silentSpace ? SILENT_SPACE.productionPace : 1,
    clanBonus,
    honorProductionShare,
  );

  /*
    SADAKAT DUVAR SAATİYLE İLERLER, üretken dakikalarla değil.

    The gradual drain is about NEGLECT, not output: a raid that stopped the works
    did not repair anything, and a world sitting broken through a disruption is
    still sitting broken.
    The shield already keeps wall time for the same kind of reason.

    Capitals have no loyalty, while colonies below the fault gate can still lose
    it in battle and recover it on the same clock as every other colony.
  */
  const loyalty = loyaltyAt(row, levels, faults.length, now);

  return { advanced, now, produced, productiveSeconds, loyalty, homeFleet, ground };
}

function lockedPlanetFrom(inputs: PlanetInputs, economy: ReturnType<typeof planetEconomy>, clock: Clock): LockedPlanet {
  const { row, season, unitRows, silentSpace, clanBonus, honorProductionShare } = inputs;
  const { levels, instruments, effectiveInstruments, orbit, storedOrbit, faults } = hardwareInputs(inputs);
  const { advanced, loyalty, homeFleet, ground } = economy;
  return {
    planetId: row.id,
    playerId: row.controllerPlayerId,
    kind: row.kind,
    seasonId: row.seasonId,
    seasonStart: season.startsAt,
    seasonEndsAt: season.endsAt,
    rulesetVersion: season.rulesetVersion,
    monumentRadiationStartsAt: season.monumentRadiationStartsAt,
    radiationBombStartsAt: season.radiationBombStartsAt,
    moonsStartsAt: season.moonsStartsAt,
    silentSpace,
    clanBonus,
    honorProductionShare,
    vacationUntil: row.vacationUntil && row.vacationUntil > clock.now() ? row.vacationUntil : null,
    name: row.name,
    equippedSkinId: row.equippedSkinId,
    x: row.x, y: row.y, z: row.z,
    academyStep: row.academyStep,
    alloy: advanced.alloy,
    crystal: advanced.crystal,
    deuterium: advanced.deuterium,
    bufferAlloy: advanced.bufferAlloy,
    bufferCrystal: advanced.bufferCrystal,
    bufferDeuterium: advanced.bufferDeuterium,
    shield: advanced.shield,
    disruptedUntil: row.disruptedUntil,
    recoveryUntil: row.recoveryUntil,
    empUntil: row.empUntil,
    shieldRegenAt: row.shieldRegenAt,
    protectedUntil: row.protectedUntil,
    recoveryBoostUntil: row.recoveryBoostUntil,
    signalBoostUntil: row.signalBoostUntil,
    newcomerBoostUntil: row.newcomerBoostUntil,
    transferReadyAt: row.transferReadyAt,
    defencePosture: row.defencePosture,
    buildings: levels,
    instruments,
    effectiveInstruments,
    orbit,
    storedOrbit,
    seasonTelemetry: row.seasonTelemetry,
    faults,
    loyalty,
    faultProtectedUntil: row.faultProtectedUntil,
    homeFleet,
    homeDamage: normalizeHpDamage(homeFleet, unitRows.filter((row) => row.location === PLANET_LOCATION && !HULLS[row.hull].ground).flatMap((row) => row.damage)),
    ground,
    nowMinutes: minutesSince(season.startsAt, clock.now()),
    now: clock.now() <= season.endsAt ? clock.now() : season.endsAt,
  };
}

/** Run `fn` with the planet locked and freshly ticked. */
export async function withPlanetLock<T>(
  db: Db,
  planetId: string,
  clock: Clock,
  fn: (tx: Tx, planet: LockedPlanet) => Promise<T>,
  expectedPlayerId?: string,
): Promise<T> {
  return db.transaction(async (tx) => fn(
    tx,
    await loadLocked(tx, planetId, clock, { expectedPlayerId }),
  ));
}

/**
 * Lock two planets at once — for a battle.
 *
 * ALWAYS in ascending id order. Two players raiding each other simultaneously
 * would otherwise deadlock, and the only fix that scales is a total ordering.
 */
export async function withTwoPlanetLock<T>(
  db: Db,
  aId: string,
  bId: string,
  clock: Clock,
  fn: (tx: Tx, a: LockedPlanet, b: LockedPlanet) => Promise<T>,
): Promise<T> {
  const [firstId, secondId] = aId < bId ? [aId, bId] : [bId, aId];
  return db.transaction(async (tx) => {
    const first = await loadLocked(tx, firstId, clock);
    const second = await loadLocked(tx, secondId, clock);
    const [a, b] = aId < bId ? [first, second] : [second, first];
    return fn(tx, a, b);
  });
}

/* ── persistence helpers ────────────────────────────────────── */

export async function saveResources(
  tx: Tx,
  planetId: string,
  next: {
    alloy: number;
    crystal: number;
    deuterium: number;
    /** Omit to leave the works untouched — most callers only move storage. */
    bufferAlloy?: number;
    bufferCrystal?: number;
    bufferDeuterium?: number;
    shield?: number;
    shieldRegenAt?: Date | null;
    disruptedUntil?: Date | null;
  },
): Promise<void> {
  const [beforeShield] = next.shield === undefined ? [] : await tx.select().from(planets).where(eq(planets.id, planetId));
  const shieldRegenAt = beforeShield && beforeShield.shield > 0 && next.shield === 0
    ? new Date(Math.max(beforeShield.shieldRegenAt?.getTime() ?? 0,
      beforeShield.lastTickAt.getTime() + SHIELD.depletedDelayMinutes * 60000)) : next.shieldRegenAt;
  await tx
    .update(planets)
    .set({
      alloy: next.alloy,
      crystal: next.crystal,
      deuterium: next.deuterium,
      ...(next.bufferAlloy !== undefined ? { bufferAlloy: next.bufferAlloy } : {}),
      ...(next.bufferCrystal !== undefined ? { bufferCrystal: next.bufferCrystal } : {}),
      ...(next.bufferDeuterium !== undefined
        ? { bufferDeuterium: next.bufferDeuterium }
        : {}),
      ...(next.shield !== undefined ? { shield: next.shield } : {}),
      ...(shieldRegenAt !== undefined ? { shieldRegenAt } : {}),
      ...(next.disruptedUntil !== undefined ? { disruptedUntil: next.disruptedUntil } : {}),
    })
    .where(eq(planets.id, planetId));
  if (next.shield !== undefined) {
    const [world] = await tx.select().from(planets).where(eq(planets.id, planetId));
    if (world) await refreshPlanetAegis(tx, planetId, world.lastTickAt);
  }
}

/** Overwrite the home stack for the given hulls. Values are absolute, not deltas. */
export async function setUnits(
  tx: Tx,
  planetId: string,
  fleet: Fleet,
  location = PLANET_LOCATION,
  ownerPlayerId?: string,
): Promise<void> {
  const entries = Object.entries(fleet) as [HullId, number][];
  if (entries.length === 0) return;
  const owner = ownerPlayerId ?? (await tx
    .select({ id: planets.controllerPlayerId })
    .from(planets)
    .where(eq(planets.id, planetId)))[0]?.id;
  if (!owner) throw new GameError('PLANET_NOT_OWNED', 'Units need a commander', 409);
  for (const [hull, count] of entries) {
    await tx
      .insert(units)
      .values({ planetId, ownerPlayerId: owner, hull, location, count: Math.max(0, count) })
      .onConflictDoUpdate({
        target: [units.planetId, units.hull, units.location],
        set: { ownerPlayerId: owner, count: Math.max(0, count) },
      });
  }
}

export async function addUnits(tx: Tx, planetId: string, fleet: Fleet): Promise<void> {
  const current = await tx
    .select()
    .from(units)
    .where(and(eq(units.planetId, planetId), eq(units.location, PLANET_LOCATION)));
  const merged: Fleet = {};
  for (const u of current) merged[u.hull] = u.count;
  for (const [hull, n] of Object.entries(fleet) as [HullId, number][]) {
    merged[hull] = (merged[hull] ?? 0) + n;
  }
  await setUnits(tx, planetId, merged);
}

export async function setBuildingLevel(
  tx: Tx,
  planetId: string,
  type: BuildingId,
  level: number,
): Promise<void> {
  await tx
    .insert(buildings)
    .values({ planetId, type, level })
    .onConflictDoUpdate({ target: [buildings.planetId, buildings.type], set: { level } });
}

/**
 * Recompute and store Wealth, reading everything fresh.
 *
 * Denormalised so the ladder is one read — and that denormalisation was silently
 * broken. `wealth` was written ONLY when a player bought something, so it was
 * never written at all for a player who had not: a fresh commander sat at zero.
 * It also went stale after every raid, since combat moves resources and units
 * without anyone "buying" anything.
 *
 * IT NO LONGER DECIDES WHO MAY ATTACK WHOM. D49 replaced the Wealth ratio with a
 * development-tier band, so a stale figure here is now a wrong number on the
 * ladder rather than a player who cannot be attacked at all — which is what it
 * used to be, and is why this function exists.
 *
 * Counting ALL units owned, not just the ones at home: Wealth is "everything you
 * own, at what it cost", and a fleet in flight is still owned. Counting only the
 * garrison meant a player was cheapest — and so most protected by the rank floor —
 * at exactly the moment their fleet was away and they were most vulnerable.
 */
export async function recomputeWealth(tx: Tx, planetId: string, observedAt?: Date): Promise<number> {
  const [row] = await tx.select().from(planets).where(eq(planets.id, planetId));
  if (!row?.controllerPlayerId) return 0;

  return recomputePlayerWealth(tx, row.controllerPlayerId, observedAt);
}

/** Commander-wide Wealth across every controlled world and every owned flight. */
export async function recomputePlayerWealth(tx: Tx, playerId: string, observedAt?: Date): Promise<number> {
  const worlds = await tx
    .select()
    .from(planets)
    .where(eq(planets.controllerPlayerId, playerId));
  if (worlds.length === 0) {
    await tx.update(players).set({ wealth: 0 }).where(eq(players.id, playerId));
    await observeHonorOwner(tx, playerId, observedAt);
    return 0;
  }
  const worldIds = worlds.map((world) => world.id);

  const readHoldings = () => Promise.all([
    tx.select().from(buildings).where(inArray(buildings.planetId, worldIds)),
    tx.select().from(satellites).where(inArray(satellites.planetId, worldIds)),
    tx.select().from(units).where(or(
      eq(units.ownerPlayerId, playerId),
      and(isNull(units.ownerPlayerId), inArray(units.planetId, worldIds)),
    )),
    tx.select({ id: strategicAssets.id, type: strategicAssets.type }).from(strategicAssets).where(and(
      inArray(strategicAssets.planetId, worldIds),
      inArray(strategicAssets.status, ['BUILDING', 'PAUSED', 'READY']),
    )),
    tx
      .select({ id: strategicAssets.id, type: strategicAssets.type })
      .from(strategicAssets)
      .innerJoin(missions, eq(strategicAssets.missionId, missions.id))
      .where(and(
        eq(strategicAssets.status, 'LAUNCHED'),
        eq(missions.ownerPlayerId, playerId),
      )),
    tx
      .select({ cargo: missions.cargo, loot: missions.loot, salvage: missions.salvage })
      .from(missions)
      .where(and(eq(missions.ownerPlayerId, playerId), eq(missions.status, 'in_flight'))),
    tx
      .select({ cost: buildOrders.cost })
      .from(buildOrders)
      .where(and(
        inArray(buildOrders.planetId, worldIds),
        eq(buildOrders.status, 'BUILDING'),
      )),
    tx
      .select({ cost: researchOrders.cost })
      .from(researchOrders)
      .where(and(
        eq(researchOrders.playerId, playerId),
        eq(researchOrders.status, 'BUILDING'),
      )),
    tx
      .select({
        alloy: sql<number>`coalesce(sum(${clanLootShares.remainingAlloy}), 0)`,
        crystal: sql<number>`coalesce(sum(${clanLootShares.remainingCrystal}), 0)`,
        deuterium: sql<number>`coalesce(sum(${clanLootShares.remainingDeuterium}), 0)`,
      })
      .from(clanLootShares)
      .where(eq(clanLootShares.playerId, playerId)),
    tx.select({ deuterium: sql<number>`coalesce(sum(${monumentShipLots.deuterium} + ${monumentShipLots.returnFuelReserve} + ${monumentShipLots.fuelRefund}), 0)::float8` })
      .from(monumentShipLots).innerJoin(monumentWaves, eq(monumentShipLots.waveId, monumentWaves.id))
      .where(and(eq(monumentWaves.playerId, playerId), inArray(monumentWaves.status, ['OUTBOUND', 'HOLD', 'RETURNING']))),
    tx.select({ fleet: clanWarContributions.fleet, budget: clanWarContributions.monumentFuelBudget })
      .from(clanWarContributions).where(and(eq(clanWarContributions.playerId, playerId),
        inArray(clanWarContributions.status, ['OUTBOUND', 'STAGED', 'RECALL_ORDERED', 'RETURNING']))),
    tx.select({ type: strategicAssets.type }).from(radiationBombFlights)
      .innerJoin(strategicAssets, eq(strategicAssets.id, radiationBombFlights.assetId))
      .where(and(eq(radiationBombFlights.ownerPlayerId, playerId), eq(radiationBombFlights.status, 'OUTBOUND'),
        eq(strategicAssets.status, 'LAUNCHED'))),
  ]);
  const [
    buildingRows,
    satelliteRows,
    unitRows,
    inventoryAssets,
    launchedAssets,
    cargoMissions,
    committedBuilds,
    committedResearch,
    [unclaimedClanLoot],
    [monumentCargo],
    contributionFuel,
    launchedBombs,
  ] = await batchReads(readHoldings);

  let value = 0;
  for (const world of worlds) {
    const levels = buildingLevelsFrom(buildingRows.filter((row) => row.planetId === world.id));
    const installed = satelliteRows.filter((row) => row.planetId === world.id);
    const { instruments, orbit } = installedFrom(installed);
    value += wealth({
      buildings: levels,
      instruments,
      satellites: orbit,
      fleet: {},
      ground: {},
      alloy: world.alloy + world.bufferAlloy,
      crystal: world.crystal + world.bufferCrystal,
      deuterium: world.deuterium + world.bufferDeuterium,
    });
    // Catalogue prices quote new upgrades; an existing Aegis retains what was paid.
    const aegis = installed.find((row) => row.type === 'AEGIS');
    if (aegis?.aegisInvestedValue !== null && aegis?.aegisInvestedValue !== undefined) {
      value += aegis.aegisInvestedValue - investedInInstrument('AEGIS', aegis.level);
    }
  }
  for (const unit of unitRows) {
    if (unit.count <= 0) continue;
    const hull = HULLS[unit.hull];
    value += unit.count * (hull.alloy + hull.crystal + hull.deuterium);
  }
  const strategicUnitValue =
    DEATH_STAR.cost.alloy + DEATH_STAR.cost.crystal + DEATH_STAR.cost.deuterium;
  for (const asset of [...inventoryAssets, ...launchedAssets, ...launchedBombs]) {
    const level = radiationBombLevel(asset.type);
    const cost = level === null ? null : RADIATION_BOMB.levels[level].cost;
    // Preserve existing Death Star/battery valuation; new bombs use their own invoice.
    value += cost === null ? strategicUnitValue : cost.alloy + cost.crystal + cost.deuterium;
  }
  for (const mission of cargoMissions) {
    const cargo = mission.cargo;
    const loot = mission.loot;
    // The wreck a return leg's collectors lifted is owned in the air as surely as its loot. D200.
    const salvage = mission.salvage;
    if (cargo) value += cargo.alloy + cargo.crystal + cargo.deuterium;
    if (loot) value += loot.alloy + loot.crystal + loot.deuterium;
    if (salvage) value += salvage.alloy + salvage.crystal + salvage.deuterium;
  }
  // Queueing changes where value sits, never whether the commander owns it. D4.
  for (const order of committedBuilds) {
    value += order.cost.alloy + order.cost.crystal + order.cost.deuterium;
  }
  for (const order of committedResearch) {
    value += order.cost.alloy + order.cost.crystal + order.cost.deuterium;
  }
  if (unclaimedClanLoot) {
    value += unclaimedClanLoot.alloy + unclaimedClanLoot.crystal + unclaimedClanLoot.deuterium;
  }
  if (monumentCargo) value += monumentCargo.deuterium;
  for (const row of contributionFuel) {
    if (!row.budget) continue;
    for (const [hull, count] of Object.entries(row.fleet) as [HullId, number][]) {
      value += count * ((row.budget.outbound.perShip[hull] ?? 0) + (row.budget.homeward.perShip[hull] ?? 0));
    }
  }
  value = Math.round(value);
  await tx.update(players).set({ wealth: value }).where(eq(players.id, playerId));
  await observeHonorOwner(tx, playerId, observedAt);
  return value;
}

/** Convenience for callers that already hold a lock. */
export const refreshWealth = (tx: Tx, planet: LockedPlanet): Promise<number> =>
  recomputeWealth(tx, planet.planetId, planet.now);

/** Everything a player currently owns, including fleets that are away. */
export async function totalUnitsOf(tx: Queryable, planetId: string): Promise<Fleet> {
  const rows = await tx.select().from(units).where(eq(units.planetId, planetId));
  const out: Fleet = {};
  for (const r of rows) out[r.hull] = (out[r.hull] ?? 0) + r.count;
  return out;
}

/**
 * A planet's own craft that are NOT standing on it.
 *
 * `homeFleet` answers "what could I launch"; this answers "what do I own that is
 * already out". They differ for the whole of every round trip, and a rule about
 * ownership — `PROSPECTOR.max` — has to read the second one or a player empties
 * the cap simply by having their craft in the air.
 */
export async function awayFleet(tx: Queryable, planetId: string): Promise<Fleet> {
  const rows = await tx
    .select()
    .from(units)
    .where(and(
      eq(units.planetId, planetId),
      // A docked ship is on the world, just not fit to fly: `dockLotsOf` reads those.
      awaySql(units.location),
    ));
  const out: Fleet = {};
  for (const r of rows) if (r.count > 0) out[r.hull] = (out[r.hull] ?? 0) + r.count;
  return out;
}

/**
 * What is in a planet's orbit, without taking a lock. D25.
 *
 * Several systems need it and none of them is mutating the planet: mining reads the
 * Derrick, a launch reads the Beacon, the economy reads the Foundry. Keeping one
 * answer means a satellite that changes a number cannot be honoured in one place
 * and forgotten in another.
 */
export async function orbitOf(tx: Queryable, planetId: string): Promise<SatelliteSet> {
  const [rows, [core]] = await Promise.all([
    tx.select().from(satellites).where(eq(satellites.planetId, planetId)),
    tx.select({ level: buildings.level }).from(buildings)
      .where(and(eq(buildings.planetId, planetId), eq(buildings.type, 'CORE'))),
  ]);
  return orbitFromRows(rows, core?.level ?? 0);
}

/** Building levels for a planet we are not holding a lock on. */
export async function buildingLevelsOf(tx: Tx, planetId: string): Promise<BuildingLevels> {
  const rows = await tx.select().from(buildings).where(eq(buildings.planetId, planetId));
  return buildingLevelsFrom(rows);
}

export const planetIdsOfPlayers = (tx: Tx, playerIds: string[]) =>
  tx.select().from(planets).where(inArray(planets.controllerPlayerId, playerIds));
