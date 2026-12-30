import { BOOST_PACES, COSMETIC_IDS, COSMETIC_CATEGORIES, MOBILE_HULLS, SHIP_SKIN_IDS, STARTER_FEATURES, isMissionPace, honorBenefits, VACATION_BLOCK_REASONS, type ShipCosmeticEquipment } from '@astera/rules';
import { z } from 'zod';
import { vesselSchema, vesselStandingSchema } from './starterSchemas.js';
import { tolerantList } from './tolerantList.js';
import { SHIP_CLASSES } from '@astera/rules/arena/ui';
import { COMMANDER_HULLS, SHIP_TYPES } from '@astera/rules/base2d';
import { FORMATIONS } from '@astera/rules/siege2d';
import { CHAT_LANGUAGES, COUNTRY_CODES, FAULT_KINDS, PLANET_SKIN_IDS, REACTION_EMOJIS, VESSEL_LOOKS } from '@astera/rules';
import type {
  BuildQueueId,
  BuildingId,
  ClarityState,
  FleetStatus,
  Grade,
  HullId,
  InstrumentId,
  MassClass,
  ResearchProjectId,
  Resources,
  SatelliteId,
} from '@astera/rules';

/**
 * The API boundary.
 *
 * The server is ours, but its responses are still input: parsed here, typed from
 * here on, and never cast. A shape that drifts fails loudly at the edge instead of
 * quietly rendering `undefined` in the middle of a battle report.
 */

/** Compile-time proof that a Zod enum still spells the same union as the rules. */
type Exact<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;

/** Dominion is persisted and transferred as an exact JavaScript-safe integer. */
const dominionInteger = z.number().int().safe();
/** F2: the clan tag's colour by clan level (L3 bronze · L6 silver · L10 gold); the level stays private. */
export const clanTagTierSchema = z.enum(['BRONZE', 'SILVER', 'GOLD']);
export type ClanTagTier = z.infer<typeof clanTagTierSchema>;
const publicClanIdentity = z.object({
  id: z.string(), name: z.string(), tag: z.string(), tier: clanTagTierSchema.nullable().optional(),
});

const honorBenefitsPositiveTuple = z.tuple([dominionInteger.positive(), dominionInteger.positive()]).readonly();
const honorBenefitsNegativeV1 = z.tuple([dominionInteger.positive(), dominionInteger.positive()]).readonly();
const honorBenefitsNegativeV2 = z.tuple([
  dominionInteger.positive(), dominionInteger.positive(),
  dominionInteger.positive(), dominionInteger.positive(),
]).readonly();
export const honorBenefitsSchema = z.object({
  version: z.union([z.literal(1), z.literal(2)]),
  score: dominionInteger,
  thresholds: z.object({
    positive: honorBenefitsPositiveTuple,
    negative: z.union([honorBenefitsNegativeV1, honorBenefitsNegativeV2]),
  }),
  tier: z.union([z.literal(-4), z.literal(-3), z.literal(-2), z.literal(-1), z.literal(0), z.literal(1), z.literal(2)]),
  repairPct: z.union([z.literal(-10), z.literal(-5), z.literal(0), z.literal(5), z.literal(10)]),
  convoyPct: z.union([z.literal(-30), z.literal(-15), z.literal(0), z.literal(15), z.literal(30)]),
  tradePct: z.union([z.literal(0), z.literal(7), z.literal(14)]),
  fuelPct: z.union([z.literal(0), z.literal(25)]).optional().default(0),
  productionPct: z.union([z.literal(0), z.literal(-25)]).optional().default(0),
}).refine(value => {
  if (value.version === 1 && value.thresholds.negative.length !== 2) return false;
  if (value.version === 2 && value.thresholds.negative.length !== 4) return false;
  // Zod still runs refinements after a numeric check marks an object dirty.
  // Refuse malformed integers here before calling the exact arithmetic rules.
  if (![value.score, ...value.thresholds.positive, ...value.thresholds.negative].every(Number.isSafeInteger)) return false;
  for (const list of [value.thresholds.positive, value.thresholds.negative]) {
    if (list[0] <= 0) return false;
    for (let i = 1; i < list.length; i++) if (list[i]! <= list[i - 1]!) return false;
  }
  const expected = honorBenefits(value.score, value.thresholds);
  return expected.tier === value.tier && expected.repairPct === value.repairPct
    && expected.convoyPct === value.convoyPct && expected.tradePct === value.tradePct
    && expected.fuelPct === value.fuelPct && expected.productionPct === value.productionPct;
}, 'Honor economic quote does not match its frozen program');
export type HonorBenefitsView = z.infer<typeof honorBenefitsSchema>;
const honorReceipt = z.object({ delta: dominionInteger, reason: z.enum([
  'COMBAT', 'TACTICAL', 'WEAK_TARGET', 'ATTACK_LOSS', 'NO_GAIN', 'RELATED', 'INELIGIBLE', 'TARGET_CHANGED', 'PARTICIPANT_JOINED_LATE', 'SHARED_SIDE',
]), breakdown: z.object({ teamDelta: dominionInteger, rawTeamDelta: dominionInteger,
  participants: z.number().int().nonnegative(), contributionPpm: z.number().int().min(0).max(1_000_000),
  militaryDamage: dominionInteger.nonnegative(), permanentLoss: dominionInteger.nonnegative(),
  weakTargetDebit: z.boolean().optional(), sharedPositiveBlocked: z.boolean().optional(), tactical: z.boolean().optional(),
  repeatRaid: z.literal(true).optional(),
  militaryReturn: z.enum(['NONE', 'HALF', 'FULL']).optional() }).optional() });
export { honorReceipt as honorReceiptSchema };
export type HonorReceipt = z.infer<typeof honorReceipt>;
export const honorTargetSchema = z.union([
  z.object({ enabled: z.literal(false) }),
  z.object({ enabled: z.literal(true), eligible: z.literal(false) }),
  z.object({ enabled: z.literal(true), eligible: z.literal(true), kind: z.enum(['PEER', 'UPPER', 'WEAK']),
    topTierPeer: z.boolean().optional(),
    militaryReturn: z.enum(['NONE', 'HALF', 'FULL']), related: z.boolean(), repeated: z.boolean(), retaliation: z.boolean(),
    /** A raid on this commander inside the last day, or one on its way: going again is bullying. */
    repeatRaid: z.boolean().optional(),
    priorWeakCount: z.number().int().nonnegative().optional(),
    weakMultiplier: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    soloCredit: z.boolean().optional(), retaliationLootPercent: z.union([z.literal(20), z.literal(40)]).optional() }),
]);
export type HonorTarget = z.infer<typeof honorTargetSchema>;
export const countryCode = z.enum(COUNTRY_CODES);

export const hullId = z.enum([
  'DART', 'PIKE', 'RAMPART', 'WARDEN', 'COURIER',
  'VIPER', 'TALON', 'STRONGHOLD', 'SENTINEL', 'WAYFARER',
  'TEMPEST', 'BALLISTA', 'LEVIATHAN', 'PRAETORIAN', 'ATLAS', 'NULLIFIER',
  'GARBAGE_COLLECTOR',
  'CATACLYSM', 'CORSAIR', 'CITADEL', 'PALADIN', 'ARGOSY',
  'BASTION', 'HARPOON', 'THORN', 'PROSPECTOR',
  'SHIELD', 'SNIPER', 'ASSASSIN', 'SWARM', 'BOMBER', 'REPAIR', 'VORTEX', 'EMP',
  'BULWARK', 'SHREDDER', 'HUNTER', 'GUARDIAN', 'LANCER', 'HOOK', 'MIRROR', 'COLOSSUS',
]);
export const buildingId = z.enum([
  'CORE', 'REFINERY', 'EXTRACTOR', 'VAULT', 'SHIPYARD', 'DEUTERIUM_PLANT', 'HANGAR',
]);
/**
 * TWO ID SPACES, BECAUSE THEY ARE TWO KINDS OF THING. D25.
 *
 * Instruments are on the ground and carry levels; satellites take an orbit slot
 * and are bought once. They were one enum of five, and every screen that read it
 * had to know which of the five behaved which way.
 */
export const instrumentId = z.enum(['TELESCOPE', 'RADAR', 'AEGIS', 'VEIL']);
export const satelliteId = z.enum(['FOUNDRY', 'UPLINK', 'DERRICK', 'BEACON']);
export const fleetStatus = z.enum(['HOME', 'AWAY', 'UNKNOWN']);
/** All a stranger is entitled to know about a craft in transit. D123. */
export const massClass = z.enum(['LIGHT', 'MEDIUM', 'HEAVY']);
export const clarityState = z.enum(['FULL', 'CLEAR', 'INTERMITTENT', 'DEGRADED', 'BLIND']);
export const grade = z.enum(['DECISIVE', 'PARTIAL', 'REPELLED']);
export const pvpBalanceSchema = z.object({
  lootDecisive: z.number().finite().min(0).max(1),
  lootPartial: z.number().finite().min(0).max(1),
  lootBufferShare: z.number().finite().min(0).max(1),
  recoveryLossHours: z.number().finite().nonnegative(),
  recoveryLookbackHours: z.number().finite().nonnegative(),
  recoveryShieldHours: z.number().finite().positive(),
});
export const researchProjectId = z.enum([
  'ISOTOPE_SPECTROMETRY', 'DENSE_FUEL_CELLS', 'GRAVITIC_CHARGES',
  'DEUTERIUM_SYNTHESIS', 'YARD_AUTOMATION', 'PROSPECTOR_HOLDS', 'CARGO_HOLDS',
  'STARSHIP_ENGINEERING', 'SHIP_POWER', 'SHIP_ARMOR', 'SHIP_PROPULSION',
  'EMPLACEMENT_DOCTRINE', 'INTERCEPTION_GRID', 'STRATEGIC_STOCKPILE',
  'AI_ROBOTS', 'INDUSTRIAL', 'RADIATION_SHIELDING', 'SHIP_SHIELDS', 'LUNAR_CAPTURE',
]);

// If any of these stop compiling, the rules changed and this file has not.
const _hull: Exact<z.infer<typeof hullId>, HullId> = true;
const _building: Exact<z.infer<typeof buildingId>, BuildingId> = true;
const _instrument: Exact<z.infer<typeof instrumentId>, InstrumentId> = true;
const _satellite: Exact<z.infer<typeof satelliteId>, SatelliteId> = true;
const _status: Exact<z.infer<typeof fleetStatus>, FleetStatus> = true;
const _mass: Exact<z.infer<typeof massClass>, MassClass> = true;
const _clarity: Exact<z.infer<typeof clarityState>, ClarityState> = true;
const _grade: Exact<z.infer<typeof grade>, Grade> = true;
const _research: Exact<z.infer<typeof researchProjectId>, ResearchProjectId> = true;
void [
  _hull, _building, _instrument, _satellite,
  _status, _mass, _clarity, _grade, _research,
];

const fleet = z.record(hullId, z.number());

/**
 * WHAT THE DEFENDING SHIPS DID ON A RAID, AS EACH SIDE IS TOLD IT. Taktik geri çekilme.
 *
 * `ESCAPED` carries `ships` and `fuel` on the defender's copy and neither on the
 * raider's, who watched the line empty and learned nothing about it — one variant with
 * two optional fields rather than two variants, which TypeScript would fold into one.
 * `STRANDED` is only ever the defender's.
 */
const fleetEscapeRecord = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('ESCAPED'),
    ships: fleet.optional(),
    fuel: z.number().int().nonnegative().optional(),
    /** F1: the clanmates' waves that lifted with the host's line, for free. The defender's copy only. */
    support: z.array(z.object({ stackId: z.string(), ships: fleet })).optional(),
  }),
  z.object({
    kind: z.literal('STRANDED'),
    ships: fleet,
    fuel: z.number().int().nonnegative(),
    available: z.number().int().nonnegative(),
  }),
]);
const techLevels = z.record(researchProjectId, z.number().int().nonnegative());
const vec3 = z.object({ x: z.number(), y: z.number(), z: z.number() });
/** Where a probe battery hit a probe, on its approach, in game units (2026-11-24). */
const shotPoint = vec3;
const resources = z.object({ alloy: z.number(), crystal: z.number(), deuterium: z.number() });
export const unknownSignalOutcomeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('RESOURCES'), loot: resources }),
  z.object({ kind: z.literal('ENERGY'), hours: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]) }),
  z.object({ kind: z.literal('DERELICT'), hull: hullId, damageBp: z.number().int().min(2000).max(6000) }),
  z.object({ kind: z.literal('PIRATES') }),
  z.object({ kind: z.literal('SKIN'), cosmeticId: z.enum(COSMETIC_IDS) }),
]);
export const unknownSignalSchema = z.object({
  id: z.string().uuid(), at: vec3, status: z.enum(['open', 'outbound', 'returning', 'done', 'expired', 'recalled', 'lost']),
  appearedAt: z.coerce.date(), expiresAt: z.coerce.date(), originPlanetId: z.string().uuid().nullable(), origin: vec3.nullable(),
  fleet: fleet.nullable(), damage: z.array(z.object({ hull: hullId, count: z.number().int().positive(), damageBp: z.number().int().min(0).max(9999),
    remainderBp: z.number().finite().min(0).lt(1).optional() })).nullable(),
  departAt: z.coerce.date().nullable(), arriveAt: z.coerce.date().nullable(),
  returnDepartAt: z.coerce.date().nullable(), returnAt: z.coerce.date().nullable(), recalledAt: z.coerce.date().nullable(),
  outcome: unknownSignalOutcomeSchema.nullable(), deliveredAt: z.coerce.date().nullable(),
  /** A first game's first signal: the roll holds no pirates. */
  pirateFree: z.boolean(),
});
export const unknownSignalsSchema = z.object({ signals: z.array(unknownSignalSchema), tier: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  radar: z.object({ capitalPlanetId: z.string().uuid(), at: vec3, level: z.number().int().nonnegative(), range: z.number().positive() }).nullable().optional() });
export const unknownSignalDetailsSchema = z.object({ signal: unknownSignalSchema });
export type UnknownSignalView = z.infer<typeof unknownSignalSchema>;
export const unknownSignalLaunchSchema = z.object({ signalId: z.string().uuid(), arriveAt: z.coerce.date(), fuel: z.number().nonnegative() });
export const unknownSignalRecallSchema = z.object({ signalId: z.string().uuid(), returnAt: z.coerce.date().nullable() });
const band = z.object({ low: z.number(), high: z.number() });

/** A whole-unit range holding the truth: a share in percents, or a research level. */
const readingRange = z.object({ low: z.number(), high: z.number() });

/**
 * THE SHAPE OF A WALL, AS A PROBE READ IT. D199. The rules' `ClassReading`, parsed:
 * `RANGES` since combat v3 (each class's share as a range), the older steps on reports
 * written before it.
 */
const classReading = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('NONE') }),
  z.object({
    kind: z.literal('RANGES'),
    shares: z.object({ SKIRMISHER: readingRange, BULWARK: readingRange, LANCE: readingRange }),
  }),
  z.object({ kind: z.literal('UNREAD') }),
  z.object({ kind: z.literal('EVEN') }),
  z.object({ kind: z.literal('DOMINANT'), cls: z.enum(['SKIRMISHER', 'BULWARK', 'LANCE']) }),
  z.object({
    kind: z.literal('SHARES'),
    shares: z.object({ SKIRMISHER: z.number(), BULWARK: z.number(), LANCE: z.number() }),
  }),
]);

const timedConstructionOrder = z.object({
  id: z.string(),
  queue: z.literal('CONSTRUCTION'),
  slot: z.number().int().min(0),
  /** `MOON` (Ay S8): a Common moon built on this line; its subject is the rarity. */
  kind: z.enum(['BUILDING', 'INSTRUMENT', 'SATELLITE', 'RESEARCH', 'MOON']),
  subject: z.string(),
  count: z.number().int().min(1),
  startedAt: z.coerce.date(),
  finishesAt: z.coerce.date(),
  pausedAt: z.coerce.date().optional(),
  cost: resources,
});

const timedYardOrder = z.object({
  id: z.string(),
  queue: z.literal('YARD'),
  slot: z.number().int().min(0),
  kind: z.literal('HULL'),
  subject: z.string(),
  count: z.number().int().min(1),
  startedAt: z.coerce.date(),
  finishesAt: z.coerce.date(),
  pausedAt: z.coerce.date().optional(),
  cost: resources,
});

/** A Repair Station job (Kalıcı gemi hasarı): one hull, or `ALL` for a mixed "repair all". */
const timedRepairOrder = z.object({
  id: z.string(),
  queue: z.literal('REPAIR'),
  slot: z.number().int().min(0),
  kind: z.literal('REPAIR'),
  subject: z.string(),
  count: z.number().int().min(1),
  startedAt: z.coerce.date(),
  finishesAt: z.coerce.date(),
  pausedAt: z.coerce.date().optional(),
  cost: resources,
});

const timedResearchOrder = z.object({
  id: z.string(),
  slot: z.number().int().min(0),
  projectId: researchProjectId,
  level: z.number().int().min(1),
  startedAt: z.coerce.date(),
  finishesAt: z.coerce.date(),
  pausedAt: z.coerce.date().optional(),
  cost: resources,
});

/**
 * A pre-account rehearsal can stage a commitment but cannot name its server time.
 * The explicit discriminator keeps ordinary API payloads on the timed branch.
 */
const stagedConstructionOrder = timedConstructionOrder.omit({
  startedAt: true,
  finishesAt: true,
}).extend({
  staged: z.literal(true),
  startedAt: z.undefined().optional(),
  finishesAt: z.undefined().optional(),
});

const stagedYardOrder = timedYardOrder.omit({
  startedAt: true,
  finishesAt: true,
}).extend({
  staged: z.literal(true),
  startedAt: z.undefined().optional(),
  finishesAt: z.undefined().optional(),
});

/* ── identity ───────────────────────────────────────────────── */

export const sessionSchema = z.object({
  accountId: z.string(),
  /** Folded to lower case server-side; this is the key, not the label. */
  username: z.string(),
  displayName: z.string(),
  country: countryCode,
  accessToken: z.string(),
  /** Owner-only; optional so sessions from older servers remain readable. */
  loginEmail: z.string().email().optional(),
});

/**
 * Who the caller is AND where they stand, in one answer.
 *
 * The placement is what decides which screen opens: a commander with a planet goes
 * to their galaxy, one without goes to the server list. Asking twice would show
 * the wrong screen for a frame.
 */
export const seasonResultSchema = z.object({
  seasonId: z.string(),
  accountId: z.string(),
  finalRank: z.number(),
  dominion: dominionInteger,
  honorScore: dominionInteger.nullish(),
  honorRank: z.number().int().positive().nullish(),
  damageDealt: z.number(),
  damageTaken: z.number(),
  rivalName: z.string().nullable(),
  biggestRaid: z.number(),
  title: z.string(),
  recap: z.object({
    commanderName: z.string(),
    planetName: z.string(),
    battles: z.number(),
    attacks: z.number(),
    defences: z.number(),
    rival: z.object({ commanderName: z.string(), battles: z.number() }).nullable(),
    biggestRaid: z.object({ value: z.number(), opponentName: z.string() }).nullable(),
    /** F2 E3: battles stood in a clanmate's line, and how many of them held; absent if none. */
    support: z.object({ stood: z.number().int().nonnegative(), held: z.number().int().nonnegative() }).optional(),
    /** Final seasonal clan identity. Power is wiped; this story survives. D114. */
    clan: z.object({
      name: z.string(),
      tag: z.string(),
      finalRank: z.number().int().positive(),
      dominion: dominionInteger,
      topThree: z.boolean(),
    }).nullable().optional(),
  }),
  createdAt: z.coerce.date(),
});

export const historicalSeasonResultSchema = seasonResultSchema.extend({
  shard: z.string(),
  shardName: z.string(),
});

const archivedSeasonStatus = z.enum(['frozen', 'wiped']);
const archiveCycleStatus = z.enum(['live', 'frozen', 'wiped']);
const archiveGalaxyStatus = z.enum(['pending', 'live', 'frozen', 'wiped']);

const archivedSeasonContext = z.object({
  seasonId: z.string().uuid(),
  ordinal: z.number().int().positive(),
  shard: z.string(),
  shardName: z.string(),
  status: archivedSeasonStatus,
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  closedAt: z.coerce.date().nullable().optional(),
  endReason: z.enum(['SCHEDULED_END', 'FORCED_WIPE']).nullable().optional(),
});

export const seasonArchiveSchema = z.object({
  cycles: z.array(z.object({
    ordinal: z.number().int().positive(),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    status: archiveCycleStatus,
    galaxies: z.array(z.object({
      seasonId: z.string().uuid(),
      shard: z.string(),
      shardName: z.string(),
      status: archiveGalaxyStatus,
    })),
  })),
  nextCursor: z.number().int().positive().nullable(),
});

export const seasonArchiveLeaderboardSchema = z.object({
  season: archivedSeasonContext,
  record: z.object({
    version: z.literal(1),
    champion: z.object({
      commanderName: z.string(),
      dominion: dominionInteger,
    }).nullable(),
    clanPodium: z.array(z.object({
      rank: z.number().int().positive(),
      name: z.string(),
      tag: z.string(),
      dominion: dominionInteger,
    })).max(3),
    biggestBattle: z.object({
      attackerName: z.string(),
      defenderName: z.string(),
      planetName: z.string(),
      totalLossValue: z.number().nonnegative(),
      occurredAt: z.coerce.date(),
    }).nullable(),
    sharpestDominionSwing: z.object({
      attackerName: z.string(),
      defenderName: z.string(),
      amount: dominionInteger,
      occurredAt: z.coerce.date(),
    }).nullable(),
    mostContestedWorld: z.object({
      planetName: z.string(),
      events: z.number().int().positive(),
    }).nullable(),
  }).nullable(),
  ladder: z.array(z.object({
    resultId: z.string().uuid(),
    rank: z.number().int().positive(),
    commanderName: z.string(),
    country: countryCode,
    dominion: dominionInteger,
    honorScore: dominionInteger.nullish(),
    honorRank: z.number().int().positive().nullish(),
    title: z.string(),
    self: z.boolean(),
    reward: z.null(),
  })),
});

const seasonStatsResources = resources.extend({
  alloy: z.number().nonnegative(),
  crystal: z.number().nonnegative(),
  deuterium: z.number().nonnegative(),
});

const seasonStatsSnapshotSchema = z.object({
  version: z.literal(1),
  coverage: z.object({
    kind: z.literal('partial'),
    reason: z.literal('TELEMETRY_CUTOVER'),
  }).optional(),
  competition: z.object({
    battles: z.number().int().nonnegative(),
    attacks: z.number().int().nonnegative(),
    defences: z.number().int().nonnegative(),
    damageDealt: z.number().nonnegative(),
    damageTaken: z.number().nonnegative(),
    playerLoot: seasonStatsResources,
    shipsBuilt: z.number().int().nonnegative(),
    shipsLost: z.number().int().nonnegative(),
    shipsBuiltByHull: fleet,
    shipsLostByHull: fleet,
  }),
  economy: z.object({
    produced: seasonStatsResources,
    productiveSeconds: z.number().nonnegative(),
  }),
  exploration: z.object({
    asteroidRuns: z.number().int().nonnegative(),
    asteroidMined: seasonStatsResources,
    convoyAttempts: z.number().int().nonnegative(),
    convoySuccesses: z.number().int().nonnegative(),
    convoyDelivered: seasonStatsResources,
  }),
});

const seasonStatsAveragesSchema = z.object({
  cohortSize: z.number().int().positive(),
  competition: seasonStatsSnapshotSchema.shape.competition.omit({
    shipsBuiltByHull: true,
    shipsLostByHull: true,
  }).extend({
    battles: z.number().nonnegative(),
    attacks: z.number().nonnegative(),
    defences: z.number().nonnegative(),
    shipsBuilt: z.number().nonnegative(),
    shipsLost: z.number().nonnegative(),
  }),
  economy: seasonStatsSnapshotSchema.shape.economy,
  exploration: seasonStatsSnapshotSchema.shape.exploration.extend({
    asteroidRuns: z.number().nonnegative(),
    convoyAttempts: z.number().nonnegative(),
    convoySuccesses: z.number().nonnegative(),
  }),
});

const careerSeasonSchema = archivedSeasonContext.extend({
  resultId: z.string().uuid(),
  commanderName: z.string(),
  rank: z.number().int().positive(),
  dominion: dominionInteger,
  honorScore: dominionInteger.nullish(),
  honorRank: z.number().int().positive().nullish(),
  title: z.string(),
  statsAvailable: z.boolean(),
});

const legacyCompetitionSchema = z.object({
  battles: z.number().nonnegative(),
  attacks: z.number().nonnegative(),
  defences: z.number().nonnegative(),
  damageDealt: z.number().nonnegative(),
  damageTaken: z.number().nonnegative(),
});

export const seasonCommanderProfileSchema = z.object({
  selected: archivedSeasonContext.extend({
    resultId: z.string().uuid(),
    commanderName: z.string(),
    country: countryCode,
    planetName: z.string(),
    rank: z.number().int().positive(),
    /** The field this rank was taken from, so a position can be stated. */
    commanders: z.number().int().nonnegative().optional(),
    dominion: dominionInteger,
    honorScore: dominionInteger.nullish(),
    honorRank: z.number().int().positive().nullish(),
    honorCommanders: z.number().int().nonnegative().optional(),
    title: z.string(),
    recap: seasonResultSchema.shape.recap,
    legacyStats: z.object({ competition: legacyCompetitionSchema }).optional(),
    legacyAverages: z.object({
      cohortSize: z.number().int().positive(),
      competition: legacyCompetitionSchema,
    }).nullable().optional(),
    stats: seasonStatsSnapshotSchema.nullable(),
    averages: seasonStatsAveragesSchema.nullable(),
    reward: z.null(),
  }),
  career: z.object({
    completedSeasons: z.number().int().nonnegative(),
    bestRank: z.number().int().positive().nullable(),
    championships: z.number().int().nonnegative(),
    podiums: z.number().int().nonnegative(),
    topTen: z.number().int().nonnegative(),
    competitionTotals: legacyCompetitionSchema.extend({
      seasonsCovered: z.number().int().nonnegative(),
    }),
    totals: z.object({
      seasonsCovered: z.number().int().positive(),
      partialSeasons: z.number().int().nonnegative(),
      stats: seasonStatsSnapshotSchema,
    }).nullable(),
    seasons: z.array(careerSeasonSchema),
  }),
});

