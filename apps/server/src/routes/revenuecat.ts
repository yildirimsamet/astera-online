import type { FastifyInstance } from 'fastify';
import { GEM_PACKS, PLAY_STORE_PRODUCTS } from '@astera/rules';
import type { Env } from '../env.js';
import { GameError } from '../services/planet.js';
import {
  processRevenueCatWebhook,
  syncRevenueCatSubscriber,
  verifyRevenueCatAuth,
  type RevenueCatFetch,
} from '../services/revenuecat.js';
import { gemsSold } from '../services/v2/gems.js';
import { requireAuth } from './auth.js';

export function registerRevenueCatRoutes(app: FastifyInstance, env: Env, fetchImpl?: RevenueCatFetch): void {
  app.get('/api/store/config', () => ({
    revenuecatEnabled: env.REVENUECAT_ENABLED,
    gems: gemsSold(env) ? GEM_PACKS : [],
    playSkus: gemsSold(env) ? PLAY_STORE_PRODUCTS : PLAY_STORE_PRODUCTS.filter((p) => p.kind !== 'gems'),
  }));

  app.post('/api/revenuecat/webhook', { bodyLimit: 256 * 1024 }, async (req) => {
    if (!env.REVENUECAT_ENABLED || !env.REVENUECAT_WEBHOOK_SECRET) {
      throw new GameError('REVENUECAT_UNAVAILABLE', 'RevenueCat webhook is not configured', 503);
    }
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined;
    if (!verifyRevenueCatAuth(authHeader, env.REVENUECAT_WEBHOOK_SECRET)) {
      throw new GameError('REVENUECAT_UNAUTHORIZED', 'Invalid RevenueCat authorization header', 401);
    }
    const result = await processRevenueCatWebhook(app.db, env, req.body, app.clock.now());
    return { ok: true, ...result };
  });

  app.post('/api/store/revenuecat/sync', {
    preHandler: requireAuth,
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  }, (req) => syncRevenueCatSubscriber(app.db, env, req.accountId!, app.clock.now(), fetchImpl));
}
