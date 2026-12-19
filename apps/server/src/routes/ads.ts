import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AD_PLACEMENT_IDS } from '@astera/rules';
import type { Env } from '../env.js';
import type { AdmobKeyRing } from '../services/ads/admobSsv.js';
import { verifyAdmobCallback } from '../services/ads/admobSsv.js';
import { adSettings, adStatus, adTicketStatus, completeTestAd, issueAdTicket, recordAdmobWatch } from '../services/ads/adWatches.js';
import { GameError } from '../services/planet.js';
import { requireAuth } from './auth.js';

const ticketBody = z.object({
  placement: z.enum(AD_PLACEMENT_IDS),
  context: z.record(z.unknown()).optional(),
}).strict();
const ticketParam = z.object({ id: z.string().uuid() });

export function registerAdRoutes(app: FastifyInstance, env: Env, keys: AdmobKeyRing): void {
  const settings = adSettings(env);

  app.get('/api/ads', { preHandler: requireAuth }, req => adStatus(app.db, settings, req.accountId!, app.clock.now()));

  app.post('/api/ads/tickets', { preHandler: requireAuth, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, req => {
    const { placement, context } = ticketBody.parse(req.body ?? {});
    return issueAdTicket(app.db, settings, req.accountId!, placement, context ?? {}, app.clock.now());
  });

  app.get('/api/ads/tickets/:id', { preHandler: requireAuth }, req =>
    adTicketStatus(app.db, req.accountId!, ticketParam.parse(req.params).id));

  // Google's servers call this; the signature over the raw query is the only authentication.
  app.get('/api/ads/admob/ssv', { config: { rateLimit: { max: 600, timeWindow: '1 minute' } } }, async req => {
    const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?') + 1) : '';
    const signed = await verifyAdmobCallback(query, keys, app.clock.now().getTime()).catch((error: unknown) => {
      req.log.error({ err: error }, 'AdMob verifier keys unavailable; Google will retry');
      throw new GameError('ADMOB_KEYS_UNAVAILABLE', 'Verification keys are unavailable', 503);
    });
    if (!signed) {
      // The shape of the refusal, never the values.
      req.log.warn({ queryBytes: query.length, hasSignature: query.includes('&signature=') }, 'AdMob callback signature rejected');
      throw new GameError('ADMOB_SIGNATURE_INVALID', 'Invalid AdMob signature', 401);
    }
    if (!signed.watch) {
      req.log.info('AdMob callback names no ticket (the console URL check)');
      return { ok: true };
    }
    const outcome = await recordAdmobWatch(app.db, settings, signed.watch, app.clock.now(),
      error => { req.log.error({ err: error }, 'Confirmed ad left for the settle event'); });
    if (outcome === 'MISMATCH' || outcome === 'STALE' || outcome === 'UNKNOWN_TICKET') req.log.warn({ outcome }, 'AdMob callback refused');
    return { ok: true };
  });

  if (settings.testPlacement) {
    app.post('/api/ads/dev/complete/:id', { preHandler: requireAuth }, async req => {
      const outcome = await completeTestAd(app.db, settings, req.accountId!, ticketParam.parse(req.params).id, app.clock.now());
      return { outcome };
    });
  }
}