export const meSchema = z.object({
  accountId: z.string(),
  username: z.string(),
  displayName: z.string(),
  country: countryCode,
  /** Older servers do not know the operations panel and safely default to no access. */
  isAdmin: z.boolean().default(false),
  /** "I don't need the guide", kept on the account (plan F3); an older server knows nothing of it. */
  starterGuideOff: z.boolean().default(false),
  placement: z
    .object({ shard: z.string(), shardName: z.string(), planetName: z.string() })
    .nullable(),
  /** Added after D85; an older server still opens a session without it. */
  latestResult: historicalSeasonResultSchema.nullable().optional(),
  /** A colony ship still in the starter galaxy. Absent on a server that predates ships. */
  vessel: vesselStandingSchema.nullable().optional(),
  /** This account may take a ship: nothing played yet, and the door is open. */
  starterEligible: z.boolean().optional(),
});

export const countryUpdatedSchema = z.object({ country: countryCode });
export const starterGuideSchema = z.object({ off: z.boolean() });

/* ── the galaxies you can choose between ────────────────────── */

export const serverStatus = z.enum(['open', 'full', 'locked', 'closed']);

export const serverSchema = z.object({
  code: z.string(),
  name: z.string(),
  ordinal: z.number(),
  planets: z.number(),
  capacity: z.number(),
  online: z.number(),
  status: serverStatus,
  endsAt: z.coerce.date().nullable(),
  yours: z.boolean(),
});

export const serverListSchema = z.object({
  servers: z.array(serverSchema),
  placement: z.object({ shard: z.string(), name: z.string() }).nullable(),
});

const seasonRewardReceipt = z.object({ ranking: z.enum(['DOMINION', 'HONOR']).default('DOMINION'),
  sourceSeasonId: z.string(), displayRank: z.number().int().positive(), rewardPlace: z.number().int().min(1).max(10),
  programVersion: z.number().int().positive(), alloy: dominionInteger.nonnegative(),
  crystal: dominionInteger.nonnegative(), deuterium: dominionInteger.nonnegative() });
export type SeasonRewardReceipt = z.infer<typeof seasonRewardReceipt>;

export const placementSchema = z.object({
  seasonReward: seasonRewardReceipt.nullish(),
  shard: z.string(),
  shardName: z.string(),
  seasonId: z.string(),
  playerId: z.string(),
  planetId: z.string(),
  planetName: z.string(),
  slotIndex: z.number(),
});

export const okSchema = z.object({ ok: z.boolean() });

