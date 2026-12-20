import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { BRAND_RECALL, type EngineMode } from '@astera/rules';
import { answerBrandRecall, brandRecallStatus } from '../services/brandRecall.js';
import { requireAuth } from './auth.js';

const bodySchema = z.object({ answer: z.enum(BRAND_RECALL.choices).nullable() }).strict();

export function registerBrandRecallRoutes(app: FastifyInstance, engineMode: EngineMode = 'v1'): void {
  app.get('/api/session/brand-recall', { preHandler: requireAuth }, async (req) =>
    engineMode === 'v2'
      ? { eligible: false, completed: false, reward: BRAND_RECALL.reward }
      : brandRecallStatus(app.db, req.accountId!));
  app.post('/api/session/brand-recall', { preHandler: requireAuth }, async (req) => {
    const { answer } = bodySchema.parse(req.body);
    return answerBrandRecall(app.db, req.accountId!, answer, app.clock);
  });
}
