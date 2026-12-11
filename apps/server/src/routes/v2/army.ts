import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { CAPSULE_TYPES, SHIP_TYPES, TREE_NODE_IDS, applyCommand, type BaseCommand } from '@astera/rules/base2d';
import { FORMATIONS } from '@astera/rules/siege2d';
import { mutateBase, type BaseOp } from '../../services/v2/base.js';
import { settleMyRaids } from '../../services/v2/raids.js';
import { requireAuth } from '../auth.js';

const ship = z.enum(SHIP_TYPES);
const count = z.number().int().min(1).max(300);
const trainBody = z.object({ ship, count });
const queueParams = z.object({ index: z.coerce.number().int().min(0).max(1000) });
const researchBody = z.object({ ship });
const nodeBody = z.object({ node: z.enum(TREE_NODE_IDS) });
const capsuleBody = z.object({ capsule: z.enum(CAPSULE_TYPES) });
const formationBody = z.object({ formation: z.enum(FORMATIONS) });

/** v2 army routes (plan §6.2): Shipyard, Lab, Repair Yard. Every one answers with the new base view. */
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
  command('POST', '/api/v2/lab/node', 'RESEARCH_NODE', (req) => ({ kind: 'RESEARCH_NODE', ...nodeBody.parse(req.body) }));
  command('POST', '/api/v2/lab/finish', 'FINISH_RESEARCH', () => ({ kind: 'FINISH_RESEARCH' }));
  command('POST', '/api/v2/dock/repair', 'REPAIR', () => ({ kind: 'REPAIR' }));
  command('POST', '/api/v2/dock/rebuild', 'REBUILD', (req) => ({ kind: 'REBUILD', ...trainBody.parse(req.body) }));
  command('POST', '/api/v2/capsules/make', 'MAKE_CAPSULE', (req) => ({ kind: 'MAKE_CAPSULE', ...capsuleBody.parse(req.body) }));
  command('POST', '/api/v2/army/formation', 'FORMATION', (req) => ({ kind: 'FORMATION', ...formationBody.parse(req.body) }));
  command('DELETE', '/api/v2/capsules/queue/:index', 'CANCEL_CAPSULE', (req) => ({ kind: 'CANCEL_CAPSULE', ...queueParams.parse(req.params) }));
}