export const seasonSchema = z.object({
  honorSoloCredit: z.boolean().optional(),
  seasonReward: seasonRewardReceipt.nullish(),
  seasonId: z.string(),
  /** Last season's top eight, index N − 1 naming monument N (2026-10-10). Older servers omit it. */
  monumentHonorees: z.array(z.string().nullable()).optional(),
  shard: z.string(),
  /** Added after the first season payload; old servers remain readable. */
  shardName: z.string().optional(),
  /** Public galaxy generation identity. Private asteroid schedules use a server-only key. */
  seed: z.number(),
  status: z.string(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  playerCap: z.number(),
  /**
   * The rule set this season was dealt. Optional so a client one deploy ahead of the
   * server still parses; read through `fleetEscapeApplies` and its siblings, never
   * compared by hand.
   */
  rulesetVersion: z.number().int().positive().optional(),
  /** Feature flags advertised by the galaxy; optional for rolling deploys. */
  /** Ay and Asteryum (plan 2026-11-24): an older server sends no `synthesis`, which is "not here". */
  features: z.object({ moons: z.boolean(), synthesis: z.boolean().default(false) }).optional(),
  players: z.number(),
  /**
   * Commanders whose last authenticated request was inside the online window.
   *
   * Optional so a client one deploy ahead of the server still parses — the same
   * rule every added field follows here.
   */
  online: z.number().optional(),
  /**
   * Distinct commanders seen in this galaxy over `SERVERS.dayWindowMinutes`.
   *
   * Optional for the same rolling-deploy reason as `online`, and read the same
   * way: absent means "this server does not say", never zero.
   */
  onlineToday: z.number().optional(),
  /**
   * WHAT THE TOP TEN WIN NEXT SEASON, read from the cycle's own frozen program.
   *
   * Optional and nullable for two different reasons, and both matter: OPTIONAL
   * because a server one deploy behind does not send it, NULL because a cycle
   * opened before the program was activated genuinely promises nothing. A client
   * that showed a table in either case would be inventing an offer.
   */
  seasonRewards: z
    .object({
      version: z.number().int().positive(),
      minimumDominion: z.number(),
      tiers: z.array(z.object({
        place: z.number().int().positive(),
        alloy: z.number().nonnegative(),
        crystal: z.number().nonnegative(),
        deuterium: z.number().nonnegative(),
      })),
    })
    .nullable()
    .optional(),
  result: seasonResultSchema.nullable().optional(),
  /**
   * THE COMMANDERS THIS ONE IS WATCHING — up to `RIVAL.max`, each in its own slot.
   * D183.
   *
   * It was one planet id and one commander id (D91 · D97), and the ceiling went to
   * five on the owner's instruction. The SLOT is the load-bearing field: the disc
   * draws a mark's colour from it, so it is stored rather than read off a position
   * in this array — a mark that changed colour because an unrelated one was cleared
   * would be a different bookmark every time the list moved.
   *
   * `.default([])` so a client ahead of its server reads an empty disc rather than
   * failing the season payload, which also carries the clock and the population.
   */
  rivals: z.array(z.object({
    planetId: z.string(),
    playerId: z.string(),
    slot: z.number().int().nonnegative(),
  })).default([]),
  /**
   * WHEN THIS COMMANDER'S OWN RAID IMMUNITY ENDS — null when they have none.
   * D183 · 2026-09-14.
   *
   * Read by the launch surface, which has to say what a raid COSTS before it is
   * pressed: firing gives the shield up, once, and a position spent without being
   * offered is one the player did not choose to spend.
   *
   * IT IS THE LATER OF THE TWO SHIELDS since the recovery window shipped, composed
   * server-side by `effectiveAttackProtection`, because both are spent by the same
   * launch and both refuse the same raid. `shieldKind` says WHICH, so the HUD and
   * the confirmation can name what is being given up — the first day never comes
   * back, a recovery window can be earned again, and telling a player the wrong one
   * misprices the decision.
   *
   * `.nullish()` on both so a client ahead of its server simply shows no warning
   * rather than failing the season payload, which also carries the clock.
   */
  shieldUntil: z.coerce.date().nullish().transform((at) => at ?? null),
  shieldKind: z.enum(['NEWCOMER', 'RECOVERY']).nullish().transform((kind) => kind ?? null),
});

/**
 * THE SIX NUMBERS THAT MAKE ONE ORBIT, AND THE SAME SIX A DISCOVERED ROCK CARRIES.
 *
 * Given these, the client runs the shared `interceptOrbit` the server runs, which
 * is what stops the launch screen and the server disagreeing about the minute a
 * convoy meets the merchant.
 */
const galaxyOrbitSchema = z.object({
  radius: z.number().positive(),
  period: z.number().positive(),
  phase: z.number(),
  inclination: z.number(),
  ascendingNode: z.number(),
  speed: z.number().positive(),
});

/**
 * WHOLE NUMBERS, AND THE ARITHMETIC IS WHY. D183.
 *
 * The split's step comes from `leadStride`, which divides the cheap price by
 * `gcd(dear, cheap)` — and a greatest common divisor of two fractions is not a
 * number anybody should reason about. A rate of 1.5 would snap the split onto
 * positions that leave a remainder, quietly reintroducing the scrap the whole
 * mechanism exists to prevent.
 *
 * `TRADE.rate` is authored as whole numbers and an occurrence freezes what it was
 * dealt, so a fraction cannot reach here today. `.int()` is what keeps that true
 * after somebody edits the table: the boundary states the requirement rather than
 * the arithmetic assuming it.
 */
export const tradeRateSchema = z.object({
  alloy: z.number().int().positive(),
  crystal: z.number().int().positive(),
  deuterium: z.number().int().positive(),
});

const activeGalaxyEventSchema = z.discriminatedUnion('kind', [
  z.object({
    id: z.string().uuid(),
    kind: z.literal('ASTEROID_SHOWER'),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    asteroidSpawnMultiplier: z.number().gt(1),
  }),
  /**
   * Ticaret Gemisi. D156. Unlike a pirate, whose elements ARE its route and stay
   * server-private (D150), the merchant is an announced public moment and the disc
   * may draw its whole circle — but only while it is actually there.
   */
  z.object({
    id: z.string().uuid(),
    kind: z.literal('TRADE_SHIP'),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    rate: tradeRateSchema,
    /** Minutes since season start — the clock `orbit` is evaluated on. */
    appearsAtMinute: z.number(),
    expiresAtMinute: z.number(),
    orbit: galaxyOrbitSchema,
  }),
  z.object({
    id: z.string().uuid(),
    kind: z.literal('INTERGALACTIC_CONVOY'),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    appearsAtMinute: z.number(),
    expiresAtMinute: z.number(),
    route: z.object({
      from: vec3,
      to: vec3,
      velocity: vec3,
      speed: z.number().positive(),
    }),
    visual: z.object({ formationVersion: z.literal(1) }),
    rewardPolicy: z.object({
      resourceCapHours: z.number().positive(),
      fullRewardForceRatio: z.number().positive(),
      shipDropFullFirepower: z.number().positive(),
      shipDropChanceAtFullQuality: z.number().min(0).max(1),
      maxAwardedShips: z.number().int().positive(),
    }),
  }),
  /** Asteryum Fırtınası (plan 2026-11-24 §3.2): a window; the Yarık field is the whole effect. */
  z.object({
    id: z.string().uuid(),
    kind: z.literal('ASTERIUM_STORM'),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
  }),
  /** Yarık Saati (owner 2026-11-27): an hour the Yarık is open, without Asteryum; the window is the whole effect. */
  z.object({
    id: z.string().uuid(),
    kind: z.literal('RIFT_HOUR'),
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
  }),
]);

const knownGalaxyEventKinds: ReadonlySet<string> = new Set(
  activeGalaxyEventSchema.options.map((option) => option.shape.kind.value),
);

/**
 * FORWARD-COMPATIBLE ON PURPOSE, AND THAT IS ALSO ITS ONE HAZARD.
 *
 * An unknown kind is dropped so a server that learns a new public event never
 * blanks the chip on an older client. The cost is that a kind the server publishes
 * correctly and this file has not been taught simply never appears, with no error
 * anywhere — which is exactly what happened while `activeGalaxyEventsSchema` knew
 * only `ASTEROID_SHOWER`: a live trade ship arrived on every response and was
 * silently discarded. `contract.test.ts` now parses this route with a live
 * merchant on it so the drop can never be the reason a kind is missing again.
 */
export const activeGalaxyEventsSchema = z.object({
  next: z.object({
    kind: z.enum(['ASTEROID_SHOWER', 'TRADE_SHIP', 'INTERGALACTIC_CONVOY', 'ASTERIUM_STORM', 'RIFT_HOUR']),
    startsAt: z.coerce.date(),
  }).nullable().default(null),
  events: z.array(z.unknown()).transform((rows, context) => rows.flatMap((row, index) => {
    const identity = z.object({ kind: z.string() }).passthrough().safeParse(row);
    if (!identity.success || !knownGalaxyEventKinds.has(identity.data.kind)) return [];
    const parsed = activeGalaxyEventSchema.safeParse(row);
    if (parsed.success) return [parsed.data];
    for (const issue of parsed.error.issues) {
      context.addIssue({ ...issue, path: [index, ...issue.path] });
    }
    return [];
  })),
});

/** The next planned maintenance window, or none (F0.9). Public. */
export const maintenanceWindowSchema = z.object({
  window: z.object({ startsAt: z.coerce.date(), endsAt: z.coerce.date() }).nullable(),
});

/** The whole set after the press, so the disc never has to work out what changed. */
export const rivalSetSchema = z.object({
  rivals: z.array(z.object({
    planetId: z.string(),
    playerId: z.string(),
    slot: z.number().int().nonnegative(),
  })).default([]),
});

/* ── your planet ────────────────────────────────────────────── */

/** One strategic asset on a world's pad — a Death Star or an interceptor charge. */
const strategicAsset = z.object({
  id: z.string(),
  status: z.enum(['BUILDING', 'PAUSED', 'READY']),
  readyAt: z.coerce.date().nullable(),
  remainingSeconds: z.number().nullable(),
});

const radiationBombAsset = strategicAsset.extend({
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  status: z.enum(['BUILDING', 'PAUSED', 'READY', 'LAUNCHED']),
});

/* ── klan savunma desteği ─────────────────────────────────────── */

/** The posture in effect, exactly. ESCAPE_SUPPORT (both toggles, F1) is new; `posture` keeps the three old ones. */
const defenceStance = z.enum(['ESCAPE', 'SUPPORT', 'HOLD', 'ESCAPE_SUPPORT']);
export type DefenceStance = z.infer<typeof defenceStance>;

export const defencePostureSchema = z.object({
  posture: z.enum(['ESCAPE', 'SUPPORT', 'HOLD']),
  /** Absent from a server before F1, where `posture` is exact. */
  stance: defenceStance.optional(),
  escape: z.boolean(),
  support: z.boolean(),
  supportLocked: z.enum(['NOT_IN_CLAN']).nullable(),
});
export type DefencePostureView = z.infer<typeof defencePostureSchema>;

const supportRoomSchema = z.object({
  used: z.number().nonnegative(),
  reserved: z.number().nonnegative(),
  total: z.number().nonnegative(),
});

export const clanSupportWaveSchema = z.object({
  id: z.string(),
  status: z.enum(['OUTBOUND', 'STATIONED', 'RETURNING', 'HOME', 'LOST']),
  sender: z.object({ playerId: z.string(), name: z.string() }),
  host: z.object({ playerId: z.string(), name: z.string() }),
  originPlanetId: z.string(),
  hostPlanetId: z.string(),
  hostPlanetName: z.string(),
  fleet,
  bulk: z.number().nonnegative(),
  damaged: z.boolean(),
  sentAt: z.coerce.date(),
  arriveAt: z.coerce.date(),
  stationedAt: z.coerce.date().nullable(),
  expiresAt: z.coerce.date().nullable(),
  returnAt: z.coerce.date().nullable(),
  returnReason: z.enum([
    'RECALLED', 'SENT_BACK', 'HOST_CLOSED', 'EXPIRED', 'BAND', 'MEMBERSHIP', 'CONTROL_CHANGED', 'WORLD_CHANGED', 'FREEZE',
  ]).nullable(),
  outOfBand: z.boolean(),
  battles: z.number().int().nonnegative(),
  /** F2 E1: the clan alarm this wave answers; absent from a server before F2. */
  alarmId: z.string().nullable().optional(),
  /** F2 corridor: the soonest live raid on the host world, written beside the wave's landing. */
  raidAt: z.coerce.date().nullable().optional(),
});
export type ClanSupportWave = z.infer<typeof clanSupportWaveSchema>;

export const mySupportSchema = z.object({ waves: z.array(clanSupportWaveSchema) });

/** F2 P6 KATKI DEFTERİ: every current member's season for the clan; members only. */
const ledgerResources = z.object({ alloy: z.number(), crystal: z.number(), deuterium: z.number() });
export const clanLedgerSchema = z.object({
  members: z.array(z.object({
    playerId: z.string(),
    name: z.string(),
    donated: ledgerResources,
    /** Given since the last rung was bought: the purse bar's split by donor. */
    towardNext: ledgerResources,
    supportWaves: z.number().int().nonnegative(),
    supportShips: z.number().int().nonnegative(),
    supportBattles: z.number().int().nonnegative(),
    alarmAnswers: z.number().int().nonnegative(),
    aidSent: z.number().int().nonnegative(),
    jointWar: z.number().int().nonnegative(),
    /** "Son 24 saat": deeds per hour, oldest first, the hour ending at the read last. */
    lastDay: z.array(z.number().int().nonnegative()).length(24),
  })),
});
export type ClanLedger = z.infer<typeof clanLedgerSchema>;

export const clanSupportQuoteSchema = z.object({
  refusals: z.array(z.object({
    code: z.string(),
    message: z.string(),
    params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  })),
  arriveAt: z.coerce.date(),
  travelMinutes: z.number().nonnegative(),
  returnMinutes: z.number().nonnegative(),
  fuel: z.number().nonnegative(),
  bays: z.object({ used: z.number(), total: z.number() }),
  hostRoom: supportRoomSchema.extend({ after: z.number().nonnegative() }),
  band: z.object({ ok: z.boolean(), mine: z.number(), theirs: z.number() }),
  stationUntil: z.coerce.date(),
  seasonClipped: z.boolean(),
  personalHangar: z.object({ used: z.number(), total: z.number() }),
  senderShieldUntil: z.coerce.date().nullable(),
  /** The host colony's loyalty, rounded up; null on a capital. Lost with it at zero (S42). */
  hostLoyalty: z.number().nullable().default(null),
});
export type ClanSupportQuote = z.infer<typeof clanSupportQuoteSchema>;

export const clanSupportWaveAnswerSchema = z.object({ wave: clanSupportWaveSchema });

export const worldBodySchema = z.enum(['PLANET', 'MOON']);
export const moonRaritySchema = z.enum(['COMMON', 'RARE', 'EPIC', 'LEGENDARY']);
export const moonOriginSchema = z.enum(['SEED', 'BUILT', 'BATTLE']);
export const moonMoveKindSchema = z.enum(['HOP_UP', 'HOP_DOWN', 'JUMP']);
export const moonSizeClassSchema = z.enum(['LIGHT', 'MEDIUM', 'HEAVY']);

export const moonMoveSchema = z.object({
  id: z.string(),
  kind: moonMoveKindSchema,
  fromPlanetId: z.string(),
  toPlanetId: z.string(),
  fleet,
  departAt: z.coerce.date(),
  arriveAt: z.coerce.date(),
});

export const planetMoonSchema = z.object({
  rarity: moonRaritySchema,
  origin: moonOriginSchema,
  cracks: z.number().int().nonnegative(),
  crackLimit: z.number().int().positive(),
  lastHitAt: z.coerce.date().nullable(),
  gateReadyAt: z.coerce.date().nullable(),
  closedUntil: z.coerce.date().nullable(),
  visualSeed: z.number().int(),
  fleet,
  fleetDamage: z.array(z.object({
    hull: hullId,
    count: z.number().int().positive(),
    damageBp: z.number().int().min(0).max(9999),
    remainderBp: z.number().finite().min(0).lt(1).optional(),
  })).optional(),
  fleetCombatReady: fleet.optional(),
  dockUsed: z.number().nonnegative(),
  dockCapacity: z.number().nonnegative(),
  dockFree: z.number().nonnegative(),
  scanRange: z.number().nonnegative(),
  scanPierces: z.boolean(),
  /** Where the moon's Asteryum stands (owner 2026-11-25): the client counts on from here with the rules. */
  asterium: z.object({
    syncedAt: z.coerce.date(),
    fraction: z.number().min(0).lt(1),
    produced: z.number().int().nonnegative(),
  }).optional(),
  moves: z.array(moonMoveSchema),
});

/**
 * A probe's moon reading. On the wire it is the server's `ProbeMoonReading`, whose band is `fleet`;
 * the client reads it as `fleetSize` like every other probe band (live bug 2026-11-24: asking the wire
 * for `fleetSize` broke the whole Intel parse at the first probe of a world with a moon).
 */
export const probeMoonSchema = z.object({
  rarity: moonRaritySchema,
  cracks: z.number().int().nonnegative(),
  lastHitAt: z.coerce.date().nullable(),
  closedUntil: z.coerce.date().nullable(),
  gateReadyAt: z.coerce.date().nullable().optional(),
  fleet: z.object({ low: z.number(), high: z.number() }),
  hopping: z.boolean(),
}).transform(({ fleet, gateReadyAt, ...reading }) => ({ ...reading, gateReadyAt: gateReadyAt ?? null, fleetSize: fleet }));

export const galaxyMoonsSchema = z.object({
  list: z.array(z.object({
    planetId: z.string(),
    cracks: z.number().int().nonnegative(),
    lastHitAt: z.coerce.date().nullable(),
    visualSeed: z.number().int(),
  })),
  rarity: z.record(z.string(), moonRaritySchema),
  flashes: z.object({
    arrivals: z.array(z.object({ planetId: z.string(), at: z.coerce.date() })),
    departures: z.array(z.object({
      planetId: z.string(),
      at: z.coerce.date(),
      size: moonSizeClassSchema.optional(),
    })),
  }),
});

export const moonHopSchema = z.object({
  id: z.string(),
  kind: moonMoveKindSchema,
  fleet,
  departAt: z.coerce.date(),
  arriveAt: z.coerce.date(),
});

export const moonJumpSchema = moonHopSchema.extend({
  fuelPaid: z.number().nonnegative(),
});

export const moonScanRowSchema = z.object({
  direction: z.enum(['IN', 'OUT']),
  otherPlanetId: z.string(),
  arriveAt: z.coerce.date(),
  size: moonSizeClassSchema,
});

export const moonScanSchema = z.object({
  id: z.string(),
  scannedAt: z.coerce.date(),
  pierced: z.boolean(),
  rows: z.array(moonScanRowSchema),
});

export const moonScansSchema = z.object({
  scans: z.array(moonScanSchema.extend({
    scannerPlanetId: z.string(),
    targetPlanetId: z.string(),
  })),
});

export const moonRetargetSchema = z.object({
  id: z.string(),
  targetBody: worldBodySchema,
  arriveAt: z.coerce.date(),
});

export type PlanetMoon = z.infer<typeof planetMoonSchema>;
export type GalaxyMoons = z.infer<typeof galaxyMoonsSchema>;
export type ProbeMoon = z.infer<typeof probeMoonSchema>;
export type MoonScanReport = z.infer<typeof moonScansSchema>['scans'][number];

export const planetSchema = z.object({
  /**
   * THE COLONY SHIP THIS VIEW WAS MADE FROM, present only aboard one. One object carries both, so
   * whatever refreshes the world (a command's answer, a stream event) refreshes the ship screen too.
   */
  vessel: vesselSchema.optional(),
  workshopRadiation: z.boolean().optional(),
  planet: z.object({
    id: z.string(),
    /** Economy anchor and ordering of server views; optional for rolling deploys. */
    snapshotAt: z.coerce.date().optional(),
    name: z.string(),
    skinId: z.enum(PLANET_SKIN_IDS).nullable().optional().catch(null),
    kind: z.enum(['CAPITAL', 'COLONY']).optional(),
    position: vec3,
    alloy: z.number(),
    crystal: z.number(),
    deuterium: z.number(),
    alloyCap: z.number(),
    crystalCap: z.number(),
    deuteriumCap: z.number(),
    alloyPerHour: z.number(),
    /** Hardware output before a temporary colony fault; used to state the outage cost. */
    nominalAlloyPerHour: z.number().optional(),
  /** Zero on a world with no refinery, and absent on a server that predates one. */
  deuteriumPerHour: z.number().optional(),
    crystalPerHour: z.number(),
    nominalCrystalPerHour: z.number().optional(),
    nominalDeuteriumPerHour: z.number().optional(),
    /**
     * The works: uncollected production, and the ceiling it stops at. D16.
     *
     * Both are needed here, not just the amount, because the interface has to say
     * "full in 3h 20m" before it can say "FULL — you are throwing away 160/h", and
     * only the second of those is a reason to open the game right now.
     */
    bufferAlloy: z.number(),
    bufferCrystal: z.number(),
    bufferDeuterium: z.number(),
    bufferAlloyCap: z.number(),
    bufferCrystalCap: z.number(),
    bufferDeuteriumCap: z.number(),
    vaultFloor: z.number(),
    vaultProtected: resources,
    vaultCapacity: resources,
    shield: z.number(),
    shieldMax: z.number(),
    shieldPerHour: z.number(),
    shieldRegenAt: z.coerce.date().nullable().optional(),
    radiationProtectionHpPerMinute: z.number().nonnegative().optional(),
    radiationProtectionLevel: z.number().int().nonnegative().optional(),
    radiationProtectionRestoresAt: z.coerce.date().nullable().optional(),
    disruptedUntil: z.coerce.date().nullable(),
    recoveryUntil: z.coerce.date().nullable().optional(),
    empUntil: z.coerce.date().nullable().optional(),
    protectedUntil: z.coerce.date().nullable().optional(),
    /**
     * NO TRANSFER MAY LEAVE THIS WORLD UNTIL THIS INSTANT. Faz 2A.3.
     *
     * The five minutes after a squadron lands, so a fleet cannot be bounced between two of a
     * commander's own worlds fast enough to never be on the ground. Null once it has passed, and
     * absent from a server that predates it.
     */
    transferReadyAt: z.coerce.date().nullable().optional(),
    /**
     * THIS WORLD WORKS DOUBLE UNTIL THIS INSTANT. 2026-09-16.
     *
     * The recovery shield's production boost on the world a heavy defeat struck.
     * Optional so a payload from a server that predates it reads as no boost.
     */
    productionBoostUntil: z.coerce.date().nullable().optional(),
    signalBoostUntil: z.coerce.date().nullable().optional(),
    /** Kuruluş Saati's end while it runs (plan 2026-11-20 §5.1): five-fold alloy and crystal until then. */
    newcomerBoostUntil: z.coerce.date().nullable().optional(),
  }),
  pvpBalance: pvpBalanceSchema.optional(),
  buildings: z.record(buildingId, z.number()),
  nextCosts: z.record(buildingId, resources),
  /** The four on the ground, with their levels. D25. */
  instruments: z.record(instrumentId, z.number()),
  effectiveInstruments: z.record(instrumentId, z.number()).optional(),
  /**
   * What the next level of each instrument costs, priced by the server.
   *
   * The client could compute this — `instrumentCost` is a pure function it already
   * imports — but every other price on this payload is authoritative, and a screen
   * that mixes the two is one modifier away from offering a purchase the endpoint
   * will refuse.
   */
  instrumentCosts: z.record(instrumentId, resources),
  /**
   * What is in orbit, and how much room there is. D25.
   *
   * A list rather than a map of levels: a satellite has no levels, and `orbitSlots`
   * is what the Command Core has opened — 1, 2, 3 or 4.
   */
  orbit: z.array(satelliteId),
  effectiveOrbit: z.array(satelliteId).optional(),
  orbitSlots: z.number(),
  /** Flat, because a satellite is bought once and never raised. */
  satelliteCosts: z.record(satelliteId, resources),
  research: z.array(z.object({
    id: researchProjectId,
    /**
     * The rung held and the top of the ladder. T7: research belongs to the
     * commander now and can carry a level, so `completed` alone stopped being the
     * whole story. Optional for a rolling deploy against an older server; every
     * current project tops out at one, where `level > 0` and `completed` agree.
     */
    level: z.number().optional(),
    maxLevel: z.number().optional(),
    /** The price of the NEXT rung, or of the top one when there is no next. */
    cost: resources,
    discovered: z.boolean(),
    completed: z.boolean(),
    completedAt: z.coerce.date().nullable(),
    available: z.boolean(),
    /** Gates projected through earlier Construction orders; absent on an older server. */
    queueDiscovered: z.boolean().optional(),
    queueAvailable: z.boolean().optional(),
    availableAt: z.coerce.date(),
    prerequisite: researchProjectId.nullable(),
    /**
     * WHETHER THE PROJECT NAMED BY `prerequisite` IS DONE — the second half of the
     * sentence, and for five projects the only half that is ever false.
     *
     * `prerequisite` alone says what stands in front; without these it cannot say
     * whether it is still standing there, and the card fell back to the one gate it
     * could read: a spent act clock. Optional for a rolling deploy, where an older
     * server means the card keeps the behaviour it already had.
     */
    prerequisiteMet: z.boolean().optional(),
    queuePrerequisiteMet: z.boolean().optional(),
  })),
  /**
   * THE COMMAND CORE THAT GATES AND TIMES RESEARCH ON THIS WORLD: THE CAPITAL'S. D209.
   * A colony funds an order but never lends it its own Core.
   */
  researchCore: z.number().int().nonnegative(),
  /** One commander-wide queue, repeated in planet responses for atomic mutation updates. */
  researchQueue: z.array(timedResearchOrder).optional(),
  /**
   * Work already paid for, in the order the server will finish it.
   *
   * Optional for rolling deploys: an older server simply means an empty-looking
   * queue, while a new server can still serve an older cached client. Completion
   * is an absolute instant; the client derives every countdown from the shared
   * server clock rather than accepting a second, inevitably stale duration.
   */
  queues: z.object({
    CONSTRUCTION: tolerantList(z.union([timedConstructionOrder, stagedConstructionOrder]), 'queues.CONSTRUCTION'),
    YARD: tolerantList(z.union([timedYardOrder, stagedYardOrder]), 'queues.YARD'),
    /** Optional only for a rolling deploy against an older server. */
    REPAIR: tolerantList(timedRepairOrder, 'queues.REPAIR').optional(),
  }).optional(),
  /** The head of `deathStars`: the weapon that can fly soonest. */
  strategic: strategicAsset.nullable().optional(),
  /**
   * EVERY WEAPON ON THE PAD, READY FIRST. T11.
   *
   * The stockpile research puts two on one world, and a single `strategic` key
   * cannot say "one ready, one building". Optional for a rolling deploy against
   * an older server — `deathStarsOf` falls back to the single key.
   */
  deathStars: z.array(strategicAsset).optional(),
  /**
   * THE ANTI-STRATEGIC CHARGE, ON ITS OWN KEY. T10 · T12.
   *
   * `strategic` used to be the only strategic thing a world could hold, and the
   * server read it back untyped — so a charge started after a weapon reported
   * itself AS the weapon. Two kinds of asset, two keys; nothing infers one from
   * the other. Optional for a rolling deploy against an older server, where a
   * missing key simply means no charge is known.
   */
  interceptor: strategicAsset.nullable().optional(),
  /** All live anti-battery charges, ready first. */
  interceptors: z.array(strategicAsset).optional(),
  /**
   * THE PROBE BATTERY AS STORED (2026-11-24); live charges come from `probeBatteryCharges`.
   * Null when none is built; absent against an older server.
   */
  probeBattery: z.object({
    startedAt: z.coerce.date(),
    readyAt: z.coerce.date(),
    /** The working level; an upgrade that has landed is already folded in (2026-11-24). */
    level: z.number().int().positive().default(1),
    charges: z.number().int().nonnegative(),
    chargedAt: z.coerce.date(),
    /** Set only while an upgrade is still running. */
    upgradeLevel: z.number().int().positive().nullable().default(null),
    upgradeStartedAt: z.coerce.date().nullable().default(null),
    upgradeReadyAt: z.coerce.date().nullable().default(null),
    /** Probes it shot down in the notice window (`PROBE_DEFENCE.noticeWindowMinutes`). */
    recentShots: z.number().int().nonnegative().default(0),
  }).nullable().default(null),
  radiationBombsAvailable: z.boolean().default(false),
  radiationBombs: z.array(radiationBombAsset).default([]),
  /**
   * WHAT IS BROKEN ON THIS WORLD, AND WHAT PUTTING IT RIGHT COSTS. Koloni arızaları.
   *
   * Optional for a rolling deploy: an older server sends nothing and every surface
   * reads an empty list, which is exactly "nothing is broken".
   *
   * `cost` IS THE SERVER'S FIGURE, not a local computation. `repairCost` is a pure
   * function this client already imports, and a screen that quoted its own answer would
   * be one balance change away from showing a price the repair endpoint refuses.
   */
  faultProtectedUntil: z.coerce.date().nullable().optional(),
  faults: z.array(z.object({
    id: z.string(),
    kind: z.enum(FAULT_KINDS),
    startedAt: z.coerce.date(),
    cost: resources,
    /** Absolute instant, like every other queue clock. Null until somebody pays. */
    repair: z.object({ slot: z.number().int(), readyAt: z.coerce.date() }).nullable(),
  })).optional(),
  /**
   * HOW MUCH OF THIS WORLD IS STILL YOURS. Null where it cannot move.
   *
   * `minutesLeft` is the half that makes it a decision: 34% is not a length of time, and
   * "eleven hours" is what "now or after work" is answered with.
   */
  loyalty: z.object({
    value: z.number(),
    minutesLeft: z.number().nullable(),
  }).nullable().optional(),
  colonies: z.object({
    capitalCore: z.number(),
    colonies: z.number(),
    reservations: z.number(),
    capacity: z.number(),
  }).optional(),
  /**
   * HOW FAR THIS WORLD'S COMMANDER GOT THROUGH THE ACADEMY, or null if they never
   * went. Owner instruction.
   *
   * The one thing the client cannot work out for itself: whether the person
   * holding this world is NEW. Every world claimed through the Academy carries a
   * step; every world that existed before it carries null, and so does every
   * established commander. `SituationGuide` reads it to decide whether the written
   * coaching applies at all — a device-local flag would have put that card back in
   * front of a season-old commander the first time they opened a new phone.
   *
   * Optional only for a rolling deploy against an older server.
   */
  academyStep: z.number().nullable().optional(),
  fleet,
  ground: fleet,
  fleetDamage: z.array(z.object({ hull: hullId, count: z.number().int().positive(),
    damageBp: z.number().int().min(0).max(9999), remainderBp: z.number().finite().min(0).lt(1).optional(),
  })).optional(),
  /** This world's moon (Ay F9a); null when none, optional on older servers. */
  moon: planetMoonSchema.nullable().optional(),
  fleetCombatReady: fleet.optional(),
  /** Your own craft that are off the planet right now. Ownership, not readiness. */
  fleetAway: fleet,
  /**
   * Your own ships waiting in the Repair Station (Kalıcı gemi hasarı): owned, so every
   * ownership count adds them, but neither at home nor away. Optional for a rolling deploy.
   */
  fleetDocked: fleet.optional(),
  /** The Repair Station's dock, priced by the server. Optional for a rolling deploy. */
  dock: z.object({
    lots: z.array(z.object({
      id: z.string(),
      hull: hullId,
      count: z.number().int().min(1),
      damageBp: z.number().int().min(0).max(9999),
      remainderBp: z.number().finite().min(0).lt(1).optional(),
      repairing: z.boolean(),
      /** The job repairing it, so a job holding several hulls can list them. Null while it waits. */
      orderId: z.string().nullable().default(null),
      cost: resources,
      minutes: z.number().min(0),
    })),
    waiting: z.object({ cost: resources, minutes: z.number().min(0) }),
    pct: z.number(),
  }).optional(),
  /** Craft in the air, and how many bays the Command Core has opened. D28. */
  flight: z.object({ used: z.number(), total: z.number() }),
  convoyLaunchLocked: z.boolean().optional(),
  /**
   * This world has already spent its one strike at the convoy that is up. D124.
   * Optional only for a rolling deploy against an older server.
   */
  convoyOccurrenceSpent: z.boolean().optional(),
  /**
   * SILENT SPACE, FROM BOTH SIDES OF THE DOOR. D212.
   *
   * `silentSpace`: this world is in Silent Space — fights and farms are closed and the
   * per-hour rates above are already halved. `silentSpaceAt`: when a main-galaxy commander
   * leaves if they order nothing until then. Optional only for a rolling deploy.
   */
  silentSpace: z.boolean().optional(),
  silentSpaceAt: z.coerce.date().nullish(),
  vacationUntil: z.coerce.date().nullish(),
  /**
   * Ownership ceilings, including craft away from the world. T4/T4b.
   * Optional only for a rolling deploy against an older server.
   */
  capacity: z.object({
    /** Hangar room, room in use and the tallest Hangar this Core allows. 2026-09-18. */
    hangar: z.number().optional(),
    hangarUsed: z.number().optional(),
    hangarCeiling: z.number().optional(),
    ground: z.number(),
    groundUsed: z.number(),
  }).optional(),
  score: z.object({ wealth: z.number(), dominion: dominionInteger }),
  honorBenefits: honorBenefitsSchema.nullish(),
  /** Explicit seasonal capability; economics can be disabled independently. */
  honorTacticalCredit: z.boolean().optional(),
  /**
   * The rule set this world's season was dealt. Optional for a rolling deploy; the
   * Defend tab reads it through `fleetEscapeApplies`, never by hand.
   */
  rulesetVersion: z.number().int().positive().optional(),
  /**
   * KLAN SAVUNMA DESTEĞİ. The world's two defence toggles (null before ruleset 15),
   * and the Hangar's support bay: who stands here or is flying in, and the room. Both
   * optional for a rolling deploy.
   */
  defencePosture: defencePostureSchema.nullable().optional(),
  clanSupport: z.object({
    room: supportRoomSchema,
    waves: z.array(clanSupportWaveSchema),
    /** F2 E6: the clan's calls for this world still ahead of their raid; absent before F2. */
    alarms: z.array(z.object({
      id: z.string(), missionId: z.string(), arriveAt: z.coerce.date(),
      called: z.number().int().nonnegative(), seen: z.number().int().nonnegative(), answered: z.number().int().nonnegative(),
    })).optional(),
  }).nullable().optional(),
});

export const vacationSchema = z.object({
  active: z.object({ id: z.string(), startedAt: z.coerce.date(), endsAt: z.coerce.date(), days: z.number(), cost: z.number() }).nullable(),
  days: z.number(), maxDays: z.number(), seasonEndsAt: z.coerce.date(),
  worlds: z.array(z.object({ id: z.string(), name: z.string(), kind: z.string(), coreLevel: z.number() })),
  price: z.object({ total: z.number(), worlds: z.array(z.object({
    id: z.string(), capital: z.boolean(), coreLevel: z.number(), referenceLevel: z.number(), hours: z.number(), rate: z.number(), cost: z.number(),
  })) }).nullable(),
  store: z.number(), buffer: z.number(), blocker: z.string().nullable(), fingerprint: z.string(),
  reasons: z.array(z.enum(VACATION_BLOCK_REASONS)).default([]),
});

export const planetsSchema = z.object({
  playerId: z.string(),
  seasonId: z.string(),
  capitalPlanetId: z.string(),
  planets: z.array(planetSchema),
});

export const colonyAbandonmentReasonSchema = z.enum([
  'FLIGHT', 'MINING', 'PIRATE', 'TRADE', 'CONVOY', 'CLAN_WAR', 'CLAN_SUPPORT',
  'MONUMENT', 'STRATEGIC', 'AWAY_SHIPS', 'RECOVERY', 'SECESSION',
]);
export const colonyAbandonmentSchema = z.object({
  planetId: z.string(),
  allowed: z.boolean(),
  reasons: z.array(colonyAbandonmentReasonSchema),
}).refine(state => state.allowed === (state.reasons.length === 0));
export const colonyAbandonedSchema = z.object({
  abandonedPlanetId: z.string(),
  capital: planetSchema,
});

/**
 * EVERY MUTATION ANSWERS WITH THE WHOLE WORLD. D53.
 *
 * Each of these used to be a fragment, and the client threw it away and refetched
 * `/api/planet` to find out what its own action had done — two round trips for one
 * tap, in a game whose construction model is "instant on payment, no build timers".
 * The server now builds the same view it would have served on that second request,
 * inside the transaction that did the work, so the client writes it straight into
 * the cache and there is no second request at all.
 *
 * The fragment stays: it says what THIS action did, which a whole-world payload
 * cannot, and it is what the toast and the flash on the row read.
 */
const withPlanet = { planet: planetSchema };

/** Saving the two defence toggles answers with the world and the waves it sent home. */
export const defencePostureResultSchema = z.object({ ...withPlanet, returnedWaves: z.number().int().nonnegative() });
/** Sending a wave answers with the wave and the origin world it left. */
export const clanSupportSendSchema = z.object({ ...withPlanet, wave: clanSupportWaveSchema });

export const moonBuildSchema = z.object({
  orderId: z.string(),
  ...withPlanet,
});

export const upgradeSchema = z.object({
  type: buildingId,
  level: z.number(),
  alloy: z.number(),
  crystal: z.number(),
  ...withPlanet,
});

export const buildSchema = z.object({
  hull: hullId,
  built: z.number(),
  alloy: z.number(),
  crystal: z.number(),
  ...withPlanet,
});

export const researchCompleteSchema = z.object({
  projectId: researchProjectId,
  ...withPlanet,
});

/** Raising one of the four on the ground. D25. */
export const instrumentRaiseSchema = z.object({
  type: instrumentId,
  level: z.number(),
  ...withPlanet,
});

/** Putting one of the four in orbit. No level — it is up or it is not. D25. */
export const satelliteInstallSchema = z.object({
  type: satelliteId,
  slot: z.number(),
  ...withPlanet,
});

export const buildCancelSchema = z.object({
  orderId: z.string(),
  refund: resources,
  ...withPlanet,
});

/** A Repair Station job started (Kalıcı gemi hasarı): its order, and the whole world after. */
export const repairStartSchema = z.object({
  orderId: z.string(),
  ...withPlanet,
});

export const maintenanceSchema = z.object({ returned: resources, ...withPlanet });


/* ── rewards ────────────────────────────────────────────────── */

/**
 * WHAT THE GAME OWES YOU FOR PLAYING IT.
 *
 * `id` is `CHAIN:GOAL` and is parsed as a plain STRING, never as an enum — the
 * same rule the notification kinds are read under, and for the same reason. A
 * chain added on the server one deploy ahead of a phone must cost that phone one
 * unrenderable card, not the whole panel: `z.enum` would reject the array and
 * `data` would stay undefined, so a player would see an empty rewards screen
 * rather than a shorter one.
 *
 * `metric` is what decides the SENTENCE under a goal — "3 of 5 probes sent"
 * against "Command Core L5" — because those are different kinds of number and one
 * phrasing could not have carried both. Unknown values render as a count, which
 * is the honest fallback: a figure and a target.
 */
export const rewardTier = z.object({
  id: z.string(),
  goal: z.number(),
  alloy: z.number(),
  crystal: z.number(),
  deuterium: z.number().optional().default(0),
  gems: z.number().optional().default(0),
  state: z.enum(['locked', 'claimable', 'claimed']),
});

export const rewardsSchema = z.object({
  chains: z.array(
    z.object({
      id: z.string(),
      metric: z.string(),
      /**
       * `season` or `account`, parsed as a plain string for the same reason `id`
       * and `metric` are: a server one deploy ahead must cost this build one card
       * that reads a little plainly, never an empty panel.
       *
       * OPTIONAL, AND ABSENT READS AS `season` AT EVERY USE SITE. An older server
       * sends nothing, and silence has exactly one safe reading: the card then
       * says only what it has always said. Claiming "paid once, for ever" about a
       * reward that is not is the single wrong answer here, and it is the one
       * answer a missing field can never produce.
       */
      scope: z.string().optional(),
      progress: z.number(),
      tiers: z.array(rewardTier),
    }),
  ),
  /** How many tiers are waiting. The menu badge is this number and nothing else. */
  claimable: z.number(),
});

export const rewardClaimSchema = z.object({
  granted: resources.extend({ gems: z.number().optional().default(0) }),
  rewards: rewardsSchema,
  ...withPlanet,
});

/**
 * GÜNLÜK GÖREVLER (owner, 2026-11-24). `id` is a plain string for the rewards rule's reason: a quest
 * added a deploy ahead must cost a phone one unrenderable row, never the whole panel.
 */
export const dailyQuestsSchema = z.object({
  /** `YYYY-MM-DD`, UTC. */
  day: z.string(),
  /** The instant every quest starts again. */
  resetsAt: z.coerce.date(),
  quests: z.array(z.object({
    id: z.string(),
    goal: z.number().int().positive(),
    progress: z.number().int().nonnegative(),
    state: z.enum(['locked', 'claimable', 'claimed']),
    alloy: z.number(),
    crystal: z.number(),
    /** v2's probe job pays it (owner 2026-12-26); an API one release behind sends none. */
    deuterium: z.number().default(0),
    /** Micro-Honor this quest pays with its purse; show it with `honorScore`. */
    honor: z.number().int().nonnegative(),
  })),
  claimable: z.number().int().nonnegative(),
});
export const dailyQuestClaimSchema = z.object({
  granted: z.object({ alloy: z.number(), crystal: z.number(), deuterium: z.number().default(0), honor: z.number().int().nonnegative() }),
  quests: dailyQuestsSchema,
  ...withPlanet,
});
export type DailyQuests = z.infer<typeof dailyQuestsSchema>;

/** New Commander 7 Days (plan 2026-11-06 §7.2): the next box, from when, and what it holds; null when not for this account. */
const welcomeBoxRewardSchema = z.object({
  alloy: z.number(),
  crystal: z.number(),
  deuterium: z.number().optional().default(0),
  gems: z.number().optional().default(0),
  cosmeticId: z.string().optional(),
});

const welcomeStateSchema = z.object({
  welcome: z.object({
    opened: z.number().int().nonnegative(),
    box: z.number().int().positive().nullable(),
    readyAt: z.coerce.date().nullable(),
    preview: welcomeBoxRewardSchema.nullable(),
  }).nullable(),
});
export const welcomeSchema = welcomeStateSchema;
export const welcomeOpenSchema = welcomeStateSchema.extend({ granted: welcomeBoxRewardSchema });
export type WelcomeState = z.infer<typeof welcomeStateSchema>;

/** The one clan suggested on the landing day, with how many former starter neighbours are in it. */
export const clanSuggestionSchema = z.object({
  clan: z.object({ id: z.string(), name: z.string(), tag: z.string(), members: z.number().int().nonnegative(), neighbours: z.number().int().nonnegative() }).nullable(),
});

/** Every waiting tier in one move: the sum, how many, and both views it moved. */
export const rewardClaimAllSchema = rewardClaimSchema.extend({ count: z.number().int().positive() });

export const brandRecallSchema = z.object({
  eligible: z.boolean(),
  completed: z.boolean(),
  reward: resources,
});

export const brandRecallAnswerSchema = z.object({
  correct: z.boolean(),
  completed: z.boolean(),
  granted: resources,
  planet: planetSchema.optional(),
});



/* ── the galaxy, at the tier of detail you have earned ──────── */

/**
 * A RADIATION CLOUD, OR A SHELTER FROM THEM. Owner decision K3 (`plan.md` F10).
 *
 * Public, like the worlds: everyone flies through the same sky. The galaxy carries every
 * one a flight could still be crossing — lit, not yet lit, or ended within the longest a
 * flight can be up — so the launch quote and the fade on the disc read the same windows
 * the server settles with.
 */
export const monumentMotionSchema = z.object({
  origin:vec3, epochMs:z.number().finite(), periodYMs:z.number().finite().positive(), periodXMs:z.number().finite().positive(), stopAtMs:z.number().finite().optional(),
});
export const radiationSourceSchema = z.object({
  id: z.string(),
  mode: z.enum(['EMIT', 'SHELTER']),
  center: z.object({ x: z.number(), y: z.number(), z: z.number() }),
  radius: z.number().positive(),
  intensityPctPerMinute: z.number().nonnegative(),
  activeFrom: z.coerce.date(),
  activeUntil: z.coerce.date().nullable(),
});
export type RadiationSourceView = z.infer<typeof radiationSourceSchema>;

/** Ruleset 16 clouds carry HP, independently of the legacy percentage model. */
export const hpRadiationSourceSchema = radiationSourceSchema.omit({ intensityPctPerMinute: true }).extend({
  origin: z.enum(['ENVIRONMENT', 'BOMB']).optional(),
  intensityHpPerMinute: z.number().finite().nonnegative(),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  totalCapFrom: z.coerce.date().optional(),
  motion:monumentMotionSchema.optional(),
  target: z.object({ kind: z.enum(['PLANET', 'MONUMENT']), id: z.string().min(1) }).optional(),
});
export type HpRadiationSourceView = z.infer<typeof hpRadiationSourceSchema>;

export const publicMonumentSchema = z.object({
  id: z.string(), ordinal: z.number().int().min(1).max(8), position: vec3, motion:monumentMotionSchema.optional(),
  difficulty: z.enum(['LEGACY', 'EASY', 'HARD']).default('LEGACY'),
  controller: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('NEUTRAL') }),
    z.object({ kind: z.literal('PLAYER'), playerId: z.string(), name: z.string() }),
    z.object({ kind: z.literal('CLAN'), clanId: z.string(), name: z.string(), tag: z.string() }),
  ]),
  capacity: z.number().finite().nonnegative(), used: z.number().finite().nonnegative(),
  productionPerMinute: z.number().finite().nonnegative(),
  radiationHpPerMinute: z.number().finite().nonnegative().default(0),
  emptySince: z.coerce.date().nullable(),
  respawnAt: z.coerce.date().nullable().default(null),
});
export type PublicMonument = z.infer<typeof publicMonumentSchema>;
/** Private monument reads expose only the caller's own outbound reservation. */
const privateMonumentSchema = publicMonumentSchema.extend({
  reserved: z.number().finite().nonnegative(),
  sendAccess: z.object({ playerTier: z.number().int().positive(), tierAllowed: z.boolean(), cargoOnly: z.boolean() }).optional(),
});
const monumentLotSchema = z.object({
  id: z.string(), hull: hullId, count: z.number().int().positive(),
  damageBp: z.number().int().min(0).max(9999), remainderBp: z.number().finite().min(0).lt(1),
  maxHp: z.number().positive(), remainingHp: z.number().nonnegative(),
  deuterium: z.number().nonnegative(), cargoCapacity: z.number().nonnegative(),
  returnFuelReserve: z.number().finite().nonnegative().optional(), fuelRefund: z.number().finite().nonnegative().optional(),
});
const monumentReturnForecastSchema = z.object({
  homePlanetId: z.string(), arriveAt: z.coerce.date(), minutes: z.number().nonnegative(),
  /** Native return modifiers let moving flights update their preview between reads. */
  homePosition: vec3.optional(), speed: z.number().finite().nonnegative().optional(),
  doseHp: z.number().nonnegative(), destroyed: z.number().int().nonnegative(),
  deuterium: z.number().nonnegative(), lostDeuterium: z.number().nonnegative(), lots: z.array(monumentLotSchema),
  returnFuel: z.number().finite().nonnegative().optional(), fuelRefund: z.number().finite().nonnegative().optional(),
});
export const monumentWaveSchema = z.object({
  id: z.string(), monumentId: z.string(), playerId: z.string(), originPlanetId: z.string(),
  rootWaveId: z.string().nullable(), jointOperationId: z.string().nullable(),
  status: z.enum(['OUTBOUND', 'HOLD', 'RETURNING']), purpose: z.enum(['ATTACK', 'REINFORCE']),
  sentAt: z.coerce.date(), heldAt: z.coerce.date().nullable(), arriveAt: z.coerce.date().nullable(), position: vec3,
  route: z.array(z.object({ from: vec3, to: vec3, startMs: z.number(), endMs: z.number() })),
  tech: techLevels, fleet, lots: z.array(monumentLotSchema), deuterium: z.number().nonnegative(),
  productionPerMinute: z.number().nonnegative(), fillsAt: z.coerce.date().nullable(), nextLossAt: z.coerce.date().nullable(),
  radiationHpPerMinute: z.number().finite().nonnegative().optional(),
  cargoLossAt: z.coerce.date().nullable().optional(),
  fadeAt: z.coerce.date().nullable().optional(),
  returnReason: z.enum(['RECALLED', 'CAPACITY', 'MEMBERSHIP', 'CONTROL_CHANGED', 'DEFEAT', 'WORLD_CHANGED', 'FREEZE']).nullable().optional(),
  /** Y9: the commander ship escorting this wave, drawn at its rear. */
  admiral: z.object({ ship: z.enum(SHIP_CLASSES), level: z.number().int().min(1), hurt: z.literal(true).optional() }).optional(),
  returnForecast: monumentReturnForecastSchema,
});
export type MonumentWave = z.infer<typeof monumentWaveSchema>;
const monumentProbeSchema = z.object({
  id: z.string(), monumentId: z.string(), status: z.enum(['OUTBOUND', 'RETURNING', 'HOME', 'LOST', 'CANCELLED']),
  departAt: z.coerce.date(), arriveAt: z.coerce.date(),
});
export const monumentsSchema = z.object({
  serverNow: z.coerce.date(), monuments: z.array(privateMonumentSchema), waves: z.array(monumentWaveSchema),
  probes: z.array(monumentProbeSchema.extend({ originPlanetId: z.string(), homeAt: z.coerce.date().nullable(),
    route: z.array(z.object({ from: vec3, to: vec3, startMs: z.number(), endMs: z.number() })) })),
  probeReports: z.array(z.object({ id: z.string(), monumentId: z.string(), fleet, accuracy: z.literal(1),
    observedAt: z.coerce.date(), deliveredAt: z.coerce.date() })),
});
export type Monuments = z.infer<typeof monumentsSchema>;
export const monumentQuoteSchema = z.object({
  targetPosition:vec3.optional(),
  outboundFuel: z.number().finite().nonnegative().optional(), returnFuelReserve: z.number().finite().nonnegative().optional(),
  fuel: z.number().nonnegative(), arriveAt: z.coerce.date(), travelMinutes: z.number().nonnegative(),
  room: z.object({ used: z.number().nonnegative(), reserved: z.number().nonnegative(), total: z.number().nonnegative(), after: z.number().nonnegative() }),
  bays: z.object({ used: z.number().int().nonnegative(), total: z.number().int().nonnegative() }), shieldWouldDrop: z.boolean(),
  holdForecast: z.object({ productionPerMinute: z.number().nonnegative(), nextLossAt: z.coerce.date().nullable() }).optional(),
  radiationProtection: z.object({ level: z.number().int().min(0).max(4), hpPerMinute: z.number().finite().nonnegative(),
    nextLossAt: z.coerce.date().nullable(), cargoLossAt: z.coerce.date().nullable() }).optional(),
  outboundForecast: z.object({ doseHp: z.number().nonnegative(), destroyed: z.number().int().nonnegative(), fleet,
    health: z.array(z.object({ hull: hullId, count: z.number().int().positive(), maxHp: z.number().positive(),
      remainingHp: z.number().nonnegative(), damageBp: z.number().int().nonnegative(), remainderBp: z.number().finite().nonnegative() })) }),
});
export type MonumentQuote = z.infer<typeof monumentQuoteSchema>;
const monumentMutationWaveSchema = z.object({ id: z.string(), monumentId: z.string(), status: z.enum(['OUTBOUND', 'RETURNING', 'HOLD', 'HOME', 'LOST']) });
export const monumentSendSchema = z.object({ wave: monumentMutationWaveSchema, quote: monumentQuoteSchema });
export const monumentProbeLaunchSchema = z.object({ probe: monumentProbeSchema, lossProbability: z.number().min(0).max(1), price: resources });
export const monumentRecallQuoteSchema = z.object({
  fleet, deuterium: z.number().nonnegative(), arriveAt: z.coerce.date(), minutes: z.number().nonnegative(),
  doseHp: z.number().nonnegative(), destroyed: z.number().int().nonnegative(), arrivalDeuterium: z.number().nonnegative(),
  returnFuel: z.number().finite().nonnegative().optional(), fuelRefund: z.number().finite().nonnegative().optional(),
  lots: z.array(monumentLotSchema), arrivalLots: z.array(monumentLotSchema),
});
export const monumentRecallSchema = z.object({ wave: monumentMutationWaveSchema });

