import { z } from 'zod';
import { SHIP_TYPES, isBaseItemType, isTrap, type BaseBuildingType, type BaseDoc, type CocTrapId, type LayoutItem } from '@astera/rules/base2d';
import { countryCode } from './schemas.js';

/** The v2 base as the server sends it (`GET /api/v2/base` and every base mutation, plan §6.2). */
const ship = z.enum(SHIP_TYPES);
const armyShip = z.object({ ship, level: z.number(), hpLost: z.number() });
const resources = z.object({ ALLOY: z.number(), CRYSTAL: z.number(), DEUTERIUM: z.number() });
const building = z.object({
  id: z.string(),
  type: z.string().refine(isBaseItemType),
  level: z.number().int().nonnegative(),
  upgradeEndsAt: z.number().optional(),
  stockUnits: z.number().optional(),
});
const training = z.object({ ship, paid: z.number(), seconds: z.number(), readyAt: z.number() });
/** Typed as the rules' `BaseDoc`, so what the wire brings goes straight into the rules (and back). */
export const baseDocSchema: z.ZodType<BaseDoc, z.ZodTypeDef, unknown> = z.object({
  econ: z.object({ buildings: z.array(building), resources, gems: z.number(), boostUntil: z.number(), settledAt: z.number(),
    otherJobs: z.array(z.object({ id: z.string(), endsAt: z.number() })).optional() }),
  placed: z.record(z.string(), z.object({ x: z.number(), y: z.number() })),
  obstacles: z.array(z.object({ id: z.string(), type: z.string(), x: z.number(), y: z.number(), size: z.number(), clearEndsAt: z.number().optional() })),
  army: z.array(armyShip),
  nextId: z.number(),
  obstaclesCleared: z.number(),
  training: z.array(training),
  wrecks: z.record(ship, z.number()).optional(),
  rebuild: z.array(training).optional(),
  research: z.record(ship, z.number()),
  researching: z.object({ ship, toLevel: z.number(), endsAt: z.number() }).nullable(),
  repair: z.object({ endsAt: z.number(), ships: z.array(armyShip) }).nullable(),
  garrison: z.array(armyShip),
  garrisonPosture: z.enum(['DEFEND', 'HOLD']),
  clanHangar: z.array(armyShip),
  away: z.record(ship, z.number()).optional(),
});
export const baseViewSchema = z.object({
  km: z.number(),
  trophies: z.number(),
  shieldUntil: z.string().nullable(),
  guardUntil: z.string().nullable(),
  /** The world it stands on. */
  planetId: z.string(),
  version: z.number(),
  serverNow: z.number(),
  doc: baseDocSchema,
});
export type BaseViewWire = z.infer<typeof baseViewSchema>;

/** Bases the commander may raid now (`GET /api/v2/raids/targets`). */
export const raidTargetsSchema = z.array(z.object({ id: z.string(), name: z.string(), km: z.number(), trophies: z.number(), flightSec: z.number() }));
export type RaidTarget = z.infer<typeof raidTargetsSchema>[number];

const raidResource = z.object({ ALLOY: z.number(), CRYSTAL: z.number(), DEUTERIUM: z.number() });
/** One raid as either side sees it (`apps/server/src/services/v2/raids.ts` `raidView`); the defender is not sent the fleet. */
export const raidViewSchema = z.object({
  id: z.string(),
  role: z.enum(['ATTACKER', 'DEFENDER']),
  status: z.enum(['IN_FLIGHT', 'ORBIT_READY', 'SCOUTING', 'ACTIVE', 'RESOLVED', 'RETURNING', 'COMPLETED', 'ABORTED']),
  flightSec: z.number(),
  launchedAt: z.string(),
  arrivesAt: z.string(),
  orbitExpiresAt: z.string().nullable(),
  returnArrivesAt: z.string().nullable(),
  aborted: z.enum(['SHIELDED', 'RECALLED', 'EXPIRED']).nullable(),
  result: z.object({
    aborted: z.enum(['SHIELDED', 'RECALLED', 'EXPIRED']).optional(),
    survivors: z.array(armyShip).optional(),
    stars: z.number().optional(),
    percent: z.number().optional(),
    commandCenterDestroyed: z.boolean().optional(),
    loot: raidResource.optional(),
    trophies: z.number().optional(),
    defenderTrophies: z.number().optional(),
    ticks: z.number().optional(),
  }).nullable(),
  fleet: z.array(armyShip).optional(),
});
export type RaidView = z.infer<typeof raidViewSchema>;
export const raidListSchema = z.array(raidViewSchema);

