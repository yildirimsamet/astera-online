/** Shared vocabulary for the whole game. No behaviour lives here. */

export type HullId =
  | 'DART' | 'PIKE' | 'RAMPART' | 'WARDEN' | 'COURIER'
  | 'VIPER' | 'TALON' | 'STRONGHOLD' | 'SENTINEL' | 'WAYFARER'
  | 'TEMPEST' | 'BALLISTA' | 'LEVIATHAN' | 'PRAETORIAN' | 'ATLAS' | 'NULLIFIER'
  | 'GARBAGE_COLLECTOR'
  | 'CATACLYSM' | 'CORSAIR' | 'CITADEL' | 'PALADIN' | 'ARGOSY'
  | 'BASTION' | 'HARPOON' | 'THORN'
  | 'PROSPECTOR'
  | PhysicalHullId
  | BaseExtraHullId;

/** Base-season warships added beyond `PhysicalHullId` (G9 + Early Game Faz 2). */
export type BaseExtraHullId = 'BULWARK' | 'SHREDDER' | 'HUNTER' | 'GUARDIAN' | 'LANCER' | 'HOOK' | 'MIRROR' | 'COLOSSUS';

/**
 * THE EIGHT WARSHIPS OF THE PHYSICAL COMBAT SEASON. Owner plan 2026-11-27
 * (`docs/muharebe-temel-plani-2026-11-27.md`).
 *
 * Same ids as `@astera/rules/combat2d`, so a fleet row is an engine stack without a
 * mapping table. A season offers either these or the legacy warships, never both
 * (`hullOfferedInRuleset`).
 */
export type PhysicalHullId =
  | 'SHIELD' | 'SNIPER' | 'ASSASSIN' | 'SWARM' | 'BOMBER' | 'REPAIR' | 'VORTEX' | 'EMP';

/**
 * Never leaves the planet. One emplacement for every combat-counter class.
 *
 * The three ids complete the same Skirmisher/Lance/Bulwark counter cycle used by
 * mobile combat. A defender chooses which incoming class to answer, and an
 * attacker has to scout that composition before committing.
 */
export type GroundHullId = 'BASTION' | 'HARPOON' | 'THORN';

/**
 * Flies, but never on an attack. D19.
 *
 * Excluded from `MobileHullId` rather than merely refused at the launch endpoint,
 * so a mining craft cannot reach an attack fleet through any code path: it is not
 * in `MOBILE_HULLS`, so it contributes to neither `fleetSpeed` nor `fleetCargo`,
 * and the launch schema cannot name it.
 */
export type MiningHullId = 'PROSPECTOR';

export type MobileHullId = Exclude<HullId, GroundHullId | MiningHullId>;
/**
 * `PHYSICAL` is outside the counter cycle: those ships counter each other through the
 * 2D engine's geometry, never through a class multiplier.
 */
export type HullClass = 'SKIRMISHER' | 'LANCE' | 'BULWARK' | 'SUPPORT' | 'PHYSICAL';
/**
 * The three classes that are IN the counter cycle.
 *
 * SUPPORT is not a fourth rung — it deals nothing and everything is strong against
 * it — so a surface that draws the cycle must not be handed a type that lets SUPPORT
 * appear as one of its corners. `COUNTERS` and `COMBAT_CLASSES` in `hulls.ts` are
 * keyed by this for exactly that reason.
 */
export type CombatClass = 'SKIRMISHER' | 'LANCE' | 'BULWARK';
export type ShipTier = 1 | 2 | 3 | 4;
export type HullFamily = 'OFFENSIVE' | 'DEFENSIVE' | 'CARGO' | 'SPECIALIST' | 'PRESERVED' | 'PHYSICAL' | 'BASE';
export type HullProfile =
  | 'RAIDER' | 'STRIKER' | 'FORTRESS' | 'ESCORT' | 'TRANSPORT' | 'SHIELD_BREAKER'
  /** Lifts a share of its own battle's wreck on the way home. D200. */
  | 'COLLECTOR'
  | 'EMPLACEMENT' | 'MINER'
  /** A warship of the physical combat season; its trip is `PHYSICAL_ROUND_TRIP`. */
  | 'PHYSICAL';