/** A pirate fleet standing in a base season's galaxy (owner 2026-12-26): everybody sees all of it. `id` is its world's, never among `planets`. */
const pirateFleetSchema = z.object({
  id: z.string(), name: z.string(), position: z.object({ x: z.number(), y: z.number(), z: z.number() }),
  km: z.number().int(), ships: z.array(z.object({ ship: z.enum(SHIP_TYPES), level: z.number(), hpLost: z.number() })),
  formation: z.enum(FORMATIONS), leavesAt: z.coerce.date(),
});
export type PirateFleet = z.infer<typeof pirateFleetSchema>;

export const galaxySchema = z.object({
  /** Absent outside a base season and on an older server. */
  pirates: tolerantList(pirateFleetSchema, 'galaxy.pirates').optional(),
  radiationModel: z.enum(['HP', 'PCT']).optional(),
  /** Empty before ruleset 14; absent on every server that predates it. */
  radiation: z.array(radiationSourceSchema).optional(),
  hpRadiation: z.array(hpRadiationSourceSchema).optional(),
  monuments: z.array(publicMonumentSchema).optional(),
  /** Public moon list, observer-filtered rarity map, and gate flashes (Ay S53, F4b). */
  moons: galaxyMoonsSchema.optional(),
  you: z.object({
    planetId: z.string(),
    playerId: z.string(),
    capitalPlanetId: z.string().optional(),
    planetIds: z.array(z.string()).optional(),
  }),
  /**
   * WHERE YOUR OWN EYES ARE. D125.
   *
   * One post per world you control: its position, and how far its Telescope
   * reaches. Always finite: D126 capped it, because an unbounded top rung meant
   * one maxed Telescope deleted the horizon for a whole season.
   *
   * The disc draws the boundary from this, and the traffic layer solves against it
   * for the instant a contact will cross — which is what turns a crossing into
   * something you watch rather than something that pops between two reads.
   *
   * Optional so a client ahead of its server still parses.
   */
  sensors: z
    .array(z.object({
      /** Which of your own worlds these eyes are. Optional for an older server. */
      planetId: z.string().optional(),
      at: vec3,
      /** False is the free naked-eye neighbourhood, true is a working Telescope. */
      telescope: z.boolean().default(false),
      /**
       * THE TWO CIRCLES, UNDER THE NAMES THE MODEL USES. `@astera/rules/sight`.
       *
       * `identify` is the Telescope: inside it you see the craft itself. `detect`
       * is the Radar: inside it you get a question mark that moves, and nothing
       * more. Outside both a craft does not exist for you.
       *
       * They were `reach` / `sense` / `warn`, three wire names for two facts, and
       * `warn` was published for releases without a single reader — nothing on the
       * client knew what it was for. One name per fact, shared with the server.
       */
      identify: z.number(),
      detect: z.number().default(0),
    }))
    .optional(),
  /**
   * Live clan identity is deliberately separate from sight. It names only the
   * current crew and their fixed world locations; it carries no development,
   * hardware, traffic or sensor fields. Missing keeps an older server usable.
   */
  clanPresence: z.object({
    clan: z.object({ id: z.string(), name: z.string(), tag: z.string() }),
    members: z.array(z.object({
      playerId: z.string(),
      username: z.string(),
      worlds: z.array(z.object({
        planetId: z.string(),
        name: z.string(),
        position: vec3,
        /** Klan Savunma Desteği: whether the world takes clan support. Optional for a rolling deploy. */
        supportOpen: z.boolean().optional(),
      })),
    })),
  }).nullable().optional(),
  planets: z.array(
    z.object({
      id: z.string(),
      ringId: z.string().optional(),
      /** Optional cosmetic look; UNKNOWN worlds never receive it. */
      skin: z.object({
        // An older client must still draw the galaxy when a newer server adds a product.
        id: z.string().min(1),
        status: z.enum(['NORMAL', 'RECOVERY_SHIELD']).catch('NORMAL'),
      }).optional(),
      /**
       * HOW MUCH OF THIS WORLD YOU HAVE EARNED. D127.
       *
       *   · `RESOLVED`   — inside a Telescope's reach. Live, complete, exactly the
       *                    galaxy that existed before any of this.
       *   · `REMEMBERED` — a probe has been there. The world stays DARK; what it
       *                    gains are the facts that probe saw, frozen at `seenAt`.
       *                    The target may have built since; you see what you went
       *                    and looked at.
       *   · `UNKNOWN`    — a point. Every other field is ABSENT, not null: the fog
       *                    here is enforced by omission, because a nulled field is
       *                    one a modified client can look for.
       *
       * Optional, and absent means `RESOLVED`, so a client ahead of its server
       * renders the galaxy it always did rather than blanking all of it.
       */
      commanderShip: z.object({ ship: z.enum(SHIP_CLASSES), level: z.number().int().min(1).max(20), docked: z.boolean() }).optional(),
      intel: z.enum(['RESOLVED', 'REMEMBERED', 'UNKNOWN']).default('RESOLVED'),
      /** When the probe observed this world. `REMEMBERED` only. */
      seenAt: z.coerce.date().optional(),
      name: z.string().default(''),
      owner: z.string().default(''),
      /** Country belongs to the same live/frozen owner identity; absent in fog and older records. */
      country: countryCode.optional(),
      kind: z.enum(['CAPITAL', 'COLONY', 'NEUTRAL']).optional(),
      controller: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('PLAYER'), playerId: z.string(), displayName: z.string() }),
        z.object({ kind: z.literal('NEUTRAL'), tier: z.union([z.literal(1), z.literal(2), z.literal(3)]) }),
      ]).optional(),
      /** Public seasonal identity, never membership-private state. D114. `tier` colours the tag (F2). */
      clan: publicClanIdentity.nullable().optional(),
      /** Exact public Dominion rank only for the three podium commanders. */
      dominionRank: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
      honorRanking: z.literal(true).optional(),
      honorRank: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
      position: vec3,
      /** A colony ship or an abandoned outpost in place of a world (`starter`), and how a hull looked when last seen. */
      body: z.enum(['VESSEL', 'OUTPOST']).optional(),
      /** One of this ship's two first outposts, until its first outpost win (plan §5.2). */
      firstHunt: z.boolean().optional(),
      huntLost: z.boolean().optional(),
      look: z.enum(VESSEL_LOOKS).optional(),
      coreTier: z.number().default(1),
      /**
       * The exact Command Core level, public since the dyson rings — the ring
       * count steps every three levels and the colour every one, and neither can
       * be drawn from the tier. See `publicGalaxy` for what that trades away.
       */
      coreLevel: z.number().default(0),
      /**
       * The instruments in orbit, types only and never levels (D15). Hardware is
       * public — it is a physical object anyone can see — while what it can DO
       * stays behind a probe.
       */
      satellites: z.array(satelliteId).default([]),
      /**
       * Is there a dome around this world. D25.
       *
       * The Aegis is a ground instrument now and so is not in `satellites`, but a
       * shield shell is a physical object anyone can see and deterrence only works
       * if it is legible. A boolean, never a level: how strong the dome is stays
       * behind a probe, and that is the number that decides the raid.
       */
      shielded: z.boolean().default(false),
      attackProtectedUntil: z.coerce.date().nullable().optional(),
      vacation: z.boolean().optional(),
      isSelf: z.boolean(),
      isOwned: z.boolean().optional(),
      /** Present only on one of the caller's own worlds with at least one live fault. */
      faulty: z.boolean().optional(),
      /**
       * THE RAIDER'S FIRST HOUR IS YOURS (owner, 2026-10-07). Present, and true, only for
       * the commander whose raid opened this claim while its first hour runs.
       */
      claimPriorityMine: z.boolean().optional(),
      isCapital: z.boolean().optional(),
      /** Client-derived from current `clanPresence`; never inferred from stale intel. */
      clanmate: z.boolean().optional(),
      /** Client-derived from `clanPresence`: a clanmate world's clan support door. Absent: unknown. */
      supportOpen: z.boolean().optional(),
      state: z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('NORMAL') }),
        z.object({ kind: z.literal('EMP'), until: z.coerce.date(), hits: z.number().int().positive().optional() }),
        z.object({ kind: z.literal('RECOVERY'), until: z.coerce.date() }),
        z.object({ kind: z.literal('PROTECTED'), until: z.coerce.date() }),
      ]).default({ kind: 'NORMAL' }),
      /**
       * EVERY FIELD BUT THE CLAIM CLOCK IS EARNED. D127.
       *
       * Tier is development, and threat and reserve are readings of how defended
       * and how full the world is — none of them survive the fog. What does is a
       * LIVE claim window, because D112 makes the race public and a race only the
       * people who already probed the rock can see is not a race.
       *
       * They are optional rather than a second shape because one object with
       * absent fields is what the wire actually carries; a discriminated union
       * would be a second contract to keep in step for no gain. The last version
       * had them REQUIRED and the server sent two of five — `z.coerce.date` turned
       * the missing one into an Invalid Date and the whole galaxy failed to parse.
       */
      neutral: z.object({
        tier: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
        threat: z.enum(['UNGUARDED', 'GUARDED', 'FORTIFIED']).optional(),
        reserve: z.enum(['EMPTY', 'LOW', 'RICH']).optional(),
        claimUntil: z.coerce.date().nullable(),
        /** When the raider's first hour on this claim ends; null when nobody holds one. */
        claimPriorityUntil: z.coerce.date().nullable().optional(),
        nextReinforcementAt: z.coerce.date().nullable().optional(),
      }).optional(),
      /** Present on neutral worlds in a base season (G4): its Command Center level (a KM 1 one too, whose `tier` says 1) and when its rest after a loss ends. */
      neutralBase: z.object({
        km: z.number().int(),
        restUntil: z.coerce.date().nullable(),
      }).optional(),
      /**
       * ABSENT means "you are not watching this planet" — it does not mean
       * unknown. Nothing may ever invent a value for a missing key here.
       */
      fleet: z
        .object({
          status: fleetStatus,
          staleMinutes: z.number(),
          etaMinutes: z.number().nullable(),
          clarity: clarityState,
        })
        .optional(),
    }),
  ),
});

const planetSkinId = z.enum(PLANET_SKIN_IDS);
const mobileHull = hullId.exclude(['BASTION', 'HARPOON', 'THORN', 'PROSPECTOR']);
const knownShipSkin = z.enum(SHIP_SKIN_IDS);
/** A look sold after this build is left off, and its ship flies in its own hull: one stranger's skin must not fail the whole map. */
export const shipCosmeticEquipmentSchema = z.record(mobileHull, z.string()).transform((worn) => {
  const known: ShipCosmeticEquipment = {};
  for (const hull of MOBILE_HULLS) {
    const skin = knownShipSkin.safeParse(worn[hull]);
    if (skin.success) known[hull] = skin.data;
  }
  return known;
});
const cosmeticEquipmentSchema = z.object({
  PLANET: z.enum(COSMETIC_IDS).optional(), RING: z.enum(COSMETIC_IDS).optional(),
  PROBE: z.enum(COSMETIC_IDS).optional(), MINER: z.enum(COSMETIC_IDS).optional(),
  ENGINE: z.enum(COSMETIC_IDS).optional(), FLAG: z.enum(COSMETIC_IDS).optional(),
  SHIP: shipCosmeticEquipmentSchema.optional(),
});
export const cosmeticEquipSchema = z.object({ category: z.enum(COSMETIC_CATEGORIES), cosmeticId: z.enum(COSMETIC_IDS).nullable(), hull: mobileHull.optional() });
export const skinCollectionSchema = z.object({
  clanFlagId: z.string().nullable().optional(),
  canEquipFlag: z.boolean().optional(),
  ownedCosmeticIds: z.array(z.enum(COSMETIC_IDS)).optional(),
  equipment: cosmeticEquipmentSchema.optional(),
  ownedSkinIds: z.array(planetSkinId),
  planets: z.array(z.object({
    id: z.string(),
    name: z.string(),
    skinId: planetSkinId.nullable(),
  })),
});
export const skinEquipSchema = z.object({ id: z.string(), skinId: planetSkinId.nullable() });
export const skinShopSchema = z.discriminatedUnion('enabled', [
  z.object({ enabled: z.literal(false) }),
  z.object({ enabled: z.literal(true), clientToken: z.string().startsWith('live_'),
    priceIds: z.record(z.string().startsWith('pri_')),
    paddleCustomerId: z.string().startsWith('ctm_').nullable() }),
]);
export const skinPricingSchema = z.object({ countryCode: z.string().length(2),
  prices: z.record(z.object({ formatted: z.string(), currencyCode: z.enum(['EUR', 'TRY']) })) });
export const skinPurchaseSchema = z.object({ transactionId: z.string().startsWith('txn_') });
export const polarShopSchema = z.object({ enabled: z.boolean() });
export const polarPricingSchema = z.object({ countryCode: z.string().length(2),
  prices: z.record(z.object({ formatted: z.string(), currencyCode: z.enum(['EUR', 'TRY']),
    amount: z.number().int().nonnegative() })) });
export const polarPurchaseSchema = z.object({ checkoutId: z.string().uuid(),
  url: z.string().url().refine(value => {
    const url = new URL(value);
    return url.protocol === 'https:' && (url.hostname === 'polar.sh' || url.hostname.endsWith('.polar.sh'));
  }) });
export const revenueCatSyncSchema = z.object({
  synced: z.number().int().nonnegative(),
  gems: z.number().int().nullable(),
  ownedCosmeticIds: z.array(z.string()),
});
/** Shopier sells in lira: prices are kuruş, only for items with a Shopier product. */
export const shopierShopSchema = z.object({ enabled: z.boolean(), prices: z.record(z.number().int().positive()) });
/** This commander's own hidden Shopier product: paying on it is what names the buyer. */
export const shopierCheckoutSchema = z.object({
  url: z.string().url().refine(value => {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'www.shopier.com';
  }),
  amount: z.number().int().positive(),
  currency: z.literal('TRY'),
  expiresAt: z.coerce.date(),
});
export const shopierQueueSchema = z.object({ orders: z.array(z.object({
  orderId: z.string(),
  status: z.enum(['MATCHED', 'UNMATCHED', 'RESOLVED', 'DISMISSED', 'REFUNDED', 'REVOKED']),
  reason: z.string().nullable(),
  itemId: z.string().nullable(),
  username: z.string().nullable(),
  note: z.string().nullable(),
  total: z.string().nullable(),
  currency: z.string().nullable(),
  receivedAt: z.coerce.date(),
  closed: z.boolean(),
})) });
export const shopierOrderActionSchema = z.object({ orderId: z.string() }).passthrough();
export const shopierSyncSchema = z.object({ recorded: z.number().int().nonnegative(), closed: z.number().int().nonnegative() });
/** An operator's grant of an externally paid look (a Shopier order). */
export const skinGrantedSchema = z.object({ accountId: z.string(), skinId: planetSkinId, grantedAt: z.coerce.date() });
export const supporterStatusSchema = z.object({
  accountId: z.string(), username: z.string(), supporter: z.boolean(), grantedAt: z.coerce.date().nullable(),
});

export const leaderboardSchema = z.object({
  honorBenefits: honorBenefitsSchema.nullish(),
  ranking: z.enum(['HONOR', 'DOMINION', 'TROPHIES']).default('DOMINION'),
  honorEnabled: z.boolean().default(false),
  honorSoloCredit: z.boolean().default(false),
  honorStartsAt: z.coerce.date().nullable().default(null),
  honorReward: z.object({ rank: z.number().int().positive(), honor: dominionInteger,
    nominal: z.object({ alloy: z.number().int().nonnegative(), crystal: z.number().int().nonnegative(), deuterium: z.number().int().nonnegative() }),
    reward: z.object({ alloy: z.number().int().nonnegative(), crystal: z.number().int().nonnegative(), deuterium: z.number().int().nonnegative() }),
    fullThreshold: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  }).nullable().default(null),
  ladder: z.array(
    z.object({
      rank: z.number(),
      playerId: z.string(),
      username: z.string(),
      skinId: planetSkinId.nullable().optional().catch(null),
      country: countryCode,
      planetId: z.string().optional(),
      planetName: z.string().optional(),
      score: dominionInteger,
      dominion: dominionInteger.optional(),
      honor: dominionInteger.optional(),
      km: z.number().int().positive().optional(),
      clan: publicClanIdentity.nullable().optional(),
    }),
  ),
  you: z
    .object({
      rank: z.number(),
      playerId: z.string(),
      username: z.string(),
      skinId: planetSkinId.nullable().optional().catch(null),
      country: countryCode,
      planetId: z.string().optional(),
      planetName: z.string().optional(),
      score: dominionInteger,
      dominion: dominionInteger.optional(),
      honor: dominionInteger.optional(),
      km: z.number().int().positive().optional(),
      clan: publicClanIdentity.nullable().optional(),
      isBot: z.boolean().default(false),
    })
    .nullable(),
});

/* ── seasonal clans ─────────────────────────────────────────── */

const clanRole = z.enum(['LEADER', 'MEMBER']);
const clanRequestKind = z.enum(['APPLICATION', 'INVITATION']);
const clanRequestStatus = z.enum([
  'PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'EXPIRED', 'CLOSED',
]);

export const publicClanSchema = z.object({
  id: z.string(),
  name: z.string(),
  tag: z.string(),
  description: z.string(),
  recruiting: z.boolean(),
  leaderName: z.string(),
  memberCount: z.number().int().nonnegative(),
  score: dominionInteger,
  /** Public seasonal progression; null preserves clans from pre-level seasons. */
  level: z.number().int().min(1).max(10).nullable().default(null),
  /**
   * WHO IS IN IT. D183, owner report: *"Sıradan bir kullanıcı bir klanda kimler
   * var onu bile göremiyor."*
   *
   * A clan is a public institution and its roster is part of what it is — the one
   * fact somebody deciding whether to apply actually needs, and the directory
   * offered a member COUNT and no way to see past it.
   *
   * IT REVEALS NOTHING NEW. Commander identity and Dominion are already galaxy-wide
   * on `/api/leaderboard` (D76); this collects them under the clan they belong to.
   * WORLDS are the line and they are not here: where a member lives is a probe's
   * product (D127), and a clan roster must never become a free address book.
   *
   * `.default([])` so the listing — which sends no roster, because five names per
   * row on a scrolling directory is a wall rather than a list — parses with the
   * same schema as the profile.
   */
  members: z.array(z.object({
    playerId: z.string(),
    username: z.string(),
    role: clanRole,
    dominion: dominionInteger,
  })).default([]),
});

export const clanDirectorySchema = z.object({
  clans: z.array(publicClanSchema),
  total: z.number().int().nonnegative(),
});

export const clanLeaderboardSchema = z.object({
  ranking: z.enum(['DOMINION', 'TROPHIES']).optional(),
  clans: z.array(publicClanSchema.extend({
    rank: z.number().int().positive(),
    self: z.boolean(),
    /** F2 E3: battles its members stood in a clanmate's line this season; absent on an older server. */
    watches: z.number().int().nonnegative().optional(),
  })),
});

export const clanBadgeSchema = z.object({
  available: z.boolean(),
  membership: z.object({
    clanId: z.string(),
    name: z.string(),
    tag: z.string(),
    role: clanRole,
    matureAt: z.coerce.date(),
    mature: z.boolean(),
  }).nullable(),
  attention: z.boolean(),
  attentionCount: z.number().int().nonnegative(),
  /** Chat only; management and depot attention must never light the chat beacon. */
  clanChatUnread: z.number().int().nonnegative(),
  /** Mates' upgrades one press could help now (v2 growth phase 12); an older server says none. */
  help: z.number().int().nonnegative().default(0),
  /** Rewards of the clan's week waiting to be taken (v2 growth phase 13); an older server says none. */
  week: z.number().int().nonnegative().default(0),
});

export const clanStrengthSchema = z.object({
  clan: z.object({ id: z.string(), name: z.string(), tag: z.string() }),
  totals: z.object({
    clanDominion: dominionInteger,
    memberDominion: dominionInteger,
    ships: z.number().int().nonnegative(),
    fleetValue: z.number().nonnegative(),
    groundDefences: z.number().int().nonnegative(),
    worlds: z.number().int().nonnegative(),
    activeFlights: z.number().int().nonnegative(),
  }),
  composition: z.array(z.object({
    hull: hullId,
    count: z.number().int().positive(),
  })),
  members: z.array(z.object({
    playerId: z.string(),
    username: z.string(),
    role: clanRole,
    dominion: dominionInteger,
    ships: z.number().int().nonnegative(),
    worlds: z.number().int().nonnegative(),
  })),
});

const outsideClanRequest = z.object({
  id: z.string(),
  clanId: z.string(),
  clanName: z.string(),
  clanTag: z.string(),
  kind: clanRequestKind,
  status: clanRequestStatus,
  expiresAt: z.coerce.date(),
  resolvedAt: z.coerce.date().nullable(),
});

