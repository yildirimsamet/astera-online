import { z } from 'zod';
import { CAPSULE_TYPES, COMMANDER_HULLS, MODULE_IDS, SHIP_TYPES, SIGNAL_KINDS, TREE_NODE_IDS, TROPHY_RANK_IDS, VICTORY_CHEST_SURPRISE_KINDS, isBaseItemType, isTrap, type BaseBuildingType, type BaseDoc, type CocTrapId, type LayoutItem } from '@astera/rules/base2d';
import { BASE_SIDES, CHALLENGE_IDS, FORMATIONS, LESSON_IDS, type ChallengeSetup } from '@astera/rules/siege2d';
import { shipCosmeticEquipmentSchema } from './schemas.js';

/** The v2 base as the server sends it (`GET /api/v2/base` and every base mutation, plan §6.2). */
const ship = z.enum(SHIP_TYPES);
const capsule = z.enum(CAPSULE_TYPES);
const capsuleCounts = z.record(capsule, z.number());
const capsuleQueueItem = z.object({ capsule, paid: z.number(), seconds: z.number(), readyAt: z.number() });
const nodeId = z.enum(TREE_NODE_IDS);
const treeSchema = z.record(nodeId, z.number().int().positive());
const boostsSchema = z.object({
  buildingHp: z.number().optional(), wallHp: z.number().optional(), turretDmg: z.number().optional(), trapDmg: z.number().optional(),
  shieldPct: z.number().optional(), scrambleSecs: z.number().optional(), shipDmg: z.number().optional(), shipHp: z.number().optional(),
  homeDmg: z.number().optional(), homeHp: z.number().optional(), fieldMend: z.number().optional(), takeoffTicks: z.number().int().positive().optional(),
});
const armyShip = z.object({ ship, level: z.number(), hpLost: z.number() });
const moduleId = z.enum(MODULE_IDS);
/** A ship as it fights: the parts it wears ride along, or the client's replay would not be the server's battle (Faz 3, C1). */
const fightingShip = armyShip.extend({ modules: z.array(z.object({ id: moduleId, level: z.number().int().min(1).max(3) })).optional() });
const resources = z.object({ ALLOY: z.number(), CRYSTAL: z.number(), DEUTERIUM: z.number() });
const building = z.object({
  id: z.string(),
  type: z.string().refine(isBaseItemType),
  level: z.number().int().nonnegative(),
  upgradeEndsAt: z.number().optional(),
  stockUnits: z.number().optional(),
});
const training = z.object({ ship, paid: z.number(), paidAlloy: z.number().optional(), paidDeuterium: z.number().optional(), seconds: z.number(), readyAt: z.number() });
/** Typed as the rules' `BaseDoc`, so what the wire brings goes straight into the rules (and back). */
export const baseDocSchema: z.ZodType<BaseDoc, z.ZodTypeDef, unknown> = z.object({
  econ: z.object({ buildings: z.array(building), resources, gems: z.number(), boostUntil: z.number(), settledAt: z.number(), collectedAt: z.number().optional(),
    otherJobs: z.array(z.object({ id: z.string(), endsAt: z.number() })).optional(),
    tech: treeSchema.optional() }),
  placed: z.record(z.string(), z.object({ x: z.number(), y: z.number(), turned: z.literal(true).optional() })),
  obstacles: z.array(z.object({ id: z.string(), type: z.string(), x: z.number(), y: z.number(), size: z.number(), clearEndsAt: z.number().optional() })),
  army: z.array(armyShip),
  nextId: z.number(),
  obstaclesCleared: z.number(),
  training: z.array(training),
  wrecks: z.record(ship, z.number()).optional(),
  rebuild: z.array(training).optional(),
  research: z.record(ship, z.number()),
  researching: z.union([
    z.object({ ship, toLevel: z.number(), endsAt: z.number() }),
    z.object({ node: nodeId, toLevel: z.number(), endsAt: z.number() }),
  ]).nullable(),
  repair: z.object({ endsAt: z.number(), ships: z.array(armyShip) }).nullable(),
  clanHangar: z.array(armyShip),
  away: z.record(ship, z.number()).optional(),
  gates: z.array(z.string()).optional(),
  tree: treeSchema.optional(),
  capsules: capsuleCounts.optional(),
  capsulesAway: capsuleCounts.optional(),
  capsuleQueue: z.array(capsuleQueueItem).optional(),
  formation: z.enum(FORMATIONS).optional(),
  /** Absent: on (owner 2026-12-26). */
  autoAttack: z.boolean().optional(),
  tutorial: z.object({ introDone: z.boolean().optional(), collected: z.boolean().optional(), practiced: z.boolean().optional(),
    skipped: z.boolean().optional(), welcomeDone: z.boolean().optional() }).optional(),
  modules: z.record(moduleId, z.number().int().min(1).max(3)).optional(),
  moduleQueue: z.object({ module: moduleId, toLevel: z.number().int(), endsAt: z.number() }).nullable().optional(),
  loadouts: z.record(ship, z.array(moduleId)).optional(),
  commander: z.object({
    hull: z.enum(COMMANDER_HULLS),
    level: z.number().int().min(1),
    xp: z.number().int().nonnegative(),
    skin: z.string().nullable().optional(),
  }).optional(),
  commanderAway: z.boolean().optional(),
  /** Flying home after it fell in its battle; an older server does not say (owner 2026-12-29). */
  commanderHurt: z.boolean().optional(),
});
export const baseViewSchema = z.object({
  km: z.number(),
  trophies: z.number(),
  shieldUntil: z.string().nullable(),
  guardUntil: z.string().nullable(),
  empUntil: z.string().nullable().default(null),
  /** Quick first raids left (owner 2026-12-26); an older server sends none, which reads as 0. */
  quickRaids: z.number().int().min(0).max(3).optional(),
  /** Who helped with a building's upgrade, or with the level it last reached, and by how much (v2 growth phase 12); an older server sends none. */
  helps: z.array(z.object({ building: z.string(), level: z.number().int(), names: z.array(z.string()), ms: z.number() })).optional(),
  /** Every help of late with its hour, first to last (owner 2026-12-29); an older server sends none. */
  helpNews: z.array(z.object({ name: z.string(), building: z.string(), ms: z.number(), at: z.number() })).optional(),
  /** The world it stands on. */
  planetId: z.string(),
  version: z.number(),
  serverNow: z.number(),
  doc: baseDocSchema,
});
export type BaseViewWire = z.infer<typeof baseViewSchema>;