/**
 * The five structures on the surface.
 *
 * The Orbital Ring is gone (D22). Its only job was rationing satellite slots, and
 * when satellites stopped being rationed it became a building you paid for and
 * received nothing from — the exact "paid no-op" the Drill had to be pulled from
 * the API for. Legacy `RING` rows may still exist in the database and are ignored
 * on read; nothing writes one.
 */
/**
 * THE HANGAR IS BACK, GATED BY THE CORE'S TIERS. 2026-09-18, reverses D184.
 *
 * D184 removed it and fleets became bounded only by a purse, so a commander could
 * hold their Core low, stay inside the beginners' tier band and print an unbounded
 * fleet there. `HANGAR` in constants carries the ladder and why.
 */
export type BuildingId =
  | 'CORE' | 'REFINERY' | 'EXTRACTOR' | 'VAULT' | 'SHIPYARD' | 'DEUTERIUM_PLANT' | 'HANGAR';
export const BUILDING_IDS = [
  'CORE', 'REFINERY', 'EXTRACTOR', 'VAULT', 'SHIPYARD', 'DEUTERIUM_PLANT', 'HANGAR',
] as const;
/**
 * TWO KINDS OF HARDWARE, AND THEY ARE NOT ALIKE. D25.
 *
 * They used to be one list of five, all competing for the same orbit slots, and the
 * owner's verdict on it was blunt and correct: it was a muddle. A telescope is not
 * a satellite, a drill is a craft, and a shield sits on the planet it protects.
 *
 * INSTRUMENTS are on the ground and they are LEVELLED. They are what the
 * information game is made of, so each one has a ladder: a Telescope's reach and
 * slots, a Radar's warning minutes, an Aegis's shield, a Veil's concealment. Every
 * one of them ships with three renders, which is what a ladder looks like.
 *
 * SATELLITES are in orbit, they take a SLOT, and they are BUILT ONCE. No levels —
 * a satellite is a thing you have or do not. Each one changes a different number
 * across the whole planet, so which ones you can run at once is the identity choice
 * the design has always wanted, and the Command Core is what opens the slots.
 */
export type InstrumentId = 'TELESCOPE' | 'RADAR' | 'AEGIS' | 'VEIL';
export const INSTRUMENT_IDS = ['TELESCOPE', 'RADAR', 'AEGIS', 'VEIL'] as const;

/**
 * WHAT CAN GO WRONG ON A COLONY, AND ALL EIGHT ARE ONE SHAPE. Koloni arızaları.
 *
 * "Tersanede isyan" and "alaşım rafinerisinde elektrik kesintisi" differ by the
 * word on the screen and by nothing else: same row, same lifetime, same repair
 * lane, same notification. The names are flavour; anything that branches per kind
 * is branching on the EFFECT, which is the one thing that genuinely differs.
 *
 * THE LIST LIVES HERE RATHER THAN IN `faults.ts` so the economy can zero a rate
 * without importing the fault module — `faults.ts` needs `storageCap` from the
 * economy, and one of the two directions had to not exist.
 *
 * ORDER IS THE DISPLAY ORDER and nothing else depends on it: a fault is drawn
 * uniformly from whatever is eligible, never off this index.
 */
export type FaultKind =
  | 'REFINERY_OUTAGE'
  | 'EXTRACTOR_OUTAGE'
  | 'PLANT_OUTAGE'
  | 'VAULT_LEAK'
  | 'CORE_OUTAGE'
  | 'TELESCOPE_FAULT'
  | 'SHIPYARD_REVOLT'
  | 'PROSPECTOR_FAULT';

