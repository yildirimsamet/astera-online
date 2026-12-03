import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { galaxyView } from '../../services/v2/galaxy.js';
import { sendProbe } from '../../services/v2/probes.js';
import { requireAuth } from '../auth.js';

const probeBody = z.object({ targetId: z.string().uuid() });

/** v2 galaxy and probe routes (owner 2026-12-03, item 5). */
export function registerV2GalaxyRoutes(app: FastifyInstance): void {
  app.get('/api/v2/galaxy', { preHandler: requireAuth }, async (req) => galaxyView(app.db, req.accountId!, app.clock));
  app.post('/api/v2/probes', { preHandler: requireAuth }, async (req) => sendProbe(app.db, req.accountId!, probeBody.parse(req.body).targetId, app.clock));
}
