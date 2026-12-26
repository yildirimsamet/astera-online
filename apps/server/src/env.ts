import { dirname, join } from 'node:path';
import { z } from 'zod';
import { COSMETIC_IDS, ENGINE_MODES, EXTRA_COSMETIC_IDS, GEM_PACK_IDS, LEGEND_SKIN_IDS, cosmeticById, MULTI_WORLD } from '@astera/rules';
import { ARENA_MAX_SEATS } from '@astera/rules/arena';
import { BOTS } from './services/bots/personas.js';
import { parseServiceAccount, type ServiceAccount } from './services/fcm.js';

const schema = z.object({
  ANALYTICS_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  ANALYTICS_ADMIN_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  CHAT_MEDIA_DIR: z.string().min(1).default('.data/chat-media'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** 'api' serves HTTP, 'worker' drains scheduled events, 'both' does both. */
  ROLE: z.enum(['api', 'worker', 'both', 'arena']).default('both'),
  /** Real-time pilot mode (Komutan Gemisi arena) runs only when its process says so. */
  ARENA_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  /** Local bots, network conditioning and debug controls must never reach production. */
  ARENA_DEV: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  ARENA_ALLOWED_ORIGINS: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  /** Pilots one room seats (owner 2026-10-23: 100, headroom over the 48 the v6 map is sized for). */
  ARENA_SEATS: z.coerce.number().int().positive().max(ARENA_MAX_SEATS).default(100),
  /** House bots in the live room, up to the three roles; none unless asked (owner 2026-10-27: "botları kapat"). */
  ARENA_BOTS: z.coerce.number().int().min(0).max(3).default(0),
  /** Private playtest reference pack on this host; unset serves none and the arena draws its procedural set. */
  ARENA_REF_DIR: z.string().min(1).optional(),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().min(1),
  /** Request-pool budget per process; LISTEN uses one additional connection. */
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  /** Separate HTTP placement leases; each handler may also need the request pool. */
  PLACEMENT_POOL_MAX: z.coerce.number().int().min(1).max(50).default(2),
  /**
   * API roles only: PostgreSQL ends a transaction left idle this long, so a hung
   * handler cannot hold row locks or a placement connection indefinitely. The
   * worker and CLIs run long transactions of their own and are not bounded.
   */
  DB_IDLE_IN_TRANSACTION_TIMEOUT_MS: z.coerce.number().int().min(100).max(600_000).default(30_000),
  /**
   * API roles only, scaling plan F0.8 (Q12): what is stuck ends instead of holding a
   * connection. Generous, as the longest ordinary statement on production is under two
   * seconds; a lock wait past its bound answers `503 RETRYABLE` (F1.9).
   */
  DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(100).max(600_000).default(30_000),
  DB_LOCK_TIMEOUT_MS: z.coerce.number().int().min(100).max(600_000).default(10_000),
  /**
   * Rotating this invalidates every session. Must be set in production.
   *
   * `SHARD_CODE` used to sit here and is gone (D21). One process now serves all ten
   * galaxies and works out which one a caller is in from their own player row, so a
   * variable naming "the" shard could only ever be wrong for nine of them.
   */
  JWT_SECRET: z.string().min(16).default('dev-only-secret-do-not-ship-me'),
  /** Enable only after every API/worker replica and the additive migration are current. */
  NATIVE_AUTH_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  NATIVE_APP_ORIGINS: z.string().default('').transform(value => value.split(',').map(origin => origin.trim()).filter(Boolean))
    .pipe(z.array(z.enum(['https://localhost', 'capacitor://localhost', 'http://localhost']))),
  /** Bundled apps below this versionCode must update (426 UPDATE_REQUIRED); 0 gates nothing. */
  MIN_NATIVE_BUILD: z.coerce.number().int().min(0).default(0),
  /** Enable at the coordinated season cutover; older gameplay clients receive 426. */
  /** v2 plan §5.1: `v2` runs Astera v2 and none of the live seasonal game's timed systems. */
  ASTERA_ENGINE_MODE: z.enum(ENGINE_MODES).default('v1'),
  REQUIRE_CURRENT_RULES: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  /** Opens new colony ships. Off, a new account takes the main-galaxy path; ships already flying keep flying. */
  STARTER_GALAXY_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  /** Enable new registrations only after every replica supports consuming this grant. */
  FIRST_GAME_SHIELD_ENABLED: z.enum(['true', 'false']).default('true').transform(value => value === 'true'),
  /** Live checkout stays closed until all three secrets are supplied and enabled. */
  PADDLE_CHECKOUT_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  PADDLE_ENV: z.enum(['sandbox', 'production']).default('production'),
  PADDLE_API_KEY: z.string().default(''),
  PADDLE_CLIENT_TOKEN: z.string().default(''),
  PADDLE_WEBHOOK_SECRET: z.string().default(''),
  PADDLE_PRICE_LAVA: z.string().startsWith('pri_').default('pri_01m3fwr44wjzkbenrjctb9k6dd'),
  PADDLE_PRICE_ICE: z.string().startsWith('pri_').default('pri_01m3fws4ewv6kp2yr4tztk8427'),
  PADDLE_PRICE_TOXIC: z.string().startsWith('pri_').default('pri_01m3fwtx8bvz0dbqdv3p18379m'),
  PADDLE_PRICE_DESERT: z.string().startsWith('pri_').default('pri_01m3fwvmk6eysq56ed05z1828m'),
  PADDLE_PRICE_TURKEY: z.string().startsWith('pri_').default('pri_01m3fx4wqpeqpzav659tz16e7t'),
  PADDLE_PRICE_GERMANY: z.string().startsWith('pri_').default('pri_01m3fx5v21rxrjaddw764dexe4'),
  PADDLE_PRICE_FRANCE: z.string().startsWith('pri_').default('pri_01m3fx6rg3nsn9nd3j179287hg'),
  PADDLE_PRICE_SPAIN: z.string().startsWith('pri_').default('pri_01m3fx85a9gb6gpkbbrjjry73p'),
  PADDLE_PRICE_BUNDLE: z.string().startsWith('pri_').default('pri_01m3fx3943k024e12yb67a49r1'),
  /** Polar sales are enabled only after catalog, webhook, and checkout are verified. */
  POLAR_CHECKOUT_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  POLAR_ENV: z.enum(['sandbox', 'production']).default('sandbox'),
  POLAR_ACCESS_TOKEN: z.string().default(''),
  POLAR_WEBHOOK_SECRET: z.string().default(''),
  POLAR_COSMETIC_PRODUCTS: z.string().default('{}').transform((value, ctx): unknown => {
    try { return JSON.parse(value.trim() || '{}') as unknown; }
    catch { ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid cosmetic product JSON' }); return z.NEVER; }
  }).pipe(z.record(z.enum([...EXTRA_COSMETIC_IDS, ...LEGEND_SKIN_IDS, ...GEM_PACK_IDS]), z.object({
    productId: z.string().uuid(), eurAmount: z.number().int().positive(), tryAmount: z.number().int().positive().optional(),
  }).strict()).refine(items => Object.keys(items).every(id => !cosmeticById(id)?.free), 'Free cosmetics cannot have a price')),
  POLAR_RETURN_URL: z.string().url().default('http://localhost:5173/'),
  /** Shopier TRY sales with automatic delivery: each press opens the commander's own hidden product. */
  SHOPIER_CHECKOUT_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  SHOPIER_ACCESS_TOKEN: z.string().default(''),
  /** One token per webhook subscription: Shopier signs each subscription with its own (2026-10-29). */
  SHOPIER_WEBHOOK_TOKENS: z.string().default('').transform(value => value.split(',').map(token => token.trim()).filter(Boolean)),
  /** Lira prices in kuruş, by item. The product on Shopier is created at this price. */
  SHOPIER_PRICES: z.string().default('{}').transform((value, ctx): unknown => {
    try { return JSON.parse(value.trim() || '{}') as unknown; }
    catch { ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Invalid Shopier price JSON' }); return z.NEVER; }
  }).pipe(z.record(z.enum([...COSMETIC_IDS, 'bundle', ...GEM_PACK_IDS]), z.number().int().positive())
    .refine(items => Object.keys(items).every(id => !cosmeticById(id)?.free), 'Free cosmetics cannot have a price')),
  /** Crash reports (Sentry, `src/crashReports.ts`): compose passes the api project's DSN; empty sends nothing. */
  SENTRY_DSN: z.literal('').or(z.string().url().startsWith('https://')).default(''),
  SENTRY_ENVIRONMENT: z.enum(['production', 'stage']).default('production'),
  /** Bildirim Merkezi push: the Firebase service-account key file, base64. Unset = alerts are recorded, not sent. */
  FCM_SERVICE_ACCOUNT: z.string().default('').transform((value, ctx): ServiceAccount | null => {
    if (!value.trim()) return null;
    try { return parseServiceAccount(value.trim()); }
    catch { ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'FCM_SERVICE_ACCOUNT is not a base64 Firebase service-account key' }); return z.NEVER; }
  }),
  /** Rewarded ads (AdMob, Android). Off until the operator turns them on. 2026-11-10. */
  ADMOB_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  /** The rewarded ad unit clients load; served by the API so it can change without an app release. */
  ADMOB_REWARDED_AD_UNIT: z.literal('').or(z.string().regex(/^ca-app-pub-\d{16}\/\d{10}$/)).default(''),
  /** Keys the opaque user id Google sees in place of the account id. */
  ADMOB_SSV_USER_SECRET: z.string().default(''),
  /** Dev and stage: offer the `test.signal` placement and its Google-free completion route. */
  ADS_TEST_PLACEMENT: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  /** RevenueCat IAP (Google Play Billing, Android). Off until webhook & keys are configured. 2026-12-18. */
  REVENUECAT_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  /** Shared Bearer authorization header secret verified on `POST /api/revenuecat/webhook`. */
  REVENUECAT_WEBHOOK_SECRET: z.string().default(''),
  /** RevenueCat Secret REST API key (`sk_...`) used by `POST /api/store/revenuecat/sync`. */
  REVENUECAT_SECRET_API_KEY: z.string().default(''),
  /** Accept SANDBOX purchases (License Testers on stage/dev only; prod compose pins this to false). */
  REVENUECAT_ACCEPT_SANDBOX: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  /** Public folder of `<item>.jpg`; Shopier fetches the product image from here (jpg/png only). */
  SHOPIER_IMAGE_BASE_URL: z.literal('').or(z.string().url().startsWith('https://')).default('')
    .transform(value => value.replace(/\/+$/, '')),
  POLAR_PRODUCT_LAVA: z.string().uuid().or(z.literal('')).default(''),
  POLAR_PRODUCT_ICE: z.string().uuid().or(z.literal('')).default(''),
  POLAR_PRODUCT_TOXIC: z.string().uuid().or(z.literal('')).default(''),
  POLAR_PRODUCT_DESERT: z.string().uuid().or(z.literal('')).default(''),
  POLAR_PRODUCT_TURKEY: z.string().uuid().or(z.literal('')).default(''),
  POLAR_PRODUCT_GERMANY: z.string().uuid().or(z.literal('')).default(''),
  POLAR_PRODUCT_FRANCE: z.string().uuid().or(z.literal('')).default(''),
  POLAR_PRODUCT_SPAIN: z.string().uuid().or(z.literal('')).default(''),
  POLAR_PRODUCT_JAPAN: z.string().uuid().or(z.literal('')).default(''),
  POLAR_PRODUCT_BUNDLE: z.string().uuid().or(z.literal('')).default(''),
  ACCOUNT_EMAIL_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  PASSWORD_RECOVERY_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  /** Invite a friend (owner 2026-12-23). Off: no code, no invite and no reward is taken; what was earned waits. Needs account email. */
  REFERRALS_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  BATTLE_SHARE_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  MAIL_DELIVERY_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  RESEND_API_KEY: z.string().default(''),
  RESEND_WEBHOOK_SECRET: z.string().default(''),
  MAIL_FROM: z.string().default('Astera Online <security@account.asteraonline.space>'),
  MAIL_REPLY_TO: z.string().email().default('support@asteraonline.space'),
  AUTH_CODE_HMAC_SECRET: z.string().default(''),
  MAIL_OUTBOX_ENCRYPTION_KEY: z.string().default(''),
  ACCESS_TOKEN_MINUTES: z.coerce.number().default(15),
  REFRESH_TOKEN_DAYS: z.coerce.number().default(30),
  /**
   * Permanent account usernames allowed onto the operations panel.
   *
   * Kept outside the database deliberately: a compromised admin route must not
   * be able to promote another account and turn one stolen session into a durable
   * privilege escalation. Usernames are canonical lower-case account keys.
   */
  ADMIN_USERNAMES: z.string().default('').transform((value) =>
    value
      .split(',')
      .map((username) => username.trim().toLocaleLowerCase('en-US'))
      .filter((username) => username.length > 0),
  ),
  /** How rarely one account's "in game" stamp is rewritten. See services/presence.ts. */
  PRESENCE_THROTTLE_MS: z.coerce.number().default(60_000),
  /**
   * READ THE CALLER'S ADDRESS OUT OF THE PROXY'S HEADER. Production only.
   *
   * Behind nginx every request arrives from 127.0.0.1, so `req.ip` is the proxy
   * and not the caller. That is merely untidy in a log and CATASTROPHIC in a rate
   * limiter: one bucket for the whole internet means the first burst locks every
   * player out of the game at once. Turning this on makes `req.ip` read
   * `X-Forwarded-For` instead.
   *
   * OFF BY DEFAULT, because a server reachable directly must never believe a
   * header the caller writes — that is a rate limiter anyone can walk past by
   * inventing an address. It is safe to turn on exactly when nothing but the proxy
   * can reach the port, which is what the `127.0.0.1:` bind in the production
   * compose file guarantees.
   */
  TRUST_PROXY: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  /**
   * HOW MANY REQUESTS ONE ADDRESS MAY MAKE A MINUTE.
   *
   * A safety net over the whole API rather than a game rule. A commander at rest
   * costs four polls a minute plus one held stream; a commander playing hard costs
   * perhaps forty. Three hundred is far above anything a person produces and far
   * below what it takes to hurt a small box.
   */
  RATE_LIMIT_MAX: z.coerce.number().default(300),
  /**
   * SIGNING IN IS EXPENSIVE ON PURPOSE, WHICH MAKES IT A LEVER.
   *
   * Every login burns a full scrypt — 16 MB and tens of milliseconds — and it does
   * so even for a name that does not exist, because the decoy hash in
   * `services/account.ts` is what removes the timing oracle. Measured on the
   * development box: fifty concurrent bad logins pin a core for half a second. It
   * is also the brute-force surface, and there is no lockout anywhere else. Doubled
   * from twenty to forty (owner, 2026-09-12): a CGNAT address shares this bucket.
   */
  RATE_LIMIT_AUTH_MAX: z.coerce.number().default(40),
  /**
   * A NEW ACCOUNT TAKES A SEAT, AND SEATS ARE THE SCARCE THING. D21/D56.
   *
   * `/api/onboarding/claim` is unauthenticated and creates an account, a planet
   * and a place in the frontier galaxy in one call. A galaxy holds three hundred
   * commander seats and galaxies fill strictly in order, so a script left alone
   * with this endpoint empties the only mitigation the empty-shard risk has. Six an hour per address
   * was catching real players behind mobile CGNAT, so it
   * was tripled to eighteen (owner, 2026-09-12) — still useless for a script.
   */
  RATE_LIMIT_SIGNUP_MAX: z.coerce.number().default(18),
  /** Set on replicated API deployments; absent keeps local/test in-memory limits. */
  RATE_LIMIT_REDIS_URL: z.preprocess(
    (value) => value === '' || value === null ? undefined : value,
    z.string().url().optional(),
  ),
  /**
   * HOW LATE THE WORLD IS ALLOWED TO BE. D52.
   *
   * Every scheduled moment in the game — a raid settling, a fleet coming home, a
   * drill reaching its rock, a radar warning firing — happens on the next tick
   * after its `resolve_at`. At five seconds that is up to five seconds during which
   * a squadron that has finished bombarding is still `in_flight`: it hangs over the
   * world it has just hit, doing nothing, because nothing has decided yet. The
   * owner named it exactly — "boş boş bekliyorlar".
   *
   * One second. A tick is a single `SKIP LOCKED` claim that returns nothing almost
   * every time, so the cost is a query per second per worker process and the return
   * is that the universe stops visibly lagging its own clock.
   */
  /**
   * DOES THIS DEPLOYMENT PLAY COMMANDERS OF ITS OWN? D159.
   *
   * OFF BY DEFAULT, and the default is load-bearing rather than cautious. Turning
   * this on seats accounts on a live galaxy, writes the population figures every
   * screen in the game reads, and launches real fleets at real players. None of
   * that may happen because a process booted with an empty environment — a
   * developer running `pnpm dev` against a copy of production must get a quiet
   * galaxy, not eight commanders going to work.
   *
   * Only the worker reads it (`ROLE=worker|both`); an API replica with it set does
   * nothing, because nothing in the request path consults it.
   */
  BOTS_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  /**
   * Operator ceiling. Real-player demand, staged seating and the authored bot
   * address pool may all leave a galaxy below this limit.
   */
  BOT_LEGACY_ENABLED: z.enum(['true', 'false']).default('true').transform(value => value === 'true'),
  BOTS_PER_GALAXY: z.coerce.number().int().min(1).max(MULTI_WORLD.botSlots).default(BOTS.maxPerGalaxy),
  // Owner 2026-11-12: per-galaxy minimums over real-player demand; awake still sleeps 01–08 TR.
  BOTS_MIN_SEATS: z.coerce.number().int().min(0).max(MULTI_WORLD.botSlots).default(0),
  BOTS_MIN_AWAKE: z.coerce.number().int().min(0).max(MULTI_WORLD.botSlots).default(0),
  // Explicit rollout switch. Disabling never re-enables destructive reclaim.
  SILENT_SPACE_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  SILENT_SPACE_BATCH: z.coerce.number().int().min(1).max(20).default(5),
  SILENT_SPACE_MAX_SHARDS: z.coerce.number().int().min(1).max(32).default(16),
  /** Exact review account identities; no privileges beyond automatic departure exemption. */
  SILENT_SPACE_EXEMPT_ACCOUNT_IDS: z.string().default('')
    .transform(value => value.split(',').map(id => id.trim()).filter(Boolean))
    .pipe(z.array(z.string().uuid()).max(20)).transform(ids => [...new Set(ids)]),
  WORKER_POLL_MS: z.coerce.number().default(250),
  WORKER_BATCH: z.coerce.number().default(100),
  /** A claim older than this is assumed dead and returned to the queue. */
  WORKER_STALE_MINUTES: z.coerce.number().default(5),
  PROJECTION_CACHE_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  PROJECTION_CACHE_MAX_SEASONS: z.coerce.number().int().min(1).max(100).default(16),
  PROJECTION_CACHE_MAX_ACCOUNTS: z.coerce.number().int().min(300).max(100_000).default(1024),
  COMMANDER_CACHE_TTL_MS: z.coerce.number().int().min(1000).max(300_000).default(30_000),
  PUBLIC_CACHE_TTL_MS: z.coerce.number().int().min(1000).max(300_000).default(30_000),
  TRAFFIC_CACHE_TTL_MS: z.coerce.number().int().min(250).max(60_000).default(5_000),
  MINING_CACHE_TTL_MS: z.coerce.number().int().min(250).max(60_000).default(5_000),
  /** A slow phone is disconnected before its SSE socket can grow without bound. */
  SSE_MAX_BUFFER_BYTES: z.coerce.number().int().min(4096).max(1_048_576).default(65_536),
  /** Keeps proxies from idling the stream out; a comment line, never a database read. */
  SSE_HEARTBEAT_MS: z.coerce.number().int().min(100).max(60_000).default(25_000),
  LOG_LEVEL: z.string().default('info'),
});

export type Env = z.infer<typeof schema>;

/**
 * Read `.env` if there is one, using Node's own loader.
 *
 * Optional on purpose: production injects real environment variables and has no
 * file, so a missing one is the normal case rather than a failure. Values already
 * in the environment win, which is what makes `PORT=3200 pnpm dev` work.
 */
export function loadDotEnv(from = process.cwd()): void {
  // Walks up because pnpm runs a package script with the package as its cwd,
  // while the one .env that configures the whole stack lives at the repo root.
  let dir = from;
  for (let depth = 0; depth < 4; depth++) {
    try {
      process.loadEnvFile(join(dir, '.env'));
      return;
    } catch {
      const parent = dirname(dir);
      if (parent === dir) return;
      dir = parent;
    }
  }
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // Accept both the deployment names and the shorter internal names. This keeps
  // existing production secrets valid while making the expected mapping explicit.
  const normalized = {
    ...source,
    PADDLE_API_KEY: source.PADDLE_API_KEY?.trim() ? source.PADDLE_API_KEY : (source.PADDLE_LIVE_API_KEY ?? ''),
    PADDLE_CLIENT_TOKEN: source.PADDLE_CLIENT_TOKEN?.trim() ? source.PADDLE_CLIENT_TOKEN : (source.PADDLE_CLIENT_SIDE_TOKEN ?? ''),
    SHOPIER_ACCESS_TOKEN: source.SHOPIER_ACCESS_TOKEN?.trim() ? source.SHOPIER_ACCESS_TOKEN : (source.shopier_prod_access_token ?? ''),
  };
  const parsed = schema.safeParse(normalized);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment:\n${issues.join('\n')}`);
  }
  if (parsed.data.NODE_ENV === 'production' && parsed.data.JWT_SECRET.startsWith('dev-only')) {
    throw new Error('JWT_SECRET must be set in production');
  }
  if (parsed.data.NODE_ENV === 'production' && parsed.data.NATIVE_APP_ORIGINS.includes('http://localhost')) {
    throw new Error('The HTTP native-local origin is not allowed in production');
  }
  if (parsed.data.ADMOB_ENABLED && (!parsed.data.ADMOB_REWARDED_AD_UNIT || parsed.data.ADMOB_SSV_USER_SECRET.length < 32)) {
    throw new Error('ADMOB_ENABLED requires ADMOB_REWARDED_AD_UNIT and a 32-character ADMOB_SSV_USER_SECRET');
  }
  if (parsed.data.REVENUECAT_ENABLED && parsed.data.REVENUECAT_WEBHOOK_SECRET.length < 16) {
    throw new Error('REVENUECAT_ENABLED requires a 16+ character REVENUECAT_WEBHOOK_SECRET');
  }
  if (parsed.data.NODE_ENV === 'production' && parsed.data.ARENA_DEV) {
    throw new Error('ARENA_DEV cannot be enabled in production');
  }
  if (parsed.data.SILENT_SPACE_ENABLED && parsed.data.ROLE !== 'api' && parsed.data.DB_POOL_MAX < 2) {
    throw new Error('DB_POOL_MAX must be at least 2 for Silent Space maintenance');
  }
  if (parsed.data.ACCOUNT_EMAIL_ENABLED || parsed.data.PASSWORD_RECOVERY_ENABLED || parsed.data.MAIL_DELIVERY_ENABLED) {
    if (parsed.data.AUTH_CODE_HMAC_SECRET.length < 32 || !/^[a-f0-9]{64}$/i.test(parsed.data.MAIL_OUTBOX_ENCRYPTION_KEY)) {
      throw new Error('Account email requires a 32-character HMAC secret and a 32-byte hex outbox key');
    }
    if (parsed.data.NODE_ENV === 'production' && (!parsed.data.MAIL_DELIVERY_ENABLED || !parsed.data.RESEND_API_KEY || !parsed.data.RESEND_WEBHOOK_SECRET)) {
      throw new Error('Account email requires delivery credentials and webhook verification in production');
    }
  }
  if (parsed.data.REFERRALS_ENABLED && (!parsed.data.ACCOUNT_EMAIL_ENABLED || parsed.data.ASTERA_ENGINE_MODE !== 'v2')) {
    throw new Error('REFERRALS_ENABLED needs ACCOUNT_EMAIL_ENABLED and ASTERA_ENGINE_MODE=v2');
  }
  if (parsed.data.BATTLE_SHARE_ENABLED && !parsed.data.REFERRALS_ENABLED) {
    throw new Error('BATTLE_SHARE_ENABLED needs REFERRALS_ENABLED: a shared battle carries the commander\'s invite link');
  }
  return parsed.data;
}