const shipTally = z.record(ship, z.number());
/** One of the commander's probes: in flight, or the last report it brought (`POST /api/v2/probes`). */
export const probeViewSchema = z.object({
  target: z.string(), startAt: z.string(), arrivesAt: z.string(), flying: z.boolean(),
  report: z.object({
    km: z.number(), loot: raidResource, at: z.string(),
    guns: z.array(z.object({ type: z.string().refine(isBaseItemType), level: z.number(), count: z.number() })),
  }).nullable(),
});
export type ProbeView = z.infer<typeof probeViewSchema>;
/** `GET /api/v2/galaxy`: the commander's galaxy, what flies in it, their probes, and every galaxy there is. */
export const galaxyViewSchema = z.object({
  serverNow: z.number(), me: z.string(), ordinal: z.number(),
  worlds: z.array(z.object({
    id: z.string(), name: z.string(), country: countryCode.optional().catch(undefined), km: z.number(), trophies: z.number(), sector: z.object({ x: z.number(), y: z.number() }),
    flightSec: z.number(), block: z.enum(['SELF', 'LOW', 'SHIELD', 'BESIEGED']).nullable(),
  })),
  flights: z.array(z.object({
    id: z.string(), home: z.string(), target: z.string(), leg: z.enum(['OUT', 'HOME']), share: z.number(),
    startAt: z.string(), endAt: z.string(), fleet: shipTally.nullable(),
  })),
  probes: z.array(probeViewSchema),
  galaxies: z.array(z.object({ ordinal: z.number(), bases: z.number() })),
});
export type GalaxyViewWire = z.infer<typeof galaxyViewSchema>;
export type GalaxyWorld = GalaxyViewWire['worlds'][number];

const isBuildingType = (v: string): v is BaseBuildingType => isBaseItemType(v) && !isTrap(v);
const isTrapType = (v: string): v is CocTrapId => isBaseItemType(v) && isTrap(v);
const at = { id: z.string(), x: z.number(), y: z.number(), level: z.number() };
/** A base item as a siege is fought on it (`LayoutItem`). */
const layoutItemSchema: z.ZodType<LayoutItem, z.ZodTypeDef, unknown> = z.discriminatedUnion('kind', [
  z.object({ ...at, kind: z.literal('BUILDING'), type: z.string().refine(isBuildingType) }),
  z.object({ ...at, kind: z.literal('WALL'), type: z.literal('ENERGY_WALL') }),
  z.object({ ...at, kind: z.literal('TRAP'), type: z.string().refine(isTrapType) }),
  z.object({ ...at, kind: z.literal('OBSTACLE'), type: z.string(), size: z.number() }),
]);
/** `POST /api/v2/raids/:id/scout`: the base without its secrets (absent when the target turned out shielded). */
export const scoutViewSchema = raidViewSchema.extend({
  base: z.object({ layout: z.array(layoutItemSchema), loot: raidResource }).optional(),
});
/** `POST /api/v2/raids/:id/commit`: the whole base and the seed, to fight the server's own siege. */
export const battleViewSchema = raidViewSchema.extend({
  seed: z.number(),
  base: z.object({
    layout: z.array(layoutItemSchema),
    garrisons: z.array(z.object({ buildingId: z.string(), ships: z.array(armyShip) })),
    loot: z.object({ perBuilding: z.record(z.string(), raidResource.partial()), total: raidResource, cap: raidResource }),
  }),
});

const dropSchema = z.object({ tick: z.number(), ship, x: z.number(), y: z.number() });
/** `GET /api/v2/raids/:id/replay`: the stored inputs, or only the summary for an older engine. */
export const replaySchema = z.object({
  engineVersion: z.string(),
  replayable: z.boolean(),
  status: z.string(),
  result: raidViewSchema.shape.result,
  seed: z.number().optional(),
  layout: z.array(layoutItemSchema).optional(),
  garrisons: z.array(z.object({ buildingId: z.string(), ships: z.array(armyShip) })).optional(),
  fleet: z.array(armyShip).optional(),
  commands: z.array(dropSchema).optional(),
});
export type ReplayView = z.infer<typeof replaySchema>;
/** `GET /api/v2/raids/log`: fought raids both ways, newest first. */
export const raidLogSchema = z.array(raidViewSchema.omit({ fleet: true }).extend({ opponent: z.string(), resolvedAt: z.string() }));
export type RaidLogEntry = z.infer<typeof raidLogSchema>[number];
