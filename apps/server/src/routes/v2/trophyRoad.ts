import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { claimTrophyRoadStop, trophyRoadView } from '../../services/v2/trophyRoad.js';
import { claimVictoryChest, victoryChestView } from '../../services/v2/victoryChest.js';
import { requireAuth } from '../auth.js';

const stopBody = z.object({ stop: z.number().int().positive().max(100_000) }).strict();
const TAKES = { max: 30, timeWindow: '1 minute' };

/** Kupa Yolu (Trophy Road, 2.2a) and Daily PvP Victory Chest (2.2b). */
export function registerV2TrophyRoadRoutes(app: FastifyInstance, secret: string): void {
  app.get('/api/v2/trophy-road', { preHandler: requireAuth }, async (req) =>
    trophyRoadView(app.db, req.accountId!, app.clock));

  app.post('/api/v2/trophy-road/claim', { preHandler: requireAuth, config: { rateLimit: TAKES } }, async (req) =>
    claimTrophyRoadStop(app.db, req.accountId!, stopBody.parse(req.body).stop, app.clock));

  app.get('/api/v2/victory-chest', { preHandler: requireAuth }, async (req) =>
    victoryChestView(app.db, req.accountId!, app.clock));

  app.post('/api/v2/victory-chest/claim', { preHandler: requireAuth, config: { rateLimit: TAKES } }, async (req) =>
    claimVictoryChest(app.db, secret, req.accountId!, app.clock));
}
