import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { abortRaid, launchRaid, myRaids, raidTargets } from '../../services/v2/raids.js';
import { requireAuth } from '../auth.js';

const launchBody = z.object({
  targetId: z.string().uuid(),
  ships: z.record(z.enum(SHIP_TYPES), z.number().int().min(1).max(300)).refine((s) => Object.keys(s).length > 0, 'pick at least one ship'),
});
const raidParams = z.object({ id: z.string().uuid() });

/** v2 raid routes, flight part (plan §6.2). */
export function registerV2RaidRoutes(app: FastifyInstance): void {
  app.get('/api/v2/raids/targets', { preHandler: requireAuth }, async (req) => raidTargets(app.db, req.accountId!, app.clock));
  app.get('/api/v2/raids', { preHandler: requireAuth }, async (req) => myRaids(app.db, req.accountId!, app.clock));
  app.post('/api/v2/raids/launch', { preHandler: requireAuth }, async (req) => launchRaid(app.db, req.accountId!, launchBody.parse(req.body), app.clock));
  app.post('/api/v2/raids/:id/abort', { preHandler: requireAuth }, async (req) =>
    abortRaid(app.db, req.accountId!, raidParams.parse(req.params).id, app.clock));
}
