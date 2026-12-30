import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { COSMETIC_IDS } from '@astera/rules';
import { applyCommand, isBaseItemType, type BaseCommand } from '@astera/rules/base2d';
import { mutateBase, openBase, ownView, type BaseOp } from '../../services/v2/base.js';
import { MAX_SEEN, newGemPurchases, seeGemPurchases } from '../../services/v2/gems.js';
import { settleMyRaids } from '../../services/v2/raids.js';
import { noteInviteVisit } from '../../services/v2/referrals.js';
import { readScout, visitClanBase } from '../../services/v2/scout.js';
import { markSeen } from '../../services/v2/silentSpace.js';
import { buySkinWithGems } from '../../services/v2/skinGems.js';
import { requireAuth } from '../auth.js';

const tile = z.number().int().min(0).max(41);
const id = z.string().min(1).max(64);
/** `turned`: a rectangular building turned a quarter (owner 2026-12-11); a square one ignores it. */
const turned = z.boolean().optional();
const placeBody = z.object({ type: z.string().refine(isBaseItemType), x: tile, y: tile, turned });
const moveBody = z.object({ id, x: tile, y: tile, turned });
const idBody = z.object({ id });
const upgradeBody = z.object({ id, pay: z.enum(['ALLOY', 'CRYSTAL', 'DEUTERIUM']).optional() });
/** An edited layout: every thing on the base may move at once (a KM 10 base holds about 400). */
const layoutBody = z.object({ moves: z.array(z.object({ id, x: tile, y: tile, turned })).min(1).max(500) });
/** A row of walls: at most one side of the field (42 tiles). */
const rowBody = z.object({ ids: z.array(id).min(1).max(42), pay: z.enum(['ALLOY', 'CRYSTAL', 'DEUTERIUM']).optional() });
const gateBody = z.object({ id, on: z.boolean() });
const spotBody = z.object({ x: tile, y: tile });
const mark = z.literal(true).optional();
const tutorialBody = z.object({ introDone: mark, collected: mark, practiced: mark, skipped: mark, welcomeDone: mark }).strict();
const obstacleParams = z.object({ id });
const seenBody = z.object({ ids: z.array(z.number().int().positive()).min(1).max(MAX_SEEN) });
const skinBody = z.object({ itemId: z.enum([...COSMETIC_IDS, 'bundle']), price: z.number().int().positive() });
const scoutParams = z.object({ planetId: z.string().uuid() });
const scoutQuery = z.object({ mission: z.string().uuid().optional() });

/** v2 base routes (plan §6.2); registered only on a v2 server. Every mutation answers with the new view. */
export function registerV2BaseRoutes(app: FastifyInstance, invites: boolean): void {
  const change = async (accountId: string, reason: string, op: BaseOp, opts: { movesLayout?: boolean }) => {
    await settleMyRaids(app.db, accountId, app.clock);
    return mutateBase(app.db, accountId, app.clock, reason, op, opts);
  };

  app.get('/api/v2/base', { preHandler: requireAuth }, async (req) => {
    await settleMyRaids(app.db, req.accountId!, app.clock);
    const row = await openBase(app.db, req.accountId!, app.clock);
    const stamped = await markSeen(app.db, row, app.clock);
    if (stamped && invites) await noteInviteVisit(app.db, req.accountId!, app.clock.now());
    return ownView(app.db, row, app.clock.now().getTime());
  });

  // The packs paid for and not shown yet: the game celebrates each once, wherever the money was taken (owner 2026-12-23).
  app.get('/api/v2/gems/purchases', { preHandler: requireAuth }, async (req) => ({ purchases: await newGemPurchases(app.db, req.accountId!) }));
  app.post('/api/v2/gems/purchases/seen', { preHandler: requireAuth }, async (req) => {
    await seeGemPurchases(app.db, req.accountId!, seenBody.parse(req.body).ids, app.clock.now());
    return { ok: true };
  });

  // A look for gems (owner 2026-12-24): the buyer's `price` must be the server's own.
  app.post('/api/v2/skins/buy', { preHandler: requireAuth }, async (req) => {
    const { itemId, price } = skinBody.parse(req.body);
    await settleMyRaids(app.db, req.accountId!, app.clock);
    await buySkinWithGems(app.db, req.accountId!, app.clock, itemId, price);
    return { ok: true };
  });

  // The base as the commander's probe saw it (owner 2026-12-16): the newest, or the one of `?mission=`.
  app.get('/api/v2/scout/:planetId', { preHandler: requireAuth }, async (req) => {
    const { planetId } = scoutParams.parse(req.params);
    const { mission } = scoutQuery.parse(req.query);
    return readScout(app.db, req.accountId!, planetId, mission);
  });

  // A clan mate's base as it stands now, without a probe (owner 2026-12-26).
  app.get('/api/v2/clan-base/:planetId', { preHandler: requireAuth }, async (req) =>
    visitClanBase(app.db, req.accountId!, scoutParams.parse(req.params).planetId, app.clock));

  const command = (url: string, reason: string, parse: (req: FastifyRequest) => BaseCommand) => {
    app.post(url, { preHandler: requireAuth }, async (req) => {
      const cmd = parse(req);
      return change(req.accountId!, reason, (doc, now) => applyCommand(doc, cmd, now), { movesLayout: cmd.kind === 'MOVE' || cmd.kind === 'LAYOUT' });
    });
  };
  command('/api/v2/base/place', 'PLACE', (req) => ({ kind: 'PLACE', ...placeBody.parse(req.body) }));
  command('/api/v2/base/move', 'MOVE', (req) => ({ kind: 'MOVE', ...moveBody.parse(req.body) }));
  command('/api/v2/base/upgrade', 'UPGRADE', (req) => {
    const { id, pay } = upgradeBody.parse(req.body);
    return pay === undefined ? { kind: 'UPGRADE', id } : { kind: 'UPGRADE', id, pay };
  });
  command('/api/v2/base/layout', 'MOVE', (req) => ({ kind: 'LAYOUT', ...layoutBody.parse(req.body) }));
  command('/api/v2/base/upgrade-row', 'UPGRADE', (req) => {
    const { ids, pay } = rowBody.parse(req.body);
    return pay === undefined ? { kind: 'UPGRADE_ROW', ids } : { kind: 'UPGRADE_ROW', ids, pay };
  });
  command('/api/v2/base/gate', 'GATE', (req) => ({ kind: 'GATE', ...gateBody.parse(req.body) }));
  command('/api/v2/base/finish', 'FINISH_NOW', (req) => ({ kind: 'FINISH', ...idBody.parse(req.body) }));
  command('/api/v2/base/collect', 'COLLECT', (req) => ({ kind: 'COLLECT', ...idBody.parse(req.body) }));
  command('/api/v2/base/start-production', 'START_PRODUCTION', () => ({ kind: 'START_PRODUCTION' }));
  command('/api/v2/base/builders/buy', 'BUILDER_DOCK', (req) => ({ kind: 'BUY_DOCK', ...spotBody.parse(req.body) }));
  command('/api/v2/base/tutorial', 'TUTORIAL', (req) => ({ kind: 'TUTORIAL', marks: tutorialBody.parse(req.body) }));
  command('/api/v2/base/obstacles/:id/clear', 'CLEAR', (req) => ({ kind: 'CLEAR', ...obstacleParams.parse(req.params) }));
}
