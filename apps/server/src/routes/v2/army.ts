import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { SHIP_TYPES, applyCommand, type BaseCommand } from '@astera/rules/base2d';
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

  const command = (method: 'POST' | 'DELETE', url: string, reason: string, parse: (req: FastifyRequest) => BaseCommand) => {
    app.route({ method, url, preHandler: requireAuth, handler: async (req) => {
      const cmd = parse(req);
      return change(req.accountId!, reason, (doc, now) => applyCommand(doc, cmd, now));
    } });
  };
  command('POST', '/api/v2/shipyard/train', 'TRAIN', (req) => ({ kind: 'TRAIN', ...trainBody.parse(req.body) }));
  command('DELETE', '/api/v2/shipyard/queue/:index', 'TRAIN_CANCEL', (req) => ({ kind: 'CANCEL_TRAIN', ...queueParams.parse(req.params) }));
  command('POST', '/api/v2/lab/research', 'RESEARCH', (req) => ({ kind: 'RESEARCH', ...researchBody.parse(req.body) }));
  command('POST', '/api/v2/dock/repair', 'REPAIR', () => ({ kind: 'REPAIR' }));
  command('POST', '/api/v2/dock/rebuild', 'REBUILD', (req) => ({ kind: 'REBUILD', ...trainBody.parse(req.body) }));
  command('POST', '/api/v2/garrison/move', 'GARRISON', (req) => ({ kind: 'GARRISON', ...moveBody.parse(req.body) }));
  command('POST', '/api/v2/garrison/posture', 'POSTURE', (req) => ({ kind: 'POSTURE', ...postureBody.parse(req.body) }));
}