/** `cutMs`: what one touch takes off it. An older server does not say. */
const helpRow = z.object({ name: z.string(), building: z.string(), level: z.number().int().positive(), endsAt: z.number(), cutMs: z.number().optional() });
/** The clan's upgrades this commander can still help with (v2 growth phase 12), the one that ends first in front. */
export const clanHelpSchema = z.object({
  /** Touches left today, of how many, and when there are new ones. */
  left: z.number().int().nonnegative(), max: z.number().int().positive(), resetsAt: z.number(),
  /** A new member helps and is helped from then on; null once they do. */
  opensAt: z.number().nullable(),
  rows: z.array(helpRow),
});
export type ClanHelpView = z.infer<typeof clanHelpSchema>;
/** `helped`: how many buildings the press shortened; `touched`: those, as they stood before it, each with what it did lose. */
export const clanHelpAnswerSchema = clanHelpSchema.extend({ helped: z.number().int().nonnegative(), touched: z.array(helpRow).optional() });

const clanStepReward = z.object({ alloy: z.number(), crystal: z.number(), gems: z.number() });
/** The clan's week (v2 growth phase 13). */
export const clanWeekSchema = z.object({
  /** Null for a commander without a clan. */
  here: z.object({
    week: z.number().int(), startsAt: z.number(), endsAt: z.number(),
    target: z.number().int().positive(), points: z.number().int().nonnegative(),
    /** `IDLE`: full, and waits for this commander's first point of the week. */
    steps: z.array(clanStepReward.extend({ need: z.number().int(), state: z.enum(['OPEN', 'READY', 'IDLE', 'TAKEN']) })),
    crew: z.array(z.object({ name: z.string(), points: z.number().int(), me: z.boolean(), left: z.boolean() })),
    /** This commander's points of the running UTC day. */
    today: z.number().int(),
    level: z.number().int().min(1).max(10),
    /** When a full week last raised the clan, if this commander was there. */
    raisedAt: z.number().nullable(),
  }).nullable(),
  /** Full steps `here` does not show: last week's, or of a clan they have left. */
  owed: z.array(clanStepReward.extend({ week: z.number().int(), step: z.number().int(), clan: z.string() })),
});
export type ClanWeekView = z.infer<typeof clanWeekSchema>;
export type ClanWeekHere = NonNullable<ClanWeekView['here']>;
export const clanWeekTakenSchema = z.object({ granted: clanStepReward, week: clanWeekSchema });

