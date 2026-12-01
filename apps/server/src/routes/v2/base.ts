import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { buyDock, clearObstacle, collect, finishNow, isBaseItemType, moveItem, placeNew, startUpgrade, type BaseDoc, type LayoutError } from '@astera/rules/base2d';
import { baseView, mutateBase, openBase, type BaseOp } from '../../services/v2/base.js';
import { settleMyRaids } from '../../services/v2/raids.js';
import { requireAuth } from '../auth.js';

const tile = z.number().int().min(0).max(41);
const id = z.string().min(1).max(64);
const placeBody = z.object({ type: z.string().refine(isBaseItemType), x: tile, y: tile });
const moveBody = z.object({ id, x: tile, y: tile });
const idBody = z.object({ id });
const upgradeBody = z.object({ id, pay: z.enum(['ALLOY', 'CRYSTAL', 'DEUTERIUM']).optional() });
const spotBody = z.object({ x: tile, y: tile });
const obstacleParams = z.object({ id });

/** A layout refusal names its first problem, so the client can point at the tile. */
const firstError = (errors: LayoutError[]): Record<string, string> => {
  const e = errors[0];
  return e ? { reason: e.code, ...('id' in e ? { id: e.id } : {}) } : {};
};
const withEcon = (doc: BaseDoc, econ: BaseDoc['econ']): BaseDoc => ({ ...doc, econ });

/** v2 base routes (plan §6.2); registered only on a v2 server. Every mutation answers with the new view. */
export function registerV2BaseRoutes(app: FastifyInstance): void {
  const change = async (accountId: string, reason: string, op: BaseOp) => {
    await settleMyRaids(app.db, accountId, app.clock);
    return mutateBase(app.db, accountId, app.clock, reason, op);
  };

  app.get('/api/v2/base', { preHandler: requireAuth }, async (req) => {
    await settleMyRaids(app.db, req.accountId!, app.clock);
    const row = await openBase(app.db, req.accountId!, app.clock);
    return baseView(row, app.clock.now().getTime());
  });

  app.post('/api/v2/base/place', { preHandler: requireAuth }, async (req) => {
    const { type, x, y } = placeBody.parse(req.body);
    return change(req.accountId!, 'PLACE', (doc, now) => {
      const r = placeNew(doc, type, x, y, now);
      if (r.ok) return r;
      return r.code === 'BAD_PLACE' ? { ok: false, code: r.code, params: firstError(r.errors) } : { ok: false, code: r.code };
    });
  });

  app.post('/api/v2/base/move', { preHandler: requireAuth }, async (req) => {
    const body = moveBody.parse(req.body);
    return change(req.accountId!, 'MOVE', (doc) => {
      const r = moveItem(doc, body.id, body.x, body.y);
      if (r.ok) return r;
      return r.code === 'BAD_PLACE' ? { ok: false, code: r.code, params: firstError(r.errors) } : r;
    });
  });

  app.post('/api/v2/base/upgrade', { preHandler: requireAuth }, async (req) => {
    const body = upgradeBody.parse(req.body);
    return change(req.accountId!, 'UPGRADE', (doc, now) => {
      const r = startUpgrade(doc.econ, body.id, now, body.pay);
      return r.ok ? { ok: true, doc: withEcon(doc, r.state) } : r;
    });
  });

  app.post('/api/v2/base/finish', { preHandler: requireAuth }, async (req) => {
    const body = idBody.parse(req.body);
    return change(req.accountId!, 'FINISH_NOW', (doc, now) => {
      const r = finishNow(doc.econ, body.id, now);
      return r.ok ? { ok: true, doc: withEcon(doc, r.state) } : r;
    });
  });

  app.post('/api/v2/base/collect', { preHandler: requireAuth }, async (req) => {
    const body = idBody.parse(req.body);
    return change(req.accountId!, 'COLLECT', (doc) => ({ ok: true, doc: withEcon(doc, collect(doc.econ, body.id)) }));
  });

  app.post('/api/v2/base/builders/buy', { preHandler: requireAuth }, async (req) => {
    const { x, y } = spotBody.parse(req.body);
    return change(req.accountId!, 'BUILDER_DOCK', (doc, now) => {
      const r = buyDock(doc, x, y, now);
      if (r.ok) return r;
      if (r.code === 'BAD_PLACE') return { ok: false, code: r.code, params: firstError(r.errors) };
      return r.code === 'NOT_ENOUGH_GEMS' ? { ok: false, code: r.code, params: { price: r.price } } : r;
    });
  });

  app.post('/api/v2/base/obstacles/:id/clear', { preHandler: requireAuth }, async (req) => {
    const params = obstacleParams.parse(req.params);
    return change(req.accountId!, 'CLEAR', (doc, now) => clearObstacle(doc, params.id, now));
  });
}
