import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { challengeTop, challengeView, claimChallenge, startChallenge } from '../../services/v2/challenge.js';
import { friendlyLog, openFriendly } from '../../services/v2/friendly.js';
import { checkpointMock, finishMock, mockReplay, resumeMock, startMock } from '../../services/v2/mockBattles.js';
import { requireAuth } from '../auth.js';
import { BATTLE_CAPSULES } from '../planet.js';
import { checkpointBody, commitBody, finishBody, forItsEngine, plan, raidParams, sameEngine } from './raids.js';

const week = z.number().int().min(1).max(100_000);
const weekParams = z.object({ week: z.coerce.number().pipe(week) });
/** Counts and a plan, nothing else (EN-21): what a loaned ship is comes from the week's setup, and so do the capsules. */
const challengeBody = z.object({ week, pick: z.record(z.enum(SHIP_TYPES), z.number()), plan }).strict();
const rewardBody = z.object({ week });
const friendlyBody = z.object({ playerId: z.string().uuid(), capsules: BATTLE_CAPSULES.optional() });

/** The weekly challenge and the friendly battle (C2): a raid's battle and a raid's bodies, with nothing at stake. */
export function registerV2MockBattleRoutes(app: FastifyInstance): void {
  app.get('/api/v2/challenge', { preHandler: requireAuth }, async (req) => challengeView(app.db, req.accountId!, app.adminUsernames, app.clock));
  app.get('/api/v2/challenge/:week/top', { preHandler: requireAuth }, async (req) =>
    challengeTop(app.db, req.accountId!, weekParams.parse(req.params).week, app.adminUsernames, app.clock));
  app.post('/api/v2/challenge/start', { preHandler: [requireAuth, sameEngine] }, async (req) =>
    startChallenge(app.db, req.accountId!, challengeBody.parse(req.body), app.clock));
  app.post('/api/v2/challenge/rewards', { preHandler: requireAuth }, async (req) =>
    claimChallenge(app.db, req.accountId!, rewardBody.parse(req.body).week, app.adminUsernames, app.clock));

  app.post('/api/v2/friendly', { preHandler: [requireAuth, sameEngine] }, async (req) =>
    openFriendly(app.db, req.accountId!, friendlyBody.parse(req.body), app.clock));
  app.get('/api/v2/friendly/log', { preHandler: requireAuth }, async (req) => friendlyLog(app.db, req.accountId!, app.clock));

  app.post('/api/v2/mock/:id/start', { preHandler: [requireAuth, sameEngine] }, async (req) =>
    startMock(app.db, req.accountId!, raidParams.parse(req.params).id, commitBody.parse(req.body).plan, app.clock));
  app.post('/api/v2/mock/:id/checkpoint', { preHandler: requireAuth }, async (req) =>
    checkpointMock(app.db, req.accountId!, raidParams.parse(req.params).id, checkpointBody.parse(req.body).commands, app.clock));
  app.post('/api/v2/mock/:id/finish', { preHandler: requireAuth }, async (req) =>
    finishMock(app.db, req.accountId!, raidParams.parse(req.params).id, finishBody.parse(req.body), app.clock));
  app.post('/api/v2/mock/:id/resume', { preHandler: [requireAuth, sameEngine] }, async (req) =>
    resumeMock(app.db, req.accountId!, raidParams.parse(req.params).id, app.clock));
  app.get('/api/v2/mock/:id/replay', { preHandler: requireAuth }, async (req) =>
    forItsEngine(req, await mockReplay(app.db, req.accountId!, raidParams.parse(req.params).id, app.clock)));
}