/** The gem packs paid for and not shown to their commander yet (owner 2026-12-23), the oldest first. */
export const gemPurchasesSchema = z.object({ purchases: z.array(z.object({ id: z.number(), gems: z.number() })) });

const raidResource = z.object({ ALLOY: z.number(), CRYSTAL: z.number(), DEUTERIUM: z.number() });
/** What a player defender got and lost (Faz 5 G8): shield, guard and boost granted, the ships shot down with their rebuild bill, the loot lost against the cap. */
const defenceReport = z.object({
  shieldUntil: z.string().optional(),
  guardUntil: z.string().optional(),
  boostUntil: z.string().optional(),
  wrecks: z.record(ship, z.number()),
  rebuild: z.object({ cost: raidResource, seconds: z.number() }),
  lootLost: raidResource,
  lootCap: raidResource,
});
export type DefenceReport = z.infer<typeof defenceReport>;
/** Each side's ship skins (owner 2026-12-16); an older server sends none. */
const raidSkinsSchema = z.object({ ATTACK: shipCosmeticEquipmentSchema, DEFENSE: shipCosmeticEquipmentSchema });
export type RaidSkins = z.infer<typeof raidSkinsSchema>;
/** One raid as either side sees it (`apps/server/src/services/v2/raids.ts` `raidView`); the defender is not sent the fleet. */
export const raidViewSchema = z.object({
  id: z.string(),
  role: z.enum(['ATTACKER', 'DEFENDER']),
  status: z.enum(['ORBIT_READY', 'SCOUTING', 'ACTIVE', 'RESOLVED', 'TURNED']),
  missionId: z.string(),
  /** The world the fleet is over. */
  planetId: z.string(),
  opponent: z.string(),
  neutral: z.boolean().optional(),
  /** A pirate fleet (owner 2026-12-26): a battle on the field alone; `neutral` too. An older server never says it. */
  pirate: z.boolean().optional(),
  arrivesAt: z.string(),
  orbitExpiresAt: z.string(),
  /** Someone else is fighting over this base: the clock stands still. */
  busy: z.boolean(),
  aborted: z.enum(['SHIELDED', 'RECALLED', 'EXPIRED', 'RESTING', 'CLANMATE']).nullable(),
  commander: z.object({ hull: z.enum(COMMANDER_HULLS), level: z.number().int().min(1) }).optional(),
  result: z.object({
    aborted: z.enum(['SHIELDED', 'RECALLED', 'EXPIRED', 'RESTING', 'CLANMATE']).optional(),
    survivors: z.array(armyShip).optional(),
    stars: z.number().optional(),
    percent: z.number().optional(),
    /** A battle on the field alone has no stars: this says who won it. */
    won: z.boolean().optional(),
    commandCenterDestroyed: z.boolean().optional(),
    ccDamagePct: z.number().optional(),
    loot: raidResource.optional(),
    /** What the attacker's rocket had room for, Wide Hold included (owner 2026-12-29); never on a defence, absent from an older server. */
    hold: raidResource.optional(),
    homeAt: z.string().optional(),
    trophies: z.number().optional(),
    defenderTrophies: z.number().optional(),
    capsulesUsed: capsuleCounts.optional(),
    ticks: z.number().optional(),
    quit: z.boolean().optional(),
    auto: z.boolean().optional(),
    commanderSurvived: z.boolean().optional(),
    commanderXp: z.number().optional(),
    defence: defenceReport.optional(),
  }).nullable(),
  /** The attacker's own fleet began this battle on its own (owner 2026-12-26); an older server never says it. */
  auto: z.boolean().optional(),
  /** The attacker takes revenge for a raid (owner 2026-12-26); an older server never says it. */
  revenge: z.boolean().optional(),
  fleet: z.array(fightingShip).optional(),
  capsules: capsuleCounts.optional(),
  skins: raidSkinsSchema.optional(),
});
export type RaidView = z.infer<typeof raidViewSchema>;
export const raidListSchema = z.array(raidViewSchema);

