import type { FastifyInstance } from 'fastify';
import { baseView, openBase } from '../../services/v2/base.js';
import { requireAuth } from '../auth.js';

/** v2 base routes (plan §6.2); registered only on a v2 server. */
export function registerV2BaseRoutes(app: FastifyInstance): void {
  app.get('/api/v2/base', { preHandler: requireAuth }, async (req) => {
    const row = await openBase(app.db, req.accountId!, app.clock);
    return baseView(row, app.clock.now().getTime());
  });
}
