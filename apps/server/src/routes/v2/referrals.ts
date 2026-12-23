import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { acceptInvite, claimInvite, inviteFrom, inviteView, leaveTraces, openInviteCode, type Visitor } from '../../services/v2/referrals.js';
import { requireAuth } from '../auth.js';

const typedCode = z.string().min(1).max(40);
/** A value this browser or app made for itself once. */
const seal = z.string().uuid();
/** In a header, because the request log keeps every address. */
const sealed = z.object({ 'x-astera-seal': seal });
const acceptBody = z.object({ code: typedCode, seal }).strict();
const claimBody = z.object({ id: z.string().uuid() }).strict();
const fromParams = z.object({ code: typedCode });

/** Invite a friend (owner 2026-12-23); registered only on a v2 server with `REFERRALS_ENABLED`. */
export function registerReferralRoutes(app: FastifyInstance, secret: string): void {
  const visitor = (req: FastifyRequest): Visitor => ({ accountId: req.accountId!, ip: req.ip });
  const view = (req: FastifyRequest) => inviteView(app.db, secret, req.accountId!, app.clock.now());
  // A code is short enough to guess at: asking after one shares the strict budget of signing in.
  const guessed = { config: { rateLimit: app.limits.auth } };

  app.get('/api/v2/referrals', { preHandler: requireAuth }, async (req) => {
    await leaveTraces(app.db, secret, visitor(req), sealed.parse(req.headers)['x-astera-seal'], app.clock.now());
    return view(req);
  });

  app.get('/api/v2/referrals/from/:code', guessed, (req) => inviteFrom(app.db, fromParams.parse(req.params).code));

  app.post('/api/v2/referrals/code', { preHandler: requireAuth }, async (req) => {
    await openInviteCode(app.db, req.accountId!, app.clock.now());
    return view(req);
  });

  app.post('/api/v2/referrals/accept', { preHandler: requireAuth, ...guessed }, async (req) => {
    await acceptInvite(app.db, secret, visitor(req), acceptBody.parse(req.body), app.clock.now());
    return view(req);
  });

  app.post('/api/v2/referrals/claim', { preHandler: requireAuth }, async (req) => {
    const granted = await claimInvite(app.db, secret, req.accountId!, claimBody.parse(req.body).id, app.clock.now());
    return { granted, referrals: await view(req) };
  });
}