const memberClanRequest = z.object({
  id: z.string(),
  playerId: z.string(),
  username: z.string(),
  kind: clanRequestKind,
  status: clanRequestStatus,
  expiresAt: z.coerce.date(),
});

export const clanHomeSchema = z.discriminatedUnion('state', [
  z.object({
    state: z.literal('OUTSIDE'),
    requests: z.array(outsideClanRequest),
    depot: resources,
    creation: z.object({
      capitalPlanetId: z.string(),
      coreLevel: z.number().int().nonnegative(),
      requiredCoreLevel: z.number().int().positive(),
      cost: resources,
      affordable: z.boolean(),
      unlockedAt: z.coerce.date().nullable(),
    }),
  }),
  z.object({
    state: z.literal('MEMBER'),
    clan: z.object({
      id: z.string(),
      name: z.string(),
      tag: z.string(),
      description: z.string(),
      recruiting: z.boolean(),
      score: dominionInteger,
      role: clanRole,
      matureAt: z.coerce.date(),
      mature: z.boolean(),
      aidEnabled: z.boolean(),
    }),
    members: z.array(z.object({
      playerId: z.string(),
      username: z.string(),
      role: clanRole,
      slot: z.number().int().min(0).max(4),
      joinedAt: z.coerce.date(),
      matureAt: z.coerce.date(),
      mature: z.boolean(),
      aidEnabled: z.boolean(),
      lastActiveAt: z.coerce.date(),
      activeRecently: z.boolean(),
    })),
    requests: z.array(memberClanRequest),
  }),
]);

export const clanRequestCreatedSchema = z.object({
  requestId: z.string(),
  expiresAt: z.coerce.date(),
});
export const clanRequestAcceptedSchema = z.object({
  clanId: z.string(),
  playerId: z.string(),
  slot: z.number().int().min(0).max(4),
  matureAt: z.coerce.date(),
  hostileFlightsContinue: z.boolean(),
});
export const clanRequestClosedSchema = z.object({
  requestId: z.string(),
  status: z.enum(['REJECTED', 'WITHDRAWN']),
});

export const clanCreatedSchema = z.object({
  clanId: z.string(),
  name: z.string(),
  tag: z.string(),
  capitalPlanetId: z.string(),
  planet: planetSchema,
});

export const clanDepotSchema = z.object({
  resources,
  purseRemaining: resources,
});

export const clanDepotClaimSchema = z.object({
  claimed: resources,
  remaining: resources,
  planet: planetSchema,
});

export const clanAidSchema = z.object({
  transfers: z.array(z.object({
    id: z.string(),
    direction: z.enum(['OUTGOING', 'INCOMING']),
    status: z.enum(['OUTBOUND', 'RETURNING', 'DELIVERED', 'RETURNED']),
    counterpart: z.object({ playerId: z.string(), username: z.string() }),
    origin: z.object({ planetId: z.string(), name: z.string() }),
    target: z.object({ planetId: z.string(), name: z.string() }),
    fleet,
    cargo: resources,
    value: resources,
    departAt: z.coerce.date(),
    arriveAt: z.coerce.date(),
    committedAt: z.coerce.date(),
    allowanceReleasesAt: z.coerce.date(),
    resolvedAt: z.coerce.date().nullable(),
  })),
});

/** One member-only read for the purse, shared capacity and current operation. */
const clanWarContributionStatus = z.enum([
  'OUTBOUND', 'STAGED', 'RECALL_ORDERED', 'IN_BATTLE', 'RETURNING', 'HOME', 'LOST', 'TRANSFERRED',
]);
const clanWarRadiationSchema = z.object({
  doseHp: z.number().nonnegative(), destroyed: z.number().int().nonnegative(), lostFleet: fleet,
  health: z.array(z.object({ hull: hullId, count: z.number().int().positive(), maxHp: z.number().positive(),
    remainingHp: z.number().nonnegative(), healthPct: z.number().min(0).max(100), needsDock: z.boolean() })),
});
const clanWarOperationSchema = z.object({
  radiationByPace: z.array(z.object({ pace: z.number().positive().max(1), own: z.array(clanWarRadiationSchema),
    missingConsents: z.array(z.object({ playerId: z.string(), username: z.string(), count: z.number().int().positive() })),
  })).default([]),
  id: z.string(),
  status: z.enum(['ASSEMBLING', 'ATTACKING', 'RETURNING', 'COMPLETED']),
  closeReason: z.enum(['BATTLE', 'MONUMENT', 'LEADER_CANCEL', 'EXPIRED', 'TARGET_CHANGED', 'FAILED']).nullable(),
  leaderPlayerId: z.string(),
  target: z.union([
    z.object({ kind: z.literal('PLANET').optional(), monumentId: z.null().optional(), monumentOrdinal: z.number().int().min(1).max(8).nullable().optional(), playerId: z.string(),
      username: z.string(), planetId: z.string(), planetName: z.string(), position: vec3 }),
    z.object({ kind: z.literal('MONUMENT'), monumentId: z.string(), playerId: z.null(),
      monumentOrdinal: z.number().int().min(1).max(8).nullable().optional(), username: z.string(), planetId: z.null(), planetName: z.string(), position: vec3 }),
  ]),
  staging: z.object({ planetId: z.string(), name: z.string(), position: vec3 }),
  createdAt: z.coerce.date(), expiresAt: z.coerce.date(),
  startedAt: z.coerce.date().nullable(), resolvedAt: z.coerce.date().nullable(),
  completedAt: z.coerce.date().nullable(),
  startShieldWouldDrop: z.object({
    kind: z.enum(['NEWCOMER', 'RECOVERY']),
    until: z.coerce.date(),
  }).nullable().default(null),
  contributions: z.array(z.object({
    id: z.string(), playerId: z.string(), username: z.string(),
    originPlanetId: z.string(), originPlanetName: z.string(),
    sourceKind: z.enum(['PHYSICAL', 'LEADER_CAPITAL']),
    status: clanWarContributionStatus, fleet, bulk: z.number().nonnegative(),
    damage: z.array(z.object({ hull: hullId, count: z.number().int().positive(),
      damageBp: z.number().int().min(0).max(9999), remainderBp: z.number().finite().min(0).lt(1).optional(),
    })).default([]),
    fuelPaid: z.number().nonnegative(), sentAt: z.coerce.date(),
    arrivesAt: z.coerce.date().nullable(), mine: z.boolean(), canRecall: z.boolean(),
  })),
  pool: z.object({ combatHulls: z.number().int().nonnegative(),
    waves: z.number().int().nonnegative(), participants: z.number().int().nonnegative(),
    /** The combined leg at full speed for the staged pool; what the leader's pace rungs divide. */
    strikeMinutes: z.number().nonnegative().nullable().default(null),
    meetings:z.array(z.object({pace:z.number(),minutes:z.number().nonnegative(),position:vec3})).default([]),
    /** All planned paced legs fit the ceiling; absent on older server responses. */
    paces: z.array(z.number().refine(isMissionPace)).nullable().default(null) }),
});

export const clanWarSchema = z.object({
  available: z.boolean(), level: z.number().int().min(1).max(10).nullable(),
  maxLevel: z.boolean(), treasury: resources, nextCost: resources.nullable(),
  room: resources.nullable(), canUpgrade: z.boolean(),
  hangar: z.object({ used: z.number().nonnegative(), reserved: z.number().nonnegative(),
    total: z.number().nonnegative() }),
  serverNow: z.coerce.date(), operation: clanWarOperationSchema.nullable(),
});
export type ClanWar = z.infer<typeof clanWarSchema>;

export const clanWarQuoteSchema = z.object({
  radiation: clanWarRadiationSchema.nullable().optional(),
  ok: z.boolean(), refusals: z.array(z.object({ code: z.string(), message: z.string() })),
  sourceKind: z.enum(['PHYSICAL', 'LEADER_CAPITAL']), bulk: z.number().nonnegative(),
  fuel: z.object({
    reserved: z.boolean().optional(),
    legs: z.array(z.object({ leg: z.enum(['ORIGIN_TO_STAGING', 'STAGING_TO_TARGET',
      'TARGET_TO_ORIGIN', 'TARGET_TO_STAGING']), distance: z.number().nonnegative(),
      fuel: z.number().nonnegative() })),
    total: z.number().nonnegative(), available: z.number().nonnegative(),
  }),
  travel: z.object({ stagingMinutes: z.number().nonnegative(),
    combinedMinutes: z.number().nonnegative(), returnMinutes: z.number().nonnegative(),
    stagingEta: z.coerce.date().nullable(), earliestHome: z.coerce.date().nullable() }),
  bays: z.object({ used: z.number().int().nonnegative(), total: z.number().int().nonnegative() }),
  personalHangar: z.object({ used: z.number().nonnegative(), total: z.number().nonnegative(),
    afterSend: z.number().nonnegative() }),
  clanHangar: z.object({ used: z.number().nonnegative(), reserved: z.number().nonnegative(),
    total: z.number().nonnegative(), afterSend: z.number().nonnegative() }),
  latestStartAt: z.coerce.date().nullable(), canFinishBeforeSeasonEnd: z.boolean(),
  shieldWouldDrop: z.object({ kind: z.enum(['NEWCOMER', 'RECOVERY']),
    until: z.coerce.date() }).nullable(),
});
export type ClanWarQuote = z.infer<typeof clanWarQuoteSchema>;

export const clanTreasuryResultSchema = z.object({
  level: z.number().int().min(1).max(10), treasury: resources,
  nextCost: resources.nullable(), room: resources.nullable(),
  capacity: z.number().nonnegative(), canUpgrade: z.boolean(),
});
export const clanWarTargetResultSchema = z.object({ operation: clanWarOperationSchema });
export const clanWarStartResultSchema = z.object({ missionId: z.string(),
  arriveAt: z.coerce.date(), resolveAt: z.coerce.date(),
  participants: z.number().int().nonnegative(), operation: clanWarOperationSchema });
export const clanWarRecallResultSchema = z.object({ contributionId: z.string(),
  status: clanWarContributionStatus });
export const clanWarContributionResultSchema = z.object({
  contributionId: z.string(), sourceKind: z.enum(['PHYSICAL', 'LEADER_CAPITAL']),
  status: clanWarContributionStatus, fuelPaid: z.number().nonnegative(),
  reservedBulk: z.number().nonnegative(), stagedAt: z.coerce.date().nullable(),
  planet: planetSchema, pending: z.array(z.lazy(() => pendingThread)),
  war: clanWarOperationSchema,
  traffic: z.lazy(() => trafficSchema),
});

export const clanAidQuoteSchema = z.object({
  clanId: z.string(),
  canLand: z.boolean(),
  /**
   * What the flight burns, and whether the sender has it. T6.
   * Optional only for a rolling deploy against a server that predates the charge.
   */
  fuel: z.number().optional(),
  hasFuel: z.boolean().optional(),
  withinAllowance: z.boolean(),
  bay: z.object({
    used: z.number().int().nonnegative(),
    total: z.number().int().positive(),
    available: z.boolean(),
  }),
  cargoCapacity: z.number().nonnegative(),
  value: resources,
  /**
   * What is LEFT of the receiver's window, and never the window itself: the
   * allowance is four hours of their nominal production, so publishing it would
   * hand a clanmate the economy a probe is sold for. D114.
   */
  remaining: resources,
  nextReleaseAt: z.coerce.date().nullable(),
  arriveAt: z.coerce.date(),
  possibleReturnAt: z.coerce.date(),
  canFinishBeforeSeasonEnd: z.boolean(),
  travelMinutes: z.number().nonnegative(),
  /**
   * The sender's newcomer shield, which holds their resources home. Self-review 2026-09-23, R4.
   * Optional for a rolling deploy against a server that predates it.
   */
  senderShieldUntil: z.coerce.date().nullable().optional(),
});

export const clanAidLaunchSchema = z.object({
  missionId: z.string(),
  arriveAt: z.coerce.date(),
  value: resources,
  remaining: resources,
  nextReleaseAt: z.coerce.date(),
  planet: planetSchema,
});

export const chatMediaSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('image'), assetId: z.string().uuid(), mimeType: z.string() }),
  z.object({ kind: z.literal('video'), assetId: z.string().uuid(), mimeType: z.string() }),
  z.object({ kind: z.literal('youtube'), videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/) }),
]);
export const chatMediaUploadSchema = z.object({ media: chatMediaSchema });

const messageInteractionSchema = {
  media: chatMediaSchema.nullable().optional(),
  supporter: z.boolean().optional(),
  previousSeasonRank: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  previousSeasonRanking: z.enum(['HONOR', 'DOMINION']).optional(),
  replyTo: z.object({ id: z.string(), username: z.string(), content: z.string(), media: chatMediaSchema.nullable().optional() }).nullable().optional(),
  reactions: z.array(z.object({ emoji: z.enum(REACTION_EMOJIS), count: z.number().int().positive(), mine: z.boolean() })).optional(),
};
export const messageReactionDetailsSchema = z.object({ participants: z.array(z.object({
  playerId: z.string(), username: z.string(), emoji: z.enum(REACTION_EMOJIS),
})) });
export const messageReactionResultSchema = z.object({ reactions: messageInteractionSchema.reactions.unwrap() });

const clanMessageSchema = z.object({
  ...messageInteractionSchema,
  id: z.string(),
  authorPlayerId: z.string(),
  planetId: z.string().optional(),
  admin: z.boolean().optional(),
  username: z.string(),
  clanTag: z.string().nullable().optional(),
  clanTier: clanTagTierSchema.nullable().optional(),
  content: z.string(),
  createdAt: z.coerce.date(),
  self: z.boolean(),
  /** F2 E2: a line the server posted (alarm, wave, defence, rung); absent on a typed message. */
  event: z.object({ kind: z.string(), params: z.record(z.string(), z.unknown()) }).nullable().optional(),
});

export const clanChatPageSchema = z.object({
  messages: z.array(clanMessageSchema),
  nextBefore: z.string().nullable(),
});
export const clanChatPostSchema = z.object({ message: clanMessageSchema });
export const clanChatReadSchema = z.object({ readAt: z.coerce.date() });

export const clanEventsPageSchema = z.object({
  events: z.array(z.object({
    id: z.string(),
    seasonId: z.string(),
    clanId: z.string(),
    kind: z.string(),
    actorPlayerId: z.string().nullable(),
    actorName: z.string().nullable(),
    subjectPlayerId: z.string().nullable(),
    subjectName: z.string().nullable(),
    payload: z.record(z.unknown()),
    occurredAt: z.coerce.date(),
  })),
  nextBefore: z.string().nullable(),
});

export const clanSettingsSchema = z.object({ description: z.string(), recruiting: z.boolean() });
export const clanAidPolicySchema = z.object({ enabled: z.boolean(), changedAt: z.coerce.date() });
export const clanLeaveSchema = z.object({ left: z.literal(true), lockedUntil: z.coerce.date() });
export const clanKickSchema = z.object({ kickedPlayerId: z.string(), lockedUntil: z.coerce.date() });
export const clanLeadershipSchema = z.object({ leaderPlayerId: z.string() });
export const clanDisbandSchema = z.object({ disbanded: z.literal(true), lockedUntil: z.coerce.date() });
export const clanSeenSchema = z.object({ readAt: z.coerce.date() });

const chatMessageSchema = z.object({
  ...messageInteractionSchema,
  language: z.enum(CHAT_LANGUAGES),
  id: z.string(),
  authorPlayerId: z.string(),
  planetId: z.string().optional(),
  username: z.string(),
  clanTag: z.string().nullable().optional(),
  clanTier: clanTagTierSchema.nullable().optional(),
  content: z.string(),
  createdAt: z.coerce.date(),
  self: z.boolean(),
  /**
   * THE AUTHOR SPEAKS WITH ADMIN AUTHORITY. Owner instruction.
   *
   * Marked in chat and nowhere else: the galaxy deliberately hides which worlds an
   * admin holds, but a chat author is speaking publicly under their own name and
   * this payload already carries their `planetId`. Optional for a rolling deploy —
   * an older server simply marks nobody.
   */
  admin: z.boolean().optional(),
  /** A line nobody typed: the galaxy's own news in a ship galaxy's channel (plan 2026-11-06 F5). */
  event: z.object({ kind: z.string(), params: z.record(z.string(), z.unknown()) }).nullable().optional(),
  /** Made by the server for this read and never stored: never the message a read marks. */
  composed: z.literal(true).optional(),
});

export const chatPageSchema = z.object({
  messages: z.array(chatMessageSchema),
  nextBefore: z.string().nullable(),
});
export const chatPostSchema = z.object({ message: chatMessageSchema });
export const chatUnreadSchema = z.object({ count: z.number().int().nonnegative() });
export const chatReadSchema = z.object({ ok: z.literal(true), readAt: z.coerce.date() });

const dmMessageSchema = z.object({
  ...messageInteractionSchema,
  id: z.string(), authorPlayerId: z.string(), username: z.string(),
  content: z.string(), createdAt: z.coerce.date(), self: z.boolean(),
});
export const dmContactsSchema = z.object({ contacts: z.array(z.object({
  playerId: z.string(), username: z.string(), country: z.string(),
})) });
export const dmConversationsSchema = z.object({
  conversations: z.array(z.object({
    id: z.string(),
    peer: z.object({ playerId: z.string(), username: z.string(), country: z.string() }),
    lastMessage: z.object({ id: z.string(), content: z.string(), createdAt: z.coerce.date() }),
    unreadCount: z.number().int().nonnegative(), blockedByMe: z.boolean(),
    communityBlockedByMe: z.boolean().optional(),
    canSend: z.boolean(), unavailableReason: z.enum(['WAITING', 'BLOCKED', 'SEASON_ENDED']).nullable(),
  })),
  totalUnread: z.number().int().nonnegative(),
});
export const dmPageSchema = z.object({
  messages: z.array(dmMessageSchema), nextBefore: z.string().nullable(),
  canSend: z.boolean(), unavailableReason: z.enum(['WAITING', 'BLOCKED', 'SEASON_ENDED']).nullable(),
});
export const dmPostSchema = z.object({ conversationId: z.string(), message: dmMessageSchema });
export const dmReadSchema = z.object({ readAt: z.coerce.date() });
export const dmBlockSchema = z.object({ blocked: z.boolean() });
export type DmPage = z.infer<typeof dmPageSchema>;

/**
 * WHAT A PUBLIC EVENT'S START AND END ROW CARRIES. D149 · D156.
 *
 * ONE SHAPE PER KIND, DISCRIMINATED, so a reader that has only been taught the
 * shower cannot silently read a merchant's row as one — which is exactly what the
 * flat `z.literal('ASTEROID_SHOWER')` here used to guarantee it never had to,
 * because it dropped the merchant on the floor instead. The server's own
 * `GalaxyEventLifecyclePayload` is this union; this is its parse.
 *
 * The merchant's row carries the RATE and never the orbit: the Chronicle is a
 * permanent public record and an occurrence that has ended is precisely the
 * pre-decision knowledge D149 keeps back. The rate is what the moment MEANT.
 */
const galaxyLifecyclePayloadSchema = z.discriminatedUnion('eventKind', [
  z.object({
    eventKind: z.literal('ASTEROID_SHOWER'),
    startsAt: z.string(),
    endsAt: z.string(),
    asteroidSpawnMultiplier: z.number().gt(1),
  }),
  z.object({
    eventKind: z.literal('TRADE_SHIP'),
    startsAt: z.string(),
    endsAt: z.string(),
    rate: tradeRateSchema,
  }),
  z.object({
    eventKind: z.literal('INTERGALACTIC_CONVOY'),
    startsAt: z.string(),
    endsAt: z.string(),
    resourceCapHours: z.number().positive(),
    shipDropChanceAtFullQuality: z.number().min(0).max(1),
  }),
  z.object({
    eventKind: z.literal('ASTERIUM_STORM'),
    startsAt: z.string(),
    endsAt: z.string(),
  }),
  z.object({
    eventKind: z.literal('RIFT_HOUR'),
    startsAt: z.string(),
    endsAt: z.string(),
  }),
]);

/** Every lifecycle kind this build can render. See the drop rule below. */
const knownLifecycleKinds: ReadonlySet<string> = new Set(
  galaxyLifecyclePayloadSchema.options.map((option) => option.shape.eventKind.value),
);

const galaxyEventSchema = z.discriminatedUnion('kind', [
  z.object({
    id: z.string(),
    kind: z.literal('bombardment'),
    subjectPlanetId: z.string().nullable(),
    payload: z.object({ planetName: z.string(), commanderName: z.string() }),
    occurredAt: z.coerce.date(),
  }),
  z.object({
    id: z.string(),
    kind: z.literal('core_tier'),
    subjectPlanetId: z.string().nullable(),
    payload: z.object({ planetName: z.string(), commanderName: z.string(), tier: z.number() }),
    occurredAt: z.coerce.date(),
  }),
  z.object({
    id: z.string(),
    kind: z.literal('isotope_exhausted'),
    subjectPlanetId: z.null(),
    payload: z.object({}).strict(),
    occurredAt: z.coerce.date(),
  }),
  ...(['wreck_formed', 'wreck_exhausted', 'dominion_leader'] as const).map((kind) =>
    z.object({
      id: z.string(),
      kind: z.literal(kind),
      subjectPlanetId: z.string(),
      payload: z.object({ planetName: z.string(), commanderName: z.string() }),
      occurredAt: z.coerce.date(),
    })),
  z.object({
    id: z.string(),
    kind: z.literal('season_act'),
    subjectPlanetId: z.null(),
    payload: z.object({ act: z.enum(['war', 'consolidation', 'sunset']) }),
    occurredAt: z.coerce.date(),
  }),
  z.object({
    id: z.string(),
    kind: z.literal('neutral_claim'),
    subjectPlanetId: z.string(),
    payload: z.object({
      planetName: z.string(),
      tier: z.number().int().min(1).max(3),
      claimUntil: z.string(),
    }),
    occurredAt: z.coerce.date(),
  }),
  z.object({
    id: z.string(),
    kind: z.literal('neutral_opened'),
    subjectPlanetId: z.null(),
    payload: z.object({
      total: z.number().int().nonnegative(),
      tiers: z.object({
        1: z.number().int().nonnegative(),
        2: z.number().int().nonnegative(),
        3: z.number().int().nonnegative(),
      }),
    }),
    occurredAt: z.coerce.date(),
  }),
  z.object({
    id: z.string(),
    kind: z.literal('death_star_impact'),
    subjectPlanetId: z.string(),
    payload: z.object({
      planetName: z.string(),
      outcome: z.enum(['FIRST_STRIKE', 'CAPTURED', 'INEFFECTIVE']),
      // Events written before D98 could only name non-capitals, so `true` is the
      // exact compatibility value rather than a guess.
      capturable: z.boolean().optional().default(true),
    }),
    occurredAt: z.coerce.date(),
  }),
  z.object({
    id: z.string(),
    kind: z.literal('control_transfer'),
    subjectPlanetId: z.string(),
    payload: z.object({ planetName: z.string(), commanderName: z.string(), hasMoon: z.boolean().optional() }),
    occurredAt: z.coerce.date(),
  }),
  ...(['galaxy_event_started', 'galaxy_event_ended'] as const).map((kind) =>
    z.object({
      id: z.string(),
      kind: z.literal(kind),
      subjectPlanetId: z.null(),
      payload: galaxyLifecyclePayloadSchema,
      occurredAt: z.coerce.date(),
    })),
  z.object({
    id: z.string(),
    kind: z.literal('moon_born'),
    subjectPlanetId: z.string(),
    payload: z.object({ planetName: z.string() }),
    occurredAt: z.coerce.date(),
  }),
  z.object({
    id: z.string(),
    kind: z.literal('moon_destroyed'),
    subjectPlanetId: z.string(),
    payload: z.object({ planetName: z.string(), rarity: moonRaritySchema }),
    occurredAt: z.coerce.date(),
  }),
]);

const knownChronicleKinds: ReadonlySet<string> = new Set(
  galaxyEventSchema.options.map((option) => option.shape.kind.value),
);

export const chroniclePageSchema = z.object({
  events: z.array(z.unknown()).transform((rows, context) => rows.flatMap((row, index) => {
    const identity = z.object({ kind: z.string() }).passthrough().safeParse(row);
    if (!identity.success || !knownChronicleKinds.has(identity.data.kind)) return [];
    if (identity.data.kind === 'galaxy_event_started' || identity.data.kind === 'galaxy_event_ended') {
      const lifecycle = z.object({
        payload: z.object({ eventKind: z.string() }).passthrough(),
      }).passthrough().safeParse(row);
      /*
        A lifecycle kind this build has never been taught is dropped rather than
        raised, for the reason the outer flatMap gives — a server one deploy ahead
        must not blank the whole page. It is the one drop this file makes on
        purpose, and `trade-wiring.test.ts` pins both halves: the merchant is kept,
        and a third kind nobody has written a sentence for is still skipped.
      */
      if (!lifecycle.success || !knownLifecycleKinds.has(lifecycle.data.payload.eventKind)) {
        return [];
      }
    }
    const parsed = galaxyEventSchema.safeParse(row);
    if (parsed.success) return [parsed.data];
    for (const issue of parsed.error.issues) {
      context.addIssue({ ...issue, path: [index, ...issue.path] });
    }
    return [];
  })),
  nextBefore: z.string().nullable(),
});

/* ── intel ──────────────────────────────────────────────────── */

