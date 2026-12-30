import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { CLAN_STEPS } from '@astera/rules/base2d';
import { claimClanStep, clanWeekView } from '../../services/v2/clanWeek.js';
import { settleMyRaids } from '../../services/v2/raids.js';
import { requireAuth } from '../auth.js';

const stepBody = z.object({ week: z.number().int().min(1).max(100_000), step: z.number().int().min(0).max(CLAN_STEPS - 1) }).strict();
/** Four steps of two weeks, and a hand that presses twice. */
const TAKES = { max: 30, timeWindow: '1 minute' };

/** The clan's week (v2 growth phase 13). */
export function registerV2ClanWeekRoutes(app: FastifyInstance): void {
  app.get('/api/v2/clan/week', { preHandler: requireAuth }, async (req) => {
    await settleMyRaids(app.db, req.accountId!, app.clock);
    return clanWeekView(app.db, req.accountId!, app.clock);
  });
  app.post('/api/v2/clan/week/claim', { preHandler: requireAuth, config: { rateLimit: TAKES } }, async (req) =>
    claimClanStep(app.db, req.accountId!, stepBody.parse(req.body), app.clock));
}
