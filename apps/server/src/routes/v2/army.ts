import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { COMMANDER_HULLS, LAB_CAPSULES, MODULE_IDS, SHIP_TYPES, TREE_NODE_IDS, applyCommand, type BaseCommand } from '@astera/rules/base2d';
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
const capsuleBody = z.object({ capsule: z.enum(LAB_CAPSULES) });
const formationBody = z.object({ formation: z.enum(FORMATIONS) });
const autoAttackBody = z.object({ on: z.boolean() });
const moduleBody = z.object({ module: z.enum(MODULE_IDS) });
const loadoutBody = z.object({ ship, modules: z.array(z.enum(MODULE_IDS)).max(MODULE_IDS.length) });
const commanderBody = z.object({ hull: z.enum(COMMANDER_HULLS) });

/** v2 army routes (plan §6.2): Shipyard, Lab, Repair Yard, Module Workshop. Every one answers with the new base view. */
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
  command('POST', '/api/v2/army/auto-attack', 'AUTO_ATTACK', (req) => ({ kind: 'AUTO_ATTACK', ...autoAttackBody.parse(req.body) }));
  command('DELETE', '/api/v2/capsules/queue/:index', 'CANCEL_CAPSULE', (req) => ({ kind: 'CANCEL_CAPSULE', ...queueParams.parse(req.params) }));
  command('POST', '/api/v2/modules/start', 'START_MODULE', (req) => ({ kind: 'START_MODULE', ...moduleBody.parse(req.body) }));
  command('POST', '/api/v2/modules/finish', 'FINISH_MODULE', () => ({ kind: 'FINISH_MODULE' }));
  command('POST', '/api/v2/modules/loadout', 'SET_LOADOUT', (req) => ({ kind: 'SET_LOADOUT', ...loadoutBody.parse(req.body) }));
  command('POST', '/api/v2/commander/select', 'SELECT_COMMANDER', (req) => ({ kind: 'SELECT_COMMANDER', ...commanderBody.parse(req.body) }));
  command('POST', '/api/v2/commander/promote', 'PROMOTE_COMMANDER', () => ({ kind: 'PROMOTE_COMMANDER' }));
}