export const intelSchema = z.object({
  watching: z.array(
    z.object({
      observerPlanetId: z.string().optional(),
      slot: z.number(),
      targetPlanetId: z.string(),
      targetName: z.string(),
      ownerName: z.string(),
      reading: z.object({
        status: fleetStatus,
        staleMinutes: z.number(),
        etaMinutes: z.number().nullable(),
        state: clarityState,
        clarity: z.number(),
        moon: z.enum(['HOME', 'EMPTY', 'HOP', 'NONE', 'UNKNOWN']).optional(),
      }),
      cooldownUntil: z.coerce.date().nullable(),
    }),
  ),
  radarLog: tolerantList(
    z.object({
      at: z.coerce.date(),
      /**
       * WHICH OF YOUR WORLDS WAS SCANNED.
       *
       * The log used to be the capital's alone, so there was nothing to name. It
       * covers every world a commander holds now, and a list of scans that does
       * not say WHERE is unusable the moment there is more than one world.
       *
       * Optional so a client one deploy ahead of its server still parses.
       */
      planetId: z.string().optional(),
      planetName: z.string().optional(),
      bearing: z.string().nullable(),
      originPlanetName: z.string().nullable(),
      originPlanetId: z.string().nullable().optional(),
      /** The world's probe battery shot this one down (2026-11-24). Absent on older servers. */
      shotDown: z.boolean().optional(),
    }),
    'intel.radarLog',
  ),
  probeReports: tolerantList(
    z.object({
      /** Own dispatch reference; absent on older servers. */
      missionId: z.string().optional(),
      spatiallyCurrent: z.boolean().optional(),
      targetPlanetId: z.string(),
      targetName: z.string(),
      targetUsername: z.string(),
      at: z.coerce.date(),
      accuracy: z.number(),
      stock: band,
      deuteriumStock: band.nullable(),
      defence: band,
      fleetSize: band,
      fleetHome: z.boolean(),
      /** How much of a colony ship is mended, in percent. Ships only; no planet has this. */
      repair: band.optional(),
      /** An outpost of the starter galaxy (plan F4): its report reads as the first hunt's. */
      outpost: z.boolean().optional(),
      deathStar: z.enum(['READY', 'BUILDING', 'NONE', 'UNKNOWN']).optional(),
      /**
       * WHAT THIS COMMANDER HAS RESEARCHED INTO THEIR HULLS. T9 · D137.
       *
       * Combat research, including personal shields, must be probe-visible.
       * Absent on a caretaker world
       * and on reports written before it existed — absent means "this reading was
       * never taken", never "they have researched nothing".
       */
      doctrines: z.record(z.string(), z.number()).optional(),
      /**
       * COMBAT RESEARCH AS WINDOWS, combat v3 (owner 2026-10-25): each level read as a window
       * holding it. A newer report carries this in place of `doctrines`; absent means the same.
       */
      research: z.record(z.string(), readingRange).optional(),
      /**
       * HOW MANY STRATEGIC WEAPONS THAT WORLD CAN SHOOT DOWN. T10 · owner, 2026-10-01.
       *
       * The ready charges at the look; one downs one Death Star. It is what turns a
       * strike from a purchase into an intelligence decision. Never public — the only
       * way to hold it is to have flown there. Absent means never measured.
       */
      interceptors: z.number().int().nonnegative().optional(),
      /** A base read as a base (v2 G6b): the loot this sender would find, the guns, the fleet at home. */
      base: z.object({
        km: z.number().int().nonnegative(),
        loot: z.object({ ALLOY: z.number().nonnegative(), CRYSTAL: z.number().nonnegative(), DEUTERIUM: z.number().nonnegative() }),
        guns: z.array(z.object({ type: z.string(), level: z.number().int().positive(), count: z.number().int().positive() })),
        /** A band per ship type since 2026-12-16 ("tahmini çalışmalı"); an older report holds the exact count. */
        fleet: z.record(z.string(), z.union([z.number().int().nonnegative(), band])),
        /** Its layout was kept: the scout view opens on it (owner 2026-12-16). */
        scouted: z.boolean().optional(),
        /** The Commander Ship seen on its pad, defending the base. */
        commander: z.object({ hull: z.enum(COMMANDER_HULLS), level: z.number().int().min(1) }).optional(),
        /** A raid of this commander's took the look, not a probe (owner 2026-12-26): its fleet is counted, not a band. */
        raid: z.boolean().optional(),
        blurred: z.boolean().optional(),
        traps: z.number().int().nonnegative().optional(),
        gates: z.number().int().nonnegative().optional(),
      }).optional(),
      /**
       * THE PROBE BATTERY AT THE LOOK (2026-11-24): ready charges of its capacity, exact;
       * null when that world had none built. Absent means never measured.
       */
      probeBattery: z.object({ ready: z.number().int().nonnegative(), capacity: z.number().int().positive() })
        .nullable().optional(),
      /**
       * A COLONY'S LOYALTY AT THE LOOK, rounded up. A Death Star takes twenty and a
       * colony at twenty or less goes NEUTRAL. Absent on capitals and caretaker worlds.
       */
      loyalty: z.number().nonnegative().optional(),
      /**
       * THEIR BİLDİRİM MERKEZİ AT THE LOOK (owner 2026-10-30, decision 8): built or not and
       * a wallet band, sometimes misread by a weaker probe. Absent means never measured.
       */
      notificationCenter: z.enum(['NONE', 'EMPTY', 'FEW', 'PLENTY', 'UNKNOWN']).optional(),
      /** Moon reading taken by the probe at arrival (Ay S23, V39). */
      moon: probeMoonSchema.optional(),
      /**
       * THE THREE READINGS D199 ADDED: the shape of what fires, the Aegis charge at
       * arrival and the hulls in the line that fire nothing. Absent on a report
       * written before them — which is "never measured", never "measured at zero".
       */
      classReading: classReading.optional(),
      shield: band.optional(),
      unarmed: band.optional(),
      /**
       * KLAN SAVUNMA DESTEĞİ (owner K9). The world's posture, exact, and the clanmates'
       * ships standing there as a reading of their own. Null/absent before ruleset 15;
       * `support` null where the posture cannot hold any.
       */
      posture: z.enum(['ESCAPE', 'SUPPORT', 'HOLD']).nullable().optional(),
      /** F1: the posture exactly; `posture` reads ESCAPE_SUPPORT as ESCAPE for older clients. */
      stance: defenceStance.nullable().optional(),
      /** F2 E5: the target clan's level at the look (its alarm and corridor); absent outside a clan. */
      clanLevel: z.number().int().min(1).max(10).optional(),
      support: z.object({
        supporters: z.number().int().nonnegative(),
        defence: band,
        fleetSize: band,
        classReading: classReading.nullable(),
      }).nullable().optional(),
      detected: z.boolean(),
    }),
    'intel.probeReports',
  ),
  /**
   * Worlds this commander may not probe again yet, with the instant each reopens.
   *
   * Only worlds still inside the window are listed, so an absent entry means the
   * control is free. `.default([])` keeps a client one deploy ahead of its server
   * from failing the whole intel read over a field that is not there yet.
   */
  probeCooldowns: z
    .array(z.object({ targetPlanetId: z.string(), readyAt: z.coerce.date() }))
    .default([]),
  /** Probes a battery shot down in the last day (2026-11-24): no report came, the loss stands in its place. */
  probeLosses: z
    .array(z.object({
      missionId: z.string(),
      targetPlanetId: z.string(),
      targetName: z.string(),
      targetUsername: z.string(),
      at: z.coerce.date(),
      /** Where on the approach it was hit, in game units; absent from an older server. */
      point: shotPoint.optional(),
      /** When the battery opened fire and where the craft was then (2026-11-25). */
      firedAt: z.coerce.date().optional(),
      from: shotPoint.optional(),
    }))
    .optional(),
  /** This commander's own batteries' shots, for the galaxy's moment (2026-11-24). */
  probeShotsFired: z
    .array(z.object({
      id: z.string(), planetId: z.string(), at: z.coerce.date(), point: shotPoint,
      firedAt: z.coerce.date().optional(), from: shotPoint.optional(),
    }))
    .optional(),
  probeCost: resources,
});

export const collectSchema = z.object({
  moved: resources,
  /** Would not fit; still sitting in the works rather than destroyed. */
  blocked: resources,
  alloy: z.number(),
  crystal: z.number(),
  deuterium: z.number(),
  bufferAlloy: z.number(),
  bufferCrystal: z.number(),
  bufferDeuterium: z.number(),
  ...withPlanet,
});

export const watchSchema = z.object({
  slot: z.number(),
  targetPlanetId: z.string(),
  /** When this slot may be re-pointed. Null means now. D18. */
  cooldownUntil: z.coerce.date().nullable(),
});

export const probeSchema = z.object({
  missionId: z.string(),
  arriveAt: z.coerce.date(),
  flightMinutes: z.number(),
});

/* ── the return moment ──────────────────────────────────────── */

export const unlockable = z.enum(['TELESCOPE', 'RADAR', 'EXPLORER', 'VEIL']);

const pendingThread = z.object({
  radiationBombLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  monumentId: z.string().optional(),
  monumentOrdinal: z.number().int().min(1).max(8).optional(),
  /** Klan Savunma Desteği: a `transfer` that is a support wave's leg. Optional for a rolling deploy. */
  clanSupport: z.boolean().optional(),
  /** F2 Klan Koridoru: a clan flight's first leg, drawn as the clan's fast lane. */
  corridor: z.boolean().optional(),
  /** Y9: the commander ship flying at the rear of this craft; your own craft only. */
  admiral: z.object({ ship: z.enum(SHIP_CLASSES), level: z.number().int().min(1), hurt: z.literal(true).optional() }).optional(),
  /** G17: Optik Örtü rides on this leg of your own craft; drawn cloaked. */
  veiled: z.literal(true).optional(),
  /** v2 G5: your own raid on a base; once there it waits in orbit for your order. */
  overBase: z.literal(true).optional(),
  /**
   * The mission's own id. YOUR OWN CRAFT ONLY — an inbound thread has none.
   *
   * It is the volley's seed, and it is the same string `/api/galaxy/traffic`
   * publishes as a contact's key — which is what makes the attacker and every
   * bystander watch the identical bombardment rather than each generating their
   * own (D52).
   */
  id: z.string().optional(),
  /**
   * `trade` IS A CONVOY OUT AT THE MERCHANT. D156.
   *
   * Not optional and not forward-compatible by accident: this schema is strict
   * about `kind`, so the moment one convoy exists in the galaxy EVERY pending read
   * for that commander fails to parse and the whole mission strip goes blank —
   * their raids included. Its `targetName` is the event-kind identifier
   * `TRADE_SHIP` rather than a sentence; the locale files own the name.
   */
  kind: z.enum([
    'fleet', 'probe', 'incoming', 'transfer', 'settlement', 'death_star', 'pirate', 'trade',
    'intergalactic_convoy', 'monument', 'radiation_bomb', 'unknown_signal',
  ]),
  targetName: z.string(),
  originPlanetId: z.string().uuid().optional(),
  /**
   * WHICH PIRATE A `pirate` THREAD IS AT. D150.
   *
   * There is no world on the far end, so `targetPlanetId` is absent and
   * `targetName` carries the callsign. The level and callsign arrive structured
   * because the sentence that names a pirate belongs in the locale files, not in
   * a server response.
   */
  pirate: z
    .object({ level: z.number().int().min(1).max(4), callsign: z.string() })
    .optional(),
  minutesRemaining: z.number(),
  /** The exact landing instant, on your own craft and on an inbound one alike. */
  arriveAt: z.coerce.date(),
  /** Exact phase boundaries on an intergalactic convoy thread. */
  engagementEndsAt: z.coerce.date().optional(),
  homeAt: z.coerce.date().optional(),
  leg: z.enum(['outbound', 'return']).optional(),
  /**
   * What is in it — your own craft, or an inbound attack at RADAR L5. D123.
   *
   * COMPOSITION USED TO BE FREE AND IS NOT ANY MORE. Since D24 every craft in the
   * galaxy was readable down to the hull on `/api/galaxy/traffic`, so the top two
   * rungs of the Radar ladder sold facts a logged-in player already had. A public
   * Radar contact now carries a `mass` silhouette and no roster. Telescope sight
   * can resolve a transit manifest separately; this field is also the attributed
   * inbound-warning channel that Radar L5 earns when a fleet is coming for you.
   */
  fleet: fleet.optional(),
  /** Subset of the manifest being towed on a resolved return leg. */
  towing: fleet.optional(),
  /** How big the inbound force looks. RADAR L4. D123. */
  mass: massClass.optional(),
  /** A colony ship's Telescope can tell a pirate raid from a pirate scout that only looks. */
  raider: z.enum(['SCOUT', 'PIRATE']).optional(),
  /** Which world it left. RADAR L5, the top of the ladder. D123. */
  originName: z.string().optional(),
  /**
   * THE WORLD THIS THREAD IS HEADING TOWARD.
   *
   * Not a radar product and never was: it is the defender's own world. It was
   * simply missing, so a commander with four worlds was told "incoming, six
   * minutes" and could not work out where to move the fleet. On your own craft it
   * is the mission destination, so an action can recognise an irreversible launch
   * even when the world has no visible name. Optional for rolling deploys.
   */
  targetPlanetId: z.string().optional(),
  /** Ay S13/S24: which body the flight is aimed at or departed from. Optional on legacy servers. */
  targetBody: worldBodySchema.optional(),
  originBody: worldBodySchema.optional(),
  /**
   * WHETHER THIS FLIGHT MAY BE TURNED AROUND. Owner decision, 2026-09-21.
   *
   * The SERVER decides, and the client only obeys: recallability depends on facts the strip does
   * not hold — that it is a transfer, that it has not already turned once, that it is still in the
   * air on this tick. A client that guessed would offer a button the server then refuses, which is
   * worse than no button on the one screen a commander reaches for when a raid is inbound.
   *
   * Absent on every flight that cannot be recalled, which is most of them, and on any server that
   * predates the field.
   */
  recallable: z.boolean().optional(),
  /** Native monument flights recall their current survivors through a whole-wave intent. */
  monumentRecall: z.object({
    minutes: z.number().finite().nonnegative(),
  }).optional(),
  /**
   * THE PACE THIS LEG FLIES AT, 1 = full speed. YOUR OWN CRAFT ONLY. Spec S1.
   *
   * The Fleet page labels a slowed flight with it. Since 2026-10-06 a return leg reads the
   * pace that went out: survivors fly home as slowly as they flew. Absent on an inbound
   * attack and on any server that predates the field.
   */
  pace: z.number().positive().max(BOOST_PACES[0]).optional(),
  /**
   * THE CONTACT ON THE DISC THIS WARNING IS ABOUT. `incoming` ONLY. D162.
   *
   * An inbound warning has no `path` and never will — the attacker's route is not
   * sold at any radar level — so the strip had nothing to focus with, and the one
   * row a defender most wants to look at did nothing when pressed. This is the key
   * the SAME craft carries on `/api/galaxy/traffic`, which already flags which
   * contact is coming for you, so it discloses no new fact: it joins two rows the
   * client was handed separately.
   *
   * Where no circle covers the craft there is no contact carrying this id, and the
   * row simply offers no focus — the fog stays in the contact query.
   */
  contactId: z.string().optional(),
  /**
   * ABSENT on an inbound attack, always. Its origin is what Radar L5 sells and its
   * heading is most of what L2's bearing costs, so the server never sends one —
   * there is no field here for a modified client to read.
   */
  path: z
    .object({
      from: vec3,
      to: vec3,
      departAt: z.coerce.date(),
      arriveAt: z.coerce.date(),
    })
    .optional(),
  /**
   * WHEN A CLOUD FINISHES THIS WING IN THE AIR (radiation, D15). Own flights only and only
   * when it will; the disc takes the craft off at this moment rather than flying it to a
   * landing that never happens. The server works it out: it holds the whole path.
   */
  fadeAt: z.coerce.date().optional(),
  /** The convoy continues along its diameter during the five-second volley. */
  engagementPath: z
    .object({
      from: vec3,
      to: vec3,
      departAt: z.coerce.date(),
      arriveAt: z.coerce.date(),
    })
    .optional(),
});

export const pendingSchema = z.object({ pending: z.array(pendingThread) });

/**
 * A LAUNCH ANSWERS WITH THE FLEET IT JUST CREATED. D53.
 *
 * The most committed act in the game — there is no recall — used to be followed by
 * the disc doing nothing at all for a round trip, because the squadron only exists
 * on screen once `/api/session/pending` has been fetched again. Both lists come
 * back with the launch now, built inside the same transaction and in exactly the
 * shape of the payloads they replace, so the craft is drawn on the frame the
 * answer lands.
 *
 * Declared here rather than up with the other mutations because it needs
 * `pendingThread`, and a schema that referenced it earlier would read `undefined`
 * at module-evaluation time.
 */
export const launchSchema = z.object({
  missionId: z.string(),
  arriveAt: z.coerce.date(),
  exposureMinutes: z.number(),
  homeDefenceAfter: z.number(),
  pending: z.array(pendingThread),
  ...withPlanet,
});

export const movementLaunchSchema = z.object({
  missionId: z.string(),
  arriveAt: z.coerce.date(),
  pending: z.array(pendingThread),
  ...withPlanet,
});

export const deathStarBuildSchema = z.object({
  assetId: z.string(),
  readyAt: z.coerce.date(),
  ...withPlanet,
});

/**
 * The charge answers with exactly the weapon's shape, because it IS the same asset
 * lifecycle — one row, one completion event, one planet view back (D53).
 */
export const interceptorBuildSchema = deathStarBuildSchema;
export const probeBatteryBuildSchema = z.object({ readyAt: z.coerce.date(), ...withPlanet });
export const radiationBombBuildSchema = deathStarBuildSchema;
export const radiationBombLaunchSchema = z.object({
  flightId: z.string().uuid(),
  departAt: z.coerce.date(),
  arriveAt: z.coerce.date(),
});

export const deathStarLaunchSchema = z.object({
  missionId: z.string(),
  arriveAt: z.coerce.date(),
  pending: z.array(pendingThread),
  ...withPlanet,
});

/**
 * THE RETURN STORY, AS KINDS AND PARAMETERS. S3: the server says what happened, this
 * client words it in the reader's language; reading it moves nothing, and `asOf` is
 * what a dismissal closes the window up to.
 */
const returnEntry = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('raid_result'), params: z.object({ grade, loot: z.number(), lost: z.number(), opponent: z.string().optional(), firstVictory: z.boolean().optional(), beatenBy: z.string().optional() }), at: z.coerce.date() }),
  z.object({ kind: z.literal('raided'), params: z.object({ grade, loot: z.number(), lost: z.number() }), at: z.coerce.date() }),
  z.object({ kind: z.literal('scan_detected'), params: z.object({ count: z.number() }), at: z.coerce.date() }),
  z.object({ kind: z.literal('convoy_result'), params: z.object({ resources: z.number(), ships: z.number() }), at: z.coerce.date() }),
  z.object({ kind: z.literal('fleet_returned'), params: z.object({ resources: z.number(), ships: z.number(), alloy: z.number().optional(), crystal: z.number().optional(), deuterium: z.number().optional(), lost: z.number().optional() }), at: z.coerce.date() }),
  z.object({ kind: z.literal('accrued'), params: z.object({ alloy: z.number(), crystal: z.number(), deuterium: z.number().optional() }), at: z.coerce.date() }),
  z.object({ kind: z.literal('unlock'), params: z.object({ unlock: unlockable }), at: z.coerce.date() }),
]);

export const returnSchema = z.object({
  awayMinutes: z.number(),
  asOf: z.coerce.date(),
  entries: z.array(returnEntry),
  pending: z.array(pendingThread),
  /** A world's instruments; aboard a colony ship, the systems that came back online and wait to be announced (F5). */
  newUnlocks: z.array(z.union([unlockable, z.enum(STARTER_FEATURES)])),
});

/** The dismissal's answer: the window is closed up to what was read. */
export const returnSeenSchema = z.object({ ok: z.literal(true) });

export const unlocksSchema = z.object({ unlocked: z.array(unlockable) });

/**
 * A report records this battle's forces and outcomes, not current inventory.
 * Full opposing rosters require the same frozen permission as the replay;
 * otherwise the caller receives only confirmed opposing losses.
 *
 * `yourFleet` is the caller's force. `theirFleet` is the opposing starting force,
 * disclosed under the same frozen half-power permission as the replay. A missing
 * visibility field identifies a client/server rolling upgrade, not an empty force.
 */
const ordinaryBattleReport = z.object({
  replayStatus: z.enum(['AVAILABLE', 'NOT_RECORDED', 'INSUFFICIENT_FORCE', 'TOO_LARGE']).optional(),
  enemyFleetVisibility: z.enum(['FULL', 'INSUFFICIENT_FORCE', 'UNKNOWN']).optional(),
      /** Absent only on battle reports cached before strategic reports existed. */
      kind: z.literal('BATTLE').optional(),
      id: z.string(),
      /**
       * Present on current servers; optional so an old cached report still opens
       * normally — and NULLABLE since D150, because a pirate battle has no mission.
       */
      missionId: z.string().nullish(),
      /**
       * THE OTHER BINDER. D150.
       *
       * A pirate raid is not a `missions` row, so its report is addressed by the
       * raid instead. Signals matches a notification's `refId` against BOTH, which
       * is what makes a pirate notification open its own report.
       */
      pirateRaidId: z.string().nullish(),
      /**
       * THE DEUTERIUM THE READER'S OWN LAUNCH PAID. S4.
       *
       * The balance's fuel term, as stored at launch. Null for the defender, for a pirate
       * raid, and for a launch older than the record; absent from a server a deploy behind.
       */
      fuelPaid: z.number().nonnegative().nullish(),
      /**
       * What was on the other side, when it was not a commander. IDENTIFIED sight.
       *
       * `damageMult` is the fight's only combat modifier and `capturedHull` is its
       * only prize — both were decided by the server and thrown away on the way to
       * the screen, which is the most expensive kind of bug this project ships.
       * Optional so a cached report from before them still opens.
       */
      /** Aboard a colony ship only: what stood on the other side, so a report never prints a raw name for it. */
      opponentKind: z.enum(['SHIP', 'OUTPOST', 'PIRATES']).optional(),
      /** Aboard, an outpost whose guard this raid killed: until then nothing stands there. */
      guardDownUntil: z.coerce.date().nullable().optional(),
      /** Aboard: the first decisive win over an outpost guard, the one that unseals the victory crate. */
      firstVictory: z.boolean().optional(),
      /** Aboard: the outpost's guard was down before this fleet landed; the ship whose raid took it. */
      beatenBy: z.string().nullable().optional(),
      pirate: z
        .object({
          level: z.number().int().min(1).max(4),
          callsign: z.string(),
          damageMult: z.number().default(1),
          capturedHull: hullId.nullish(),
        })
        .nullish(),
      at: z.coerce.date(),
      grade,
      targetBody: worldBodySchema.optional(),
      rounds: z.array(
        z.object({
          round: z.number(),
          distributedFire: z.literal(true).optional(),
          targetLimit: z.number().int().positive().optional(),
          /** Null means the immutable report predates detailed calculation telemetry. */
          attackerRoll: z.number().nullable().optional(),
          defenderRoll: z.number().nullable().optional(),
          attackerDamage: z.number(),
          defenderDamage: z.number(),
          shieldBefore: z.number().nullable().optional(),
          shieldAfter: z.number().nullable().optional(),
          shieldAbsorbed: z.number(),
          shieldBreakerDamage: z.number(),
          attackerShipShieldAbsorbed: z.number().nonnegative().optional(),
          defenderShipShieldAbsorbed: z.number().nonnegative().optional(),
          attackerHullDamage: z.number().nullable().optional(),
          yourRetreated: fleet.optional(),
          theirRetreatedCount: z.number().int().nonnegative().optional(),
          attackerLosses: fleet,
          defenderLosses: fleet,
        }),
      ),
      attacking: z.boolean(),
      opponentName: z.string(),
      opponentPlanet: z.string(),
      opponentPlanetId: z.string().nullable(),
      /** The other side was an unclaimed world, so there is no commander to name. */
      neutral: z.boolean().default(false),
      /** The caller's own world in this battle: launched from, or hit. D121a. */
      yourPlanet: z.string().default(''),
      yourPlanetId: z.string().nullable().optional(),
      yourLosses: fleet,
      yourRetreated: fleet.optional(),
          theirRetreatedCount: z.number().int().nonnegative().optional(),
      theirLosses: fleet,
      /** The caller's own board at contact. Empty on reports written before D121. */
      yourFleet: fleet.default({}),
      /**
       * THE FORCE THAT FLEW AT THE READER. Defender's copy only. D164.
       *
       * The second roster in this payload, and the only one that is not the
       * caller's own — because it is the one the caller watched arrive over their
       * own world. Empty for an attacker (what was standing at the target is a
       * probe's product, never a report's) and empty on any report written before
       * the attacker's roster was stored, which is what makes the fallback on the
       * sheet a real branch rather than a defensive one.
       */
      theirFleet: fleet.default({}),
      lootAlloy: z.number(),
      lootCrystal: z.number(),
      lootDeuterium: z.number(),
      /** Null on reports written before the swing was recorded. */
      dominion: dominionInteger.nullable(),
      honor: honorReceipt.nullish(),
      /** Auditable v7 equation, already mirrored into the reader's perspective. */
      dominionBreakdown: z
        .object({
          ruleVersion: z.number().int().positive(),
          lootValue: z.number().int().safe(),
          enemyPermanentLossValue: z.number().int().nonnegative().safe(),
          ownPermanentLossValue: z.number().int().nonnegative().safe(),
          rawExchange: z.number().int().safe(),
        })
        .nullish(),
      /** What the defender's Aegis soaked before anything reached a hull. */
      shieldAbsorbed: z.number().default(0),
      /** Immutable battle-time Aegis state; null on reports that predate telemetry. */
      shieldBefore: z.number().nullable().optional(),
      shieldAfter: z.number().nullable().optional(),
      /** Attacker only: the holds were full, so stock was left on the ground. */
      cargoLimited: z.boolean().default(false),
      /** Defender only: ground guns that walked back out of their own wreckage. */
      defenceSalvage: fleet.default({}),
      /**
       * The reader's own ships that came out damaged (Kalıcı gemi hasarı). A defender's
       * were judged on the spot; a raider's are judged when they land. Empty on older reports.
       */
      yourDamage: z.array(z.object({
        hull: hullId,
        count: z.number().int().min(1),
        // HP wounds can be smaller than one basis point; legacy reports omit the remainder.
        damageBp: z.number().int().min(0).max(9999),
        remainderBp: z.number().finite().min(0).lt(1).optional(),
      })).default([]),
      /**
       * Defender only: what this defeat broke on the colony. Koloni arızaları.
       * Optional for a rolling deploy, like `salvage`: a server that predates the column
       * sends nothing and the report simply has no line for it.
       */
      colonyFaults: z.array(z.enum(FAULT_KINDS)).optional(),
      /**
       * TAKTİK GERİ ÇEKİLME. The defender's full record — what ran and what the lift
       * burned, or that the tank could not pay — or the raider's bare `ESCAPED`: the
       * line emptied, and nothing about what it held. Null where the rule never came
       * into it, and on a server that predates it.
       */
      fleetEscape: fleetEscapeRecord.nullish(),
      /** Y9: the commander ships that escorted either side. Optional for a rolling deploy. */
      admirals: z.array(z.object({ side: z.enum(['attack', 'defence']), ship: z.enum(SHIP_CLASSES), level: z.number().int().min(1) })).optional(),
      /** Sentez capsules the raid wore (plan 2026-11-24 §3.5); both sides read them. Optional for a rolling deploy. */
      appliedCapsules: z.array(z.object({ id: z.enum(['OPTIC_VEIL', 'SILENT_THRUST']), count: z.number().int().positive() })).optional(),
      /**
       * Defender only: the lookback's NET loss in hours of the reader's production at
       * this battle, and whether it bought the recovery shield. Optional for a rolling
       * deploy; null to an attacker and on rows that predate the figure.
       */
      pvpBalance: pvpBalanceSchema.nullable().optional(),
      recovery: z
        .object({ lossHours: z.number().nonnegative(), shielded: z.boolean(), until: z.coerce.date().nullable().optional() })
        .nullable()
        .optional(),
      /** Historical report compatibility; current battles always send zero. */
      disruptedMinutes: z.number().default(0),
      /** What the fight left in orbit for whoever gets there first. */
      wreckValue: z.number().default(0),
      /** F2 E4: what the defending clan's treasury took from the wreck; null to a raider or when nothing. */
      clanPurse: resources.nullable().optional(),
      /**
       * What the attacker's Garbage Collectors lifted before the field formed. D200.
       * Both sides get it; absent on a report from a server that predates the hull.
       */
      salvage: resources.optional(),
      /** Launch-time clan identities; they do not rewrite when somebody later leaves. */
      attackerClan: z.object({ id: z.string(), name: z.string(), tag: z.string() }).nullable().optional(),
      defenderClan: z.object({ id: z.string(), name: z.string(), tag: z.string() }).nullable().optional(),
      /**
       * KLAN SAVUNMA DESTEĞİ: the defending line when it was more than one commander.
       * The raider reads names and losses only — `sent`/`survivors` arrive null.
       */
      /**
       * Klan Savunma Desteği: on a supporter's report only — the clanmate's world their ships
       * stood at, and whose line it was. Optional for a rolling deploy.
       */
      supportedAt: z.object({ planetId: z.string(), planetName: z.string(), hostName: z.string() }).optional(),
      defenseLine: z.object({
        defenderCount: z.number().int().min(2),
        /** What the support multiplied the host's Dominion by (owner, 2026-10-02). Optional for a rolling deploy. */
        dominionFactor: z.number().min(1).optional(),
        members: z.array(z.object({
          playerId: z.string(),
          name: z.string(),
          role: z.enum(['HOST', 'SUPPORT']),
          losses: fleet,
          sent: fleet.nullable(),
          survivors: fleet.nullable(),
          dominion: z.number(),
        })),
      }).optional(),
      jointWar: z.object({
        operationId: z.string(),
        clan: z.object({ id: z.string(), name: z.string(), tag: z.string() }),
        coordinatorPlayerId: z.string(),
        target: z.object({ playerId: z.string(), planetId: z.string(), name: z.string(),
          x: z.number(), y: z.number(), z: z.number() }),
        attackerCount: z.number().int().positive(),
        defenderCount: z.number().int().positive(),
        baseExchange: z.number().nullable(),
        adjustedTransfer: z.number().nullable(),
        sent: fleet, losses: fleet, survivors: fleet,
        participants: z.array(z.object({
          playerId: z.string(), name: z.string(),
          sent: fleet, losses: fleet, survivors: fleet,
          loot: resources, salvage: resources, dominion: z.number(),
          waves: z.array(z.object({
            id: z.string(), originPlanetId: z.string(), originPlanetName: z.string(),
            sent: fleet, losses: fleet, survivors: fleet,
            loot: resources, salvage: resources,
            status: clanWarContributionStatus, returnAt: z.coerce.date().nullable(),
            destinationPlanetId: z.string().nullable(),
            destinationPlanetName: z.string().nullable().default(null),
          })),
        })),
      }).optional(),
    });

