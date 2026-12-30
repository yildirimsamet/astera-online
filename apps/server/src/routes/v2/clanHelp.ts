import type { FastifyInstance } from 'fastify';
import { clanHelpView, helpClan } from '../../services/v2/clanHelp.js';
import { requireAuth } from '../auth.js';

/** One press helps with everything, so a hand needs few. */
const PRESSES = { max: 20, timeWindow: '1 minute' };

/** Clan help (v2 growth phase 12). */
export function registerV2ClanHelpRoutes(app: FastifyInstance): void {
  app.get('/api/v2/clan/help', { preHandler: requireAuth }, async (req) => clanHelpView(app.db, req.accountId!, app.clock.now()));
  app.post('/api/v2/clan/help', { preHandler: requireAuth, config: { rateLimit: PRESSES } }, async (req) => helpClan(app.db, req.accountId!, app.clock));
}
