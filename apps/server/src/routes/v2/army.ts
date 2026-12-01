import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { SHIP_TYPES, cancelTraining, moveToArmy, moveToGarrison, startRepair, startResearch, trainShips } from '@astera/rules/base2d';
import { mutateBase, type BaseOp } from '../../services/v2/base.js';
import { settleMyRaids } from '../../services/v2/raids.js';
import { requireAuth } from '../auth.js';

const ship = z.enum(SHIP_TYPES);
const count = z.number().int().min(1).max(300);
const trainBody = z.object({ ship, count });
const queueParams = z.object({ index: z.coerce.number().int().min(0).max(1000) });
const researchBody = z.object({ ship });
const moveBody = z.object({ ship, count, to: z.enum(['GARRISON', 'ARMY']) });
const postureBody = z.object({ posture: z.enum(['DEFEND', 'HOLD']) });

/** v2 army routes (plan §6.2): Shipyard, Lab, repair dock, Garrison Bay. Every one answers with the new base view. */
export function registerV2ArmyRoutes(app: FastifyInstance): void {
  const change = async (accountId: string, reason: string, op: BaseOp) => {
    await settleMyRaids(app.db, accountId, app.clock);
    return mutateBase(app.db, accountId, app.clock, reason, op);
  };

  app.post('/api/v2/shipyard/train', { preHandler: requireAuth }, async (req) => {
    const body = trainBody.parse(req.body);
    return change(req.accountId!, 'TRAIN', (doc, now) => trainShips(doc, body.ship, body.count, now));
  });
  app.delete('/api/v2/shipyard/queue/:index', { preHandler: requireAuth }, async (req) => {
    const { index } = queueParams.parse(req.params);
    return change(req.accountId!, 'TRAIN_CANCEL', (doc, now) => cancelTraining(doc, index, now));
  });
  app.post('/api/v2/lab/research', { preHandler: requireAuth }, async (req) => {
    const body = researchBody.parse(req.body);
    return change(req.accountId!, 'RESEARCH', (doc, now) => startResearch(doc, body.ship, now));
  });
  app.post('/api/v2/dock/repair', { preHandler: requireAuth }, async (req) =>
    change(req.accountId!, 'REPAIR', (doc, now) => startRepair(doc, now)));
  app.post('/api/v2/garrison/move', { preHandler: requireAuth }, async (req) => {
    const body = moveBody.parse(req.body);
    return change(req.accountId!, 'GARRISON', (doc) => body.to === 'GARRISON'
      ? moveToGarrison(doc, body.ship, body.count) : moveToArmy(doc, body.ship, body.count));
  });
  app.post('/api/v2/garrison/posture', { preHandler: requireAuth }, async (req) => {
    const { posture } = postureBody.parse(req.body);
    return change(req.accountId!, 'POSTURE', (doc) => ({ ok: true, doc: { ...doc, garrisonPosture: posture } }));
  });
}