const strategicBattleReport = z.object({
  honor: honorReceipt.nullable().optional(),
  radiation: z.object({ level: z.union([z.literal(1), z.literal(2), z.literal(3)]), activeUntil: z.coerce.date().nullable(),
    monumentOrdinal: z.number().int().min(1).max(8).optional(), faults: z.array(z.enum(FAULT_KINDS)).optional() }).optional(),
  kind: z.literal('STRATEGIC'),
  id: z.string(),
  missionId: z.string(),
  at: z.coerce.date(),
  attacking: z.boolean(),
  opponentName: z.string(),
  opponentPlanet: z.string(),
  opponentPlanetId: z.string().nullable(),
  yourPlanet: z.string(),
  yourPlanetId: z.string().nullable().optional(),
  outcome: z.enum(['FIRST_STRIKE', 'CAPTURED', 'INEFFECTIVE', 'INTERCEPTED', 'MOON_CRACKED', 'MOON_DESTROYED']),
  damage: z.number(),
  destroyedFleet: fleet,
  destroyedResources: resources,
  levelChanges: z.array(z.object({
    kind: z.enum(['BUILDING', 'INSTRUMENT']),
    id: z.string(),
    before: z.number().int().nonnegative(),
    after: z.number().int().nonnegative(),
  })),
  destroyedOrders: z.array(z.object({
    kind: z.enum(['BUILDING', 'HULL', 'INSTRUMENT', 'SATELLITE']),
    subject: z.string(),
    count: z.number().int().positive(),
    cost: resources,
  })),
  shieldDestroyed: z.number().nonnegative(),
  /** What the hit did to a colony's loyalty; null off a colony. Owner, 2026-10-01. */
  loyalty: z.object({ before: z.number(), after: z.number() }).nullable(),
  trigger: z.enum(['RADAR', 'TELESCOPE']).nullable(),
  attackerClan: z.null().optional(),
  defenderClan: z.null().optional(),
});

const monumentBattleReport = z.object({
  replayStatus: z.enum(['AVAILABLE', 'NOT_RECORDED', 'INSUFFICIENT_FORCE', 'TOO_LARGE']).optional(),
  enemyFleetVisibility: z.enum(['FULL', 'INSUFFICIENT_FORCE', 'UNKNOWN']).optional(),
  kind: z.literal('MONUMENT'), id: z.string(), at: z.coerce.date(),
  monument: z.object({ id: z.string(), ordinal: z.number().int().min(1).max(8), position: publicMonumentSchema.shape.position }),
  attacking: z.boolean(), grade: z.enum(['DECISIVE', 'PARTIAL', 'REPELLED']), control: z.enum(['ATTACKER', 'DEFENDER', 'EMPTY']),
  defenderCargoRetreated: z.boolean().optional(),
  yourRetreated: fleet.optional(),
          theirRetreatedCount: z.number().int().nonnegative().optional(),
  rounds: z.array(z.object({ round: z.number().int().positive(), distributedFire: z.literal(true).optional(), targetLimit: z.number().int().positive().optional(),
    yourLosses: fleet, theirLosses: fleet, yourRetreated: fleet, theirRetreatedCount: z.number().int().nonnegative() })).optional(),
  roundCount: z.number().int().nonnegative(), yourFleet: fleet, yourSurvivors: fleet, yourLosses: fleet,
  yourDamage: z.array(monumentLotSchema.pick({ hull: true, count: true, damageBp: true, remainderBp: true })),
  theirFleet: fleet.default({}), theirLosses: fleet, lootDeuterium: z.number().finite().nonnegative(), dominion: dominionInteger,
  honor: honorReceipt.nullish(),
  opponents: z.array(z.object({ kind: z.enum(['PLAYER', 'NEUTRAL']), playerId: z.string().nullable(), name: z.string(),
    clanName: z.string().nullable(), clanTag: z.string().nullable() })).default([]),
  /** Y9: the escorts beside the attack. Optional for a rolling deploy. */
  admirals: z.array(z.object({ side: z.enum(['attack', 'defence']), ship: z.enum(SHIP_CLASSES), level: z.number().int().min(1) })).optional(),
});
export type MonumentBattleReport = z.infer<typeof monumentBattleReport>;

export const reportsSchema = z.object({
  reports: tolerantList(z.union([ordinaryBattleReport, strategicBattleReport, monumentBattleReport]), 'reports'),
  rivals: z.array(z.object({
    planetId: z.string(),
    playerId: z.string(),
    battles: z.number().int().nonnegative(),
    attacks: z.number().int().nonnegative(),
    defences: z.number().int().nonnegative(),
    dominionGained: dominionInteger.nonnegative(),
    dominionLost: dominionInteger.nonnegative(),
    lastInteractionAt: z.coerce.date(),
    lastKnownFleet: fleet.nullable(),
    lastKnownAt: z.coerce.date().nullable(),
  })),
});
/** Kept as the ordinary report type for existing callers and cached fixtures. */
export type BattleReport = z.infer<typeof ordinaryBattleReport>;
export type StrategicBattleReport = z.infer<typeof strategicBattleReport>;
export type Report = z.infer<typeof reportsSchema>['reports'][number];
export type RivalSummary = z.infer<typeof reportsSchema>['rivals'][number];

/**
 * `kind` IS A STRING, NOT AN ENUM, AND THAT IS DELIBERATE. D45.
 *
 * It was `z.enum([...])`, which meant the day the server learned a fifth kind
 * every older client stopped being able to parse the list AT ALL — one unknown
 * value fails the array, the query errors, `data` is undefined, and Signals
 * renders its empty state. The player is not shown a broken row; they are shown
 * "Nothing yet. The galaxy tells you when a fleet moves against you", which is a
 * lie about their entire history.
 *
 * Parsed as a string, an unrecognised kind is one row this build cannot describe.
 * `describeNotification` returns null for it and Signals leaves it out of both the
 * list and the count, so the surface degrades by exactly one line instead of all
 * of them. The payload was already `unknown` for the same reason.
 */
export const notificationsSchema = z.object({
  notifications: tolerantList(
    z.object({
      id: z.string(),
      kind: z.string(),
      /** The mission/run that produced this news; null for player-level unlocks. */
      refId: z.string().nullable().optional(),
      payload: z.unknown(),
      seen: z.boolean(),
      at: z.coerce.date(),
    }),
    'notifications',
  ),
});

export const markedSchema = z.object({ marked: z.number() });

/* ── mining · D19 ───────────────────────────────────────────── */

/**
 * A rock crossing the disc.
 *
 * The whole trajectory arrives, not a position: the client animates it from its
 * own clock exactly as it does fleets, so a field of forty moving rocks costs one
 * request rather than a stream (A4, A5). The endpoint projects this shape only for
 * rocks already earned by the caller's sensor history; the opaque id and private
 * schedule prevent clients from enumerating unseen targets.
 */
export const asteroidSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
  level: z.number(),
  ore: z.number(),
  oreRemaining: z.number(),
  /** Share of the haul that comes back as crystal. */
  crystalShare: z.number(),
  radius: z.number(),
  period: z.number(),
  phase: z.number(),
  inclination: z.number(),
  ascendingNode: z.number(),
  speed: z.number(),
  appearsAt: z.number(),
  expiresAt: z.number(),
  active: z.boolean(),
  isotopeRich: z.boolean(),
  deuteriumShare: z.number().nullable(),
  /** Kişisel kaya (plan 2026-11-20 §5.2): laid at this commander's landing, seen and mined by them alone. */
  personal: z.literal(true).optional(),
}).strict();

export const miningSchema = z.object({
  /**
   * Is a Derrick in orbit. D25 — a satellite you have or do not, never a level.
   *
   * This field was `drill: number` and the mismatch was invisible in every way
   * that matters: the endpoint still answered 200, the client still compiled, and
   * Zod rejected the body at the boundary — so the query failed, `data` stayed
   * undefined, and the entire asteroid field vanished from the disc with no error
   * anywhere. `test/api-contract.test.ts` exists because of this.
   */
  derrick: z.boolean(),
  craftSpeed: z.number(),
  craftHold: z.number(),
  /** What a Derrick would make of the hold, so the interface can sell one. */
  derrickHold: z.number(),
  /**
   * Legacy aggregate clock. New clients count `craftCooldowns` independently;
   * a rest never holds another ready craft. Retained for already-open clients.
   *
   * A trip too short to have cost anything (a wreck field over your own world is
   * a zero-length leg) rests the craft for a minute when they land. The instant is
   * published rather than only refused, because D124 forbids a rule the player
   * cannot see and `PROSPECTOR.returnSpeedFactor` refuses "a timer with nothing on
   * screen" in as many words.
   *
   * `.nullish()` with a null default so a client ahead of its server parses the
   * whole payload instead of losing the asteroid field over one absent field —
   * the exact failure this file's contract tests exist for.
   */
  craftReadyAt: z.coerce.date().nullish().transform((at) => at ?? null),
  /** Independent landed batches. Optional only during mixed-version rollout. */
  craftCooldowns: z.array(z.object({
    runId: z.string().uuid(),
    craft: z.number().int().positive(),
    readyAt: z.coerce.date(),
  })).optional(),
  asteroids: z.array(asteroidSchema),
  nextFieldChangeAt: z.coerce.date().nullable(),
  /** Wreck fields left by battles. Public in full — size, place and clock. D32. */
  debris: z.array(
    z.object({
      id: z.string(),
      /**
       * The world this wreckage orbits, or NULL when there is none. D150.
       *
       * A pirate battle happens at a rendezvous in open space, so the position
       * moved onto `at` and this became the answer to a narrower question: which
       * world's ring is this drawn against.
       */
      planetId: z.string().nullable(),
      body: worldBodySchema.optional(),
      at: vec3,
      alloy: z.number(),
      crystal: z.number(),
      deuterium: z.number(),
      minutesLeft: z.number(),
    }),
  ),
  runs: z.array(
    z.object({
      id: z.string(),
      /** Origin world. Optional only for rolling compatibility with older servers. */
      planetId: z.string().uuid().optional(),
      targetKind: z.enum(['asteroid', 'debris']),
      asteroidId: z.string().regex(/^[A-Za-z0-9_-]{22}$/).nullable(),
      debrisFieldId: z.string().nullable(),
      status: z.enum(['outbound', 'returning', 'done']),
      craft: z.number(),
      departAt: z.coerce.date(),
      arriveAt: z.coerce.date(),
      /** Explicit null means this server supports commander recall; absent is legacy. */
      recalledAt: z.coerce.date().nullable().optional(),
      homeAt: z.coerce.date().nullable(),
      /** The point the craft was aimed at — where it and the rock meet. */
      intercept: vec3,
      minedAlloy: z.number(),
      minedCrystal: z.number(),
      minedDeuterium: z.number(),
    }),
  ),
});

/** Caller-filtered field plus public debris, invalidated by shard-wide mining events. */
export const miningFieldSchema = miningSchema
  .pick({ asteroids: true, debris: true, nextFieldChangeAt: true });

/** Private half fetched only for this commander's selected world. */
export const miningStatusSchema = miningSchema
  .pick({
    derrick: true,
    craftSpeed: true,
    craftHold: true,
    derrickHold: true,
    craftReadyAt: true,
    craftCooldowns: true,
    runs: true,
  })
  .extend({
    /** Active isotope rocks this world has earned the right to recognise. */
    isotopes: z.array(z.object({
      id: z.string().regex(/^[A-Za-z0-9_-]{22}$/),
      deuteriumShare: z.number(),
    })),
  });

const miningLaunchBaseSchema = z.object({
  runId: z.string(),
  /**
   * ABSENT ON A HARVEST. D32.
   *
   * The two launches share this shape because a haul IS a mining run, but a wreck
   * field is not in the generated asteroid field and has no index. Required, this
   * rejected every successful harvest the server ever answered.
   */
  asteroidId: z.string().regex(/^[A-Za-z0-9_-]{22}$/).optional(),
  craft: z.number(),
  arriveAt: z.coerce.date(),
  flightMinutes: z.number(),
  intercept: vec3,
  capacity: z.number(),
});

/**
 * A MINING OR SALVAGE LAUNCH CLOSES EVERY READ IT MOVES. D120.
 *
 * The run used to appear only after `/api/mining/status` returned, while the
 * departed craft and occupied bay needed `/api/planet` and older pending reads
 * could still land afterwards. All three authoritative views now come from the
 * launch transaction, so one POST response is enough to draw the craft.
 */
export const miningLaunchSchema = miningLaunchBaseSchema.extend({
  mining: miningStatusSchema,
  pending: z.array(pendingThread),
  ...withPlanet,
});

/** An outbound Prospector turn, with every private view changed by that action. */
export const miningRecallSchema = z.object({
  runId: z.string().uuid(),
  homeAt: z.coerce.date(),
  mining: miningStatusSchema,
  pending: z.array(pendingThread),
  ...withPlanet,
});

const vec = z.object({ x: z.number(), y: z.number(), z: z.number() });

/**
 * THE PIRATES THIS COMMANDER CAN SEE OR REMEMBERS. D150 · D158 · D160.
 *
 * A pirate is remembered exactly as an asteroid is (D143): once it has been inside
 * a Telescope circle it stays on this list, and stays raidable, until it dies or
 * the season takes it. So the list no longer shrinks when a target flies out of
 * reach — an opportunity that expires while the fleet is being packed is not a
 * decision (D124).
 *
 * `remembered` SAYS WHICH ENTRIES NO CIRCLE IS COVERING RIGHT NOW — a statement
 * about SIGHT, not about age. The figures are current either way: an orbit is a
 * solved function of time and the crew is the lane's live state, exactly as a
 * discovered rock keeps reporting its remaining ore to a commander with no eyes on
 * it. What the flag buys is the disc drawing such a craft faded, so a player can
 * tell what they are looking at from what they are only tracking.
 *
 * The current server includes only IDENTIFIED pirates in this list. The parser
 * still accepts CONTACT for an older server during a rolling deploy. Radar-only
 * contacts remain anonymous in galaxy traffic. Nothing here carries an orbit:
 * radius, period and phase ARE the route, and a route is what the fog refuses.
 */
export const piratesSchema = z.object({
  originPlanetId: z.string(),
  pirates: z.array(z.object({
    id: z.string(),
    /** Four characters off the opaque handle. Season-unique, and leaks no index. */
    callsign: z.string(),
    zone: z.enum(['CONTACT', 'IDENTIFIED']),
    /**
     * NO CIRCLE COVERS THIS ONE RIGHT NOW. D160.
     *
     * It is on the list because the commander identified it once. The figures below
     * are still current — the rock lane's own terms — so this marks a craft that
     * cannot be SEEN, not one whose numbers are stale. Optional so a client ahead of
     * its server still parses, and absent rather than `false` for the same reason
     * every other flag on this wire is.
     */
    remembered: z.literal(true).optional(),
    at: vec,
    /** Minutes until it leaves the disc for good. A deadline, so it is public. */
    expiresInMinutes: z.number(),
    /**
     * The soonest rendezvous this world's FASTEST hull could keep, or null.
     *
     * A best case, and labelled as one: a fleet flies at its slowest ship, so the
     * launch itself is the authority on the actual squadron. Solved on the server
     * because a second implementation of a numerical intercept would put a
     * different minute on the screen than the one the launch used.
     */
    reachMinutes: z.number().nullable(),
    /**
     * THE EXACT FLIGHT TIME FOR EVERY SPEED THIS WORLD CAN FIELD.
     *
     * A fleet flies at its slowest hull, so these are not samples of a curve —
     * they are the complete set of answers. The launch sheet reads the entry for
     * the slowest ship the player has picked and quotes the minute the server will
     * actually use, without a second request and without a client-side solver.
     */
    /**
     * One entry per hull standing at the caller's world, with the rendezvous the
     * launch will actually use. Keyed by HULL, never by speed: the published
     * figures carry the world's Beacon and the commander's Propulsion, and the
     * client only knows the catalogue — matching those two scales quoted the wrong
     * ship's flight time and offered launches the server then refused. A hull that
     * is absent cannot reach this pirate.
     */
    reach: z.array(z.object({
      hull: hullId,
      minutes: z.number(),
      distance: z.number(),
      /**
       * WHERE THE MEETING HAPPENS, so the disc can draw it before the fleet is
       * committed. D155.
       *
       * A pirate flies a closed orbit, so the aim point is ahead of it and — for
       * the heaviest wings — can be most of a lap ahead. Written but not drawn,
       * that read as the squadron setting off in an unrelated direction; the
       * mining lane solved the same complaint by marking the point (D40).
       */
      at: vec,
    })),
    /** The same table solved at a Kılavuz escort's speed (Y9); only its commander gets it. */
    escortReach: z.array(z.object({ hull: hullId, minutes: z.number(), distance: z.number(), at: vec })).optional(),
    /** IDENTIFIED only: what it is, what it flies, and how hard it hits. */
    level: z.number().int().min(1).max(4).optional(),
    fleet: fleet.optional(),
    damageMult: z.number().optional(),
    mass: massClass.optional(),
    silhouette: z.literal('pirate').optional(),
    /** Original hoard and prior payments, only for identified crews. Optional during rollout. */
    hoard: resources.optional(),
    lootPaid: resources.optional(),
  })),
});

/**
 * A LAUNCHED RAID, with the strip and the world it left. D53 · D150.
 *
 * The same three-view answer a mining launch gives, and for the same reason: the
 * craft is drawn on the frame the response lands, and an older read already in
 * flight cannot land afterwards and erase it.
 */
/** A pirate raid turned home before its engagement (owner, 2026-10-08). `homeAt` is null if nothing survived the turn. */
export const tradeRecallSchema = z.object({
  runId: z.string(),
  homeAt: z.coerce.date().nullable(),
});

export const pirateRecallSchema = z.object({
  raidId: z.string(),
  homeAt: z.coerce.date().nullable(),
});

export const pirateRaidSchema = z.object({
  raidId: z.string(),
  pirateId: z.string(),
  level: z.number().int().min(1).max(4),
  callsign: z.string(),
  fleet,
  departAt: z.coerce.date(),
  arriveAt: z.coerce.date(),
  flightMinutes: z.number(),
  intercept: vec,
  /** Deuterium taken for BOTH legs at launch, and never refunded. D136. */
  fuel: z.number(),
  pending: z.array(pendingThread),
  ...withPlanet,
});

/**
 * A LAUNCHED CONVOY, with the strip and the world it left. D53 · D156.
 *
 * The same three-view answer the mining and pirate launches give, and for the same
 * reason: the convoy is drawn on the frame the response lands, and an older read
 * already in flight cannot land afterwards and erase it.
 *
 * `rate` COMES BACK FROM THE SERVER rather than being read off the merchant chip.
 * It is frozen on the run at launch, so the figure the return leg will actually
 * pay is the figure the answer states — the client never has to assume that the
 * ship it quoted against is the ship the server priced against.
 */
export const tradeLaunchSchema = z.object({
  runId: z.string(),
  occurrenceId: z.string(),
  fleet,
  give: resources,
  want: resources,
  rate: tradeRateSchema,
  departAt: z.coerce.date(),
  arriveAt: z.coerce.date(),
  flightMinutes: z.number(),
  /** Where the convoy meets the merchant. Solved once, frozen, and drawn (D155). */
  intercept: vec,
  /** Deuterium taken for BOTH legs at launch, and never refunded. D136. */
  fuel: z.number(),
  pending: z.array(pendingThread),
  ...withPlanet,
});

/** One immutable strike quote accepted and frozen by the convoy launch route. */
export const intergalacticConvoyLaunchSchema = z.object({
  runId: z.string(),
  occurrenceId: z.string().uuid(),
  fleet,
  tech: techLevels,
  departAt: z.coerce.date(),
  arriveAt: z.coerce.date(),
  engagementEndsAt: z.coerce.date(),
  homeAt: z.coerce.date(),
  flightSeconds: z.number().finite().nonnegative(),
  intercept: vec3,
  engagementEnd: vec3,
  returnPoint: vec3,
  fuel: z.number().int().nonnegative(),
  productionCap: resources,
  resourceQualityFactor: z.number().min(0).max(1),
  shipQualityFactor: z.number().min(0).max(1),
  cargo: z.number().nonnegative(),
  quotedResourceReward: resources,
  shipDropChance: z.number().min(0).max(1),
  pending: z.array(pendingThread),
  ...withPlanet,
}).strict();


/**
 * Other players' fleets, deliberately unattributable.
 *
 * No id, owner, kind or destination — and `from`/`to` are points on the middle of
 * a flight, not the planets at either end. See the server's `services/traffic.ts`
 * for why each of those is load-bearing.
 */
