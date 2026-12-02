import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { abortRaid, launchRaid, myRaids, raidLog, raidTargets } from '../../services/v2/raids.js';
import { checkpointRaid, commitRaid, finishRaid, raidReplay, scoutRaid } from '../../services/v2/siege.js';
import { requireAuth } from '../auth.js';

const launchBody = z.object({
  targetId: z.string().uuid(),
  ships: z.record(z.enum(SHIP_TYPES), z.number().int().min(1).max(300)).refine((s) => Object.keys(s).length > 0, 'pick at least one ship'),
});
const raidParams = z.object({ id: z.string().uuid() });
const drop = z.object({ tick: z.number().int().min(0).max(5399), ship: z.enum(SHIP_TYPES), x: z.number().min(0).max(42), y: z.number().min(0).max(42) });
const drops = z.array(drop).max(300);
const commitBody = z.object({ drops: drops.min(1) });
const checkpointBody = z.object({ drops });
const finishBody = z.object({ drops, endTick: z.number().int().min(0).max(5400).optional() });

/** v2 raid routes, flight part (plan §6.2). */
export function registerV2RaidRoutes(app: FastifyInstance): void {
  app.get('/api/v2/raids/targets', { preHandler: requireAuth }, async (req) => raidTargets(app.db, req.accountId!, app.clock));
  app.get('/api/v2/raids', { preHandler: requireAuth }, async (req) => myRaids(app.db, req.accountId!, app.clock));
  app.get('/api/v2/raids/log', { preHandler: requireAuth }, async (req) => raidLog(app.db, req.accountId!, app.clock));
  app.post('/api/v2/raids/launch', { preHandler: requireAuth }, async (req) => launchRaid(app.db, req.accountId!, launchBody.parse(req.body), app.clock));
  app.post('/api/v2/raids/:id/abort', { preHandler: requireAuth }, async (req) =>
    abortRaid(app.db, req.accountId!, raidParams.parse(req.params).id, app.clock));
  app.get('/api/v2/raids/:id/replay', { preHandler: requireAuth }, async (req) =>
    raidReplay(app.db, req.accountId!, raidParams.parse(req.params).id));
  app.post('/api/v2/raids/:id/scout', { preHandler: requireAuth }, async (req) =>
    scoutRaid(app.db, req.accountId!, raidParams.parse(req.params).id, app.clock));
  app.post('/api/v2/raids/:id/commit', { preHandler: requireAuth }, async (req) =>
    commitRaid(app.db, req.accountId!, raidParams.parse(req.params).id, commitBody.parse(req.body).drops, app.clock));
  app.post('/api/v2/raids/:id/checkpoint', { preHandler: requireAuth }, async (req) =>
    checkpointRaid(app.db, req.accountId!, raidParams.parse(req.params).id, checkpointBody.parse(req.body).drops, app.clock));
  app.post('/api/v2/raids/:id/finish', { preHandler: requireAuth }, async (req) =>
    finishRaid(app.db, req.accountId!, raidParams.parse(req.params).id, finishBody.parse(req.body), app.clock));
}
