import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { CAPSULE_TYPES } from '@astera/rules/base2d';
import { BASE_SIDES, BATTLE_ENGINE } from '@astera/rules/siege2d';
import { abortRaid, myRaids, raidLog } from '../../services/v2/raids.js';
import { checkpointRaid, commitRaid, finishRaid, raidReplay, resumeRaid, scoutRaid, type ReplayView } from '../../services/v2/siege.js';
import { comebackQuote } from '../../services/ads/comeback.js';
import { GameError } from '../../services/planet.js';
import { requireAuth } from '../auth.js';

export const raidParams = z.object({ id: z.string().uuid() });
/** The meydan plan (owner 2026-12-06): a side of the base and a place on the field for every fleet ship; null: it is kept back (owner 2026-12-31). */
const fieldPoint = z.object({ x: z.number().finite(), y: z.number().finite() });
export const plan = z.object({ side: z.enum(BASE_SIDES), places: z.array(fieldPoint.nullable()).max(400), commanderPlace: fieldPoint.nullable().optional() });
/** A ship by its place in its fleet; -1: that side's Commander Ship. */
const fleetPlace = z.number().int().min(-1).max(399);
const order = z.object({ tick: z.number().int().min(0).max(5399), ships: z.array(fleetPlace).min(1).max(401), building: z.string().min(1).max(64) });
// On the base or on the chosen side's field (both phases, owner 2026-12-06): `validateBattle` checks the ground.
// A focus order on the field (owner 2026-12-15): fleet places at the home fleet's places.
const focus = z.object({ tick: z.number().int().min(0).max(5399), ships: z.array(fleetPlace).min(1).max(401), foes: z.array(fleetPlace).min(1).max(40) });
const capsuleDrop = z.object({ tick: z.number().int().min(0).max(5399), capsule: z.enum(CAPSULE_TYPES), x: z.number().finite(), y: z.number().finite() });
const heroAbility = z.object({ tick: z.number().int().min(0).max(5399), hero: z.literal(true) });
const commands = z.array(z.union([order, focus, capsuleDrop, heroAbility])).max(300);
export const commitBody = z.object({ plan });
export const checkpointBody = z.object({ commands });
export const finishBody = z.object({ commands, endTick: z.number().int().min(0).max(5400).optional() });

/**
 * A page open since before a battle engine change would show another battle than the one this server settles (owner
 * 2026-12-22): it updates before it fights. Every page names its web commit; one that names no engine is older than this.
 */
const fightsAsHere = (req: FastifyRequest): boolean => req.headers['x-astera-web'] === undefined || req.headers['x-astera-engine'] === BATTLE_ENGINE;
export const sameEngine = (req: FastifyRequest): Promise<void> => fightsAsHere(req) ? Promise.resolve()
  : Promise.reject(new GameError('UPDATE_REQUIRED', 'Update Astera Online to fight this battle', 426));

/** The same page watching a replay is told how it ended, and is not handed the inputs it would fight another battle from. */
export function forItsEngine(req: FastifyRequest, replay: ReplayView): ReplayView {
  if (fightsAsHere(req)) return replay;
  const { engineVersion, status, result, targetName, neutral, pirate } = replay;
  return { engineVersion, status, result, replayable: false, ...(targetName === undefined ? {} : { targetName }), ...(neutral ? { neutral } : {}), ...(pirate ? { pirate } : {}) };
}

/** v2 raid routes: a fleet over its target (the flights are the galaxy's own routes). */
export function registerV2RaidRoutes(app: FastifyInstance): void {
  app.get('/api/v2/raids', { preHandler: requireAuth }, async (req) => myRaids(app.db, req.accountId!, app.clock));
  app.get('/api/v2/raids/log', { preHandler: requireAuth }, async (req) => raidLog(app.db, req.accountId!, app.clock));
  app.post('/api/v2/raids/:id/abort', { preHandler: requireAuth }, async (req) =>
    abortRaid(app.db, req.accountId!, raidParams.parse(req.params).id, app.clock));
  // What the ad at this raid's end would pay now (owner 2026-12-19, 2026-12-31); all zero when it pays nothing.
  app.get('/api/v2/raids/:id/comeback', { preHandler: requireAuth }, async (req) =>
    app.db.transaction((tx) => comebackQuote(tx, req.accountId!, raidParams.parse(req.params).id, app.clock.now())));
  app.get('/api/v2/raids/:id/replay', { preHandler: requireAuth }, async (req) =>
    forItsEngine(req, await raidReplay(app.db, req.accountId!, raidParams.parse(req.params).id)));
  app.post('/api/v2/raids/:id/scout', { preHandler: [requireAuth, sameEngine] }, async (req) =>
    scoutRaid(app.db, req.accountId!, raidParams.parse(req.params).id, app.clock));
  // A dropped or refreshed page back in its scout or battle (A).
  app.post('/api/v2/raids/:id/resume', { preHandler: [requireAuth, sameEngine] }, async (req) =>
    resumeRaid(app.db, req.accountId!, raidParams.parse(req.params).id, app.clock));
  app.post('/api/v2/raids/:id/commit', { preHandler: [requireAuth, sameEngine] }, async (req) =>
    commitRaid(app.db, req.accountId!, raidParams.parse(req.params).id, commitBody.parse(req.body).plan, app.clock));
  app.post('/api/v2/raids/:id/checkpoint', { preHandler: requireAuth }, async (req) =>
    checkpointRaid(app.db, req.accountId!, raidParams.parse(req.params).id, checkpointBody.parse(req.body).commands, app.clock));
  app.post('/api/v2/raids/:id/finish', { preHandler: requireAuth }, async (req) =>
    finishRaid(app.db, req.accountId!, raidParams.parse(req.params).id, finishBody.parse(req.body), app.clock));
}
