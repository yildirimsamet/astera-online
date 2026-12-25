import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { battleShareView, handInShare, seeShare } from '../../services/v2/battleShare.js';
import { requireAuth } from '../auth.js';

/** What was on the clipboard: a link, perhaps with words round it. */
const handInBody = z.object({ url: z.string().min(1).max(600) }).strict();
const seenBody = z.object({ id: z.string().uuid() }).strict();

/** A battle shared on X (owner 2026-12-25); registered only with `BATTLE_SHARE_ENABLED`. */
export function registerBattleShareRoutes(app: FastifyInstance): void {
  const view = (req: FastifyRequest) => battleShareView(app.db, req.accountId!, app.clock.now());

  app.get('/api/v2/battle-share', { preHandler: requireAuth }, view);

  // Each try asks X: it shares the strict budget of signing in (EN-06).
  app.post('/api/v2/battle-share', { preHandler: requireAuth, config: { rateLimit: app.limits.auth } }, async (req) => {
    await handInShare(app.db, req.accountId!, handInBody.parse(req.body).url, app.clock.now());
    return view(req);
  });

  app.post('/api/v2/battle-share/seen', { preHandler: requireAuth }, async (req) => {
    await seeShare(app.db, req.accountId!, seenBody.parse(req.body).id, app.clock.now());
    return view(req);
  });
}