export const FAULT_KINDS = [
  'REFINERY_OUTAGE',
  'EXTRACTOR_OUTAGE',
  'PLANT_OUTAGE',
  'VAULT_LEAK',
  'CORE_OUTAGE',
  'TELESCOPE_FAULT',
  'SHIPYARD_REVOLT',
  'PROSPECTOR_FAULT',
] as const satisfies readonly FaultKind[];

/** What is broken on one world right now. Order-insensitive; duplicates are impossible. */
export type FaultSet = readonly FaultKind[];

export const hasFault = (faults: FaultSet | undefined, kind: FaultKind): boolean =>
  faults?.includes(kind) ?? false;

export type SatelliteId = 'FOUNDRY' | 'UPLINK' | 'DERRICK' | 'BEACON';
export const SATELLITE_IDS = ['FOUNDRY', 'UPLINK', 'DERRICK', 'BEACON'] as const;

/**
 * Which of the two an id belongs to.
 *
 * The two spaces are disjoint on purpose, so anywhere that holds "a piece of
 * hardware the player wants" can hold either and ask here which one it got.
 */
export function isSatellite(id: InstrumentId | SatelliteId): id is SatelliteId {
  return (SATELLITE_IDS as readonly string[]).includes(id);
}

/**
 * ALL A STRANGER IS ENTITLED TO KNOW ABOUT A CRAFT IN TRANSIT. D123.
 *
 * A silhouette, not a roster. The public payload used to carry the whole fleet,
 * which is precisely what Radar L4 and L5 are sold for — so the ladder was being
 * given away by the disc and the two instruments that SEE had nothing left to
 * sell. Three steps for the same reason `worldWeight` has three: a continuous
 * size is a number no eye can separate.
 */
export type MassClass = 'LIGHT' | 'MEDIUM' | 'HEAVY';

export type Grade = 'DECISIVE' | 'PARTIAL' | 'REPELLED';
export type ClarityState = 'FULL' | 'CLEAR' | 'INTERMITTENT' | 'DEGRADED' | 'BLIND';
export type FleetStatus = 'HOME' | 'AWAY' | 'UNKNOWN';
export type MissionKind =
  | 'attack'
  | 'probe'
  | 'return'
  | 'transfer'
  | 'clan_transfer'
  | 'settlement'
  | 'death_star';

export type PlanetKind = 'CAPITAL' | 'COLONY' | 'NEUTRAL';
export type NeutralTier = 1 | 2 | 3;
export type NeutralReserve = 'EMPTY' | 'LOW' | 'RICH';
export type NeutralThreat = 'UNGUARDED' | 'GUARDED' | 'FORTIFIED';
export type StrategicAssetStatus = 'BUILDING' | 'PAUSED' | 'READY' | 'LAUNCHED' | 'CONSUMED';

/** A pile of ships. Absent keys mean zero. */
export type Fleet = Partial<Record<HullId, number>>;

export interface Resources {
  alloy: number;
  crystal: number;
  deuterium: number;
}

/** Seasonal permissions, never account power and never levelled. D93. */
export type ResearchProjectId =
  | 'ISOTOPE_SPECTROMETRY'
  | 'DENSE_FUEL_CELLS'
  | 'GRAVITIC_CHARGES'
  | 'DEUTERIUM_SYNTHESIS'
  | 'YARD_AUTOMATION'
  | 'PROSPECTOR_HOLDS'
  | 'CARGO_HOLDS'
  | 'STARSHIP_ENGINEERING'
  | 'SHIP_POWER'
  | 'SHIP_ARMOR'
  | 'SHIP_PROPULSION'
  | 'EMPLACEMENT_DOCTRINE'
  | 'INTERCEPTION_GRID'
  | 'STRATEGIC_STOCKPILE'
  | 'AI_ROBOTS'
  | 'INDUSTRIAL'
  | 'RADIATION_SHIELDING'
  | 'SHIP_SHIELDS'
  /** Ay S7: the permission to build a moon, and to see one born in battle (S9). */
  | 'LUNAR_CAPTURE';
