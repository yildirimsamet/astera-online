import { init as startSentry } from '@sentry/node';
import { pino } from 'pino';
import { buildApp } from './app.js';
import { ensureMainHonorRankings } from './services/honorActivation.js';
import { assertSchemaCurrent } from './db/migrate.js';
import { provisionAdminCapitals } from './services/adminCapital.js';
import { loadDotEnv, loadEnv } from './env.js';
import { ensureNeutralCensusEvents, ensureSeasonActs } from './services/season.js';
import { ensureGalaxyEventLifecycleEvents } from './services/galaxyEvents.js';
import { ensureAsteroidHourEvents } from './services/asteroidSpawn.js';
import { sweepShopierCheckouts } from './services/shopierSales.js';
import { systemClock } from './clock.js';
import { fcmTransport } from './services/fcm.js';
import { setPushTransport } from './services/notificationCenter.js';
import { queueProviderAnalytics } from './services/analyticsServerFacts.js';
import { serverCrashOptions } from './crashReports.js';

loadDotEnv();
const env = loadEnv();
// Crash reports before anything can throw; errors only and nothing about the player (S-4).
const crashes = serverCrashOptions({ ...env, ASTERA_GIT_COMMIT: process.env.ASTERA_GIT_COMMIT });
if (crashes) startSentry(crashes);
const log = pino({ level: env.LOG_LEVEL, redact: ['req.headers.authorization', 'req.headers["x-analytics-visitor"]', 'req.headers.cookie', 'req.body', 'res.headers["set-cookie"]'] });
const { app, db, worker, bus, rateLimitBackend, mail, close, metrics } = buildApp({ env, logger: log });

/**
 * One image, two roles. The api and worker process groups run the same build;
 * ROLE decides which half wakes up. Running both is the default for local dev
 * and for a shard small enough not to need the separation.
 */
async function main(): Promise<void> {
  /**
   * REFUSE TO RUN AGAINST A DATABASE THIS BUILD IS AHEAD OF. D47.
   *
   * A missing migration is a deploy that did not finish, and it does not fail
   * loudly on its own: the API answers, planets produce, `/health` says `ok`, and
   * the only symptom is that every worker tick throws on the one insert that
   * touches the missing column — so no fleet in the galaxy ever lands again. That
   * ran for an hour on a development shard before anyone read the log.
   *
   * Checked here rather than applied here on purpose. Running migrations
   * automatically at boot means N replicas racing the same DDL, and it hides the
   * mistake instead of reporting it. The fix is one command, and the message says
   * which one.
   */
  await assertSchemaCurrent(db);
  // Astera v2 (plan §5.1) has no Honor, seasons, galaxy events, asteroids, neutral worlds or v1 capitals.
  const v1 = env.ASTERA_ENGINE_MODE === 'v1';
  if (v1) {
    const honorOpened = await ensureMainHonorRankings(db, systemClock, {
      upgradeBenefits: env.ROLE === 'worker' || env.ROLE === 'both',
    });
    if (honorOpened > 0) log.info({ honorOpened }, 'Honor rankings initialized');
    const adminCapitals = await provisionAdminCapitals(db, new Set(env.ADMIN_USERNAMES), systemClock);
    if (adminCapitals > 0) log.info({ adminCapitals }, 'provisioned hidden admin capitals');
  }

  if (v1 && (env.ROLE === 'worker' || env.ROLE === 'both')) {
    const actsScheduled = await ensureSeasonActs(db);
    if (actsScheduled > 0) {
      log.info({ actsScheduled }, 'scheduled missing season acts');
    }
    const galaxyEventMomentsScheduled = await ensureGalaxyEventLifecycleEvents(db);
    if (galaxyEventMomentsScheduled > 0) {
      log.info({ galaxyEventMomentsScheduled }, 'scheduled missing galaxy-event moments');
    }
    const neutralCensusesScheduled = await ensureNeutralCensusEvents(db, systemClock.now());
    if (neutralCensusesScheduled > 0) {
      log.info({ neutralCensusesScheduled }, 'scheduled missing neutral censuses');
    }
  }
  if (env.ROLE === 'worker' || env.ROLE === 'both') {
    const asteroidHoursScheduled = await ensureAsteroidHourEvents(db, systemClock.now(), !v1);
    if (asteroidHoursScheduled > 0) {
      log.info({ asteroidHoursScheduled }, 'scheduled missing asteroid hours');
    }
    if (env.FCM_SERVICE_ACCOUNT) {
      setPushTransport(fcmTransport(env.FCM_SERVICE_ACCOUNT, {
        onError: (err: unknown) => { log.error({ err }, 'Bildirim Merkezi push failed'); },
        ...(env.ANALYTICS_ENABLED ? { onOutcome: (outcome: { alertId: string | undefined; accepted: number; rejected: number }) => {
          const { accepted, rejected } = outcome;
          metrics.observeOperation('push.provider', 'accepted', accepted);
          metrics.observeOperation('push.provider', 'rejected', rejected);
          queueProviderAnalytics(app, outcome);
        } } : {}),
      }));
      log.info({ project: env.FCM_SERVICE_ACCOUNT.projectId }, 'Bildirim Merkezi push on');
    } else {
      log.warn('FCM_SERVICE_ACCOUNT unset: no push leaves and no paid alert is charged');
    }
    mail.start();
    worker.start();
    log.info('event worker started');
    // Shopier clean-up on its own timer, never inside a tick: a slow Shopier must not delay a raid.
    // A round is at most 20 deletes of 3 s, far inside its ten minutes, so rounds never overlap.
    setInterval(() => {
      void sweepShopierCheckouts(db, env, systemClock.now())
        .catch((err: unknown) => { log.error({ err }, 'Shopier clean-up failed; the next round retries'); });
    }, 10 * 60_000).unref();
  }
  if (env.ROLE === 'api' || env.ROLE === 'both') {
    try {
      await rateLimitBackend.start();
    } catch (err) {
      // Gameplay buckets are fail-open and strict auth/seat buckets fail closed.
      // A disposable counter outage must not take every API replica down at boot;
      // ioredis keeps reconnecting in the background.
      log.error({ err }, 'shared rate-limit store unavailable; gameplay is fail-open, auth is fail-closed');
    }
    // Only the API serves streams, so only the API needs to LISTEN.
    await bus.start();
  }
  // The worker exposes only `/health` and `/metrics` (see app.ts), bound by the
  // production compose file to host loopback. This makes its tick duration and
  // queue state observable without turning it into a public API replica.
  await app.listen({ port: env.PORT, host: '0.0.0.0' });
  log.info({ port: env.PORT, role: env.ROLE }, 'server listening');
}

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    log.info({ signal }, 'shutting down');
    // Let an in-flight tick finish its transaction rather than tearing it down.
    void close().then(() => process.exit(0));
  });
}

main().catch((err: unknown) => {
  log.error({ err }, 'failed to start');
  process.exit(1);
});