const formationSchema = z.enum(FORMATIONS);
const isBuildingType = (v: string): v is BaseBuildingType => isBaseItemType(v) && !isTrap(v);
const isTrapType = (v: string): v is CocTrapId => isBaseItemType(v) && isTrap(v);
const at = { id: z.string(), x: z.number(), y: z.number(), level: z.number() };
/** A base item as a siege is fought on it (`LayoutItem`). */
const layoutItemSchema: z.ZodType<LayoutItem, z.ZodTypeDef, unknown> = z.discriminatedUnion('kind', [
  z.object({ ...at, kind: z.literal('BUILDING'), type: z.string().refine(isBuildingType), turned: z.literal(true).optional() }),
  z.object({ ...at, kind: z.literal('WALL'), type: z.literal('ENERGY_WALL'), gate: z.literal(true).optional() }),
  z.object({ ...at, kind: z.literal('TRAP'), type: z.string().refine(isTrapType) }),
  z.object({ ...at, kind: z.literal('OBSTACLE'), type: z.string(), size: z.number() }),
]);
/** `POST /api/v2/raids/:id/scout`: the base without its secrets (absent when the target turned out shielded). */
export const scoutViewSchema = raidViewSchema.extend({
  // `hold`: what the attacker's cargo rocket carries home (owner 2026-12-04, L10); an older server sends none.
  base: z.object({
    layout: z.array(layoutItemSchema), loot: raidResource, hold: raidResource.optional(), silenced: z.boolean().default(false),
    fieldOnly: z.boolean().optional(),
    /** The home fleet and its line-up (owner 2026-12-08); an older server sends none. */
    defence: z.object({
      fleet: z.array(armyShip),
      formation: z.enum(FORMATIONS),
      commander: z.object({ hull: z.enum(COMMANDER_HULLS), level: z.number().int().min(1) }).optional(),
    }).optional(),
  }).optional(),
});
/** `POST /api/v2/raids/:id/commit`: the whole base and the seed, to fight the server's own siege. */
/** A base as one of the commander's probes (owner 2026-12-16) or raids (`raid`, owner 2026-12-26) saw it: when, its Command Center level, and its layout. */
export const scoutedBaseSchema = z.object({ planetId: z.string(), at: z.coerce.date(), km: z.number().int().nonnegative(), raid: z.boolean().optional(), layout: z.array(layoutItemSchema),
  /** The Commander Ship that stood on its pad, at its level (phase 14 D2). */
  commander: z.object({ hull: z.enum(COMMANDER_HULLS), level: z.number().int().min(1) }).optional() });
