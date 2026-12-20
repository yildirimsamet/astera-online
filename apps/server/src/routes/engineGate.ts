import type { FastifyInstance } from 'fastify';

interface Write { method: 'POST' | 'PUT' | 'DELETE'; url: string }
const post = (...urls: string[]): Write[] => urls.map((url) => ({ method: 'POST', url }));
const put = (...urls: string[]): Write[] => urls.map((url) => ({ method: 'PUT', url }));

/**
 * THE OLD GAME'S WRITES A v2 WORLD NEVER TAKES (review 2026-12-11: B-01, B-02, Y-03; plan §5.2).
 *
 * A v2 base keeps its resources on its world's `planets` row, so the v1 economy (collect, upgrade, shipyard, research,
 * instruments, satellites, repairs) would run a second economy on the same row, and its events are no v2 worker job.
 * Joining a v1 galaxy would seat a second commander for the account. Moon, synthesis, faults, abandoning a colony and
 * the starter galaxy are switched off in v2. Fleets, probes, mining, the clan and the Weapons Workshop's strategic
 * weapons still run through their shared routes and are not listed.
 */
export const V1_ONLY_WRITES: readonly Write[] = [
  ...post(
    '/api/planet/collect', '/api/planets/:planetId/collect',
    '/api/planet/upgrade', '/api/planets/:planetId/upgrade',
    '/api/planet/build', '/api/planets/:planetId/build',
    '/api/planet/build-orders/:orderId/cancel', '/api/planets/:planetId/build-orders/:orderId/cancel',
    '/api/planet/research', '/api/planets/:planetId/research',
    '/api/planet/research-orders/:orderId/cancel', '/api/planets/:planetId/research-orders/:orderId/cancel',
    '/api/planet/instrument', '/api/planets/:planetId/instrument',
    '/api/planet/satellite', '/api/planets/:planetId/satellite',
    '/api/planets/:planetId/probe-battery/build',
    '/api/planets/:planetId/defence-posture',
    '/api/planets/:planetId/faults/:faultId/repair', '/api/planets/:planetId/repairs', '/api/planets/:planetId/maintenance',
    '/api/planets/:planetId/abandon',
    '/api/planets/:planetId/moon/hop', '/api/planets/:planetId/moon/jump', '/api/planets/:planetId/moon/build',
    '/api/planets/:planetId/moon/scan', '/api/missions/:missionId/target-body',
    '/api/fleet/settle', '/api/fleet/transfer',
    '/api/synthesis/start', '/api/synthesis/cancel',
    '/api/servers/:code/join',
    '/api/vacation', '/api/vacation/end',
    '/api/clan/war/target', '/api/clan/war/contributions/quote', '/api/clan/war/contributions',
    '/api/clan/war/contributions/:contributionId/recall', '/api/clan/war/start', '/api/clan/war/cancel',
    '/api/clan/treasury/donate', '/api/clan/level/upgrade', '/api/clan/depot/claim',
    '/api/clan/support/quote', '/api/clan/support', '/api/clan/support/:waveId/recall', '/api/clan/support/:waveId/send-back',
    '/api/clan/aid/quote', '/api/clan/aid-policy', '/api/clan/aid/launch',
    '/api/monuments/:monumentId/quote', '/api/monuments/:monumentId/send', '/api/monuments/:monumentId/probe',
    '/api/monuments/waves/:waveId/recall/quote', '/api/monuments/waves/:waveId/recall',
    '/api/pirates/raid', '/api/pirates/raids/:raidId/recall',
    '/api/trade/launch', '/api/trade/runs/:runId/recall',
    '/api/intergalactic-convoy/launch',
    '/api/unknown-signals/:signalId/dispatch', '/api/unknown-signals/:signalId/recall', '/api/dev/unknown-signal',
    '/api/newcomer-scenario/start', '/api/newcomer-scenario/complete', '/api/newcomer-scenario/dismiss',
    '/api/daily-quests/claim', '/api/session/brand-recall',
    '/api/notification-center/build', '/api/notification-center/fund',
    '/api/legacy/me/reveals',
    '/api/intel/watch', '/api/mining/harvest', '/api/return-applications',
    '/api/starter/enlist', '/api/starter/collect', '/api/starter/repair', '/api/starter/orders/:id/cancel',
    '/api/starter/unlocks/seen', '/api/starter/crates/open', '/api/starter/probe', '/api/starter/watch',
    '/api/starter/build', '/api/starter/research', '/api/starter/dock', '/api/starter/fleet/launch',
    '/api/starter/fleet/:id/recall', '/api/starter/mining/launch', '/api/starter/mining/harvest', '/api/starter/mining/runs/:id/recall',
    '/api/starter/migrate', '/api/starter/arrival/seen', '/api/starter/return/seen', '/api/starter/chat/messages',
    '/api/starter/chat/read', '/api/starter/chat/report', '/api/starter/chat/block', '/api/starter/notifications/seen',
  ),
  ...put('/api/legacy/me/showcase', '/api/legacy/me/title'),
];

const closed = new Set(V1_ONLY_WRITES.map((route) => `${route.method} ${route.url}`));

/** In a v2 world, a v1-only write answers 404 before it reads a row. */
export function registerEngineGate(app: FastifyInstance): void {
  app.addHook('onRequest', async (request, reply) => {
    const url = request.routeOptions.url;
    if (url === undefined) return;
    if (closed.has(`${request.method} ${url}`)) {
      return reply.code(404).send({ error: 'NOT_IN_THIS_GAME', message: 'Not part of this game' });
    }
  });
}
