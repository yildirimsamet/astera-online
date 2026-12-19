import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { CAPSULE_TYPES } from '@astera/rules/base2d';
import { BASE_SIDES } from '@astera/rules/siege2d';
import { abortRaid, myRaids, raidLog } from '../../services/v2/raids.js';
import { checkpointRaid, commitRaid, finishRaid, raidReplay, resumeRaid, scoutRaid } from '../../services/v2/siege.js';
import { comebackQuote } from '../../services/ads/comeback.js';
import { requireAuth } from '../auth.js';

const raidParams = z.object({ id: z.string().uuid() });
/** The meydan plan (owner 2026-12-06): a side of the base and a place on the field for every fleet ship. */
const plan = z.object({ side: z.enum(BASE_SIDES), places: z.array(z.object({ x: z.number().finite(), y: z.number().finite() })).max(400) });
const order = z.object({ tick: z.number().int().min(0).max(5399), ships: z.array(z.number().int().min(0).max(399)).min(1).max(400), building: z.string().min(1).max(64) });
// On the base or on the chosen side's field (both phases, owner 2026-12-06): `validateBattle` checks the ground.
// A focus order on the field (owner 2026-12-15): fleet places at the home fleet's places.
const focus = z.object({ tick: z.number().int().min(0).max(5399), ships: z.array(z.number().int().min(0).max(399)).min(1).max(400), foes: z.array(z.number().int().min(0).max(399)).min(1).max(40) });
const capsuleDrop = z.object({ tick: z.number().int().min(0).max(5399), capsule: z.enum(CAPSULE_TYPES), x: z.number().finite(), y: z.number().finite() });
const commands = z.array(z.union([order, focus, capsuleDrop])).max(300);
const commitBody = z.object({ plan });
const checkpointBody = z.object({ commands });
const finishBody = z.object({ commands, endTick: z.number().int().min(0).max(5400).optional() });

/** v2 raid routes: a fleet over its target (the flights are the galaxy's own routes). */
export function registerV2RaidRoutes(app: FastifyInstance): void {
  app.get('/api/v2/raids', { preHandler: requireAuth }, async (req) => myRaids(app.db, req.accountId!, app.clock));
  app.get('/api/v2/raids/log', { preHandler: requireAuth }, async (req) => raidLog(app.db, req.accountId!, app.clock));
  app.post('/api/v2/raids/:id/abort', { preHandler: requireAuth }, async (req) =>
    abortRaid(app.db, req.accountId!, raidParams.parse(req.params).id, app.clock));
  // What the comeback bonus ad would pay for this raid now (owner 2026-12-19); all zero when it pays nothing.
  app.get('/api/v2/raids/:id/comeback', { preHandler: requireAuth }, async (req) =>
    app.db.transaction((tx) => comebackQuote(tx, req.accountId!, raidParams.parse(req.params).id, app.clock.now())));
  app.get('/api/v2/raids/:id/replay', { preHandler: requireAuth }, async (req) =>
    raidReplay(app.db, req.accountId!, raidParams.parse(req.params).id));
  app.post('/api/v2/raids/:id/scout', { preHandler: requireAuth }, async (req) =>
    scoutRaid(app.db, req.accountId!, raidParams.parse(req.params).id, app.clock));
  // A dropped or refreshed page back in its scout or battle (A).
  app.post('/api/v2/raids/:id/resume', { preHandler: requireAuth }, async (req) =>
    resumeRaid(app.db, req.accountId!, raidParams.parse(req.params).id, app.clock));
  app.post('/api/v2/raids/:id/commit', { preHandler: requireAuth }, async (req) =>
    commitRaid(app.db, req.accountId!, raidParams.parse(req.params).id, commitBody.parse(req.body).plan, app.clock));
  app.post('/api/v2/raids/:id/checkpoint', { preHandler: requireAuth }, async (req) =>
    checkpointRaid(app.db, req.accountId!, raidParams.parse(req.params).id, checkpointBody.parse(req.body).commands, app.clock));
  app.post('/api/v2/raids/:id/finish', { preHandler: requireAuth }, async (req) =>
    finishRaid(app.db, req.accountId!, raidParams.parse(req.params).id, finishBody.parse(req.body), app.clock));
}
