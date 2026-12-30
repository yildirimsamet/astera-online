import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { claimLesson, lessonsView, passLesson } from '../../services/v2/lessons.js';
import { requireAuth } from '../auth.js';
import { finishBody, plan, sameEngine } from './raids.js';

const params = z.object({ id: z.string().min(1).max(32) });
/** A line-up and orders, nothing else: what the ships, the capsules and the base are comes from the lesson's own setup. */
const passBody = finishBody.extend({ plan }).strict();
/** Each pass is a whole battle fought again; a hand on a phone wins far fewer. */
const PASSES = { max: 6, timeWindow: '1 minute' };

/** The teaching battles (v2 growth phase 11). */
export function registerV2LessonRoutes(app: FastifyInstance): void {
  app.get('/api/v2/lessons', { preHandler: requireAuth }, async (req) => lessonsView(app.db, req.accountId!, app.clock));
  app.post('/api/v2/lessons/:id/pass', { preHandler: [requireAuth, sameEngine], config: { rateLimit: PASSES } }, async (req) =>
    passLesson(app.db, req.accountId!, params.parse(req.params).id, passBody.parse(req.body), app.clock));
  app.post('/api/v2/lessons/:id/claim', { preHandler: requireAuth }, async (req) =>
    claimLesson(app.db, req.accountId!, params.parse(req.params).id, app.clock));
}