export type ScoutedBase = z.infer<typeof scoutedBaseSchema>;

export const battleViewSchema = raidViewSchema.extend({
  seed: z.number(),
  base: z.object({
    layout: z.array(layoutItemSchema),
    garrisons: z.array(z.object({ buildingId: z.string(), ships: z.array(fightingShip) })),
    // How the home fleet lines up on the field (meydan plan 2026-12-06): revealed with the battle.
    formation: formationSchema.default('STANDARD'),
    loot: z.object({ perBuilding: z.record(z.string(), raidResource.partial()), total: raidResource, cap: raidResource }),
    hold: raidResource.optional(),
    silenced: z.boolean().default(false),
    fieldOnly: z.boolean().optional(),
    boosts: boostsSchema.optional(),
    attackerCommander: z.object({ hull: z.enum(COMMANDER_HULLS), level: z.number().int().min(1) }).optional(),
    defenderCommander: z.object({ hull: z.enum(COMMANDER_HULLS), level: z.number().int().min(1) }).optional(),
  }),
});

const planSchema = z.object({
  tick: z.literal(0),
  side: z.enum(BASE_SIDES),
  places: z.array(z.object({ x: z.number(), y: z.number() }).nullable()),
  commanderPlace: z.object({ x: z.number(), y: z.number() }).nullable().optional(),
});
const orderSchema = z.object({ tick: z.number(), ships: z.array(z.number()), building: z.string() });
const focusSchema = z.object({ tick: z.number(), ships: z.array(z.number()), foes: z.array(z.number()) });
const capsuleDropSchema = z.object({ tick: z.number(), capsule, x: z.number(), y: z.number() });
const heroAbilitySchema = z.object({ tick: z.number(), hero: z.literal(true) });
const commandSchema = z.union([planSchema, orderSchema, focusSchema, capsuleDropSchema, heroAbilitySchema]);
/** `GET /api/v2/raids/:id/replay`: the stored inputs, or only the summary for an older engine. */
export const replaySchema = z.object({
  engineVersion: z.string(),
  replayable: z.boolean(),
  status: z.string(),
  result: raidViewSchema.shape.result,
  targetName: z.string().optional(),
  neutral: z.boolean().optional(),
  pirate: z.boolean().optional(),
  seed: z.number().optional(),
  layout: z.array(layoutItemSchema).optional(),
  garrisons: z.array(z.object({ buildingId: z.string(), ships: z.array(fightingShip) })).optional(),
  formation: formationSchema.default('STANDARD'),
  fleet: z.array(fightingShip).optional(),
  capsules: capsuleCounts.optional(),
  silenced: z.boolean().default(false),
  fieldOnly: z.boolean().optional(),
  boosts: boostsSchema.optional(),
  attackerCommander: z.object({ hull: z.enum(COMMANDER_HULLS), level: z.number().int().min(1) }).optional(),
  defenderCommander: z.object({ hull: z.enum(COMMANDER_HULLS), level: z.number().int().min(1) }).optional(),
  commands: z.array(commandSchema).optional(),
  skins: raidSkinsSchema.optional(),
});
export type ReplayView = z.infer<typeof replaySchema>;
/** `POST /api/v2/raids/:id/resume`: a dropped page's scout (how long it has run) or battle (every order so far, how long it has run). */
export const resumeSchema = z.union([
  scoutViewSchema.extend({ status: z.literal('SCOUTING'), scoutMs: z.number() }),
  battleViewSchema.extend({ status: z.literal('ACTIVE'), battleMs: z.number(), commands: z.array(commandSchema) }),
]);
export type ResumeView = z.infer<typeof resumeSchema>;
/** `GET /api/v2/raids/log`: fought raids both ways, newest first. */
export const raidLogSchema = z.array(raidViewSchema.omit({ fleet: true }).extend({
  resolvedAt: z.string(),
  /** The other side's base; null when it no longer stands there, absent from an older server. */
  opponentPlanetId: z.string().nullish(),
  /** The attacker's ships that fell, by type. */
  lost: z.record(z.string(), z.number()).optional(),
  /** Until when this raider's shield and level do not stop the reader (owner 2026-12-26); only on a defence, while that right stands. */
  revengeUntil: z.string().optional(),
}));
export type RaidLogEntry = z.infer<typeof raidLogSchema>[number];