export const RESEARCH_PROJECT_IDS = [
  'ISOTOPE_SPECTROMETRY',
  'DENSE_FUEL_CELLS',
  'GRAVITIC_CHARGES',
  /*
    'DEATH_STAR_PROTOCOL' STOOD HERE, and the owner retired it on 2026-10-01: after the
    EMP rework the weapon's own gate — Core 12 and Shipyard 5 — was the whole door, and
    a permission that authorised nothing was a locked star on the map that never opened.
  */
  /**
   * THE FIRST LEVELLED PROJECT, and the reason T7 built a ladder into the model.
   * Appended, never inserted: a stored `project_id` is a string, but an id list
   * that reorders is one more thing that can silently disagree with a snapshot.
   */
  'DEUTERIUM_SYNTHESIS',
  /** The economy and logistics ladders. T8. */
  'YARD_AUTOMATION',
  'PROSPECTOR_HOLDS',
  'CARGO_HOLDS',
  /** Fleet V2 permissions and bounded stat ladders. D148. */
  'STARSHIP_ENGINEERING',
  'SHIP_POWER',
  'SHIP_ARMOR',
  'SHIP_PROPULSION',
  /** Ground progression remains separate from mobile-fleet research. */
  'EMPLACEMENT_DOCTRINE',
  /** The two strategic capacities: the Grid doubles the charges, the Stockpile the weapons. */
  'INTERCEPTION_GRID',
  'STRATEGIC_STOCKPILE',
  /** The surface's own build-speed ladder, and the Yard's opposite number. D198. */
  'AI_ROBOTS',
  /** The Repair Station's ladder. Kalıcı gemi hasarı, owner K6 (2026-09-29). */
  'INDUSTRIAL',
  'RADIATION_SHIELDING',
  'SHIP_SHIELDS',
  /** Ay S7 (owner 2026-11-19, V28): appended, as every id is. */
  'LUNAR_CAPTURE',
] as const;

export interface ResearchRequirement {
  readonly project: ResearchProjectId;
  readonly level: number;
}

export interface Hull {
  readonly id: HullId;
  readonly name: string;
  /** Null for the explicitly preserved ground/mining catalog outside Fleet V2 progression. */
  readonly tier: ShipTier | null;
  readonly family: HullFamily;
  readonly profile: HullProfile;
  readonly cls: HullClass;
  readonly atk: number;
  readonly hp: number;
  /** Zero for ground units — they never travel. */
  readonly speed: number;
  readonly cargo: number;
  readonly alloy: number;
  readonly crystal: number;
  readonly deuterium: number;
  readonly minShipyard: number;
  readonly requiredResearch: readonly ResearchRequirement[];
  readonly ground: boolean;
}

/** Every rule that needs randomness takes it as an argument. Never `Math.random`. */
export type Rng = () => number;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type BuildingLevels = Record<BuildingId, number>;

/** Instrument levels, by known key. Absent means not built. */
export type InstrumentLevels = Partial<Record<InstrumentId, number>>;

/**
 * Which satellites are in orbit. Presence is the whole state.
 *
 * A set rather than a level map, because that is what a satellite IS under D25 —
 * modelling it as `Partial<Record<Id, number>>` would leave a level field for
 * somebody to start reading, and a number nobody may raise is an invitation.
 */
export type SatelliteSet = readonly SatelliteId[];

/** Everything the score function needs to value a planet. */
export interface Holdings {
  buildings: BuildingLevels;
  instruments: InstrumentLevels;
  satellites: SatelliteSet;
  fleet: Fleet;
  ground: Fleet;
  alloy: number;
  crystal: number;
  deuterium: number;
}

/** Running positive and negative transfers behind the zero-sum Dominion ladder. */
export interface Ledger {
  taken: number;
  lost: number;
}
