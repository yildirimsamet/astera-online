import { z } from 'zod';
import { SHIP_TYPES, isBaseItemType, type BaseDoc } from '@astera/rules/base2d';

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
/** Typed as the rules' `BaseDoc`, so what the wire brings goes straight into the rules (and back). */
export const baseDocSchema: z.ZodType<BaseDoc, z.ZodTypeDef, unknown> = z.object({
  econ: z.object({ buildings: z.array(building), resources, gems: z.number(), boostUntil: z.number(), settledAt: z.number(),
    otherJobs: z.array(z.object({ id: z.string(), endsAt: z.number() })).optional() }),
  placed: z.record(z.string(), z.object({ x: z.number(), y: z.number() })),
  obstacles: z.array(z.object({ id: z.string(), type: z.string(), x: z.number(), y: z.number(), size: z.number(), clearEndsAt: z.number().optional() })),
  army: z.array(armyShip),
  nextId: z.number(),
  obstaclesCleared: z.number(),
  training: z.array(z.object({ ship, paid: z.number(), seconds: z.number(), readyAt: z.number() })),
  research: z.record(ship, z.number()),
  researching: z.object({ ship, toLevel: z.number(), endsAt: z.number() }).nullable(),
  repair: z.object({ endsAt: z.number(), ships: z.array(armyShip) }).nullable(),
  garrison: z.array(armyShip),
  garrisonPosture: z.enum(['DEFEND', 'HOLD']),
  clanHangar: z.array(armyShip),
});
export const baseViewSchema = z.object({
  km: z.number(),
  trophies: z.number(),
  shieldUntil: z.string().nullable(),
  guardUntil: z.string().nullable(),
  sector: z.object({ x: z.number(), y: z.number() }),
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