const amountsSchema = z.object({ ALLOY: z.number().int().nonnegative(), CRYSTAL: z.number().int().nonnegative(), DEUTERIUM: z.number().int().nonnegative() });
/** What the ad at a raid's end would pay now, the last day's loss still to make up, and whether it is the larger comeback bonus (owner 2026-12-19, 2026-12-31). */
export const comebackQuoteSchema = z.object({ bonus: amountsSchema, netLoss: amountsSchema, comeback: z.boolean().default(false) });

/** A battle with nothing at stake as its attacker sees it (C2): a challenge attack or a friendly battle, in a raid's words. */
export const mockViewSchema = z.object({
  id: z.string(),
  kind: z.enum(['CHALLENGE', 'FRIENDLY']),
  status: z.enum(['SCOUTING', 'ACTIVE', 'DONE', 'DROPPED']),
  /** The clan mate whose base it is; absent in a challenge. */
  opponent: z.string().optional(),
  week: z.number().optional(),
  result: z.object({
    survivors: z.array(armyShip), commandCenterDestroyed: z.boolean(), capsulesUsed: capsuleCounts.optional(),
    stars: z.number(), percent: z.number(), ticks: z.number(),
  }).nullable(),
  fleet: z.array(fightingShip),
  capsules: capsuleCounts.optional(),
  skins: raidSkinsSchema,
});
export type MockView = z.infer<typeof mockViewSchema>;
export const mockScoutSchema = mockViewSchema.extend({ base: scoutViewSchema.shape.base.unwrap() });
export type MockScoutView = z.infer<typeof mockScoutSchema>;
export const mockBattleSchema = mockViewSchema.extend({ seed: z.number(), base: battleViewSchema.shape.base });
export type MockBattleView = z.infer<typeof mockBattleSchema>;
export const mockResumeSchema = z.union([
  mockScoutSchema.extend({ status: z.literal('SCOUTING'), scoutMs: z.number() }),
  mockBattleSchema.extend({ status: z.literal('ACTIVE'), battleMs: z.number(), commands: z.array(commandSchema) }),
]);
export type MockResumeView = z.infer<typeof mockResumeSchema>;

const challengeSetupSchema: z.ZodType<ChallengeSetup, z.ZodTypeDef, unknown> = z.object({
  id: z.enum(CHALLENGE_IDS), km: z.number(), seed: z.number(),
  layout: z.array(layoutItemSchema), held: z.array(z.object({ buildingId: z.string(), ships: z.array(fightingShip) })), formation: formationSchema,
  room: z.number(), ships: z.array(fightingShip.pick({ ship: true, level: true, modules: true })), capsules: capsuleCounts,
});
const scoreSchema = z.object({ stars: z.number(), percent: z.number(), ticks: z.number() });
const placeSchema = scoreSchema.extend({ rank: z.number() });
const championSchema = z.object({ rank: z.number(), playerId: z.string(), name: z.string() });
/** What the planet of who stands there wears; a server from before the podium does not say. */
const wornSkin = z.string().nullish();
/** `battleId`, to watch it again: one's own, and everyone's once the week is final. */
const challengeLineSchema = championSchema.merge(scoreSchema).extend({ skinId: wornSkin, battleId: z.string().optional() });
/** One's own place, and one's own planet. */
const minePlaceSchema = placeSchema.extend({ skinId: wornSkin, planetId: z.string().optional() });
export type ChallengeLine = z.infer<typeof challengeLineSchema>;
/** `GET /api/v2/challenge`: this week's base and list, the commander's own attacks and what waits for them. */
export const challengeViewSchema = z.object({
  week: z.number(), startsAt: z.string(), endsAt: z.string(),
  setup: challengeSetupSchema,
  attacks: z.object({ used: z.number(), max: z.number() }),
  /** The battle this commander is in now, of either kind. */
  open: z.string().nullable(),
  mine: minePlaceSchema.nullable(),
  top: z.array(challengeLineSchema),
  /** The first three of the last finished week. */
  champions: z.array(championSchema),
  rewards: z.array(z.object({ week: z.number(), rank: z.number(), stars: z.number(), gems: z.number() })),
});
export type ChallengeView = z.infer<typeof challengeViewSchema>;
export const challengeTopSchema = z.object({ week: z.number(), top: z.array(challengeLineSchema), mine: minePlaceSchema.nullable() });
export const challengeClaimSchema = z.union([z.object({ applied: z.literal(true), gems: z.number() }), z.object({ applied: z.literal(false) })]);