/**
 * OTHER PEOPLE'S CRAFT. D24.
 *
 * Position is public; intent is not. `from`/`to` are a BEARING WINDOW — where a
 * contact is now and where it will be a few minutes from now — so the disc can
 * animate it smoothly without ever carrying the world it left or the world it is
 * about to reach. There is no field here for a modified client to turn into a
 * route.
 *
 * `minutesRemaining` is the single exception, only ever populated for an
 * authorised `mining` contact: once this commander has discovered the rock, its
 * clock makes the contested race visible. Its LINE was published too until
 * 2026-09-19, when the owner removed it; there is no field for one now.
 *
 * Radar is a silhouette, Telescope is sight, and cargo is never public. `mass`
 * says roughly how much is crossing in the Radar band. `fleet` is present only
 * once an actual fleet is inside Telescope sight and carries the exact hull tally.
 * There is no field for ore or loot: cargo belongs to the commander who sent it.
 */
export const trafficSchema = z.object({
  contacts: z.array(
    z.object({
      appearance: z.object({ engineId: z.string().optional(), probeId: z.string().optional(), flagId: z.string().optional(), shipSkins: shipCosmeticEquipmentSchema.optional() }).optional(),
      /** Stable for the flight, so focus survives a refetch. Maps to nothing else. */
      id: z.string(),
      /**
       * `unknown` IS A CRAFT YOU CAN SEE AND CANNOT IDENTIFY. D125.
       *
       * Outside your Telescope's reach a contact keeps its position and loses
       * everything the instrument sells: no kind, so the neon cannot say whether
       * it is a warship, a scout or a drill, and no mass. It exists so the disc can
       * say THERE IS SOMETHING OUT THERE AND YOU CANNOT SEE WHAT IT IS — which is
       * an advertisement for the Telescope written in the picture rather than in a
       * tooltip (D124).
       */
      kind: z.enum(['unknown', 'fleet', 'probe', 'death_star', 'radiation_bomb', 'mining', 'harvest', 'pirate']),
      /** A scout that came to look: named for what it is, so nobody waits for it to fight. */
      scout: z.literal(true).optional(),
      radiationBombLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
      /**
       * WHAT KIND OF CRAFT A QUESTION MARK IS, WHEN RADAR L5 HAS EARNED IT.
       *
       * Only ever present on an `unknown` contact — inside telescope reach `kind`
       * already says it. The top of the radar ladder, paying out on ordinary
       * traffic rather than only on a raid aimed at you. A kind, never a roster.
       */
      silhouette: z
        .enum(['unknown', 'fleet', 'probe', 'death_star', 'radiation_bomb', 'mining', 'harvest', 'pirate'])
        .optional(),
      from: vec,
      to: vec,
      startAt: z.coerce.date(),
      endAt: z.coerce.date(),
      /**
       * THE WINDOW ENDS WHERE THE CRAFT DOES. See `Contact.landing` on the server.
       *
       * Absent means the far end is a HEADING, and the client may coast a little
       * past it when a read is late. Present means it is the craft's stopping point
       * and coasting would fly it through the world it is landing on.
       *
       * Optional so a client ahead of its server still parses: an older payload
       * carries no flag, the coast behaves exactly as it did before, and nothing
       * breaks — the failure it prevents is cosmetic and rare, and a hard schema
       * would turn it into a disc that does not render at all.
       */
      landing: z.boolean().optional(),
      /**
       * How big it looks. Three steps, off the whole fleet's value. D123.
       *
       * Optional because an identified `mining` or `harvest` contact carries exact
       * `craft` instead, and because an older payload has none.
       */
      mass: massClass.optional(),
      /** Exact hull tally, only for an identified fleet inside Telescope sight. */
      admiral: z.object({ ship: z.enum(SHIP_CLASSES), level: z.number().int().min(1).max(20), hurt: z.literal(true).optional() }).optional(),
      fleet: fleet.optional(),
      /** Its raid's cargo rocket flies with it, or alone when no ship is left; identified fleets only. */
      capsule: z.literal(true).optional(),
      /** It waits in orbit over the base it came to attack; identified fleets only. */
      orbiting: z.literal(true).optional(),
      /** Physical prize hulls, only after exact identification. */
      towing: fleet.optional(),
      /** Identified combined strike; Radar contacts never carry this identity. */
      clanFleet: z.object({ clanId: z.string(), tag: z.string(), label: z.string() }).optional(),
      /**
       * HOW HARD A PIRATE HITS. IDENTIFIED PIRATES ONLY. D150.
       *
       * The level is the price tag — it sets the damage handicap, the roster's
       * tier ceiling and the odds of towing a hull home — so it is the Telescope's
       * product, exactly like a fleet's manifest. A Radar contact gets a question
       * mark, a mass and a silhouette, and never this.
       */
      level: z.number().int().min(1).max(4).optional(),
      /**
       * THIS ONE IS COMING FOR YOU, AND THAT IS ALL IT SAYS. D126.
       *
       * The radar's long tier, which reaches two to four times further than the
       * timed ladder and deliberately carries no clock — raising the timed ladder
       * that far was measured and refused, because notice saturates inside a
       * neighbourhood and every raid would hand over its whole flight (D9, D13).
       * It can sit on an `unknown` contact, which is the intended picture:
       * something you cannot identify, bearing down on a world you own.
       */
      inbound: z.literal(true).optional(),
      /** G17: Optik Örtü rides on this leg; only its owner's clan receives it, and draws it cloaked. */
      veiled: z.literal(true).optional(),
      /**
       * OUT OF SIGHT, STILL TRACKED. PIRATES ONLY. D160.
       *
       * Present when nothing of this commander's covers the craft right now and it
       * is on the disc because they identified it once. The point and the manifest
       * are both current — an orbit is solvable and the crew is the lane's live
       * state — so the renderer fades this craft to say the commander cannot SEE it,
       * never to imply the numbers are old.
       */
      remembered: z.literal(true).optional(),
      craft: z.number().optional(),
      minutesRemaining: z.number().optional(),
      /**
       * A PUBLIC BOMBARDMENT WITH NO SENSOR CONTACT. D52/D123.
       *
       * The event remains visible galaxy-wide, but this payload carries no real
       * craft position, bearing, silhouette or mass. The renderer must draw only
       * the volley/effects. Radar or Telescope sight removes this flag and earns
       * the ordinary contact representation instead.
       */
      effectOnly: z.literal(true).optional(),
      /**
       * THE RAID IS LANDING, AND EVERYBODY WATCHES IT. D52.
       *
       * Present only on an attack, only between `arriveAt` and `endsAt`, and only
       * ever carrying the TARGET's coordinates — which are public on every world in
       * the disc. It lets every client fire the same deterministic volley. The
       * squadron itself is a separate disclosure: `effectOnly` means no sensor saw
       * it; otherwise the contact's ordinary Radar/Telescope fields describe it.
       */
      engagement: z
        .object({
          arriveAt: z.coerce.date(),
          endsAt: z.coerce.date(),
          target: vec,
          /** Moving public target; absent for stationary worlds and pirate holds. */
          targetTo: vec.optional(),
        })
        .optional(),
      /**
       * A STRIKE LANDED HERE, AT THIS INSTANT. D106.
       *
       * The same shape as `engagement` and there for the same reason: an effect
       * everybody is supposed to watch together is PUBLISHED as a moment and a
       * place, never re-derived from a flight by each renderer that draws it. A
       * Death Star's detonation used to exist only on the attacker's own client,
       * because only the attacker held a payload it could be worked out from.
       *
       * Optional, so a client ahead of its server still parses and simply draws no
       * explosion — the same rule `landing` follows.
       */
      impact: z
        .object({ at: z.coerce.date(), target: vec })
        .optional(),
    }),
  ),
  /** An eight-second anti-strategic collision, visible only to participants or Telescope sight. */
  interceptions: z.array(z.object({
    radiationBombLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    id: z.string(),
    /** The weapon this shot killed; its surface blast never plays. Absent on older servers. */
    weaponId: z.string().optional(),
    targetPlanetId: z.string(),
    trigger: z.enum(['RADAR', 'TELESCOPE']),
    launchAt: z.coerce.date(),
    impactAt: z.coerce.date(),
    launch: vec3,
    deathStarFrom: vec3,
    collision: vec3,
  })).optional(),
  /** Public effect-only aftermath of an anti-strategic collision. */
  interceptionImpacts: z.array(z.object({
    id: z.string(),
    weaponId: z.string().optional(),
    at: z.coerce.date(),
    collision: vec3,
    effectOnly: z.boolean(),
    focusEligible: z.boolean(),
  })).optional(),
  /** Probes shot down over a world the caller's Telescope identifies; neither side named (2026-11-24). */
  probeShots: z.array(z.object({ id: z.string(), planetId: z.string(), at: z.coerce.date() })).optional(),
  /** Base seasons: the worlds somebody is attacking now; one attacker at a time (owner 2026-12-08). */
  underAttack: z.array(z.string()).optional(),
});
export type TrafficView = z.infer<typeof trafficSchema>;
export type Contact = z.infer<typeof trafficSchema>['contacts'][number];
export type StrategicInterception = NonNullable<z.infer<typeof trafficSchema>['interceptions']>[number];
export type StrategicInterceptionImpact = NonNullable<
  z.infer<typeof trafficSchema>['interceptionImpacts']
>[number];

/* ── the rehearsal, and claiming what it built ──────────────── */

/**
 * THE GALAXY BEFORE YOU HAVE AN ACCOUNT. D56.
 *
 * ONE PUBLIC REQUEST, SHAPED AS THE THREE PAYLOADS THE CLIENT ALREADY PARSES.
 * `season`, `galaxy` and `traffic` are the production schemas, reused rather than
 * mirrored — which is what lets the rehearsal answer those three routes from local
 * state without a second set of types, and what makes the contract test cover the
 * preview and the live game with the same assertions.
 *
 * `reserved` is the world the server would give this visitor: real slot, real
 * position, real name. It is a preview and not a reservation — two people looking
 * at once are shown the same slot, and whoever claims second lands on the next one.
 */
export const previewSchema = z.object({
  season: seasonSchema,
  galaxy: galaxySchema,
  traffic: trafficSchema,
  reserved: z.object({
    id: z.string(),
    name: z.string(),
    slotIndex: z.number(),
    position: vec3,
  }),
  shard: z.object({
    code: z.string(),
    name: z.string(),
    planets: z.number(),
    capacity: z.number(),
    online: z.number(),
  }),
});

/**
 * ONE DECISION THE VISITOR MADE, ON ITS WAY TO THE SERVER.
 *
 * INTENTS, NOT OUTCOMES. The rehearsal ran the same `@astera/rules` the server
 * validates with, so the screen could keep up with a finger — but what travels is
 * only ever what was PRESSED. Principle 1: the client renders and sends intent.
 *
 * A request schema rather than a response one, so the shape the client builds is
 * checked by the same tool that checks what comes back, and the server's own
 * `z.discriminatedUnion` has something to be compared against.
 */
export const claimIntent = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('upgrade'), building: buildingId }),
  z.object({ kind: z.literal('build'), hull: hullId, count: z.number().int().min(1) }),
  z.object({
    kind: z.literal('launch'),
    targetPlanetId: z.string(),
    fleet: z.record(hullId, z.number().int().min(0)),
  }),
]);

/**
 * What became of one decision the rehearsal recorded, once the server ran it.
 *
 * A refusal is a CODE and its figures, never a finished sentence (D55): the target
 * that crossed out of the tier band while somebody typed a password has to be
 * sayable in both languages.
 */
export const appliedSchema = z.object({
  kind: z.enum(['upgrade', 'build', 'launch']),
  ok: z.boolean(),
  error: z.string().optional(),
  params: z.record(z.union([z.string(), z.number()])).optional(),
});

/**
 * The claim: an account, a seat and the whole opening, in one answer.
 *
 * It carries the planet view for the same reason every mutation does (D53) — the
 * interface must never have to ask a second time for the consequence of a tap, and
 * the one call that CREATES a planet is the last place to make an exception.
 */
const claimSessionSchema = sessionSchema.extend({
  /** An existing account may claim, and its guide choice comes with it (plan F3); an older server knows nothing of it. */
  starterGuideOff: z.boolean().default(false),
});

export const planetClaimSchema = claimSessionSchema.extend({
  placement: z.object({
    shard: z.string(),
    shardName: z.string(),
    planetId: z.string(),
    planetName: z.string(),
  }),
  applied: z.array(appliedSchema),
  planet: planetSchema,
  vessel: z.undefined().optional(),
});

/** A new account claims a ship and has no planet yet (starter galaxy plan §6). */
const shipClaimSchema = claimSessionSchema.extend({
  placement: z.null(),
  applied: z.array(appliedSchema),
  planet: z.null(),
  vessel: vesselSchema,
});

/** A v2 server's claim (notebook 5.3): the account and its session only — no seat, no ship. */
const v2ClaimSchema = claimSessionSchema.extend({
  placement: z.null(),
  applied: z.array(appliedSchema),
  planet: z.null(),
  vessel: z.null(),
});

export const claimSchema = z.union([planetClaimSchema, shipClaimSchema, v2ClaimSchema]);
/**
 * What an app claim may also be. Android shells up to versionCode 18 pass on only `placement`,
 * `planet` and `applied`, so a new commander's ship never crosses the bridge (2026-11-28).
 * The client asks for it with the session it was just given.
 */
export const nativeClaimSchema = z.union([claimSchema, shipClaimSchema.extend({ vessel: z.undefined().optional() })]);

/* ── operator announcements and player feedback ───────────── */

export const announcementSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  bodyHtml: z.string(),
  publishedAt: z.coerce.date(),
  seen: z.boolean(),
});
export const announcementsPageSchema = z.object({
  announcements: z.array(announcementSchema),
});
export const announcementPublishedSchema = z.object({ announcement: announcementSchema });
export const feedbackKindSchema = z.enum(['BUG', 'SUGGESTION', 'PRAISE']);
/** A performance recording the server stored (admin only, 2026-09-19). */
export const perfSessionSavedSchema = z.object({ id: z.string().uuid() });

export const feedbackSubmittedSchema = z.object({
  feedback: z.object({ id: z.string().uuid(), createdAt: z.coerce.date() }),
});
export const adminFeedbackPageSchema = z.object({
  feedback: z.array(z.object({
    id: z.string().uuid(),
    kind: feedbackKindSchema,
    message: z.string(),
    createdAt: z.coerce.date(),
    accountId: z.string().uuid(),
    username: z.string(),
    displayName: z.string(),
  })),
});

export type Session = z.infer<typeof sessionSchema>;
export type Me = z.infer<typeof meSchema>;
export type ServerRow = z.infer<typeof serverSchema>;
export type ServerStatus = z.infer<typeof serverStatus>;
export type ServerList = z.infer<typeof serverListSchema>;
export type Placement = z.infer<typeof placementSchema>;
export type SeasonInfo = z.infer<typeof seasonSchema>;
/** One mark on the disc: where it was placed, who it is about, and its colour. D183. */
export type RivalMark = SeasonInfo['rivals'][number];
export type ActiveGalaxyEvent = z.infer<typeof activeGalaxyEventsSchema>['events'][number];
export type HistoricalSeasonResult = z.infer<typeof historicalSeasonResultSchema>;
type ParsedPlanetView = z.infer<typeof planetSchema>;
/** One broken thing on one world, as the repair surfaces read it. */
export type FaultView = NonNullable<ParsedPlanetView['faults']>[number];
type ParsedQueues = NonNullable<ParsedPlanetView['queues']>;
export type ServerBuildOrderView = NonNullable<ParsedQueues[keyof ParsedQueues]>[number];
export type ResearchOrderView = NonNullable<ParsedPlanetView['researchQueue']>[number];

export interface OptimisticResearchOrderView {
  id: string;
  slot: number;
  projectId: ResearchProjectId;
  level: number;
  cost: Resources;
  optimistic: true;
  startedAt?: undefined;
  finishesAt?: undefined;
}

export type ResearchQueueOrderView = ResearchOrderView | OptimisticResearchOrderView;

/** A tap acknowledged locally while the authoritative mutation is in flight. */
export interface OptimisticBuildOrderView {
  id: string;
  queue: BuildQueueId;
  slot: number;
  kind: ServerBuildOrderView['kind'];
  subject: string;
  count: number;
  cost: Resources;
  optimistic: true;
  startedAt?: undefined;
  finishesAt?: undefined;
}

export type BuildOrderView = ServerBuildOrderView | OptimisticBuildOrderView;
export type PlanetView = Omit<ParsedPlanetView, 'queues' | 'researchQueue'> & {
  queues?: {
    CONSTRUCTION: BuildOrderView[];
    YARD: BuildOrderView[];
    /** The Repair Station's lane; absent from an older server. */
    REPAIR?: BuildOrderView[];
  };
  researchQueue?: ResearchQueueOrderView[];
};
type ParsedPlanetsView = z.infer<typeof planetsSchema>;
export type PlanetsView = Omit<ParsedPlanetsView, 'planets'> & { planets: PlanetView[] };
export type RewardsView = z.infer<typeof rewardsSchema>;
export type RewardChainView = RewardsView['chains'][number];
export type RewardTierView = z.infer<typeof rewardTier>;
export type GalaxyView = z.infer<typeof galaxySchema>;
export type GalaxyPlanet = GalaxyView['planets'][number];
export type Leaderboard = z.infer<typeof leaderboardSchema>;
export type SeasonArchive = z.infer<typeof seasonArchiveSchema>;
export type SeasonArchiveLeaderboard = z.infer<typeof seasonArchiveLeaderboardSchema>;
export type SeasonCommanderProfile = z.infer<typeof seasonCommanderProfileSchema>;
export type SeasonStatsSnapshot = z.infer<typeof seasonStatsSnapshotSchema>;
export type PublicClan = z.infer<typeof publicClanSchema>;
export type ClanDirectory = z.infer<typeof clanDirectorySchema>;
export type ClanBadge = z.infer<typeof clanBadgeSchema>;
export type ClanHome = z.infer<typeof clanHomeSchema>;
export type ClanMemberHome = Extract<ClanHome, { state: 'MEMBER' }>;
export type ClanOutsideHome = Extract<ClanHome, { state: 'OUTSIDE' }>;
export type ClanDepot = z.infer<typeof clanDepotSchema>;
export type ClanAid = z.infer<typeof clanAidSchema>;
export type ClanAidQuote = z.infer<typeof clanAidQuoteSchema>;
export type ClanChatPage = z.infer<typeof clanChatPageSchema>;
export type ClanMessage = ClanChatPage['messages'][number];
export type ClanStrength = z.infer<typeof clanStrengthSchema>;
export type ClanEventsPage = z.infer<typeof clanEventsPageSchema>;
export type ClanEvent = ClanEventsPage['events'][number];
export type ChatPage = z.infer<typeof chatPageSchema>;
export type ChatMessage = ChatPage['messages'][number];
export type ChroniclePage = z.infer<typeof chroniclePageSchema>;
export type GalaxyEvent = ChroniclePage['events'][number];
export type IntelView = z.infer<typeof intelSchema>;
export type WatchView = IntelView['watching'][number];
export type ProbeReport = IntelView['probeReports'][number];
export type ScanRow = IntelView['radarLog'][number];
export type ReturnPayload = z.infer<typeof returnSchema>;
export type ReturnEntry = ReturnPayload['entries'][number];
export type PendingThread = z.infer<typeof pendingThread>;
export type PiratesView = z.infer<typeof piratesSchema>;
export type PirateContact = PiratesView['pirates'][number];
export type PirateRaidResult = z.infer<typeof pirateRaidSchema>;
export type IntergalacticConvoyLaunchResult = z.infer<typeof intergalacticConvoyLaunchSchema>;
export type Unlockable = z.infer<typeof unlockable>;
export type LaunchResult = z.infer<typeof launchSchema>;
export type MiningLaunchResult = z.infer<typeof miningLaunchSchema>;
export type MiningRecallResult = z.infer<typeof miningRecallSchema>;
export type MiningView = z.infer<typeof miningSchema>;
export type MiningFieldView = z.infer<typeof miningFieldSchema>;
export type MiningStatusView = z.infer<typeof miningStatusSchema>;
export type AsteroidView = z.infer<typeof asteroidSchema>;
export type MiningRun = MiningView['runs'][number];
export type CollectResult = z.infer<typeof collectSchema>;
export type NotificationView = z.infer<typeof notificationsSchema>['notifications'][number];
export type Preview = z.infer<typeof previewSchema>;
export type Applied = z.infer<typeof appliedSchema>;
export type ClaimResult = z.infer<typeof claimSchema>;
export type ClaimIntent = z.infer<typeof claimIntent>;
export type Announcement = z.infer<typeof announcementSchema>;
export type AnnouncementsPage = z.infer<typeof announcementsPageSchema>;
export type FeedbackKind = z.infer<typeof feedbackKindSchema>;
export type AdminFeedbackPage = z.infer<typeof adminFeedbackPageSchema>;


export const returnStatusSchema = z.object({
  placement: z.object({ playerId: z.string(), version: z.number().int().nonnegative(), role: z.enum(['MAIN', 'WAITING']) }).nullable(),
  homeShard: z.string().nullable(),
  canApply: z.boolean(),
  application: z.object({ id: z.string(), position: z.number().int().positive() }).nullable(),
});
export type ReturnStatus = z.infer<typeof returnStatusSchema>;

/**
 * What starting a repair answers with. Koloni arızaları.
 *
 * `readyAt` is an absolute instant, like every other queue clock on this boundary: the
 * client derives the countdown from the shared server clock rather than accepting a
 * duration that is stale the moment it is serialised.
 */
export const faultRepairSchema = z.object({
  faultId: z.string(),
  slot: z.number().int(),
  readyAt: z.coerce.date(),
  cost: resources,
});

/** Private account security state; never embedded in public commander projections. */
export const securityChallengeSchema = z.object({
  challengeId: z.string().uuid(), purpose: z.enum(['bind', 'change_old', 'change_new', 'reset']),
  expiresAt: z.string().datetime(), resendAvailableAt: z.string().datetime(),
});
export const accountSecuritySchema = z.object({
  enabled: z.boolean(), loginMethod: z.enum(['username', 'email']), email: z.string().nullable(),
  maskedEmail: z.string().nullable(), verifiedAt: z.string().nullable(),
  /** This server can leave the device the first email is verified on signed in; an older one refuses the word. */
  canKeepSession: z.boolean().optional(),
  pending: securityChallengeSchema.extend({ target: z.string(), deliveryStatus: z.enum(['queued', 'sending', 'sent', 'delivered', 'failed', 'cancelled']) }).nullable(),
});
export const securityCompleteSchema = z.object({ ok: z.boolean(), reauthenticate: z.boolean(),
  challengeId: z.string().optional(), purpose: z.enum(['bind', 'change_old', 'change_new', 'reset']).optional(),
  expiresAt: z.string().optional(), resendAvailableAt: z.string().optional(),
});
export type SecurityChallenge = z.infer<typeof securityChallengeSchema>;
export type AccountSecurityStatus = z.infer<typeof accountSecuritySchema>;

export const accountDeletionRequestSchema = z.object({
  requestId: z.string().uuid(), requestedAt: z.string().datetime(), status: z.enum(['requested', 'approved']),
});
export const accountDeletionStatusSchema = z.object({ request: accountDeletionRequestSchema.nullable() });
export const accountDeletionSubmittedSchema = z.object({ request: accountDeletionRequestSchema });

export const newcomerScenarioSchema = z.object({
  step: z.enum(['LANDING', 'MINE', 'PIRATE', 'PROBE', 'WRAP_UP', 'DONE', 'DISMISSED']),
  pirateDefeated: z.boolean(),
  /** The founding hour: until then the tasks keep other windows waiting (review 2026-11-23). */
  holdsScreenUntil: z.coerce.date(),
});
export const newcomerScenarioResponseSchema = z.object({
  scenario: newcomerScenarioSchema.nullable(),
});
export type NewcomerScenario = z.infer<typeof newcomerScenarioSchema>;

/* ── Asteryum & Sentez Laboratuvarı (plan 2026-11-24 §4.3) ─────────────────── */

export const capsuleIdSchema = z.enum(['OPTIC_VEIL', 'SILENT_THRUST']);
export type CapsuleIdView = z.infer<typeof capsuleIdSchema>;

export const synthesisViewSchema = z.object({
  enabled: z.boolean(),
  requiredCore: z.number().int(),
  coreLevel: z.number().int(),
  unlocked: z.boolean(),
  asterium: z.number().int().min(0),
  perDay: z.number().min(0),
  moons: z.array(z.object({
    planetId: z.string(),
    planetName: z.string(),
    rarity: moonRaritySchema,
    perDay: z.number().min(0),
    closedUntil: z.coerce.date().nullable().default(null),
    nextAt: z.coerce.date().nullable().default(null),
  })),
  capsules: z.object({ OPTIC_VEIL: z.number().int().min(0), SILENT_THRUST: z.number().int().min(0) }),
  job: z.object({
    capsuleId: capsuleIdSchema,
    quantity: z.number().int().positive(),
    delivered: z.number().int().min(0),
    startedAt: z.coerce.date(),
    nextAt: z.coerce.date(),
    completesAt: z.coerce.date(),
  }).nullable(),
  storm: z.object({ active: z.boolean(), startsAt: z.coerce.date(), endsAt: z.coerce.date() }).nullable(),
});
export type SynthesisView = z.infer<typeof synthesisViewSchema>;

/** A laboratory write answers with the laboratory and the capital it paid from. */
export const synthesisResultSchema = z.object({ synthesis: synthesisViewSchema, ...withPlanet });
