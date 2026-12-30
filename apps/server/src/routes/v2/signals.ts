import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { launchSignal, recallSignal, signalsOf } from '../../services/v2/signal.js';
import { requireAuth } from '../auth.js';

const params = z.object({ id: z.string().uuid() });

/** The signals a base's Radar Station has found (owner 2026-12-26). Each commander reads and flies to their own. */
export function registerV2SignalRoutes(app: FastifyInstance): void {
  app.get('/api/v2/signals', { preHandler: requireAuth }, (req) => signalsOf(app.db, req.accountId!, app.clock));
  app.post('/api/v2/signals/:id/launch', { preHandler: requireAuth }, (req) => launchSignal(app.db, req.accountId!, params.parse(req.params).id, app.clock));
  app.post('/api/v2/signals/:id/recall', { preHandler: requireAuth }, (req) => recallSignal(app.db, req.accountId!, params.parse(req.params).id, app.clock));
}