/** `GET /api/v2/lessons`: the teaching battles in their order, and what each pays as the base stands (v2 growth phase 11). */
export const lessonRewardSchema = z.object({ alloy: z.number(), crystal: z.number(), gems: z.number() });
export const lessonsSchema = z.object({ lessons: z.array(z.object({ id: z.enum(LESSON_IDS), state: z.enum(['locked', 'open', 'passed', 'claimed']), reward: lessonRewardSchema })) });
export type LessonsView = z.infer<typeof lessonsSchema>;
export const lessonClaimSchema = z.object({ granted: lessonRewardSchema, lessons: lessonsSchema });
/** `GET /api/v2/friendly/log`: the friendly battles fought from either side, newest first. */
export const friendlyLogSchema = z.array(scoreSchema.extend({ id: z.string(), role: z.enum(['ATTACKER', 'DEFENDER']), opponent: z.string(), playerId: z.string(), at: z.string() }));
export type FriendlyLogEntry = z.infer<typeof friendlyLogSchema>[number];

/** `GET /api/v2/signals`: the Radar Station's level and this commander's signals, each only as far as that level reads it. */
const signalAmount = z.union([
  z.object({ alloy: z.number(), crystal: z.number() }), z.object({ deuterium: z.number() }), z.object({ ship: z.enum(SHIP_TYPES) }),
]);
export const baseSignalSchema = z.object({
  id: z.string(), at: z.object({ x: z.number(), y: z.number(), z: z.number() }), status: z.enum(['open', 'outbound', 'returning', 'recalled']),
  appearedAt: z.coerce.date(), expiresAt: z.coerce.date(),
  /** One way, from this base. */
  minutes: z.number(),
  kind: z.enum(SIGNAL_KINDS).optional(), amount: signalAmount.optional(),
  departAt: z.coerce.date().optional(), arriveAt: z.coerce.date().optional(), returnAt: z.coerce.date().optional(),
});
export type BaseSignal = z.infer<typeof baseSignalSchema>;
export const baseSignalsSchema = z.object({ radar: z.number(), signals: z.array(baseSignalSchema) });
export type BaseSignalsView = z.infer<typeof baseSignalsSchema>;
export const signalLaunchSchema = z.object({ signalId: z.string(), arriveAt: z.coerce.date() });
export const signalRecallSchema = z.object({ signalId: z.string(), returnAt: z.coerce.date() });

/** Kupa Yolu / Trophy Road (Phase 1, 2.2a). */
const trophyRankId = z.enum(TROPHY_RANK_IDS);
const trophyRankInfoSchema = z.object({
  id: trophyRankId,
  minTrophies: z.number().int().nonnegative(),
  dailyGems: z.number().int().nonnegative(),
  adGems: z.number().int().nonnegative(),
});
export const trophyRoadStopSchema = z.object({
  trophies: z.number().int().positive(),
  rank: z.enum(['SCOUT', 'RAIDER', 'FLEET_COMMANDER', 'STAR_ADMIRAL', 'GALAXY_LEGEND']).optional(),
  alloy: z.number().int().nonnegative(),
  crystal: z.number().int().nonnegative(),
  deuterium: z.number().int().nonnegative(),
  gems: z.number().int().nonnegative(),
  capsules: capsuleCounts.optional(),
  cosmeticId: z.enum(['flag-apex', 'engine-nova', 'ring-admiral', 'planet-zenith']).optional(),
  state: z.enum(['locked', 'claimable', 'claimed']),
});
export const trophyRoadSchema = z.object({
  trophies: z.number().int().nonnegative(),
  peakTrophies: z.number().int().nonnegative(),
  rank: trophyRankInfoSchema,
  nextRank: trophyRankInfoSchema.nullable(),
  claimable: z.number().int().nonnegative(),
  stops: z.array(trophyRoadStopSchema),
});
export type TrophyRoadView = z.infer<typeof trophyRoadSchema>;
export const trophyRoadClaimedSchema = z.object({
  granted: z.object({
    stop: z.number().int().positive(),
    alloy: z.number().int().nonnegative(),
    crystal: z.number().int().nonnegative(),
    deuterium: z.number().int().nonnegative(),
    gems: z.number().int().nonnegative(),
    capsules: capsuleCounts.optional(),
    cosmeticId: z.enum(['flag-apex', 'engine-nova', 'ring-admiral', 'planet-zenith']).optional(),
  }),
  road: trophyRoadSchema,
});
export type TrophyRoadClaimed = z.infer<typeof trophyRoadClaimedSchema>;

/** Daily PvP Victory Chest (Phase 1, 2.2b). */
const victoryChestPurseSchema = z.object({
  alloy: z.number().int().nonnegative(),
  crystal: z.number().int().nonnegative(),
  deuterium: z.number().int().nonnegative(),
  gems: z.number().int().nonnegative(),
});
const victoryChestSurpriseKind = z.enum(VICTORY_CHEST_SURPRISE_KINDS);
export const victoryChestRewardSchema = z.object({
  base: victoryChestPurseSchema,
  surprise: z.object({
    kind: victoryChestSurpriseKind,
    alloy: z.number().int().nonnegative().optional(),
    crystal: z.number().int().nonnegative().optional(),
    deuterium: z.number().int().nonnegative().optional(),
    gems: z.number().int().nonnegative().optional(),
    capsules: capsuleCounts.optional(),
    commanderXp: z.number().int().nonnegative().optional(),
  }),
  total: victoryChestPurseSchema.extend({
    capsules: capsuleCounts.optional(),
    commanderXp: z.number().int().nonnegative().optional(),
  }),
  adGems: z.number().int().nonnegative(),
});
export type VictoryChestRewardView = z.infer<typeof victoryChestRewardSchema>;
export const victoryChestSchema = z.object({
  day: z.string(),
  resetsAt: z.coerce.date(),
  stars: z.number().int().nonnegative(),
  goal: z.number().int().positive(),
  state: z.enum(['locked', 'claimable', 'claimed']),
  rank: trophyRankId,
  preview: victoryChestPurseSchema.extend({ adGems: z.number().int().nonnegative() }),
  pity: z.number().int().nonnegative(),
  pityMax: z.number().int().positive(),
  odds: z.array(z.object({ kind: victoryChestSurpriseKind, percent: z.number() })),
  claimed: victoryChestRewardSchema.nullable(),
  adClaimed: z.boolean(),
});
export type VictoryChestView = z.infer<typeof victoryChestSchema>;
export const victoryChestClaimedSchema = z.object({
  granted: victoryChestRewardSchema,
  chest: victoryChestSchema,
});
export type VictoryChestClaimed = z.infer<typeof victoryChestClaimedSchema>;
