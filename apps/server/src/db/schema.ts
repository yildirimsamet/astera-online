import type { AdmiralFlightKind, AdmiralSnapshot } from '@astera/rules/arena';
import type { AnalyticsEvent, AnalyticsVisitor } from '../../../web/src/api/analyticsSchemas.js';
import { sql } from 'drizzle-orm';
import {
  boolean,
  bigint,
  bigserial,
  char,
  index,
  integer,
  jsonb,
  check,
  date,
  doublePrecision,
  foreignKey,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import type { ArmyShip, BaseDoc, BaseReading, CapsuleCounts, EquippedShip, LayoutItem, LootTable, PirateStrength, ShipType, SiegeBoosts, SignalFind, StoredResource } from '@astera/rules/base2d';
import type { BattleCommand, BattleCommander, Formation } from '@astera/rules/siege2d';
import type { AppliedCapsule, AsteroidSpec, CapsuleId, FleetSizeClass, HpDamageLots, MigrationCargo, MoonRarity, PirateSpec, StarterBattleRecord, WorldBody } from '@astera/rules';
import type {
  BattleReplayData,
  PhysicalReplayData,
  CombatRound,
  PvpBalance,
  BuildQueueId,
  HpDamageLot,
  ClassReading,
  EscapeOutcome,
  FaultKind,
  Fleet,
  Grade,
  HullId,
  MobileHullId,
  MonumentDifficulty,
  MonumentFuelReserves,
  Segment,
  GalaxyEventKind as ScheduledGalaxyEventKind,
  AsteroidHourLane,
  AsteroidGeneration,
  PirateHourLane,
  AsteroidShowerEffect,
  PlannedGalaxyEvent,
  IntergalacticConvoyEffect,
  AsteriumStormEffect,
  RiftHourEffect,
  TradeShipEffect,
  TradeRate,
  ResearchProjectId,
  StarterFeature,
  VesselFact,
  VesselModules,
  Resources,
  TechLevels,
  PlanetSkinId,
  CosmeticEquipment,
  PlanetSkinStatus,
  JointWarFuelLeg,
  DefencePosture,
  Vec3,
  RadiationBombLevel,
  CountryCode,
  UnknownSignalOutcome,
  LegacyMetric,
  LegacyRarity,
} from '@astera/rules';
import type { ChatLanguage, ReactionEmoji, ChatMedia } from '@astera/rules';
import type { HonorCatalogue, HonorStrategicCatalogue } from '@astera/rules';
import type { CenterReading, PaidAlertKind } from '@astera/rules';
import type { AbilityPoints, ArenaResources, ShipClass, SortieLoadout, SortieOutcome, Tactic } from '@astera/rules/arena';
import type { HonorAccountedEvent, HonorAccountingState, HonorEvidence } from '../services/honorAccounting.js';
import type { HonorCommitment } from '../services/honorCommitment.js';

/**
 * Seasonal and permanent tables. Nothing here stores a value that can be derived from a formula
 * and a clock — no fleet positions, no asteroid coordinates, no resource ticks.
 *
 * TIME MODEL: everything is `timestamptz`. The rules package works in minutes
 * since season start; conversion happens once, at the service boundary, in
 * src/clock.ts. There is exactly one clock in this system.
 */

export const seasonStatus = pgEnum('season_status', ['pending', 'live', 'frozen', 'wiped']);
export const planetKind = pgEnum('planet_kind', ['CAPITAL', 'COLONY', 'NEUTRAL', 'PIRATE']);
export const missionKind = pgEnum('mission_kind', [
  'attack', 'probe', 'return', 'transfer', 'settlement', 'death_star', 'clan_transfer',
  /**
   * EVERY LEG OF A CLAN'S JOINT WAR, and one value rather than four. 2026-09-20.
   *
   * Which leg a row actually is lives in `clan_war_missions.leg`, because a leg is
   * a fact about an operation rather than about the mission table, and four enum
   * values would have to be appended in lockstep with a relation that already
   * answers the question. Appended last: the order of this enum is its physical
   * identity in Postgres.
   */
  'clan_war',
  /**
   * BOTH LEGS OF A CLANMATE'S SUPPORT WAVE — out to the host world and home again.
   * Klan Savunma Desteği, 2026-10-01. Which leg a row is reads off `clan_support_waves`
   * (`outbound_mission_id` / `return_mission_id`); appended last for the same reason.
   */
  'clan_support',
]);
export const missionStatus = pgEnum('mission_status', ['in_flight', 'resolved', 'cancelled']);
export const eventStatus = pgEnum('event_status', ['pending', 'processing', 'done', 'failed']);
export const strategicAssetStatus = pgEnum('strategic_asset_status', [
  'BUILDING', 'PAUSED', 'READY', 'LAUNCHED', 'CONSUMED',
]);
export const eventKind = pgEnum('event_kind', [
  'mission_arrival',
  'radar_warning',
  'asteroid_impact',
  'season_end',
  'season_rollover',
  /** A Prospector reaching the rock it was aimed at, and getting home again. D19. */
  'mining_arrival',
  'mining_return',
  /** A public season-act boundary. D96. */
  'season_act',
  /** Multi-world ruleset v2. New enum values remain append-only. D97. */
  'neutral_reinforce',
  'death_star_ready',
  'recovery_end',
  'occupation_end',
  /** One ordinary construction or yard order reaching its authoritative instant. D4. */
  'build_complete',
  /**
   * A strategic weapon crossing the defender's timed radar circle. T10.
   *
   * Its own kind rather than a branch inside `radar_warning`, because a
   * NOTIFICATION path and a COMBAT RESOLUTION are two different jobs and one
   * handler that did both would be one handler nobody could reason about. It also
   * has to resolve FIRST: a defender told "incoming" beside the news that it is
   * already wreckage is the interface contradicting itself.
  */
  'strategic_intercept',
  /** The interceptor missile reaching the reserved collision point. */
  'strategic_intercept_impact',
  /** One commander-wide research order reaching its authoritative instant. */
  'research_complete',
  /** Public galaxy-event lifecycle moments; values remain append-only. */
  'galaxy_event_start',
  'galaxy_event_end',
  /** A raid reaching its pirate, and its survivors reaching home again. D150. */
  'pirate_arrival',
  'pirate_return',
  /** A convoy reaching the merchant, and its return leg reaching home. D156. */
  'trade_arrival',
  'trade_return',
  /** A Galaksilerarası Konvoy raid beginning its return, then reaching home. D201. */
  'convoy_arrival',
  'convoy_return',
  /** The top of an hour on the dynamic asteroid field: count commanders, fix the spawn. */
  'asteroid_hour',
  /**
   * KOLONİ ARIZALARI. The next thing to break, one repair finishing, what has leaked
   * becoming a public field, and a colony that ran out of loyalty.
   */
  'fault_spawn',
  'fault_repair_complete',
  'vault_leak_flush',
  'colony_secession',
  /** A clan's marked target reaching the end of its twenty-four hours. 2026-09-20. */
  'clan_war_expiry',
  /** Daily staged-neutral demand census. Append-only. */
  'neutral_census',
  /** A stationed support wave reaching the end of its twelve hours. 2026-10-01. */
  'clan_support_expiry',
  /** Outside-galaxy physical wave transitions and lazy HOLD boundaries. */
  'monument_arrival',
  'monument_loss',
  'monument_respawn',
  'monument_probe',
  'radiation_bomb_arrival',
  'radiation_bomb_intercept',
  'radiation_bomb_intercept_impact',
  'planet_radiation_boundary',
  'unknown_signal_spawn',
  'unknown_signal_expire',
  'unknown_signal_arrival',
  'unknown_signal_return',
  'arena_ship_ready',
  /** A Bildirim Merkezi push due now: charge the wallet, then send. 2026-10-30. */
  'paid_alert',
  /** A planet ↔ moon hop lands, or a Moon Gate jump ends its opening (ay planı §6.6, §6.11). */
  'moon_move_land',
  /** A moon's gate has charged again (§6.11); told to the moon's holder if nothing moved it since. */
  'moon_gate_ready',
  /** Kuruluş Saati's two moments on a first game's capital: ten minutes left, and the end. Plan 2026-11-20 §4. */
  'newcomer_hour',
  /** A probe battery opening fire on a probe coming in (2026-11-24/25). */
  'probe_defence',
  /** Honor Tier -4 (-25% production) boundary sync for a commander's controlled worlds. Append-only. */
  'honor_penalty_sync',
  /** The last capsule of a Sentez Laboratuvarı batch is made (plan 2026-11-24 §3.4). */
  'synthesis_complete',
  /** Something on a v2 base is done by itself: a ship, an upgrade, a repair (notebook §11 G1). */
  'base_due',
  /** A Google-confirmed rewarded ad whose reward could not land at once. 2026-11-10. */
  'ad_settle',
]);
/**
 * APPEND-ONLY, AND THE ORDER IS THE ENUM'S PHYSICAL IDENTITY.
 *
 * Postgres stores an enum value's sort order by declaration position, and drizzle
 * diffs this array against the type it finds. Reordering it does not produce an
 * `ALTER TYPE ... ADD VALUE` — it produces a rebuild of the type and every column
 * that uses it. New kinds go on the end.
 */
export const galaxyEventOccurrenceKind = pgEnum('galaxy_event_occurrence_kind', [
  'ASTEROID_SHOWER',
  /** Ticaret Gemisi. D156. */
  'TRADE_SHIP',
  /** Galaksilerarası Konvoy. D201. */
  'INTERGALACTIC_CONVOY',
  /** Asteryum Fırtınası (plan 2026-11-24 §3.2). */
  'ASTERIUM_STORM',
  /** Yarık Saati (owner 2026-11-27): the Yarık's other daily opening. */
  'RIFT_HOUR',
]);
/**
 * WHAT THE GAME TELLS YOU, AND NOTHING ELSE. D45.
 *
 * Personal kinds remain a closed product list: each one is a moment the player could not
 * have predicted and can act on. `game-design.md` said four, and it said so while
 * the "while you were gone" overlay carried the other three — deleting that
 * overlay (D23) orphaned them rather than moving them, which is how a player came
 * to be told when they were raided and never told what their own raid did. Public,
 * actionable galaxy-event lifecycle messages are the deliberate D149 exception.
 *
 * Still excluded, permanently: "your storage is full", "we miss you", streaks and
 * login bonuses. Every one of those exists to manufacture a reason to open the
 * app rather than to report something that happened.
 *
 * NEW VALUES GO ON THE END. `ALTER TYPE ... ADD VALUE` appends, and a reordered
 * list makes drizzle generate a migration that rebuilds the type.
 */
export const notificationKind = pgEnum('notification_kind', [
  'incoming_fleet',
  'fleet_returned',
  'raided',
  'scan_detected',
  /** Your own raid resolved — the outcome step of the core loop. D45. */
  'raid_result',
  /** A probe you sent is home and its report is readable. D45. */
  'probe_report',
  /** A system opened up. Design Law #2, which had no delivery mechanism at all. D45. */
  'unlock',
  /** Multi-world strategic moments. D97. */
  'strategic_incoming',
  'death_star_result',
  'colony_captured',
  'colony_lost',
  'settlement_success',
  'settlement_lost',
  /** You stopped one, or you lost one on somebody's ring. T10. */
  'strategic_intercepted',
  /** Public galaxy-event lifecycle messages. */
  'galaxy_event_started',
  'galaxy_event_ended',
  /**
   * YOU ARRIVED AND THERE WAS NOTHING THERE. D177.
   *
   * One kind for two lanes, because it is one fact: the pirate somebody else
   * wiped, and the rock somebody else emptied, are the same moment for the
   * commander who flew at it. `targetKind` in the payload says which, exactly as
   * `raid_result` already carries one.
   */
  'target_gone',
  /** A convoy engagement resolved; both prizes are still in transit. D201. */
  'convoy_result',
  /**
   * SOMETHING ON ONE OF YOUR COLONIES BROKE, and the loyalty warning that follows it.
   *
   * A colony seceding reuses `colony_lost`: losing a world is one fact for the
   * commander whether a Death Star or their own neglect took it, and a second kind
   * would need a second row in `DESTINATION`, a second sentence and a second icon to
   * say the same thing.
   */
  'colony_fault',
  'colony_loyalty_warning',
  /**
   * A CLOUD FINISHED SHIPS IN FLIGHT. Radyasyon (plan F9).
   *
   * Told only to the commander who flew them; nobody else saw it happen. A raid whose
   * whole wing died on the way in never struck, and this is the only word of it.
   */
  'radiation_lost',
  /**
   * KLAN SAVUNMA DESTEĞİ, 2026-10-01. A clanmate sent ships to stand at one of your
   * worlds (host, with the arrival time); a wave left a world (host and sender, with the
   * reason); a wave you stationed fought (sender, to the report); and a world dropped
   * back to the retreat because its commander left the clan.
   */
  'clan_support_inbound',
  'clan_support_departed',
  'clan_support_result',
  'defence_posture_reset',
  /** Actual hostile launch, delivered only to current HOLD owners. */
  'monument_inbound',
  'monument_probe_lost',
  /** An automatic native return starts now; its ships have not landed yet. */
  'monument_returning',
  'radiation_bomb_result',
  'unknown_signal_result',
  'arena_ship_ready',
  /** A team's Yarık flight ended; each member's share waits in the hangar. */
  'arena_team_share',
  /** A Yarık flight was lost (destroyed or towed) while its pilot's page was closed: the result they never saw. */
  'arena_sortie_end',
  /**
   * A WAVE YOU STATIONED LIFTED WITH THE HOST'S LINE (F1, 2026-11-10). The raid outmatched the
   * whole line, so host and support ran together; the wave fought nothing and still stands.
   */
  'clan_support_lifted',
  /**
   * KLAN ALARMI (F2, owner 2026-11-10). A clanmate's radar heard a raid on a world open to
   * support: the host's own warning, copied to every mature member of a level-2 clan.
   */
  'clan_alarm',
  /** Ay §6.11: a moon's gate has charged and can jump again. */
  'moon_gate_ready',
  /** KURULUŞ SAATİ (plan 2026-11-20 §4): ten minutes left of a first game's five-fold hour, and its sum at the end. */
  'newcomer_hour_ending',
  'newcomer_hour_summary',
  /** A Sentez Laboratuvarı batch is finished: its capsules wait in the inventory. */
  'synthesis_ready',
  /** A shared battle's post was looked at a day later (owner 2026-12-25): paid, or gone. */
  'battle_share',
]);
export type NotificationKind = (typeof notificationKind.enumValues)[number];

/* ── identity ───────────────────────────────────────────────── */

/**
 * Global and permanent. Survives every wipe; carries record, never power.
 *
 * IDENTITY IS A NAME AND A PASSWORD (D21). `username` is stored already folded to
 * lower case and is what the unique index guards, so "Vantage" and "vantage" are
 * the same commander and cannot both be registered. `displayName` keeps whatever
 * casing the player typed, because that is the name other people read.
 *
 * `email` holds only a verified sign-in/recovery address. Pending targets live in
 * security_operations; auth_version revokes all old credentials atomically.
 */
export const accounts = pgTable('accounts', {
  cosmeticEquipment: jsonb('cosmetic_equipment').$type<CosmeticEquipment>().notNull().default({}),
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email'),
  legacyEmail: text('legacy_email'),
  emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
  authVersion: integer('auth_version').notNull().default(0),
  /** Approved deletion closes every authentication path while safe cleanup waits. */
  deletionApprovedAt: timestamp('deletion_approved_at', { withTimezone: true }),
  username: text('username').notNull(),
  /** `scrypt$N$r$p$salt$hash`, all base64url. Never a bare digest. See auth/password.ts. */
  passwordHash: text('password_hash').notNull(),
  displayName: text('display_name').notNull(),
  countryCode: char('country_code', { length: 2 }).$type<CountryCode>().notNull().default('TR'),
  lifetime: jsonb('lifetime').$type<Record<string, number>>().notNull().default({}),
  /** Only new human registrations opt in; consumed atomically on their first join. */
  firstGameShieldAvailable: boolean('first_game_shield_available').notNull().default(false),
  /** Survives season wipes and seat reclaim; null until the first successful join. */
  firstSeasonStartedAt: timestamp('first_season_started_at', { withTimezone: true }),
  /** When the commander said "I don't need the guide" (plan F3): the starter guide stays quiet on every device. */
  starterGuideOffAt: timestamp('starter_guide_off_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('accounts_email_idx').on(t.email),
  check('accounts_verified_email_check', sql`(${t.email} IS NULL) = (${t.emailVerifiedAt} IS NULL)`),
  check('accounts_email_canonical_check', sql`${t.email} = lower(trim(${t.email}))`),
  check('accounts_auth_version_check', sql`${t.authVersion} >= 0`),
  uniqueIndex('accounts_username_idx').on(t.username),
  check('accounts_country_code_check', sql`${t.countryCode} ~ '^[A-Z]{2}$'`),
  check(
    'accounts_lifetime_dominion_range_check',
    sql`(NOT (${t.lifetime} ? 'dominionTaken') OR (
        jsonb_typeof(${t.lifetime} -> 'dominionTaken') = 'number'
        AND (${t.lifetime} ->> 'dominionTaken')::numeric
          = trunc((${t.lifetime} ->> 'dominionTaken')::numeric)
        AND (${t.lifetime} ->> 'dominionTaken')::numeric BETWEEN 0 AND 9007199254740991
      ))
      AND (NOT (${t.lifetime} ? 'dominionLost') OR (
        jsonb_typeof(${t.lifetime} -> 'dominionLost') = 'number'
        AND (${t.lifetime} ->> 'dominionLost')::numeric
          = trunc((${t.lifetime} ->> 'dominionLost')::numeric)
        AND (${t.lifetime} ->> 'dominionLost')::numeric BETWEEN 0 AND 9007199254740991
      ))`,
  ),
]);

/** One durable, password-verified deletion request per account. No deletion on submission. */
export const accountDeletionRequests = pgTable('account_deletion_requests', {
  accountId: uuid('account_id').primaryKey().references(() => accounts.id, { onDelete: 'cascade' }),
  requestId: uuid('request_id').notNull().defaultRandom(),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull(),
  locale: text('locale').notNull(),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
}, t => [
  uniqueIndex('account_deletion_requests_receipt_idx').on(t.requestId),
  index('account_deletion_requests_queue_idx').on(t.requestedAt),
  check('account_deletion_requests_locale_check', sql`${t.locale} in ('en', 'tr', 'fr', 'de', 'es', 'ja')`),
]);

/** Post-commit erasure outbox: no account FK, so retry survives account deletion. */
export const mediaDeletionQueue = pgTable('media_deletion_queue', {
  assetId: uuid('asset_id').primaryKey(),
  requestId: uuid('request_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [index('media_deletion_queue_request_idx').on(t.requestId)]);

/** Explicit user acceptance; never inferred from advertising consent or an existing login. */
export const communityPolicyAcceptances = pgTable('community_policy_acceptances', {
  accountId: uuid('account_id').primaryKey().references(() => accounts.id, { onDelete: 'cascade' }),
  version: text('version').notNull(),
  locale: text('locale').$type<'en' | 'tr' | 'de' | 'fr' | 'es' | 'ja'>().notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }).notNull(),
}, t => [check('community_policy_locale_check', sql`${t.locale} in ('en','tr','de','fr','es','ja')`)]);

/** Social safety follows accounts across devices and player/season replacement. */
export const communityBlocks = pgTable('community_blocks', {
  blockerAccountId: uuid('blocker_account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  targetAccountId: uuid('target_account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, t => [primaryKey({ columns: [t.blockerAccountId, t.targetAccountId] }),
  index('community_blocks_target_idx').on(t.targetAccountId),
  check('community_blocks_distinct_check', sql`${t.blockerAccountId} <> ${t.targetAccountId}`),
]);

/** Private moderation evidence, collected by the server from a readable target. */
export const contentReports = pgTable('content_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  reporterAccountId: uuid('reporter_account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  targetAccountId: uuid('target_account_id').references(() => accounts.id, { onDelete: 'set null' }),
  targetKey: text('target_key').notNull(),
  kind: text('kind').$type<'message' | 'player'>().notNull(),
  channel: text('channel').$type<'general' | 'clan' | 'dm'>(),
  messageId: uuid('message_id'),
  reason: text('reason').notNull(),
  details: text('details').notNull(),
  evidence: jsonb('evidence').$type<{ username: string; playerId: string; content: string; media: ChatMedia | null }>().notNull(),
  status: text('status').$type<'PENDING' | 'RESOLVED' | 'DISMISSED'>().notNull().default('PENDING'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  moderatorAccountId: uuid('moderator_account_id').references(() => accounts.id, { onDelete: 'set null' }),
}, t => [
  uniqueIndex('content_reports_reporter_target_idx').on(t.reporterAccountId, t.targetKey),
  index('content_reports_queue_idx').on(t.status, t.createdAt, t.id),
  index('content_reports_retention_idx').on(t.createdAt),
  index('content_reports_target_account_idx').on(t.targetAccountId),
  check('content_reports_kind_check', sql`${t.kind} in ('message', 'player')`),
  check('content_reports_channel_check', sql`${t.channel} in ('general', 'clan', 'dm')`),
  check('content_reports_reason_check', sql`${t.reason} in ('SPAM', 'HARASSMENT', 'HATE', 'SEXUAL', 'VIOLENCE', 'INAPPROPRIATE_NAME', 'OTHER')`),
  check('content_reports_details_check', sql`char_length(${t.details}) <= 1000`),
  check('content_reports_status_check', sql`${t.status} in ('PENDING', 'RESOLVED', 'DISMISSED')`),
  check('content_reports_target_check', sql`(${t.kind} = 'message' AND ${t.channel} IS NOT NULL AND ${t.messageId} IS NOT NULL) OR (${t.kind} = 'player' AND ${t.channel} IS NULL AND ${t.messageId} IS NULL)`),
  check('content_reports_resolution_check', sql`(${t.status} = 'PENDING') = (${t.resolvedAt} IS NULL)`),
]);

export type FeedbackKind = 'BUG' | 'SUGGESTION' | 'PRAISE';

/** Global, admin-authored news. The stored body has already crossed the server allow-list. */
export const announcements = pgTable('announcements', {
  id: uuid('id').primaryKey().defaultRandom(),
  authorAccountId: uuid('author_account_id').references(() => accounts.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  bodyHtml: text('body_html').notNull(),
  publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
}, (t) => [index('announcements_published_idx').on(t.publishedAt)]);

/** Per-account read state keeps a new announcement visible without making it an interruption. */
export const announcementReads = pgTable('announcement_reads', {
  accountId: uuid('account_id').notNull().references(() => accounts.id),
  announcementId: uuid('announcement_id').notNull().references(() => announcements.id),
  readAt: timestamp('read_at', { withTimezone: true }).notNull(),
}, (t) => [primaryKey({ columns: [t.accountId, t.announcementId] })]);

/**
 * A PERFORMANCE RECORDING FROM THE OWNER'S OWN DEVICE. Owner request, 2026-09-19.
 *
 * A developer instrument: an admin plays for a while with the recorder on, and the
 * phone sends one row back — the device, a summary, and one sample a second. The
 * sample shape is validated at the route (`perfSessions.ts`); here it is stored as
 * it came, because it is read by a person, not by the game.
 */
export const perfSessions = pgTable('perf_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().references(() => accounts.id),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  endedAt: timestamp('ended_at', { withTimezone: true }).notNull(),
  device: jsonb('device').$type<Record<string, unknown>>().notNull(),
  summary: jsonb('summary').$type<Record<string, unknown>>().notNull(),
  samples: jsonb('samples').$type<Record<string, unknown>[]>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  index('perf_sessions_created_idx').on(t.createdAt),
]);

/** Player-to-operator messages. Content is always rendered as text, never as HTML. */
export const feedbackEntries = pgTable('feedback_entries', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().references(() => accounts.id),
  kind: text('kind').$type<FeedbackKind>().notNull(),
  message: text('message').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  index('feedback_entries_created_idx').on(t.createdAt),
  index('feedback_entries_account_idx').on(t.accountId, t.createdAt),
  check('feedback_entries_kind_check', sql`${t.kind} IN ('BUG', 'SUGGESTION', 'PRAISE')`),
]);

/**
 * COMMANDERS THE SERVER PLAYS. D159.
 *
 * The single statement of "this account is not a person". There is deliberately no
 * flag on `accounts`: one place to ask the question means one place that can be
 * wrong, and a boolean beside `password_hash` invites every future join to carry an
 * `AND NOT is_bot` that somebody will forget.
 *
 * IT HANGS OFF THE ACCOUNT, NOT THE PLAYER, BECAUSE THAT IS WHAT SURVIVES A WIPE.
 * `wipeAllServers` deletes every `players` row and keeps every `accounts` row, so a
 * profile keyed on the account is what lets the same eight names be seated again in
 * the next season without the owner retyping them.
 *
 * `ordinal` is the shift roster's key and the persona's: it decides when this
 * commander is awake and how it plays, so it is stable for the life of the account
 * and unique across the whole table rather than per galaxy.
 */
export const botProfiles = pgTable('bot_profiles', {
  accountId: uuid('account_id').primaryKey().references(() => accounts.id),
  ordinal: integer('ordinal').notNull(),
  persona: text('persona').notNull(),
  /**
   * HOW FAR THIS COMMANDER MAY GROW: NORMAL, STRONG or ELITE (owner plan 2026-11-26, F2).
   * Like `persona`, the row is the authority; ELITE commanders are the guards.
   */
  strength: text('strength').notNull().default('NORMAL'),
  /** Identity survives retirement; only the worker roster stops using this row. */
  retiredAt: timestamp('retired_at', { withTimezone: true }),
  /** A session is tied to a seasonal player, never carried into the next season. */
  sessionPlayerId: uuid('session_player_id'),
  sessionStartedAt: timestamp('session_started_at', { withTimezone: true }),
  sessionUntilAt: timestamp('session_until_at', { withTimezone: true }),
  /**
   * When this commander next does something. The sweep claims rows by this column
   * with `FOR UPDATE SKIP LOCKED`, so two workers can never drive one bot at once
   * and a crashed sweep leaves the row exactly as it found it.
   */
  nextActionAt: timestamp('next_action_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex('bot_profiles_ordinal_idx').on(t.ordinal),
  index('bot_profiles_due_idx').on(t.nextActionAt),
  check('bot_profiles_strength_check', sql`${t.strength} IN ('NORMAL', 'STRONG', 'ELITE')`),
]);

/**
 * A galaxy, as an address players can choose between. D21.
 *
 * `ordinal` is the fill order and the whole of the sequential-fill rule: the only
 * shard anyone may join is the lowest-ordinal one that still has a free slot.
 * Storing it rather than sorting by code keeps that rule readable — and keeps
 * a future `EU-10` from sorting between `EU-1` and `EU-2`, which is what happens the moment
 * anyone orders these by name.
 */
export const shards = pgTable('shards', {
  id: uuid('id').primaryKey().defaultRandom(),
  code: text('code').notNull(),
  /** What the server list calls it. The code is the address; this is the name. */
  name: text('name').notNull().default(''),
  ordinal: integer('ordinal').notNull().default(1),
  region: text('region').notNull().default('eu'),
  playerCap: integer('player_cap').notNull().default(1000),
  role: text('role').$type<'MAIN' | 'WAITING'>().notNull().default('MAIN'),
}, (t) => [
  uniqueIndex('shards_code_idx').on(t.code),
  uniqueIndex('shards_ordinal_idx').on(t.ordinal),
  check('shards_role_check', sql`${t.role} IN ('MAIN', 'WAITING')`),
]);

/** Compatibility group only; rollover still coordinates all live shards globally. */
export const seasonCycles = pgTable('season_cycles', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Permanent player-facing season number. Shared by every shard in this cycle. */
  ordinal: integer('ordinal').notNull(),
  /** Cycle-wide cutover: transfers cannot move partial history into a complete snapshot. */
  statsVersion: integer('stats_version').notNull().default(0),
  /** Frozen at creation; zero means the cross-season reward program was not active. */
  rewardProgramVersion: integer('reward_program_version').notNull().default(0),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex('season_cycles_ordinal_idx').on(t.ordinal),
  uniqueIndex('season_cycles_period_idx').on(t.startsAt, t.endsAt),
  check('season_cycles_period_check', sql`${t.endsAt} > ${t.startsAt}`),
]);

/** Queue allocation is serialized with target admission; bigint never becomes Number. */
export const returnQueueCounters = pgTable('return_queue_counters', {
  cycleId: uuid('cycle_id').notNull().references(() => seasonCycles.id),
  targetShardId: uuid('target_shard_id').notNull().references(() => shards.id),
  // SQL default avoids drizzle-kit's JSON snapshot serializer rejecting a JS bigint.
  lastSequence: bigint('last_sequence', { mode: 'bigint' }).notNull().default(sql`0`),
}, (t) => [primaryKey({ columns: [t.cycleId, t.targetShardId] })]);

/** One immutable, shared answer to “what happened in this galaxy?” */
export interface GalaxyRecord {
  version: 1;
  champion: { commanderName: string; dominion: number } | null;
  clanPodium: {
    rank: number;
    name: string;
    tag: string;
    dominion: number;
  }[];
  biggestBattle: {
    attackerName: string;
    defenderName: string;
    planetName: string;
    totalLossValue: number;
    occurredAt: string;
  } | null;
  sharpestDominionSwing: {
    attackerName: string;
    defenderName: string;
    amount: number;
    occurredAt: string;
  } | null;
  mostContestedWorld: { planetName: string; events: number } | null;
}

export const seasons = pgTable('seasons', {
  id: uuid('id').primaryKey().defaultRandom(),
  shardId: uuid('shard_id').notNull().references(() => shards.id),
  cycleId: uuid('cycle_id').notNull().references(() => seasonCycles.id),
  /** The galaxy is regenerated from this — never stored slot by slot. */
  seed: integer('seed').notNull(),
  /** Private keyed asteroid schedule and opaque identities. Never sent to clients. */
  asteroidKey: uuid('asteroid_key').notNull().defaultRandom(),
  status: seasonStatus('status').notNull().default('pending'),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  /**
   * SPAWN GATE (owner rule 2026-10-17): births after `spawnGateFrom` are checked once against
   * the five-minute presence cap; `spawnGateThrough` is how far the worker has decided. Null = off.
   */
  spawnGateFrom: timestamp('spawn_gate_from', { withTimezone: true }),
  spawnGateThrough: timestamp('spawn_gate_through', { withTimezone: true }),
  /** Explicit idle-season cutover; does not change unrelated season rules. */
  monumentMotionStartsAt: timestamp('monument_motion_starts_at', { withTimezone: true }),
  monumentRadiationStartsAt: timestamp('monument_radiation_starts_at', { withTimezone: true }),
  /** Same-season tempo cutover: preserves earned production and retires pre-cutover NPCs. */
  tempoStartsAt: timestamp('tempo_starts_at', { withTimezone: true }),
  /** Explicit cutover for bomb availability, the HP cap and parked fleet exposure. */
  radiationBombStartsAt: timestamp('radiation_bomb_starts_at', { withTimezone: true }),
  /** Y9: commander ship escorts switched on in a live season dealt before them (`season activate-admiral`). */
  admiralStartsAt: timestamp('admiral_starts_at', { withTimezone: true }),
  /** Moons opened in a live season dealt before ruleset 20 (`season activate-moons`, owner 2026-11-24). */
  moonsStartsAt: timestamp('moons_starts_at', { withTimezone: true }),
  /** Asteryum and the Sentez Laboratuvarı opened in a live season dealt before ruleset 21 (`season activate-synthesis`). */
  synthesisStartsAt: timestamp('synthesis_starts_at', { withTimezone: true }),
  /** Immutable: v1 capitals, v2 multi-world, v3 seasonal clans. */
  rulesetVersion: integer('ruleset_version').notNull().default(1),
  /** Zero is a legacy/partial season; newer versions promise the full sealed metric set. */
  statsVersion: integer('stats_version').notNull().default(0),
  /**
   * WHEN THIS SEASON'S ASTEROIDS STARTED FOLLOWING ITS PLAYERS. 2026-09-16.
   *
   * Null: the whole season is the derived fixed-rate field (A5), as every season
   * before this was. An instant: from there on rocks come only from stored
   * `asteroid_spawn_hours`. A season created at the current ruleset holds its own
   * start; the season that was live when the change shipped holds the hour boundary
   * the operator adopted it at.
   */
  asteroidDynamicFrom: timestamp('asteroid_dynamic_from', { withTimezone: true }),
  /**
   * THE SHOWER CALENDAR THE DERIVED FIELD WAS BUILT FROM, FROZEN AT ADOPTION.
   *
   * The derived field numbers its rocks by lane, and every lane's size comes from
   * the shower rows — so re-dealing those rows would move the identity of rocks that
   * are already in the sky, their claims and the craft flying at them. Adoption
   * copies the rows here first and the derived part of the field is read from this
   * copy for ever after. Null on a season that never had a derived field.
   */
  asteroidLegacyCalendar: jsonb('asteroid_legacy_calendar').$type<PlannedGalaxyEvent[]>(),
  /** Effective scoring boundary. Null while live and on history predating this marker. */
  closedAt: timestamp('closed_at', { withTimezone: true }),
  /** Why the immutable result was sealed; independent from telemetry completeness. */
  endReason: text('end_reason').$type<'SCHEDULED_END' | 'FORCED_WIPE'>(),
  /** Freeze-time public history snapshot; null only before freeze and on legacy seasons. */
  galaxyRecord: jsonb('galaxy_record').$type<GalaxyRecord>(),
}, (t) => [
  index('seasons_shard_status_idx').on(t.shardId, t.status),
  check('seasons_end_reason_check', sql`${t.endReason} IS NULL OR ${t.endReason} IN ('SCHEDULED_END', 'FORCED_WIPE')`),
  check('seasons_close_pair_check', sql`
    (${t.closedAt} IS NULL AND ${t.endReason} IS NULL)
    OR (${t.closedAt} IS NOT NULL AND ${t.endReason} IS NOT NULL)`),
]);

export interface SeasonRecap {
  commanderName: string;
  /** Freeze-time identity; absent only on results created before country support. */
  countryCode?: CountryCode;
  planetName: string;
  battles: number;
  attacks: number;
  defences: number;
  rival: { commanderName: string; battles: number } | null;
  biggestRaid: { value: number; opponentName: string } | null;
  /** F2 E3: battles stood in a clanmate's line, and how many held; absent when none. */
  support?: { stood: number; held: number };
  clan?: {
    name: string;
    tag: string;
    finalRank: number;
    dominion: number;
    topThree: boolean;
  } | null;
}

export interface SeasonResourceStats {
  alloy: number;
  crystal: number;
  deuterium: number;
}

/** v1 metrics sealed at freeze. Coverage says whether collection began with the season. */
export interface SeasonStatsSnapshot {
  version: 1;
  coverage?: { kind: 'partial'; reason: 'TELEMETRY_CUTOVER' };
  competition: {
    battles: number;
    attacks: number;
    defences: number;
    damageDealt: number;
    damageTaken: number;
    playerLoot: SeasonResourceStats;
    shipsBuilt: number;
    shipsLost: number;
    shipsBuiltByHull: Fleet;
    shipsLostByHull: Fleet;
  };
  economy: {
    produced: SeasonResourceStats;
    productiveSeconds: number;
  };
  exploration: {
    asteroidRuns: number;
    asteroidMined: SeasonResourceStats;
    convoyAttempts: number;
    convoySuccesses: number;
    convoyDelivered: SeasonResourceStats;
  };
}

/** Permanent identity and story, never permanent power. D85. */
export const seasonResults = pgTable('season_results', {
  /** Opaque archive handle; account ids never need to cross the public boundary. */
  publicId: uuid('public_id').notNull().defaultRandom(),
  cycleId: uuid('cycle_id').notNull().references(() => seasonCycles.id),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  accountId: uuid('account_id').notNull().references(() => accounts.id),
  finalRank: integer('final_rank').notNull(),
  dominion: bigint('dominion', { mode: 'number' }).notNull(),
  honorScore: bigint('honor_score', { mode: 'number' }),
  honorRank: integer('honor_rank'),
  damageDealt: real('damage_dealt').notNull().default(0),
  damageTaken: real('damage_taken').notNull().default(0),
  rivalName: text('rival_name'),
  biggestRaid: real('biggest_raid').notNull().default(0),
  title: text('title').notNull(),
  recap: jsonb('recap').$type<SeasonRecap>().notNull(),
  statsVersion: integer('stats_version').notNull().default(0),
  stats: jsonb('stats').$type<SeasonStatsSnapshot>(),
  /** Freeze-time cohort membership. Never exposed as a bot/admin discriminator. */
  averageEligible: boolean('average_eligible').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.seasonId, t.accountId] }),
  uniqueIndex('season_results_public_idx').on(t.publicId),
  uniqueIndex('season_results_cycle_account_idx').on(t.cycleId, t.accountId),
  index('season_results_account_idx').on(t.accountId, t.createdAt),
  check('season_results_honor_check', sql`(${t.honorScore} IS NULL) = (${t.honorRank} IS NULL)
    AND (${t.honorScore} IS NULL OR (${t.honorScore} BETWEEN -9007199254740991 AND 9007199254740991 AND ${t.honorRank} > 0))`),
  check(
    'season_results_dominion_range_check',
    sql`${t.dominion} BETWEEN -9007199254740991 AND 9007199254740991`,
  ),
  check(
    'season_results_recap_clan_dominion_range_check',
    sql`(${t.recap} #> '{clan,dominion}') IS NULL
      OR (
        jsonb_typeof(${t.recap} #> '{clan,dominion}') = 'number'
        AND (${t.recap} #>> '{clan,dominion}')::numeric
          = trunc((${t.recap} #>> '{clan,dominion}')::numeric)
        AND (${t.recap} #>> '{clan,dominion}')::numeric
          BETWEEN -9007199254740991 AND 9007199254740991
      )`,
  ),
]);

export type SeasonRewardEntitlementStatus = 'PENDING' | 'DELIVERED' | 'EXPIRED';

/**
 * A final Dominion place paid once into the immediately following cycle.
 *
 * The amount is snapshotted at freeze, not re-read from the current rules table.
 * `targetCycleId` starts null because freeze precedes rollover; the one atomic
 * rollover binds every source-cycle entitlement to the cycle it opens. No player
 * foreign key is kept because both the source and destination player rows are
 * season-scoped and are wiped while this account-scoped receipt survives.
 */
export const seasonRewardEntitlements = pgTable('season_reward_entitlements', {
  id: uuid('id').primaryKey().defaultRandom(),
  sourceCycleId: uuid('source_cycle_id').notNull().references(() => seasonCycles.id),
  sourceSeasonId: uuid('source_season_id').notNull().references(() => seasons.id),
  targetCycleId: uuid('target_cycle_id').references(() => seasonCycles.id),
  accountId: uuid('account_id').notNull().references(() => accounts.id),
  displayRank: integer('display_rank').notNull(),
  rewardPlace: integer('reward_place').notNull(),
  ranking: text('ranking').$type<'DOMINION' | 'HONOR'>().notNull().default('DOMINION'),
  alloy: integer('alloy').notNull(),
  crystal: integer('crystal').notNull(),
  deuterium: integer('deuterium').notNull(),
  programVersion: integer('program_version').notNull(),
  status: text('status').$type<SeasonRewardEntitlementStatus>().notNull().default('PENDING'),
  deliveredSeasonId: uuid('delivered_season_id').references(() => seasons.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  expiredAt: timestamp('expired_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('season_reward_entitlements_source_account_idx')
    .on(t.sourceSeasonId, t.accountId),
  uniqueIndex('season_reward_entitlements_source_cycle_account_idx')
    .on(t.sourceCycleId, t.accountId),
  uniqueIndex('season_reward_entitlements_source_place_idx')
    .on(t.sourceSeasonId, t.rewardPlace).where(sql`${t.ranking} = 'DOMINION'`),
  index('season_reward_entitlements_account_status_idx')
    .on(t.accountId, t.status),
  index('season_reward_entitlements_target_status_idx')
    .on(t.targetCycleId, t.status),
  check('season_reward_entitlements_rank_check', sql`${t.displayRank} > 0`),
  check('season_reward_entitlements_ranking_check', sql`${t.ranking} IN ('DOMINION', 'HONOR')`),
  check('season_reward_entitlements_place_check', sql`${t.rewardPlace} BETWEEN 1 AND 10`),
  check(
    'season_reward_entitlements_amount_check',
    sql`${t.alloy} >= 0 AND ${t.crystal} >= 0 AND ${t.deuterium} >= 0`,
  ),
  check('season_reward_entitlements_program_check', sql`${t.programVersion} > 0`),
  check(
    'season_reward_entitlements_state_check',
    sql`(
      ${t.status} = 'PENDING'
      AND ${t.deliveredSeasonId} IS NULL
      AND ${t.deliveredAt} IS NULL
      AND ${t.expiredAt} IS NULL
    ) OR (
      ${t.status} = 'DELIVERED'
      AND ${t.targetCycleId} IS NOT NULL
      AND ${t.deliveredSeasonId} IS NOT NULL
      AND ${t.deliveredAt} IS NOT NULL
      AND ${t.expiredAt} IS NULL
    ) OR (
      ${t.status} = 'EXPIRED'
      AND ${t.targetCycleId} IS NOT NULL
      AND ${t.deliveredSeasonId} IS NULL
      AND ${t.deliveredAt} IS NULL
      AND ${t.expiredAt} IS NOT NULL
    )`,
  ),
]);

/* ── the season world ───────────────────────────────────────── */

export const players = pgTable('players', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().references(() => accounts.id),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  /** Nullable only for legacy/manual inserts; normal admission always supplies it. */
  homeShardId: uuid('home_shard_id').references(() => shards.id),
  placementVersion: integer('placement_version').notNull().default(0),
  mainEnteredAt: timestamp('main_entered_at', { withTimezone: true }),
  name: text('name').notNull(),
  /** Dominion is the ladder: taken − lost. Stored as two counters. */
  dominionTaken: bigint('dominion_taken', { mode: 'number' }).notNull().default(0),
  dominionLost: bigint('dominion_lost', { mode: 'number' }).notNull().default(0),
  /** Denormalised for the rank floor check and the Wealth display. */
  wealth: real('wealth').notNull().default(0),
  joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  /** Anchors the "while you were gone" window. Advanced only by the return endpoint. */
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  /**
   * Last authenticated request, for the population figure on the server list. D21.
   *
   * Deliberately NOT `lastSeenAt`, which anchors the return payload and may be
   * advanced exactly once a session — reusing it for presence would consume the
   * news a returning player came back for. Written at most once a minute per
   * player (see services/presence.ts), so a live shard costs one small update per
   * commander per minute and never a read.
   */
  lastActiveAt: timestamp('last_active_at', { withTimezone: true }).notNull().defaultNow(),
  /**
   * THE LAST DEVELOPMENT OR COMBAT ORDER, AND WHAT KEEPS A COMMANDER IN A MAIN GALAXY. D212.
   *
   * Written by `markProgress` in the transaction that commits a building, ship/defence,
   * research or combat order — never by a login, which is `lastActiveAt`'s job. Null until
   * the first order; `silentSpaceDueAt` then counts from arrival.
   */
  lastProgressAt: timestamp('last_progress_at', { withTimezone: true }),
  /** A paid vacation resumes the inactivity clock at its actual return instant. */
  silentSpaceResetAt: timestamp('silent_space_reset_at', { withTimezone: true }),
  vacationUntil: timestamp('vacation_until', { withTimezone: true }),
  /** Durable across devices, but not across a season: the newest chat instant read. D77. */
  lastChatReadAt: timestamp('last_chat_read_at', { withTimezone: true }),
  /** Durable attention anchor for private clan requests, depot and chat. D114. */
  lastClanSeenAt: timestamp('last_clan_seen_at', { withTimezone: true }),
  /** Leave, kick and disband all close recruitment actions for one day. D114. */
  clanLockedUntil: timestamp('clan_locked_until', { withTimezone: true }),
  /**
   * THE FIRST DAY IN THIS GALAXY, DURING WHICH NOBODY MAY RAID THIS COMMANDER.
   * D183, owner instruction, reversing D14's removal of newcomer grace.
   *
   * NULL MEANS NO SHIELD, and that is also what dropping it writes. A commander who
   * takes a shot gives it up (`SHIELD_WOULD_DROP` asks first, once), so this column
   * answers "has this commander committed to the war" with a presence rather than
   * with a date comparison somebody forgets to make.
   *
   * ON THE PLAYER, NEVER ON A WORLD. A per-world shield would be bought with a
   * colony — settle a fresh one and hide a fleet behind its untouchable sky — which
   * is the exact hole D168 moved the attack band onto the commander to close.
   * `planets.protectedUntil` remains what it always was: the occupation window on
   * one captured world.
   */
  newcomerShieldUntil: timestamp('newcomer_shield_until', { withTimezone: true }),
  /**
   * THE SHIELD A HEAVY DEFEAT BUYS, AND WHY IT IS A SECOND COLUMN. 2026-09-14.
   *
   * It obeys the same contract as `newcomerShieldUntil` — the commander and every
   * world they hold, against Raid and Death Star, given up by attacking somebody —
   * and it could not share the column. That one answers "has this commander ever
   * fired" by PRESENCE (`newcomerShielded`, and dropping writes null rather than a
   * past instant), so writing a recovery window into it would tell the game a
   * commander eight days into a war had never taken a shot. Two columns, one read:
   * `effectiveAttackProtection` is the only place either is interpreted.
   *
   * Earned again and again, unlike the first day's. `extendRecoveryShield` pushes
   * the end out to eight hours from the newest defeat and never stacks two windows.
   */
  recoveryShieldUntil: timestamp('recovery_shield_until', { withTimezone: true }),
  /**
   * Which unlocks this player has already been SHOWN.
   *
   * What is unlocked is derived from history, not stored — that cannot drift. This
   * only records what has already been announced, so the return overlay can say
   * "new" exactly once.
   */
  unlocksSeen: jsonb('unlocks_seen').$type<string[]>().notNull().default([]),
}, (t) => [
  /**
   * ONE ACCOUNT, ONE COMMANDER, ONE GALAXY. D21 + D97.
   *
   * Unique on the account ALONE, not on (account, season) as it was while a single
   * shard existed. That older index permitted exactly the thing D21 forbids: one
   * player row per season, and ten seasons means ten planets.
   *
   * Enforced here rather than only in the service because the check and the insert
   * cannot be made atomic in application code — two simultaneous joins to two
   * different galaxies both read "no existing player" and both proceed. The index
   * is what makes the loser fail instead of succeeding. `joinServer` reads the
   * violation and turns it into ALREADY_PLACED.
   *
   * A wipe deletes these rows, which is what releases the constraint for the next
   * season. Nothing about a player is lost by that: what survives a season is the
   * account record, and the wipe folds it into `accounts.lifetime` first.
   */
  uniqueIndex('players_account_idx').on(t.accountId),
  index('players_ladder_idx').on(t.seasonId, t.dominionTaken, t.dominionLost),
  index('players_active_idx').on(t.seasonId, t.lastActiveAt),
  check(
    'players_dominion_range_check',
    sql`${t.dominionTaken} BETWEEN 0 AND 9007199254740991
      AND ${t.dominionLost} BETWEEN 0 AND 9007199254740991`,
  ),
]);

export type ReturnApplicationStatus = 'QUEUED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'SEASON_ENDED';

/** Terminal application history survives global player deletion without blocking rollover. */
export const returnApplications = pgTable('return_applications', {
  id: uuid('id').primaryKey().defaultRandom(),
  playerId: uuid('player_id').references(() => players.id, { onDelete: 'set null' }),
  playerIdSnapshot: uuid('player_id_snapshot').notNull(),
  cycleId: uuid('cycle_id').notNull().references(() => seasonCycles.id),
  targetShardId: uuid('target_shard_id').notNull().references(() => shards.id),
  sequence: bigint('sequence', { mode: 'bigint' }).notNull(),
  status: text('status').$type<ReturnApplicationStatus>().notNull().default('QUEUED'),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  closedReason: text('closed_reason'),
}, (t) => [
  uniqueIndex('return_applications_queued_player_idx').on(t.playerId).where(sql`${t.status} = 'QUEUED'`),
  uniqueIndex('return_applications_sequence_idx').on(t.cycleId, t.targetShardId, t.sequence),
  index('return_applications_admission_idx').on(t.cycleId, t.targetShardId, t.status, t.sequence),
  check('return_applications_status_check', sql`${t.status} IN ('QUEUED', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'SEASON_ENDED')`),
  check('return_applications_closed_check', sql`(${t.status} = 'QUEUED' AND ${t.closedAt} IS NULL AND ${t.playerId} IS NOT NULL) OR (${t.status} <> 'QUEUED' AND ${t.closedAt} IS NOT NULL)`),
  check('return_applications_sequence_check', sql`${t.sequence} > 0`),
]);

export type ClanMembershipRole = 'LEADER' | 'MEMBER';
export type ClanRequestKind = 'APPLICATION' | 'INVITATION';
export type ClanRequestStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN' | 'EXPIRED' | 'CLOSED';

/** One public seasonal identity and its cached, fully audited clan Dominion. D114. */
export const clans = pgTable('clans', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  name: text('name').notNull(),
  nameKey: text('name_key').notNull(),
  tag: text('tag').notNull(),
  description: text('description').notNull().default(''),
  recruiting: boolean('recruiting').notNull().default(true),
  /**
   * THE KLAN HANGARI RUNG, AND NULL IS NOT ZERO. 2026-09-20.
   *
   * NULL means this clan belongs to a season dealt before the joint war existed:
   * it has no level, no treasury it may spend, and every war and treasury mutation
   * refuses. A clan founded at `MULTI_WORLD.clanJointWarRulesetVersion` or above is
   * written `1` at creation and is never null again. The distinction is the whole
   * of "no backfill" — a default of 0 or 1 would have silently opened the feature
   * on every live galaxy.
   */
  level: integer('level'),
  /**
   * THE SHARED PURSE. Capped per resource at the NEXT rung's price, never a bank.
   *
   * The cap is a service rule rather than a CHECK because it moves with the level;
   * what the column guarantees is only that a balance is a non-negative safe
   * integer, which is what the ledger arithmetic everywhere else assumes.
   */
  treasuryAlloy: bigint('treasury_alloy', { mode: 'number' }).notNull().default(0),
  treasuryCrystal: bigint('treasury_crystal', { mode: 'number' }).notNull().default(0),
  treasuryDeuterium: bigint('treasury_deuterium', { mode: 'number' }).notNull().default(0),
  dominionTaken: bigint('dominion_taken', { mode: 'number' }).notNull().default(0),
  dominionLost: bigint('dominion_lost', { mode: 'number' }).notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  disbandedAt: timestamp('disbanded_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('clans_season_name_idx').on(t.seasonId, t.nameKey),
  uniqueIndex('clans_season_tag_idx').on(t.seasonId, t.tag),
  index('clans_season_score_idx').on(t.seasonId, t.dominionTaken, t.dominionLost),
  check('clans_name_length_check', sql`char_length(${t.name}) BETWEEN 3 AND 24`),
  check('clans_tag_check', sql`${t.tag} ~ '^[A-Z0-9]{2,5}$'`),
  check('clans_description_length_check', sql`char_length(${t.description}) <= 160`),
  check(
    'clans_dominion_range_check',
    sql`${t.dominionTaken} BETWEEN 0 AND 9007199254740991
      AND ${t.dominionLost} BETWEEN 0 AND 9007199254740991`,
  ),
  check(
    'clans_level_check',
    sql`${t.level} IS NULL OR ${t.level} BETWEEN 1 AND 10`,
  ),
  check(
    'clans_treasury_range_check',
    sql`${t.treasuryAlloy} BETWEEN 0 AND 9007199254740991
      AND ${t.treasuryCrystal} BETWEEN 0 AND 9007199254740991
      AND ${t.treasuryDeuterium} BETWEEN 0 AND 9007199254740991`,
  ),
]);

/** Active membership is represented by `left_at IS NULL`; old rows remain an audit. */
export const clanMemberships = pgTable('clan_memberships', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  clanId: uuid('clan_id').notNull().references(() => clans.id),
  playerId: uuid('player_id').notNull().references(() => players.id),
  role: text('role').$type<ClanMembershipRole>().notNull().default('MEMBER'),
  slot: integer('slot').notNull(),
  joinedAt: timestamp('joined_at', { withTimezone: true }).notNull(),
  matureAt: timestamp('mature_at', { withTimezone: true }).notNull(),
  leftAt: timestamp('left_at', { withTimezone: true }),
  aidEnabled: boolean('aid_enabled').notNull().default(true),
  aidPolicyChangedAt: timestamp('aid_policy_changed_at', { withTimezone: true }).notNull(),
  lastChatReadAt: timestamp('last_chat_read_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('clan_memberships_active_player_idx')
    .on(t.playerId)
    .where(sql`${t.leftAt} IS NULL`),
  uniqueIndex('clan_memberships_active_slot_idx')
    .on(t.clanId, t.slot)
    .where(sql`${t.leftAt} IS NULL`),
  uniqueIndex('clan_memberships_active_leader_idx')
    .on(t.clanId)
    .where(sql`${t.leftAt} IS NULL AND ${t.role} = 'LEADER'`),
  index('clan_memberships_clan_history_idx').on(t.clanId, t.joinedAt),
  index('clan_memberships_player_history_idx').on(t.playerId, t.joinedAt),
  check('clan_memberships_role_check', sql`${t.role} IN ('LEADER', 'MEMBER')`),
  check('clan_memberships_slot_check', sql`${t.slot} BETWEEN 0 AND 4`),
  check('clan_memberships_maturity_check', sql`${t.matureAt} >= ${t.joinedAt}`),
  check('clan_memberships_left_check', sql`${t.leftAt} IS NULL OR ${t.leftAt} >= ${t.joinedAt}`),
]);

/** Applications and invitations share one bounded, expiring state machine. */
export const clanRequests = pgTable('clan_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  clanId: uuid('clan_id').notNull().references(() => clans.id),
  playerId: uuid('player_id').notNull().references(() => players.id),
  kind: text('kind').$type<ClanRequestKind>().notNull(),
  status: text('status').$type<ClanRequestStatus>().notNull().default('PENDING'),
  createdByPlayerId: uuid('created_by_player_id').notNull().references(() => players.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('clan_requests_pending_pair_idx')
    .on(t.clanId, t.playerId)
    .where(sql`${t.status} = 'PENDING'`),
  index('clan_requests_clan_status_idx').on(t.clanId, t.status, t.createdAt),
  index('clan_requests_player_status_idx').on(t.playerId, t.status, t.createdAt),
  index('clan_requests_inviter_rate_idx').on(t.createdByPlayerId, t.kind, t.createdAt),
  check('clan_requests_kind_check', sql`${t.kind} IN ('APPLICATION', 'INVITATION')`),
  check(
    'clan_requests_status_check',
    sql`${t.status} IN ('PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'EXPIRED', 'CLOSED')`,
  ),
  check('clan_requests_expiry_check', sql`${t.expiresAt} > ${t.createdAt}`),
]);

/** Canonical unordered player pair; a later separation extends this one row. */
export const clanCeasefires = pgTable('clan_ceasefires', {
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  playerLowId: uuid('player_low_id').notNull().references(() => players.id),
  playerHighId: uuid('player_high_id').notNull().references(() => players.id),
  sourceClanId: uuid('source_clan_id').notNull().references(() => clans.id),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('clan_ceasefires_low_idx').on(t.playerLowId),
  index('clan_ceasefires_high_idx').on(t.playerHighId),
  primaryKey({ columns: [t.seasonId, t.playerLowId, t.playerHighId] }),
  index('clan_ceasefires_expiry_idx').on(t.seasonId, t.endsAt),
  check('clan_ceasefires_pair_check', sql`${t.playerLowId} < ${t.playerHighId}`),
  check('clan_ceasefires_window_check', sql`${t.endsAt} > ${t.startsAt}`),
]);

export const clanMessages = pgTable('clan_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  clanId: uuid('clan_id').notNull().references(() => clans.id),
  authorPlayerId: uuid('author_player_id').notNull().references(() => players.id),
  content: text('content').notNull(),
  media: jsonb('media').$type<ChatMedia>(),
  replyToMessageId: uuid('reply_to_message_id').references((): AnyPgColumn => clanMessages.id, { onDelete: 'set null' }),
  /** F2 E2: a line the server posted (alarm, wave, defence, rung); null on a typed message. */
  event: jsonb('event').$type<ClanChatEvent>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  index('clan_messages_cursor_idx').on(t.clanId, t.createdAt, t.id),
  index('clan_messages_author_rate_idx').on(t.authorPlayerId, t.createdAt),
  check('clan_messages_content_check', sql`char_length(btrim(${t.content})) <= 280 AND (char_length(btrim(${t.content})) >= 1 OR ${t.media} IS NOT NULL OR ${t.event} IS NOT NULL)`),
]);

/** F2 E2: what the server posts to a clan's room; the client words it in the reader's language. */
export interface ClanChatEvent {
  kind: 'ALARM' | 'SUPPORT_SENT' | 'DEFENCE' | 'LEVEL_UP';
  params: Record<string, string | number | boolean | null>;
}

/** Private, immutable management history; player ids are snapshots, not foreign keys. */
export const clanEvents = pgTable('clan_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  clanId: uuid('clan_id').notNull().references(() => clans.id),
  kind: text('kind').notNull(),
  actorPlayerId: uuid('actor_player_id'),
  actorName: text('actor_name'),
  subjectPlayerId: uuid('subject_player_id'),
  subjectName: text('subject_name'),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
}, (t) => [index('clan_events_cursor_idx').on(t.clanId, t.occurredAt, t.id)]);

/**
 * THE GALAXY'S CONVERSATION. D77.
 *
 * Seasonal by construction: authors and readers are season players, and wipe removes
 * these rows before either parent — after copying them into `chat_archive`, which outlives
 * the season. The account display name is joined when reading so a
 * message cannot preserve stale `players.name` identity and cannot accept a client name.
 */
export const chatMessages = pgTable('chat_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  authorPlayerId: uuid('author_player_id').notNull().references(() => players.id),
  language: text('language').$type<ChatLanguage>().notNull().default('tr'),
  content: text('content').notNull(),
  media: jsonb('media').$type<ChatMedia>(),
  replyToMessageId: uuid('reply_to_message_id').references((): AnyPgColumn => chatMessages.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('chat_messages_season_language_cursor_idx').on(t.seasonId, t.language, t.createdAt, t.id),
  index('chat_messages_author_rate_idx').on(t.authorPlayerId, t.createdAt),
]);

/**
 * EVERY SEASON'S CONVERSATION, KEPT. Owner instruction, 2026-09-27: *"Sezon bitimlerinde force
 * wipe bile olsa chat saklanmalı silinmemeli. Bizim için geriye dönük veri."*
 *
 * `chat_messages` and `clan_messages` hang off `players`, which every wipe deletes, so the wipe
 * copies both channels here first (`archiveSeasonChat`) and then clears them as before. Nothing
 * here points at a player or a clan: the author is the permanent account plus the name they wore,
 * and a clan is the tag and name it had. `id` is the live message's id, so a repeated copy is a
 * no-op. Operator data only — no route reads it. Erasing a person erases their rows
 * (`forgetAccount`), which is what the foreign key to `accounts` enforces.
 */
export const chatArchive = pgTable('chat_archive', {
  id: uuid('id').primaryKey(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  channel: text('channel').$type<'GALAXY' | 'CLAN'>().notNull(),
  /** The public chat language; null on a clan message. */
  language: text('language').$type<ChatLanguage>(),
  clanId: uuid('clan_id'),
  clanTag: text('clan_tag'),
  clanName: text('clan_name'),
  authorAccountId: uuid('author_account_id').notNull().references(() => accounts.id),
  authorName: text('author_name').notNull(),
  content: text('content').notNull(),
  media: jsonb('media').$type<ChatMedia>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  archivedAt: timestamp('archived_at', { withTimezone: true }).notNull(),
}, (t) => [
  index('chat_archive_season_idx').on(t.seasonId, t.channel, t.createdAt),
  index('chat_archive_author_idx').on(t.authorAccountId),
  check('chat_archive_channel_check', sql`${t.channel} IN ('GALAXY', 'CLAN')`),
]);

/** One independent read marker per commander and public chat language. */
export const chatReadMarkers = pgTable('chat_read_markers', {
  playerId: uuid('player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  language: text('language').$type<ChatLanguage>().notNull(),
  readAt: timestamp('read_at', { withTimezone: true }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.playerId, t.language] }),
  index('chat_read_markers_player_idx').on(t.playerId),
]);

/** A season-local pair. The same two commanders keep one conversation after a Silent Space return. */
export const dmConversations = pgTable('dm_conversations', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  playerLowId: uuid('player_low_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  playerHighId: uuid('player_high_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('dm_conversations_low_idx').on(t.playerLowId),
  uniqueIndex('dm_conversations_pair_idx').on(t.seasonId, t.playerLowId, t.playerHighId),
  index('dm_conversations_high_idx').on(t.playerHighId),
  check('dm_conversations_order_check', sql`${t.playerLowId} < ${t.playerHighId}`),
]);

export const dmMessages = pgTable('dm_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  conversationId: uuid('conversation_id').notNull().references(() => dmConversations.id, { onDelete: 'cascade' }),
  authorPlayerId: uuid('author_player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  content: text('content').notNull(),
  media: jsonb('media').$type<ChatMedia>(),
  replyToMessageId: uuid('reply_to_message_id').references((): AnyPgColumn => dmMessages.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  index('dm_messages_cursor_idx').on(t.conversationId, t.createdAt, t.id),
  index('dm_messages_author_rate_idx').on(t.authorPlayerId, t.createdAt),
  check('dm_messages_content_check', sql`char_length(btrim(${t.content})) <= 280 AND (char_length(btrim(${t.content})) >= 1 OR ${t.media} IS NOT NULL)`),
]);

export const dmReadMarkers = pgTable('dm_read_markers', {
  conversationId: uuid('conversation_id').notNull().references(() => dmConversations.id, { onDelete: 'cascade' }),
  playerId: uuid('player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  readAt: timestamp('read_at', { withTimezone: true }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.conversationId, t.playerId] }),
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('dm_read_markers_player_idx').on(t.playerId),
]);

/** One current emoji per player per message, with the message's own FK handling removal. */
export const messageReactions = pgTable('message_reactions', {
  id: uuid('id').primaryKey().defaultRandom(),
  chatMessageId: uuid('chat_message_id').references(() => chatMessages.id, { onDelete: 'cascade' }),
  clanMessageId: uuid('clan_message_id').references(() => clanMessages.id, { onDelete: 'cascade' }),
  dmMessageId: uuid('dm_message_id').references(() => dmMessages.id, { onDelete: 'cascade' }),
  playerId: uuid('player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  emoji: text('emoji').$type<ReactionEmoji>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('message_reactions_player_idx').on(t.playerId),
  uniqueIndex('message_reactions_chat_player_idx').on(t.chatMessageId, t.playerId),
  uniqueIndex('message_reactions_clan_player_idx').on(t.clanMessageId, t.playerId),
  uniqueIndex('message_reactions_dm_player_idx').on(t.dmMessageId, t.playerId),
  check('message_reactions_target_check', sql`num_nonnulls(${t.chatMessageId}, ${t.clanMessageId}, ${t.dmMessageId}) = 1`),
]);

/** A block belongs to its owner; either participant's block closes sending both ways. */
export const dmBlocks = pgTable('dm_blocks', {
  blockerPlayerId: uuid('blocker_player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  targetPlayerId: uuid('target_player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.blockerPlayerId, t.targetPlayerId] }),
  index('dm_blocks_target_idx').on(t.targetPlayerId),
  check('dm_blocks_distinct_check', sql`${t.blockerPlayerId} <> ${t.targetPlayerId}`),
]);

/** Operator history survives a wipe; the player-facing DM history does not. */
export const dmArchive = pgTable('dm_archive', {
  id: uuid('id').primaryKey(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  senderAccountId: uuid('sender_account_id').notNull().references(() => accounts.id),
  recipientAccountId: uuid('recipient_account_id').notNull().references(() => accounts.id),
  senderName: text('sender_name').notNull(),
  recipientName: text('recipient_name').notNull(),
  content: text('content').notNull(),
  media: jsonb('media').$type<ChatMedia>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  archivedAt: timestamp('archived_at', { withTimezone: true }).notNull(),
}, (t) => [
  index('dm_archive_season_idx').on(t.seasonId, t.createdAt),
  index('dm_archive_sender_idx').on(t.senderAccountId),
  index('dm_archive_recipient_idx').on(t.recipientAccountId),
]);

/**
 * The two lifecycle payloads, named because the Chronicle types them too. D156.
 *
 * One shape per event kind, discriminated on `eventKind`, so a reader that has
 * only been taught the shower cannot silently read a merchant's row as one.
 */
export type GalaxyEventLifecyclePayload =
  | {
      eventKind: 'ASTEROID_SHOWER';
      startsAt: string;
      endsAt: string;
      asteroidSpawnMultiplier: number;
    }
  /**
   * The merchant's lifecycle row carries the RATE and nothing else.
   *
   * Not the orbit: the Chronicle is a permanent public record and an occurrence
   * that has ended is exactly the pre-decision knowledge D149 keeps back. The rate
   * is what the moment MEANT, and it is frozen here for the same reason the
   * occurrence freezes it — a later constant change must not rewrite history.
   */
  | {
      eventKind: 'TRADE_SHIP';
      startsAt: string;
      endsAt: string;
      rate: TradeRate;
    }
  | {
      eventKind: 'INTERGALACTIC_CONVOY';
      startsAt: string;
      endsAt: string;
      resourceCapHours: number;
      shipDropChanceAtFullQuality: number;
    }
  /** The Asteryum Fırtınası carries its window and nothing else: the field is the whole effect. */
  | {
      eventKind: 'ASTERIUM_STORM';
      startsAt: string;
      endsAt: string;
    }
  /** The Yarık Saati carries its window and nothing else: the open room is the whole effect. */
  | {
      eventKind: 'RIFT_HOUR';
      startsAt: string;
      endsAt: string;
    };

export type GalaxyEventPayload =
  | { planetName: string; commanderName: string }
  | { planetName: string; rarity: MoonRarity }
  | { planetName: string }
  | { planetName: string; commanderName: string; tier: number }
  | { planetName: string; tier: number; claimUntil: string }
  | {
      planetName: string;
      outcome: 'FIRST_STRIKE' | 'CAPTURED' | 'INEFFECTIVE';
      /** Missing only on pre-D98 events, all of which were non-capital. */
      capturable?: boolean;
    }
  | Record<string, never>
  | { act: 'war' | 'consolidation' | 'sunset' }
  | { total: number; tiers: Record<1 | 2 | 3, number> }
  | GalaxyEventLifecyclePayload;

/** Public history, not intel. Its intentionally small contract is locked by D89. */
export const galaxyEvents = pgTable('galaxy_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  kind: text('kind').notNull(),
  refId: text('ref_id').notNull(),
  /** No FK: the public snapshot survives an idle seat being reclaimed. */
  subjectPlanetId: uuid('subject_planet_id'),
  payload: jsonb('payload').$type<GalaxyEventPayload>().notNull(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex('galaxy_events_source_idx').on(t.seasonId, t.kind, t.refId),
  index('galaxy_events_season_cursor_idx').on(t.seasonId, t.occurredAt, t.id),
]);

/**
 * Immutable season calendar for public galaxy events.
 *
 * This stores moments and effect snapshots, never asteroid coordinates or active
 * state. Active state remains the half-open clock relation `[startsAt, endsAt)`.
 */
export const galaxyEventOccurrences = pgTable('galaxy_event_occurrences', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  /**
   * Position in THIS KIND's own calendar, 0-based and in start order.
   *
   * Per kind, never global, which is what moved the unique index below to
   * `(season_id, kind, sequence)`: each lane numbers its occurrences from zero, so
   * on the old `(season_id, sequence)` index the first merchant and the first
   * shower of a season collided and took the whole season-creation transaction
   * down with them.
   */
  sequence: integer('sequence').notNull(),
  kind: galaxyEventOccurrenceKind('kind').$type<ScheduledGalaxyEventKind>().notNull(),
  definitionVersion: integer('definition_version').notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  /**
   * The effect snapshot, frozen at deal time — one shape per kind.
   *
   * The jsonb carries no self-describing tag, so the `kind` column IS the
   * discriminator and every reader must narrow through it. `galaxyEvents.ts` does
   * that in one place and refuses a row whose effect does not match its kind,
   * rather than each of the four readers guessing at the shape.
   */
  effect: jsonb('effect').$type<
    AsteroidShowerEffect | TradeShipEffect | IntergalacticConvoyEffect | AsteriumStormEffect | RiftHourEffect
  >().notNull(),
  startProcessedAt: timestamp('start_processed_at', { withTimezone: true }),
  endProcessedAt: timestamp('end_processed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('galaxy_event_occurrences_season_kind_sequence_idx')
    .on(t.seasonId, t.kind, t.sequence),
  index('galaxy_event_occurrences_active_idx').on(t.seasonId, t.startsAt, t.endsAt),
  check('galaxy_event_occurrences_sequence_check', sql`${t.sequence} >= 0`),
  check('galaxy_event_occurrences_window_check', sql`${t.endsAt} > ${t.startsAt}`),
  check('galaxy_event_occurrences_definition_version_check', sql`${t.definitionVersion} > 0`),
]);

export interface PlanetSeasonTelemetry {
  produced: SeasonResourceStats;
  /** Seconds during which at least one Works resource was actually increasing. */
  productiveSeconds: number;
  shipsBuilt: Fleet;
  /**
   * Ships lost OUTSIDE a battle report: a colony seceding takes the fleet standing on it
   * (owner 2026-11-18, S19c/S43). Never Dominion or Honor — only the season's own count.
   */
  shipsLost?: Fleet;
}

/**
 * A closed ownership segment kept until freeze.
 *
 * The live planet row carries the current controller's cumulative telemetry. When
 * control changes, that counter must restart for the new actor without erasing
 * what the former actor already produced. These rows are the immutable hand-off
 * segments; freeze merges them with the still-open segment on every planet.
 * `sourcePlanetId` is deliberately not a foreign key because a later reclaim may
 * remove the physical world while the former commander's season contribution is
 * still needed.
 */
export const seasonTelemetrySegments = pgTable('season_telemetry_segments', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  playerId: uuid('player_id').notNull().references(() => players.id),
  sourcePlanetId: uuid('source_planet_id').notNull(),
  telemetry: jsonb('telemetry').$type<PlanetSeasonTelemetry>().notNull(),
  closedAt: timestamp('closed_at', { withTimezone: true }).notNull(),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('season_telemetry_segments_player_idx').on(t.playerId),
  index('season_telemetry_segments_season_player_idx').on(t.seasonId, t.playerId),
]);

export const planets = pgTable('planets', {
  /** Economic state is settled at entry; clocks are moved ahead to the paid end. */
  vacationStartedAt: timestamp('vacation_started_at', { withTimezone: true }),
  vacationUntil: timestamp('vacation_until', { withTimezone: true }),
  /** Separate from the lazy economy anchor: reads project dose without writing it. */
  radiationSettledAt: timestamp('radiation_settled_at', { withTimezone: true }),
  /**
   * WHEN THIS WORLD MAY SEND A TRANSFER OUT AGAIN. Owner plan, Faz 2A.3.
   *
   * Stamped every time a squadron LANDS here, so a wing cannot be bounced between two of a
   * commander's own worlds fast enough to never be on the ground. Null on a world nothing has
   * landed on, and on every row older than the column.
   *
   * It holds the transfer lane only — an attack from a world that was just reinforced is a
   * legitimate move, and a recall is not a launch from anywhere.
   */
  transferReadyAt: timestamp('transfer_ready_at', { withTimezone: true }),
  id: uuid('id').primaryKey().defaultRandom(),
  /** Seasonal choice; the account entitlement is checked when it is changed. */
  equippedSkinId: text('equipped_skin_id'),
  /** Physical name retained for expand/backfill compatibility. Neutral is NULL. */
  controllerPlayerId: uuid('player_id').references(() => players.id),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  kind: planetKind('kind').notNull().default('CAPITAL'),
  name: text('name').notNull(),
  /** Index into the generated slot list — coordinates are derived, not stored. */
  slotIndex: integer('slot_index').notNull(),
  x: real('x').notNull(),
  y: real('y').notNull(),
  z: real('z').notNull(),
  alloy: doublePrecision('alloy').notNull().default(500),
  crystal: doublePrecision('crystal').notNull().default(120),
  /** Incoming physical monument cargo retains its fraction in the home economy. */
  deuterium: doublePrecision('deuterium').notNull().default(0),
  /**
   * Production that has not been collected yet. D16.
   *
   * Separate columns rather than folded into `alloy`/`crystal` because the two
   * piles are governed by different rules: only storage is spendable, only storage
   * is covered by the vault floor, and a raid takes the buffer at
   * `COMBAT.lootBufferShare`. Merging them would make every one of those a
   * conditional on a flag instead of a fact about which column you are reading.
   */
  bufferAlloy: real('buffer_alloy').notNull().default(0),
  bufferCrystal: real('buffer_crystal').notNull().default(0),
  bufferDeuterium: doublePrecision('buffer_deuterium').notNull().default(0),
  shield: real('shield').notNull().default(0),
  /** Recharge delay after a normal battle empties Aegis; independent from EMP ground blackout. */
  shieldRegenAt: timestamp('shield_regen_at', { withTimezone: true }),
  /** Lazy economy anchor. Advanced inside the row lock, never on a timer. */
  lastTickAt: timestamp('last_tick_at', { withTimezone: true }).notNull().defaultNow(),
  /**
   * F2 ORTAK OCAK, FROZEN AT THE LAST WRITE (owner, 2026-11-11). The clan's production share
   * (`clanRefineryShare`) this world earns from `lastTickAt` until it is next written. Read
   * fresh only when the world is written, so a share that moves never re-prices hours
   * already shown: what the player saw accrue is what they keep.
   */
  clanBonus: doublePrecision('clan_bonus').notNull().default(0),
  /** Honor Tier -4 (-0.25) production penalty frozen at lastTickAt; never alters caps. */
  honorProductionShare: doublePrecision('honor_production_share').notNull().default(0),
  /** No new colony faults until this instant; renewed on accepted building orders. */
  faultProtectedUntil: timestamp('fault_protected_until', { withTimezone: true }),
  /** Legacy raid downtime; new battles never write it. Kept until old rows and clients age out. */
  disruptedUntil: timestamp('disrupted_until', { withTimezone: true }),
  recoveryUntil: timestamp('recovery_until', { withTimezone: true }),
  /** Tactical EMP blackout. Production continues; Aegis and ground fire-control do not. */
  empUntil: timestamp('emp_until', { withTimezone: true }),
  /** Successful strikes in the current continuous EMP window; reset on the next fresh hit. */
  empHits: integer('emp_hits').notNull().default(0),
  /**
   * WHEN THIS WORLD STOPS WORKING DOUBLE. Owner instruction, 2026-09-16.
   *
   * Stamped on the world whose heavy defeat granted (or extended) the commander's
   * recovery shield, with the shield's end — and cut to the instant the shield is
   * spent by firing on another commander. Null everywhere else. It is the WORLD's
   * column rather than the player's because the owner's rule is "the planet that
   * was attacked", and a commander with three worlds may have been hit on one.
   */
  recoveryBoostUntil: timestamp('recovery_boost_until', { withTimezone: true }),
  signalBoostUntil: timestamp('signal_boost_until', { withTimezone: true }),
  /**
   * KURULUŞ SAATİ (plan 2026-11-20 §5.1): when a first game's capital stops making five-fold alloy
   * and crystal. Stamped once at the landing and never moved, not by a vacation either: the hour runs
   * on the wall clock (owner, 2026-11-20). Null on every other world.
   */
  newcomerBoostUntil: timestamp('newcomer_boost_until', { withTimezone: true }),
  /**
   * DEAD SINCE D179, AND KEPT ONLY SO OLD ROWS CAN BE CLEARED.
   *
   * D167 put a struck COLONY on a deadline rather than an outage: land no ship
   * before `recoveryUntil` and `endRecovery` released the world. This column was
   * the answer to "was this world answered for" — stamped by a transfer arrival,
   * cleared by every strike.
   *
   * D179 removed the deadline on the owner's instruction, so nothing writes it any
   * more. `applyDeathStarStrike` and `endRecovery` still CLEAR it, so a row stamped
   * before that shipped cannot outlive the rule it belonged to. The column goes in
   * a later migration; dropping it is not worth a migration of its own.
   */
  recoveryReliefAt: timestamp('recovery_relief_at', { withTimezone: true }),
  protectedUntil: timestamp('protected_until', { withTimezone: true }),
  /** Actor frozen independently from mutable control for season-stat attribution. */
  statsOwnerPlayerId: uuid('stats_owner_player_id').references(() => players.id),
  /** Cumulative facts that cannot be reconstructed from the final inventory/balance. */
  seasonTelemetry: jsonb('season_telemetry').$type<PlanetSeasonTelemetry>().notNull().default({
    produced: { alloy: 0, crystal: 0, deuterium: 0 },
    productiveSeconds: 0,
    shipsBuilt: {},
  }),
  /**
   * HOW MANY OF EACH HULL THIS PLANET HAS EVER BUILT. Cumulative, never reduced.
   *
   * THE ONE TALLY IN THIS FEATURE THAT IS NOT DERIVED, and it earns the exception.
   * Every other reward metric is counted off rows that survive the thing they
   * describe — a mission is still in the table when it lands, a building level
   * does not fall. A SHIP does not survive: it dies in combat and its `units` row
   * goes down with it, so "how many have you ever built" cannot be reconstructed
   * from the world at any later moment. It is written inside the same row lock
   * `buildUnits` already holds, so it costs no query and cannot race the spend it
   * is counting.
   *
   * Deliberately keyed by hull rather than being a single total: 50 Bulwarks and
   * 50 Wasps differ by an order of magnitude in what they cost, and one number
   * could not have meant both.
   */
  builtEver: jsonb('built_ever').$type<Fleet>().notNull().default({}),
  /**
   * HOW MUCH THIS COLONY STILL BELONGS TO ITS COMMANDER. Koloni arızaları.
   *
   * 0-100, lazy, advanced against the same `lastTickAt` the economy uses rather than
   * a clock of its own — two anchors for one world is two answers to "how long has it
   * been", and they drift.
   *
   * MEANINGLESS ON A CAPITAL AND BELOW THE CORE GATE, where it simply sits at the
   * maximum: neither can break, so neither can lose loyalty. `planetView` publishes
   * null there rather than a full bar, because a bar that can never move is furniture.
   */
  loyalty: real('loyalty').notNull().default(100),
  /**
   * WHAT HAS LEAKED OUT OF THE VAULT AND NOT YET REACHED ORBIT. `VAULT_LEAK`.
   *
   * Accrues lazily inside `advanceEconomy` and is emptied only by `vault_leak_flush`,
   * which turns it into a debris field ANYBODY can see and fly at. Held here rather
   * than on the fault row because it is a property of the world's piles; the
   * per-occurrence ceiling lives on the fault, where it can start again.
   */
  pendingLeakAlloy: real('pending_leak_alloy').notNull().default(0),
  pendingLeakCrystal: real('pending_leak_crystal').notNull().default(0),
  pendingLeakDeuterium: real('pending_leak_deuterium').notNull().default(0),
  /** D172: immutable authored start, not live progress; NULL is a legacy world. */
  academyStep: integer('academy_step'),
  /**
   * THIS WORLD'S DEFENCE POSTURE. Klan Savunma Desteği, owner K4, 2026-10-01.
   *
   * Two toggles on the Hangar page — the tactical retreat and accepting clan support —
   * stored as the one value they make: ESCAPE, SUPPORT, HOLD or ESCAPE_SUPPORT (both, F1
   * 2026-11-10, and the default). Support only takes effect while the commander is in a
   * clan. Never read in a season dealt before `clanDefenseRulesetVersion`.
   */
  defencePosture: text('defence_posture').$type<DefencePosture>().notNull().default('ESCAPE_SUPPORT'),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('planets_stats_owner_idx').on(t.statsOwnerPlayerId),
  uniqueIndex('planets_capital_player_idx')
    .on(t.controllerPlayerId)
    .where(sql`${t.kind} = 'CAPITAL'`),
  uniqueIndex('planets_season_slot_idx').on(t.seasonId, t.slotIndex),
  index('planets_season_idx').on(t.seasonId),
  index('planets_controller_idx').on(t.controllerPlayerId),
  // D172: versioned authored checkpoints, mirrored by migration 0059.
  check('planets_academy_step_check', sql`${t.academyStep} IS NULL OR ${t.academyStep} BETWEEN 0 AND 40`),
  check(
    'planets_defence_posture_check',
    sql`${t.defencePosture} IN ('ESCAPE', 'SUPPORT', 'HOLD', 'ESCAPE_SUPPORT')`,
  ),
  check(
    'planets_controller_kind_check',
    // Only a commander's worlds are named: a new kind may not be read in the transaction that adds it.
    sql`(${t.kind} IN ('CAPITAL', 'COLONY')) = (${t.controllerPlayerId} IS NOT NULL)`,
  ),
]);

/** Shared stock/profile state for one deterministic neutral world. D97. */
export const neutralPlanetState = pgTable('neutral_planet_state', {
  planetId: uuid('planet_id').primaryKey().references(() => planets.id),
  /** 1–3; on a base server also 0, a KM 1 abandoned base (owner 2026-12-26). It never leaves the server: the wire says 1 (`publicGalaxy`). */
  tier: integer('tier').notNull(),
  profileSeed: integer('profile_seed').notNull(),
  claimUntil: timestamp('claim_until', { withTimezone: true }),
  /**
   * THE RAIDER'S FIRST HOUR. Owner decision, 2026-10-07 (`SETTLEMENT_PRIORITY_MINUTES`).
   * Written with `claim_until` when a claim opens, and only for a raider who had a free
   * colony slot; both null otherwise. Read only while the claim is live — a closed claim's
   * pair is stale and the next opening overwrites it.
   */
  claimPriorityPlayerId: uuid('claim_priority_player_id')
    .references(() => players.id, { onDelete: 'set null' }),
  claimPriorityUntil: timestamp('claim_priority_until', { withTimezone: true }),
  nextReinforcementAt: timestamp('next_reinforcement_at', { withTimezone: true }),
  economyAnchorAt: timestamp('economy_anchor_at', { withTimezone: true }).notNull(),
  /**
   * A COMMANDER GAVE THIS WORLD UP (owner, 2026-12-02). Its next settler opens it on the stock it holds
   * then, never on the tier's `captureStock`: otherwise abandon → reclaim paid a fresh store every time.
   */
  abandoned: boolean('abandoned').notNull().default(false),
}, (t) => [
  check('neutral_planet_tier_check', sql`${t.tier} BETWEEN 0 AND 3`),
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('neutral_planet_claim_priority_idx').on(t.claimPriorityPlayerId),
]);

/**
 * WHAT IS BROKEN ON ONE COLONY. `docs/colony-faults-plan.md`.
 *
 * EIGHT FAULTS AND ONE SHAPE. "Tersanede isyan" and "alaşım rafinerisinde elektrik
 * kesintisi" are the same row with a different `kind`; the names are flavour and the
 * only thing that genuinely differs is which capability the effect reads it at. That
 * is why there is no per-fault column here and no per-fault table: anything that
 * needed one would be a second system wearing this one's name.
 *
 * `kind` is plain text under a CHECK rather than an enum, following `buildings.type`:
 * a ninth fault is then a constant and a check, not an `ALTER TYPE` that rebuilds a
 * type and every column using it.
 *
 * THE REPAIR LIVES ON THE FAULT rather than in `build_orders`, and the two properties
 * that forced it are exactly the two `build_orders` guarantees: that queue is SERIAL
 * (D4 — the next order waits) and it is CANCELLABLE. Repairs run three at a time and
 * cannot be called off. Sharing the table would have meant a flag on every read.
 *
 * NOTHING HERE RECORDS WHEN A FAULT WILL BE REPAIRED BY. `repair_ready_at` is the
 * authoritative instant and its `fault_repair_complete` event is what acts on it; a
 * row with a ready time and no event would be a repair that never lands.
 */
/** Aegis state changes only: ordinary lazy recharge never appends history. */
export const planetAegisEpochs = pgTable('planet_aegis_epochs', {
  id: uuid('id').primaryKey().defaultRandom(),
  planetId: uuid('planet_id').notNull().references(() => planets.id, { onDelete: 'cascade' }),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  level: integer('level').notNull(),
  activeFrom: timestamp('active_from', { withTimezone: true }),
}, t => [index('planet_aegis_history_idx').on(t.planetId, t.startsAt),
  uniqueIndex('planet_aegis_open_idx').on(t.planetId).where(sql`${t.endsAt} is null`)]);

export const planetFaults = pgTable('planet_faults', {
  id: uuid('id').primaryKey().defaultRandom(),
  planetId: uuid('planet_id').notNull().references(() => planets.id),
  kind: text('kind').$type<FaultKind>().notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  /**
   * WHICH `fault_spawn` WROTE THIS ROW, and it is here for idempotence alone.
   *
   * A redelivered spawn used to write a SECOND fault, and the reason is worth keeping:
   * the draw is seeded from the event id and so is deterministic, but it draws from the
   * faults that are NOT already standing — and after the first run that pool is one
   * shorter, so the same random number lands on a different fault. Determinism over a
   * moving set is not idempotence.
   *
   * Nullable because a fault can also be written by a test or a future operator tool,
   * and a NULL collides with nothing in a unique index.
   */
  spawnEventId: uuid('spawn_event_id'),
  /**
   * WHAT THIS OCCURRENCE HAS ALREADY PUT INTO ORBIT. `VAULT_LEAK` only.
   *
   * Per occurrence and not per world, which is what makes `FAULT.leakTotalStores` a
   * ceiling on the FAULT: repair the vault and break it again and the budget starts
   * over, exactly as a second flood would.
   */
  leakedAlloy: real('leaked_alloy').notNull().default(0),
  leakedCrystal: real('leaked_crystal').notNull().default(0),
  leakedDeuterium: real('leaked_deuterium').notNull().default(0),
  /** 0-2 while a repair runs, NULL otherwise. The lane, not a priority. */
  repairSlot: integer('repair_slot'),
  repairStartedAt: timestamp('repair_started_at', { withTimezone: true }),
  repairReadyAt: timestamp('repair_ready_at', { withTimezone: true }),
  /** Spent up front and never refunded — there is no cancel to refund it to. */
  repairCost: jsonb('repair_cost').$type<Resources>(),
}, (t) => [
  /**
   * THE SAME FAULT CANNOT STAND TWICE, and this index is the entire rule.
   *
   * `eligibleFaults` draws only from what is not already active, so a duplicate can
   * only arrive from a redelivered `fault_spawn` — and that is precisely the case a
   * check in application code loses to.
   */
  uniqueIndex('planet_faults_planet_kind_idx').on(t.planetId, t.kind),
  /** One spawn event, one fault. The guard against a redelivered worker tick. */
  uniqueIndex('planet_faults_spawn_event_idx').on(t.spawnEventId),
  /** Three lanes at once; the guard against a fourth. Mirrors the build queue's. */
  uniqueIndex('planet_faults_repair_slot_idx')
    .on(t.planetId, t.repairSlot)
    .where(sql`${t.repairReadyAt} is not null`),
  index('planet_faults_planet_idx').on(t.planetId),
  check('planet_faults_kind_check', sql`${t.kind} IN (
    'REFINERY_OUTAGE', 'EXTRACTOR_OUTAGE', 'PLANT_OUTAGE', 'VAULT_LEAK',
    'CORE_OUTAGE', 'TELESCOPE_FAULT', 'SHIPYARD_REVOLT', 'PROSPECTOR_FAULT')`),
  check('planet_faults_slot_check', sql`${t.repairSlot} IS NULL OR ${t.repairSlot} BETWEEN 0 AND 2`),
  /** A half-written repair is a lane nothing can finish and nothing can free. */
  check('planet_faults_repair_pair_check', sql`
    (${t.repairSlot} IS NULL AND ${t.repairStartedAt} IS NULL AND ${t.repairReadyAt} IS NULL)
 OR (${t.repairSlot} IS NOT NULL AND ${t.repairStartedAt} IS NOT NULL
     AND ${t.repairReadyAt} IS NOT NULL)`),
]);

export const buildings = pgTable('buildings', {
  planetId: uuid('planet_id').notNull().references(() => planets.id),
  type: text('type').notNull(),
  level: integer('level').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.planetId, t.type] })]);

/**
 * THE SMALL SEASONAL FRONTIER, NOT A TECH TREE. D93.
 *
 * A completed project is the only durable fact. Discovery and availability are
 * derived from the season clock, combat history and prerequisites, so they can
 * never drift out of sync with what the player has actually done. The composite
 * key is also the concurrency guard: two taps cannot buy the same project twice.
 */
/**
 * RESEARCH BELONGS TO THE COMMANDER. T7.
 *
 * `planet_research` below is keyed on the world, which was tolerable while every
 * project was a one-off PERMISSION — buying Dense Fuel Cells twice bought nothing,
 * so the duplication cost nothing and showed nowhere. It stops being invisible the
 * moment a project is a MULTIPLIER: a commander with three colonies would buy the
 * same ladder four times, which is "micromanagement grows" stated outright.
 *
 * `level` is stored from the first day even though every project currently tops out
 * at one, so that adding a ladder is a table entry rather than a second migration
 * against live rows.
 *
 * THE OLD TABLE IS LEFT IN PLACE AND UNREAD for one release. The backfill is
 * one-way and idempotent; keeping the source means a bad deploy can be rolled back
 * without having destroyed what it was copying from.
 */
export const playerResearch = pgTable('player_research', {
  playerId: uuid('player_id').notNull().references(() => players.id),
  projectId: text('project_id').$type<ResearchProjectId>().notNull(),
  level: integer('level').notNull().default(1),
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull(),
}, (t) => [primaryKey({ columns: [t.playerId, t.projectId] })]);

export const planetResearch = pgTable('planet_research', {
  planetId: uuid('planet_id').notNull().references(() => planets.id),
  projectId: text('project_id').$type<ResearchProjectId>().notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull(),
}, (t) => [primaryKey({ columns: [t.planetId, t.projectId] })]);

/**
 * EVERYTHING A PLANET HAS INSTALLED — instruments and satellites alike. D25.
 *
 * One table for two kinds of thing, because they are stored identically and told
 * apart by their id: an INSTRUMENT is on the ground and carries a real level, a
 * SATELLITE is in orbit and is always level 1 because it is bought once and never
 * raised. Splitting them into two tables would buy nothing and cost a migration.
 *
 * `type` is plain text rather than a narrowed union: the column holds ids from both
 * lists, and rows naming something retired — the DRILL satellite, before D25 made
 * it a craft — are skipped on read rather than migrated away.
 */
export const satellites = pgTable('satellites', {
  planetId: uuid('planet_id').notNull().references(() => planets.id),
  slot: integer('slot').notNull(),
  type: text('type').notNull(),
  level: integer('level').notNull().default(1),
  /** Paid Aegis investment; preserves old invoices across the October price cut. Null uses current catalogue value. */
  aegisInvestedValue: doublePrecision('aegis_invested_value'),
}, (t) => [primaryKey({ columns: [t.planetId, t.slot] })]);

/** Immutable sensor-post history used to award asteroid discoveries exactly once. */
export const sensorEpochs = pgTable('sensor_epochs', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  playerId: uuid('player_id').notNull().references(() => players.id),
  planetId: uuid('planet_id').notNull().references(() => planets.id),
  x: real('x').notNull(),
  y: real('y').notNull(),
  z: real('z').notNull(),
  reach: real('reach').notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('sensor_epochs_open_planet_idx').on(t.planetId).where(sql`${t.endsAt} is null`),
  index('sensor_epochs_player_time_idx').on(t.playerId, t.startsAt, t.endsAt),
  index('sensor_epochs_season_idx').on(t.seasonId),
  check('sensor_epochs_reach_check', sql`${t.reach} > 0`),
  check('sensor_epochs_window_check', sql`${t.endsAt} is null or ${t.endsAt} > ${t.startsAt}`),
]);

/** One table for ships and turrets. `location` is 'home' or a mission id. */
export const units = pgTable('units', {
  planetId: uuid('planet_id').notNull().references(() => planets.id),
  /** Null only for a neutral system garrison. */
  ownerPlayerId: uuid('owner_player_id').references(() => players.id),
  hull: text('hull').$type<HullId>().notNull(),
  location: text('location').notNull().default('home'),
  count: integer('count').notNull().default(0),
  /** Home injury metadata is a subset of count; away health lives on its mission/wave. */
  damage: jsonb('damage').$type<HpDamageLot[]>().notNull().default([]),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('units_owner_idx').on(t.ownerPlayerId),
  primaryKey({ columns: [t.planetId, t.hull, t.location] }),
  // Physical fleets aboard named flights (`pirate:`, `trade:`, waves) are read by
  // location alone; the primary key leads with planet_id and cannot serve that.
  index('units_location_idx').on(t.location),
]);

/* ── movement ───────────────────────────────────────────────── */

/**
 * A fleet in flight. Position is NEVER stored — the client interpolates it from
 * departAt and arriveAt, which is what lets the galaxy show dozens of moving
 * objects with zero realtime traffic.
 */
/** Immutable dispatch provenance. Keep each table's non-null id before these nullable fields:
 * Drizzle uses the first selected column to detect a missing object in LEFT JOINs. */
const dispatchProvenanceColumns = () => ({
  analyticsAttemptId: uuid('analytics_attempt_id'),
  orderedAt: timestamp('ordered_at', { withTimezone: true }),
  commandSource: text('command_source').$type<'legacy_unknown' | 'manual_http' | 'internal'>().notNull().default('legacy_unknown'),
  actorAccountId: uuid('actor_account_id').references(() => accounts.id, { onDelete: 'set null' }),
  actorPlayerId: uuid('actor_player_id'), actorSeasonId: uuid('actor_season_id'), analyticsVisitHash: text('analytics_visit_hash'),
});

export const missions = pgTable('missions', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...dispatchProvenanceColumns(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  kind: missionKind('kind').notNull(),
  status: missionStatus('status').notNull().default('in_flight'),
  ownerPlayerId: uuid('owner_player_id').notNull().references(() => players.id),
  originPlanetId: uuid('origin_planet_id').notNull().references(() => planets.id),
  targetPlanetId: uuid('target_planet_id').notNull().references(() => planets.id),
  fleet: jsonb('fleet').$type<Fleet>().notNull(),
  loot: jsonb('loot').$type<Resources>(),
  /**
   * WRECK, NOT LOOT. D200.
   *
   * What the wing's surviving Garbage Collectors lifted off the battle they flew
   * into, set on the return leg only. A column of its own because the two go
   * different places on landing: `loot` was taken FROM a commander, feeds the
   * clan's docked share (D114) and was priced into Dominion; this was taken from
   * a public wreck, is Wealth and nothing else (D2), and lands whole.
   */
  salvage: jsonb('salvage').$type<Resources>(),
  cargo: jsonb('cargo').$type<Resources>(),
  /** Transfer-only outbound choice; null keeps older one-way missions unchanged. */
  returnFleet: jsonb('return_fleet').$type<Fleet>(),
  /** Founding fee held until success; returned on failure. Null on older missions. */
  settlementEscrow: jsonb('settlement_escrow').$type<Resources>(),
    /**
   * DEUTERIUM PAID AT LAUNCH, AND IT IS STORED RATHER THAN RE-DERIVED.
   *
   * A raid's real profit is `loot + salvage - permanent hull loss - FUEL`, and the fuel was the
   * one term nothing kept. It is reconstructible in principle — `fleet`, `distance` and `tech` are
   * all snapshotted here — but only against TODAY'S rate constants, and this repository
   * deliberately preserves a generated object's identity across balance changes. A fuel figure
   * that moves when `FUEL.perValue` is retuned would quietly restate every past raid's ledger.
   *
   * NOT NULLABLE, so no lane can launch without answering — the compiler found all fifteen insert
   * sites the day this landed, which is the only reliable way to visit them all.
   *
   * ROWS OLDER THAN THIS COLUMN CARRY 0, AND THAT ZERO MEANS "UNRECORDED". `missions` has no
   * cascade from `seasons` and is never cleared, so every past cycle's flights are still here and
   * the migration had to give them something. Their real fuel cannot be recovered: recomputing it
   * from `fleet` and `distance` would charge TODAY's `FUEL.perValue` to a flight that paid an
   * older one. **Pre-migration missions are not admissible to `raidLedger`** — a zero there would
   * price an unmeasured raid as a free one, which is the single reading this column exists to
   * prevent.
   */
  fuelPaid: real('fuel_paid').notNull(),
  distance: real('distance').notNull(),
  /**
   * HOW FAST THE COMMANDER TOLD IT TO FLY. Owner decision, 2026-09-21.
   *
   * One of `MISSION_PACES`, validated at launch against `allowedPaces` — a pace is only offered
   * while the flight it produces lands inside `TRAVEL.pacedFlightCapMinutes`, so the same rung is
   * not available for a hop next door and a crossing of the galaxy.
   *
   * IT IS STORED, NOT RE-DERIVED, for the same reason `fuelPaid` is: `arriveAt` already records
   * when this flight lands, but nothing else would say whether the commander CHOSE that or simply
   * flew at whatever their hulls do, and a fleet that took nine hours on purpose is a different
   * decision from one that took nine hours because it is slow.
   *
   * Planned returns retain the outbound choice (owner, 2026-10-06). A recall instead
   * takes as long to get home as was already flown; it does not choose a new pace.
   *
   * DEFAULTS TO 1, which is what every flight before this column flew.
   */
  pace: real('pace').notNull().default(1),
  /**
   * WHEN THE COMMANDER TURNED IT AROUND, AND WHERE. Owner decision, 2026-09-21.
   *
   * Null on every flight that was never recalled, which is nearly all of them. Set together and
   * only once: `recallFlight` refuses a second turn, because a flight that can keep turning is
   * a flight with no end.
   *
   * `arriveAt` is REWRITTEN to the new landing when this is set, so everything that reads an
   * arrival — the queue, the radar, the client countdown — keeps reading one field and cannot
   * disagree about when the ships are down.
   *
   * THE POINT IS STORED RATHER THAN RECOMPUTED. Where a fleet turned is a fact about a moment that
   * has passed; deriving it later would need the outbound arrival this row no longer holds, and
   * the origin's Beacon as it stood then. One jsonb settles it, and the disc draws the way home
   * from exactly the point the server turned it at.
   */
  recalledAt: timestamp('recalled_at', { withTimezone: true }),
  recallFrom: jsonb('recall_from').$type<Vec3>(),
  /**
   * CAPSULES PRESSED ONTO THIS LEG AT LAUNCH (plan 2026-11-24 §3.5). Outbound legs only; a recall turns
   * the same row, so a turned flight keeps them home. The return after a fight is a new row with none.
   */
  appliedCapsules: jsonb('applied_capsules').$type<AppliedCapsule[]>().notNull().default(sql`'[]'::jsonb`),
  /** v2 battle capsules carried out on an attack or returning unused on a return leg (G7). */
  battleCapsules: jsonb('battle_capsules').$type<CapsuleCounts>(),
  /** v2 Commander Ship flying with this mission (outbound or return leg; dynamic source of `commanderAway`). */
  commander: jsonb('commander').$type<BattleCommander & { hurt?: true }>(),
  departAt: timestamp('depart_at', { withTimezone: true }).notNull(),
  arriveAt: timestamp('arrive_at', { withTimezone: true }).notNull(),
  /** Legacy launch flag retained for old mission rows; new EMP launches always write false. */
  deathStarCapture: boolean('death_star_capture').notNull().default(false),
  /**
   * The outbound leg this one is coming home from.
   *
   * Set on a probe's return trip so the handler knows which report to deliver,
   * and on an attack return so safely docked loot can use the immutable D114
   * roster snapshotted on its outbound mission.
   */
  parentMissionId: uuid('parent_mission_id'),
  /**
   * The raid this attack takes revenge for (v2, owner 2026-12-26), written at launch while its right stands (`openRevenge`).
   * No foreign key, as above. The right is spent by a battle, so a fleet that never fought gives it back by itself.
   */
  avengesRaidId: uuid('avenges_raid_id'),
  /**
   * THE ATTACKER'S DOCTRINES, FROZEN AT LAUNCH. T9.
   *
   * A raid is decided by what its commander had researched when they COMMITTED it,
   * never by what they finished while it was in the air. That is the mirror of the
   * rule the radar already obeys from the other side — "read the defender's radar
   * level when the warning fires" — and between them the two say the same thing:
   * every figure is read at the moment the decision it belongs to was made.
   *
   * Null on every mission written before this existed, which resolves as no
   * research at all — exactly what those commanders had.
   */
  tech: jsonb('tech').$type<Partial<Record<ResearchProjectId, number>>>(),
  /**
   * WHAT THE SHIPS ON THIS LEG ARE CARRYING IN DAMAGE. Kalıcı gemi hasarı, ruleset 14.
   *
   * A raid's survivors fly home as they came out of the battle; radiation adds to it on
   * the way. Null means every ship aboard is whole, which is every leg written before the
   * rule and every leg in an older season. The Repair Station judges it on landing
   * (`landShips`), never in the air.
   */
  damage: jsonb('damage').$type<HpDamageLot[]>(),
  /** Last HP interval paid on this physical leg; null on legacy rows. */
  radiationSettledAt: timestamp('radiation_settled_at', { withTimezone: true }),
  /**
   * WHICH BODY OF EACH WORLD THE LEG LEAVES AND REACHES (Ay, S2/S6/S34). A world with a moon is
   * two bodies, and a raid picks one. `PLANET` on every row before moons and in every galaxy
   * without them, so no reader of this table has to know moons exist.
   */
  originBody: text('origin_body').$type<WorldBody>().notNull().default('PLANET'),
  targetBody: text('target_body').$type<WorldBody>().notNull().default('PLANET'),
  /** The attacker's last switch between planet and moon (S13); the next waits `MOON.retargetSpacingSeconds` (V2). */
  retargetedAt: timestamp('retargeted_at', { withTimezone: true }),
}, (t) => [
  check('missions_origin_body_check', sql`${t.originBody} in ('PLANET', 'MOON')`),
  check('missions_target_body_check', sql`${t.targetBody} in ('PLANET', 'MOON')`),
  index('missions_analytics_order_idx').on(t.orderedAt).where(sql`${t.commandSource} = 'manual_http' AND ${t.analyticsVisitHash} IS NOT NULL`),
  index('missions_analytics_visit_idx').on(t.analyticsVisitHash).where(sql`${t.analyticsVisitHash} IS NOT NULL`),
  index('missions_status_arrive_idx').on(t.status, t.arriveAt),
  index('missions_origin_idx').on(t.originPlanetId),
  index('missions_target_idx').on(t.targetPlanetId),
  // Ay F5 (V32): Gözcü and K12 by body read only the flights in the air, never the whole history.
  index('missions_target_in_flight_idx').on(t.targetPlanetId).where(sql`${t.status} = 'in_flight'`),
  index('missions_origin_in_flight_idx').on(t.originPlanetId).where(sql`${t.status} = 'in_flight'`),
  // A commander's own recent launches (probe cooldowns, launch counts). `status` is
  // useless here: almost every row is `resolved`, so the status index scans them all.
  index('missions_owner_kind_depart_idx').on(t.ownerPlayerId, t.kind, t.departAt),
  index('missions_avenges_idx').on(t.avengesRaidId).where(sql`${t.avengesRaidId} IS NOT NULL`),
]);

/** Counted at attack launch, never inferred from a later report. D114. */
export const attackCommitments = pgTable('attack_commitments', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  missionId: uuid('mission_id').notNull().references(() => missions.id),
  attackerPlayerId: uuid('attacker_player_id').notNull().references(() => players.id),
  targetPlayerId: uuid('target_player_id').notNull().references(() => players.id),
  /**
   * Immediate membership snapshot used for the five-launch clan quota, and the ONE
   * column here that is deliberately MUTABLE: `bindOpenAttacksToClan` adopts a
   * still-live clanless launch when its attacker first joins, so pre-attacking and
   * then joining cannot reset the aggregate ceiling. Nothing that describes what
   * happened may read it — see `attackerClanId` below.
   */
  quotaClanId: uuid('quota_clan_id').references(() => clans.id),
  /**
   * Immediate identity snapshots used by battle-report tags, and immutable.
   *
   * The attacker's used to be read off `quotaClanId`, which the quota rebinds for
   * twelve hours after launch — so a raid that had already resolved with no clan
   * grew one the moment its attacker joined, and both sides' reports said the
   * attacker had flown under a tag that did not exist when they left. D114 is
   * explicit that leaving later must not rewrite a historical event; joining later
   * must not either.
   */
  attackerClanId: uuid('attacker_clan_id').references(() => clans.id),
  defenderClanId: uuid('defender_clan_id').references(() => clans.id),
  /** Mature launch snapshots used only for clan Dominion attribution. */
  attackerScoreClanId: uuid('attacker_score_clan_id').references(() => clans.id),
  defenderScoreClanId: uuid('defender_score_clan_id').references(() => clans.id),
  launchedAt: timestamp('launched_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('attack_commitments_target_idx').on(t.targetPlayerId),
  /**
   * ONE ROW PER ATTACKER PER MISSION — not one row per mission. 2026-09-20.
   *
   * An ordinary raid has exactly one attacker, so this is the same constraint it
   * has always been for every launch in the game. A clan's joint strike is one
   * mission with up to five commanders behind it, and each of them spends their
   * OWN twelve-hour bash quota against the defender: five rows, one mission.
   *
   * The two quota queries read it differently and deliberately. The personal
   * ceiling counts ROWS, so a member who sent three waves still spends one. The
   * clan ceiling counts DISTINCT MISSIONS, so a five-member strike is one attack
   * against the clan's five — not five.
   */
  uniqueIndex('attack_commitments_mission_idx').on(t.missionId, t.attackerPlayerId),
  index('attack_commitments_personal_idx')
    .on(t.attackerPlayerId, t.targetPlayerId, t.expiresAt),
  index('attack_commitments_clan_idx').on(t.quotaClanId, t.targetPlayerId, t.expiresAt),
  check('attack_commitments_window_check', sql`${t.expiresAt} > ${t.launchedAt}`),
]);

export type ClanAidStatus = 'OUTBOUND' | 'RETURNING' | 'DELIVERED' | 'RETURNED';

/** One receiver-limit reservation and the metadata needed for a safe return. */
export const clanAidCommitments = pgTable('clan_aid_commitments', {
  missionId: uuid('mission_id').primaryKey().references(() => missions.id),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  clanId: uuid('clan_id').notNull().references(() => clans.id),
  senderPlayerId: uuid('sender_player_id').notNull().references(() => players.id),
  recipientPlayerId: uuid('recipient_player_id').notNull().references(() => players.id),
  senderHomePlanetId: uuid('sender_home_planet_id').notNull().references(() => planets.id),
  value: jsonb('value').$type<Resources>().notNull(),
  returnTravelSeconds: real('return_travel_seconds').notNull(),
  status: text('status').$type<ClanAidStatus>().notNull().default('OUTBOUND'),
  committedAt: timestamp('committed_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('clan_aid_sender_home_idx').on(t.senderHomePlanetId),
  index('clan_aid_recipient_window_idx').on(t.recipientPlayerId, t.expiresAt),
  index('clan_aid_sender_idx').on(t.senderPlayerId, t.committedAt),
  check('clan_aid_status_check', sql`${t.status} IN ('OUTBOUND', 'RETURNING', 'DELIVERED', 'RETURNED')`),
  check('clan_aid_window_check', sql`${t.expiresAt} > ${t.committedAt}`),
  check('clan_aid_return_time_check', sql`${t.returnTravelSeconds} > 0`),
]);

/** Mature attacker roster frozen at launch. Player ids intentionally survive only as snapshots. */
export const clanRaidRoster = pgTable('clan_raid_roster', {
  missionId: uuid('mission_id').notNull().references(() => missions.id),
  clanId: uuid('clan_id').notNull().references(() => clans.id),
  playerId: uuid('player_id').notNull(),
  slot: integer('slot').notNull(),
}, (t) => [
  primaryKey({ columns: [t.missionId, t.playerId] }),
  uniqueIndex('clan_raid_roster_slot_idx').on(t.missionId, t.slot),
  check('clan_raid_roster_slot_check', sql`${t.slot} BETWEEN 0 AND 4`),
]);

/** A personal share, claimable after leave/disband and never leader-owned. */
export const clanLootShares = pgTable('clan_loot_shares', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  /** Immutable source snapshot. The share must outlive an idle target's reclaimed mission. */
  sourceMissionId: uuid('source_mission_id').notNull(),
  clanId: uuid('clan_id').notNull().references(() => clans.id),
  playerId: uuid('player_id').notNull().references(() => players.id),
  alloy: real('alloy').notNull().default(0),
  crystal: real('crystal').notNull().default(0),
  deuterium: real('deuterium').notNull().default(0),
  remainingAlloy: real('remaining_alloy').notNull().default(0),
  remainingCrystal: real('remaining_crystal').notNull().default(0),
  remainingDeuterium: real('remaining_deuterium').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  lastClaimedAt: timestamp('last_claimed_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('clan_loot_shares_source_player_idx').on(t.sourceMissionId, t.playerId),
  index('clan_loot_shares_player_idx').on(t.playerId, t.createdAt),
  check(
    'clan_loot_shares_remaining_check',
    sql`${t.remainingAlloy} BETWEEN 0 AND ${t.alloy}
      AND ${t.remainingCrystal} BETWEEN 0 AND ${t.crystal}
      AND ${t.remainingDeuterium} BETWEEN 0 AND ${t.deuterium}`,
  ),
]);

/** Immutable audit behind the clan ladder cache. */
export const clanScoreEvents = pgTable('clan_score_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  /** Immutable audit source. Clan score already earned never disappears on seat reclaim. */
  missionId: uuid('mission_id').notNull(),
  clanId: uuid('clan_id').notNull().references(() => clans.id),
  side: text('side').$type<'ATTACK' | 'DEFENCE'>().notNull(),
  dominionDelta: bigint('dominion_delta', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex('clan_score_events_source_idx').on(t.missionId, t.clanId, t.side),
  index('clan_score_events_clan_idx').on(t.clanId, t.createdAt),
  check('clan_score_events_side_check', sql`${t.side} IN ('ATTACK', 'DEFENCE')`),
  check(
    'clan_score_events_dominion_range_check',
    sql`${t.dominionDelta} BETWEEN -9007199254740991 AND 9007199254740991`,
  ),
]);

/**
 * Durable score journal, independent of player-facing reports and live identities.
 *
 * Reclaim deletes missions, players and their reports. These snapshot ids carry no
 * foreign keys on purpose, so an opponent's surviving ledger can still be
 * reproduced at season freeze after either seat has been reclaimed.
 */
export const dominionEvents = pgTable('dominion_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  missionId: uuid('mission_id').notNull(),
  attackerPlayerId: uuid('attacker_player_id').notNull(),
  defenderPlayerId: uuid('defender_player_id').notNull(),
  rulesetVersion: integer('ruleset_version').notNull(),
  eligible: boolean('eligible').notNull(),
  lootValue: bigint('loot_value', { mode: 'number' }),
  attackerLossValue: bigint('attacker_loss_value', { mode: 'number' }),
  defenderLossValue: bigint('defender_loss_value', { mode: 'number' }),
  rawExchange: bigint('raw_exchange', { mode: 'number' }),
  transfer: bigint('transfer', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex('dominion_events_mission_idx').on(t.missionId),
  index('dominion_events_season_idx').on(t.seasonId),
  check(
    'dominion_events_audit_check',
    sql`${t.rulesetVersion} > 0 AND (
      (${t.eligible} = false
        AND ${t.transfer} = 0
        AND ${t.lootValue} IS NULL
        AND ${t.attackerLossValue} IS NULL
        AND ${t.defenderLossValue} IS NULL
        AND ${t.rawExchange} IS NULL)
      OR (${t.eligible} = true
        AND ${t.lootValue} BETWEEN 0 AND 9007199254740991
        AND ${t.attackerLossValue} BETWEEN 0 AND 9007199254740991
        AND ${t.defenderLossValue} BETWEEN 0 AND 9007199254740991
        AND ${t.rawExchange} BETWEEN -9007199254740991 AND 9007199254740991
        AND ${t.transfer} BETWEEN -9007199254740991 AND 9007199254740991
        AND ${t.rawExchange} = ${t.lootValue} + ${t.defenderLossValue} - ${t.attackerLossValue}
        AND (${t.rulesetVersion} < 7 OR ${t.rawExchange} = ${t.transfer}))
    )`,
  ),
]);

/** A strategic asset belongs to its current planet and transfers with it. D97. */
export const strategicAssets = pgTable('strategic_assets', {
  id: uuid('id').primaryKey().defaultRandom(),
  planetId: uuid('planet_id').notNull().references(() => planets.id),
  /** `DEATH_STAR` or `INTERCEPTOR`: one lifecycle, two kinds of strategic hardware. T10. */
  type: text('type').notNull().default('DEATH_STAR'),
  status: strategicAssetStatus('status').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  readyAt: timestamp('ready_at', { withTimezone: true }),
  remainingSeconds: integer('remaining_seconds'),
  missionId: uuid('mission_id').references(() => missions.id),
}, (t) => [
  /**
   * PLAIN, NOT UNIQUE, SINCE T11.
   *
   * This was a partial UNIQUE index enforcing one live asset per world — belt and
   * braces beside the count check in `buildDeathStar`. A commander may now keep two
   * weapons and, separately, two interception charges, and Postgres cannot express
   * "at most two" as a unique index. The guard is the PLANET ROW LOCK, which every
   * one of these paths already takes through `loadLocked` before it counts: the
   * count-then-insert is serialised by it, so concurrent requests cannot pass the
   * per-type caps.
   */
  index('strategic_assets_planet_active_idx').on(t.planetId, t.status),
  index('strategic_assets_mission_idx').on(t.missionId),
  check('strategic_assets_type_check', sql`${t.type} IN ('DEATH_STAR', 'INTERCEPTOR', 'RADIATION_BOMB_L1', 'RADIATION_BOMB_L2', 'RADIATION_BOMB_L3')`),
  uniqueIndex('strategic_assets_bomb_slot_idx').on(t.planetId, t.type)
    .where(sql`${t.type} IN ('RADIATION_BOMB_L1', 'RADIATION_BOMB_L2', 'RADIATION_BOMB_L3') AND ${t.status} IN ('BUILDING', 'PAUSED', 'READY', 'LAUNCHED')`),
]);

/** `MOON` (Ay S8, V29): a Common moon built on the CONSTRUCTION line; its subject is the rarity. */
export type BuildOrderKind = 'BUILDING' | 'HULL' | 'INSTRUMENT' | 'SATELLITE' | 'RESEARCH' | 'REPAIR' | 'MOON';
export type BuildOrderStatus = 'BUILDING' | 'COMPLETED' | 'CANCELLED' | 'FAILED';

/**
 * One committed ordinary build. D4.
 *
 * The row stores work, not its outcome: the building level, unit stack or research
 * row is written only when `readyAt` arrives. `slot` is deliberately constrained
 * in the database. Together with the partial unique index it makes a queue deeper
 * than `BUILD.queueDepth` impossible even if a future caller forgets the service
 * guard.
 */
export const buildOrders = pgTable('build_orders', {
  id: uuid('id').primaryKey().defaultRandom(),
  analyticsAttemptId: uuid('analytics_attempt_id'),
  /** Acceptance is immutable; startedAt belongs to the mutable queue schedule. Historical rows stay unknown. */
  orderedAt: timestamp('ordered_at', { withTimezone: true }),
  origin: text('origin').$type<'legacy_unknown' | 'manual_http' | 'internal'>().notNull().default('legacy_unknown'),
  actorAccountId: uuid('actor_account_id').references(() => accounts.id, { onDelete: 'set null' }),
  actorPlayerId: uuid('actor_player_id'), actorSeasonId: uuid('actor_season_id'),
  analyticsVisitHash: text('analytics_visit_hash'),
  planetId: uuid('planet_id').notNull().references(() => planets.id),
  queue: text('queue').$type<BuildQueueId>().notNull(),
  slot: integer('slot').notNull(),
  kind: text('kind').$type<BuildOrderKind>().notNull(),
  subject: text('subject').notNull(),
  count: integer('count').notNull().default(1),
  status: text('status').$type<BuildOrderStatus>().notNull().default('BUILDING'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  readyAt: timestamp('ready_at', { withTimezone: true }).notNull(),
  /** Full work duration; later orders can be re-timed after a cancellation. */
  remainingSeconds: integer('remaining_seconds').notNull(),
  /** Still Wealth while committed; returned in full only when the system abandons it. */
  cost: jsonb('cost').$type<Resources>().notNull(),
}, (t) => [
  index('build_orders_analytics_order_idx').on(t.orderedAt).where(sql`${t.origin} = 'manual_http' AND ${t.analyticsVisitHash} IS NOT NULL`),
  index('build_orders_analytics_visit_idx').on(t.analyticsVisitHash).where(sql`${t.analyticsVisitHash} IS NOT NULL`),
  uniqueIndex('build_orders_planet_queue_slot_active_idx')
    .on(t.planetId, t.queue, t.slot)
    .where(sql`${t.status} = 'BUILDING'`),
  index('build_orders_planet_status_idx').on(t.planetId, t.status),
  check('build_orders_queue_check', sql`${t.queue} IN ('CONSTRUCTION', 'YARD', 'REPAIR')`),
  check(
    'build_orders_kind_check',
    sql`${t.kind} IN ('BUILDING', 'HULL', 'INSTRUMENT', 'SATELLITE', 'RESEARCH', 'REPAIR', 'MOON')`,
  ),
  check(
    'build_orders_status_check',
    sql`${t.status} IN ('BUILDING', 'COMPLETED', 'CANCELLED', 'FAILED')`,
  ),
  check('build_orders_slot_check', sql`${t.slot} BETWEEN 0 AND 2`),
  check('build_orders_count_check', sql`${t.count} > 0`),
  check('build_orders_remaining_check', sql`${t.remainingSeconds} >= 0`),
]);

/**
 * THE REPAIR STATION'S DOCK. Kalıcı gemi hasarı, owner decision 2026-09-29 (`plan.md`).
 *
 * One row per landing's worth of equally damaged ships of one hull, above the owner's
 * twenty percent. The SHIPS are in `units` at `dock:<id>`, and that row is the only
 * record of how many there are and whose they are: this one says how damaged they are
 * and which repair order, if any, is working on them. So a capture that hands a world's
 * `units` to a new commander, or a transfer that moves the world to another season, has
 * nothing here to keep in step.
 *
 * A REPAIR IS RUNNING EXACTLY WHILE `repair_order_id` NAMES A `BUILDING` ORDER. It is not
 * a status of its own: a cancellation, an abandonment or a secession that settles the
 * order returns every lot on it to waiting, with nothing else to remember.
 */
export const shipDamageLots = pgTable('ship_damage_lots', {
  id: uuid('id').primaryKey().defaultRandom(),
  planetId: uuid('planet_id').notNull().references(() => planets.id),
  hull: text('hull').$type<HullId>().notNull(),
  damageBp: integer('damage_bp').notNull(),
  /** Zero for legacy landings; HP ships carry their exact fraction into the dock. */
  remainderBp: doublePrecision('remainder_bp').notNull().default(0),
  repairOrderId: uuid('repair_order_id').references(() => buildOrders.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  index('ship_damage_lots_planet_idx').on(t.planetId),
  index('ship_damage_lots_repair_order_idx').on(t.repairOrderId),
  /** At or under the line a ship is patched on landing; at a full hull it is gone. */
  check('ship_damage_lots_damage_check', sql`${t.damageBp} BETWEEN 0 AND 9999
    AND (${t.damageBp} > 0 OR ${t.remainderBp} > 0)
    AND ${t.remainderBp} >= 0 AND ${t.remainderBp} < 1`),
]);

/**
 * A RADIATION SOURCE. Owner decisions K3 · K4, 2026-09-29 (`plan.md` F9).
 *
 * A sphere that doses every ship flying through it (EMIT) or cancels every cloud inside
 * it (SHELTER), live from `active_from` until `active_until`. The dose itself is
 * `packages/rules/src/radiation.ts`; this row is only its data.
 *
 * NEVER DELETED IN A LIVE SEASON, ONLY ENDED. A flight settles over its whole path at
 * its arrival, so a cloud that stood while the ships flew through it must still be
 * read after it is gone. Ending one writes `active_until`.
 *
 * THE POSITION IS STORED, NOT LOOKED UP. A `PLANET` source is placed on a world's
 * centre when it is made and stays there (plan §3.5.8); `anchor_id` names the world
 * for the operator and is deliberately not a foreign key, so the world can be reset or
 * moved without the source vanishing from under a flight that already crossed it.
 *
 * v1: made only by the operator's CLI, for tests. No live season has one (K4).
 */
export const radiationSources = pgTable('radiation_sources', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  anchorKind: text('anchor_kind').$type<'ZONE' | 'PLANET'>().notNull(),
  anchorId: uuid('anchor_id'),
  x: doublePrecision('x').notNull(),
  y: doublePrecision('y').notNull(),
  z: doublePrecision('z').notNull(),
  radius: doublePrecision('radius').notNull(),
  intensityPctPerMinute: doublePrecision('intensity_pct_per_minute').notNull(),
  mode: text('mode').$type<'EMIT' | 'SHELTER'>().notNull(),
  activeFrom: timestamp('active_from', { withTimezone: true }).notNull(),
  activeUntil: timestamp('active_until', { withTimezone: true }),
  label: text('label').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('radiation_sources_season_idx').on(t.seasonId),
  check('radiation_sources_radius_check', sql`${t.radius} > 0`),
  check('radiation_sources_intensity_check', sql`${t.intensityPctPerMinute} >= 0`),
  check('radiation_sources_mode_check', sql`${t.mode} IN ('EMIT', 'SHELTER')`),
  check('radiation_sources_anchor_check', sql`(${t.anchorKind} = 'ZONE' AND ${t.anchorId} IS NULL)
    OR (${t.anchorKind} = 'PLANET' AND ${t.anchorId} IS NOT NULL)`),
]);

/**
 * An outside-galaxy target, never a synthetic planet. New-season preparation
 * supplies its balance values explicitly; these tables do not activate a ruleset.
 * The generation identifies the current holding/empty period for stale events.
 */
export const monuments = pgTable('monuments', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  ordinal: integer('ordinal').notNull(),
  /** Existing live targets retain their rules until the explicit idle-season adoption. */
  difficulty: text('difficulty').$type<MonumentDifficulty>().notNull().default('LEGACY'),
  x: doublePrecision('x').notNull(),
  y: doublePrecision('y').notNull(),
  z: doublePrecision('z').notNull(),
  capacity: integer('capacity').notNull(),
  productionPerMinute: doublePrecision('production_per_minute').notNull(),
  controllerPlayerId: uuid('controller_player_id').references(() => players.id),
  controllerClanId: uuid('controller_clan_id').references(() => clans.id),
  /** Neutral ships are not player lots and never die of environmental radiation. */
  garrison: jsonb('garrison').$type<Fleet>().notNull().default({}),
  /** Explicit new-season configuration; never inferred from a depleted live roster. */
  garrisonTemplate: jsonb('garrison_template').$type<Fleet>().notNull().default({}),
  garrisonTech: jsonb('garrison_tech').$type<TechLevels>().notNull().default({}),
  garrisonDamage: jsonb('garrison_damage').$type<HpDamageLot[]>().notNull().default([]),
  settledAt: timestamp('settled_at', { withTimezone: true }).notNull(),
  emptySince: timestamp('empty_since', { withTimezone: true }),
  generation: integer('generation').notNull().default(0),
}, (t) => [
  uniqueIndex('monuments_season_ordinal_idx').on(t.seasonId, t.ordinal),
  uniqueIndex('monuments_id_season_idx').on(t.id, t.seasonId),
  index('monuments_controller_player_idx').on(t.controllerPlayerId),
  index('monuments_controller_clan_idx').on(t.controllerClanId),
  check('monuments_ordinal_check', sql`${t.ordinal} BETWEEN 1 AND 8`),
  check('monuments_difficulty_check', sql`${t.difficulty} IN ('LEGACY', 'EASY', 'HARD')`),
  check('monuments_amounts_check', sql`${t.capacity} > 0 AND ${t.generation} >= 0
    AND ${t.productionPerMinute} >= 0 AND ${t.productionPerMinute} < 'Infinity'::float8`),
  check('monuments_position_check', sql`${t.x} > '-Infinity'::float8 AND ${t.x} < 'Infinity'::float8
    AND ${t.y} > '-Infinity'::float8 AND ${t.y} < 'Infinity'::float8
    AND ${t.z} > '-Infinity'::float8 AND ${t.z} < 'Infinity'::float8`),
  check('monuments_controller_check', sql`${t.controllerPlayerId} IS NULL OR ${t.controllerClanId} IS NULL`),
]);

/**
 * Historical HP clouds, deliberately separate from percentage sources. Anchor IDs
 * are snapshots without a target FK: deleting/reclaiming a target cannot erase a
 * cloud that a still-unsettled flight already crossed. End a window, never reprice it.
 */
export const hpRadiationSources = pgTable('hp_radiation_sources', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  anchorKind: text('anchor_kind').$type<'ZONE' | 'PLANET' | 'MONUMENT'>().notNull(),
  anchorId: uuid('anchor_id'),
  /** Ay S45: a PLANET-anchored source wears the planet's ships or, as MOON, only its moon's. */
  body: text('body').$type<WorldBody>().notNull().default('PLANET'),
  x: doublePrecision('x').notNull(),
  y: doublePrecision('y').notNull(),
  z: doublePrecision('z').notNull(),
  radius: doublePrecision('radius').notNull(),
  intensityHpPerMinute: doublePrecision('intensity_hp_per_minute').notNull(),
  /** Source level is explicit; historical rates and extra emitters need no rate guessing. */
  radiationLevel: integer('radiation_level').$type<1 | 2 | 3>(),
  /** NPC immunity applies to authored environmental sources, never to bomb hits. */
  origin: text('origin').$type<'ENVIRONMENT' | 'BOMB'>().notNull().default('ENVIRONMENT'),
  /** Keep the physical dose history if account deletion removes its terminal flight. */
  bombFlightId: uuid('bomb_flight_id').references((): AnyPgColumn => radiationBombFlights.id, { onDelete: 'set null' }),
  mode: text('mode').$type<'EMIT' | 'SHELTER'>().notNull(),
  activeFrom: timestamp('active_from', { withTimezone: true }).notNull(),
  activeUntil: timestamp('active_until', { withTimezone: true }),
  label: text('label').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('hp_radiation_sources_season_time_idx').on(t.seasonId, t.activeFrom, t.activeUntil),
  index('hp_radiation_sources_environment_time_idx').on(t.seasonId, t.activeFrom, t.activeUntil)
    .where(sql`${t.origin} = 'ENVIRONMENT'`),
  index('hp_radiation_sources_target_time_idx').on(t.seasonId, t.anchorKind, t.anchorId, t.activeFrom, t.activeUntil),
  uniqueIndex('hp_radiation_sources_bomb_flight_idx').on(t.bombFlightId),
  check('hp_radiation_sources_amounts_check', sql`${t.radius} > 0 AND ${t.radius} < 'Infinity'::float8
    AND ${t.intensityHpPerMinute} >= 0 AND ${t.intensityHpPerMinute} < 'Infinity'::float8`),
  check('hp_radiation_sources_position_check', sql`${t.x} > '-Infinity'::float8 AND ${t.x} < 'Infinity'::float8
    AND ${t.y} > '-Infinity'::float8 AND ${t.y} < 'Infinity'::float8
    AND ${t.z} > '-Infinity'::float8 AND ${t.z} < 'Infinity'::float8`),
  check('hp_radiation_sources_mode_check', sql`${t.mode} IN ('EMIT', 'SHELTER')`),
  check('hp_radiation_sources_level_check', sql`${t.radiationLevel} IS NULL OR (${t.radiationLevel} IN (1, 2, 3) AND ${t.mode} = 'EMIT')`),
  check('hp_radiation_sources_origin_check', sql`(${t.origin} = 'ENVIRONMENT' AND ${t.bombFlightId} IS NULL)
    OR (${t.origin} = 'BOMB' AND ${t.mode} = 'EMIT' AND ${t.radiationLevel} IS NOT NULL AND ${t.anchorKind} <> 'ZONE' AND ${t.activeUntil} IS NOT NULL)`),
  check('hp_radiation_sources_body_check', sql`${t.body} = 'PLANET' OR (${t.body} = 'MOON' AND ${t.anchorKind} = 'PLANET')`),
  check('hp_radiation_sources_anchor_check', sql`(${t.anchorKind} = 'ZONE' AND ${t.anchorId} IS NULL)
    OR (${t.anchorKind} IN ('PLANET', 'MONUMENT') AND ${t.anchorId} IS NOT NULL)`),
  check('hp_radiation_sources_window_check', sql`${t.activeUntil} IS NULL OR ${t.activeUntil} >= ${t.activeFrom}`),
]);

export interface RadiationBombInterception {
  defenderPlayerId: string;
  trigger: 'RADAR' | 'TELESCOPE';
  launchAt: string;
  impactAt: string;
  launchPosition: Vec3;
  weaponPosition: Vec3;
  collisionPosition: Vec3;
}

/** A bomb can target a real planet or monument without changing ordinary mission FKs. */
export const radiationBombFlights = pgTable('radiation_bomb_flights', {
  id: uuid('id').primaryKey().defaultRandom(),
  assetId: uuid('asset_id').notNull().references(() => strategicAssets.id),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  ownerPlayerId: uuid('owner_player_id').notNull().references(() => players.id),
  originPlanetId: uuid('origin_planet_id').notNull().references(() => planets.id),
  targetKind: text('target_kind').$type<'PLANET' | 'MONUMENT'>().notNull(),
  /** Ay S45: a bomb on a world hits its planet or its moon, never both. */
  targetBody: text('target_body').$type<WorldBody>().notNull().default('PLANET'),
  targetPlanetId: uuid('target_planet_id').references(() => planets.id),
  targetMonumentId: uuid('target_monument_id').references(() => monuments.id),
  level: integer('level').$type<RadiationBombLevel>().notNull(),
  status: text('status').$type<'OUTBOUND' | 'HIT' | 'INTERCEPTED' | 'INEFFECTIVE'>().notNull().default('OUTBOUND'),
  departAt: timestamp('depart_at', { withTimezone: true }).notNull(),
  arriveAt: timestamp('arrive_at', { withTimezone: true }).notNull(),
  originPosition: jsonb('origin_position').$type<Vec3>().notNull(),
  targetPosition: jsonb('target_position').$type<Vec3>().notNull(),
  chargeId: uuid('charge_id').references(() => strategicAssets.id),
  interception: jsonb('interception').$type<RadiationBombInterception>(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('radiation_bomb_flights_owner_idx').on(t.ownerPlayerId),
  uniqueIndex('radiation_bomb_flights_asset_idx').on(t.assetId),
  uniqueIndex('radiation_bomb_flights_charge_idx').on(t.chargeId),
  index('radiation_bomb_flights_origin_status_idx').on(t.originPlanetId, t.status),
  index('radiation_bomb_flights_target_status_idx').on(t.targetPlanetId, t.status),
  index('radiation_bomb_flights_season_status_idx').on(t.seasonId, t.status),
  check('radiation_bomb_flights_level_check', sql`${t.level} IN (1, 2, 3)`),
  check('radiation_bomb_flights_target_check', sql`(${t.targetKind} = 'PLANET' AND ${t.targetPlanetId} IS NOT NULL AND ${t.targetMonumentId} IS NULL)
    OR (${t.targetKind} = 'MONUMENT' AND ${t.targetMonumentId} IS NOT NULL AND ${t.targetPlanetId} IS NULL)`),
  check('radiation_bomb_flights_body_check', sql`${t.targetBody} = 'PLANET' OR (${t.targetBody} = 'MOON' AND ${t.targetKind} = 'PLANET')`),
  check('radiation_bomb_flights_status_check', sql`${t.status} IN ('OUTBOUND', 'HIT', 'INTERCEPTED', 'INEFFECTIVE')`),
  check('radiation_bomb_flights_window_check', sql`${t.arriveAt} > ${t.departAt}`),
  check('radiation_bomb_flights_resolution_check', sql`(${t.status} = 'OUTBOUND' AND ${t.resolvedAt} IS NULL)
    OR (${t.status} <> 'OUTBOUND' AND ${t.resolvedAt} IS NOT NULL)`),
  check('radiation_bomb_flights_interception_check', sql`(${t.status} = 'INTERCEPTED' AND ${t.chargeId} IS NOT NULL AND ${t.interception} IS NOT NULL)
    OR (${t.status} <> 'INTERCEPTED' AND ${t.chargeId} IS NULL AND ${t.interception} IS NULL)`),
]);

/** A probe holds only an undelivered arrival snapshot, never an ordinary fleet. */
export const monumentProbes = pgTable('monument_probes', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  monumentId: uuid('monument_id').notNull(),
  playerId: uuid('player_id').notNull().references(() => players.id),
  originPlanetId: uuid('origin_planet_id').notNull().references(() => planets.id),
  status: text('status').$type<'OUTBOUND' | 'RETURNING' | 'HOME' | 'LOST' | 'CANCELLED'>().notNull().default('OUTBOUND'),
  outboundRoute: jsonb('outbound_route').$type<Segment[]>().notNull(),
  returnRoute: jsonb('return_route').$type<Segment[]>(),
  departAt: timestamp('depart_at', { withTimezone: true }).notNull(),
  arriveAt: timestamp('arrive_at', { withTimezone: true }).notNull(),
  homeAt: timestamp('home_at', { withTimezone: true }),
  snapshotFleet: jsonb('snapshot_fleet').$type<Fleet>(),
  observedAt: timestamp('observed_at', { withTimezone: true }),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
}, (t) => [
  foreignKey({ name: 'monument_probes_target_season_fk', columns: [t.monumentId, t.seasonId],
    foreignColumns: [monuments.id, monuments.seasonId] }).onDelete('cascade'),
  index('monument_probes_target_arrival_idx').on(t.monumentId, t.status, t.arriveAt),
  index('monument_probes_player_idx').on(t.playerId, t.status),
  index('monument_probes_origin_idx').on(t.originPlanetId),
  check('monument_probes_status_check', sql`${t.status} IN ('OUTBOUND', 'RETURNING', 'HOME', 'LOST', 'CANCELLED')`),
  check('monument_probes_clock_check', sql`${t.arriveAt} >= ${t.departAt}
    AND (${t.homeAt} IS NULL OR ${t.homeAt} >= ${t.arriveAt})`),
  check('monument_probes_snapshot_check', sql`CASE
    WHEN ${t.status} IN ('OUTBOUND', 'LOST', 'CANCELLED') THEN ${t.snapshotFleet} IS NULL AND ${t.observedAt} IS NULL AND ${t.deliveredAt} IS NULL
    WHEN ${t.status} = 'RETURNING' THEN ${t.snapshotFleet} IS NOT NULL AND ${t.observedAt} IS NOT NULL AND ${t.homeAt} IS NOT NULL AND ${t.returnRoute} IS NOT NULL AND ${t.deliveredAt} IS NULL
    WHEN ${t.status} = 'HOME' THEN ${t.snapshotFleet} IS NOT NULL AND ${t.observedAt} IS NOT NULL AND ${t.deliveredAt} IS NOT NULL
    ELSE false END`),
]);

export type MonumentWaveStatus = 'OUTBOUND' | 'HOLD' | 'RETURNING' | 'HOME' | 'LOST';
export type MonumentReturnReason = 'RECALLED' | 'CAPACITY' | 'MEMBERSHIP' | 'CONTROL_CHANGED' | 'DEFEAT' | 'WORLD_CHANGED' | 'FREEZE';

/**
 * Owned ships remain in the origin's personal hangar under `unitLocation`; the
 * wave supplies their actual mission/target/path. `sentFleet` is a launch snapshot,
 * not the live roster. A partial return names the root so it keeps one launch bay.
 * Origin changes must reanchor units and this row before deleting the old world.
 */
export const monumentWaves = pgTable('monument_waves', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...dispatchProvenanceColumns(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  monumentId: uuid('monument_id').notNull(),
  playerId: uuid('player_id').notNull().references(() => players.id),
  originPlanetId: uuid('origin_planet_id').notNull().references(() => planets.id),
  rootWaveId: uuid('root_wave_id').references((): AnyPgColumn => monumentWaves.id, { onDelete: 'cascade' }),
  /** Historical provenance for a joint-operation → HOLD handoff. */
  jointContributionId: uuid('joint_contribution_id'),
  /** Only explicitly prepared waves with this common ID arrive as one attack. */
  jointOperationId: uuid('joint_operation_id'),
  unitLocation: text('unit_location').notNull(),
  purpose: text('purpose').$type<'ATTACK' | 'REINFORCE'>().notNull(),
  sentFleet: jsonb('sent_fleet').$type<Fleet>().notNull(),
  tech: jsonb('tech').$type<TechLevels>().notNull(),
  route: jsonb('route').$type<Segment[]>().notNull(),
  reservedBulk: integer('reserved_bulk').notNull().default(0),
  fuelPaid: doublePrecision('fuel_paid').notNull(),
  /** Honor fuel surcharge percentage frozen at launch (0 or 25) so return pricing matches escrow. */
  fuelPct: integer('fuel_pct').notNull().default(0),
  status: text('status').$type<MonumentWaveStatus>().notNull().default('OUTBOUND'),
  returnReason: text('return_reason').$type<MonumentReturnReason>(),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull(),
  arriveAt: timestamp('arrive_at', { withTimezone: true }),
  heldAt: timestamp('held_at', { withTimezone: true }),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  radiationSettledAt: timestamp('radiation_settled_at', { withTimezone: true }).notNull(),
  generation: integer('generation').notNull().default(0),
  /**
   * CAPSULES PRESSED ONTO THIS WAVE AT LAUNCH (owner, 2026-12-02). They veil it until it first stands at the
   * monument (`heldAt`); a partial recall's fragment inherits them, as a turned raid keeps its own.
   */
  appliedCapsules: jsonb('applied_capsules').$type<AppliedCapsule[]>().notNull().default(sql`'[]'::jsonb`),
}, (t) => [
  index('monument_waves_analytics_order_idx').on(t.orderedAt).where(sql`${t.commandSource} = 'manual_http' AND ${t.analyticsVisitHash} IS NOT NULL`),
  index('monument_waves_analytics_visit_idx').on(t.analyticsVisitHash).where(sql`${t.analyticsVisitHash} IS NOT NULL`),
  foreignKey({
    name: 'monument_waves_target_season_fk',
    columns: [t.monumentId, t.seasonId],
    foreignColumns: [monuments.id, monuments.seasonId],
  }).onDelete('cascade'),
  uniqueIndex('monument_waves_unit_location_idx').on(t.unitLocation),
  index('monument_waves_target_status_idx').on(t.monumentId, t.status),
  index('monument_waves_player_status_idx').on(t.playerId, t.status),
  index('monument_waves_origin_status_idx').on(t.originPlanetId, t.status),
  index('monument_waves_root_idx').on(t.rootWaveId),
  index('monument_waves_joint_idx').on(t.jointOperationId, t.status),
  check('monument_waves_location_check', sql`${t.unitLocation} = 'monument:' || ${t.id}::text`),
  check('monument_waves_purpose_check', sql`${t.purpose} IN ('ATTACK', 'REINFORCE')`),
  check('monument_waves_status_check', sql`${t.status} IN ('OUTBOUND', 'HOLD', 'RETURNING', 'HOME', 'LOST')`),
  check('monument_waves_reason_check', sql`${t.returnReason} IS NULL OR ${t.returnReason}
    IN ('RECALLED', 'CAPACITY', 'MEMBERSHIP', 'CONTROL_CHANGED', 'DEFEAT', 'WORLD_CHANGED', 'FREEZE')`),
  check('monument_waves_amounts_check', sql`${t.reservedBulk} >= 0 AND ${t.generation} >= 0
    AND ${t.fuelPaid} >= 0 AND ${t.fuelPaid} < 'Infinity'::float8`),
  check('monument_waves_lifecycle_check', sql`(${t.status} <> 'HOLD' OR ${t.heldAt} IS NOT NULL)
    AND (${t.status} NOT IN ('OUTBOUND', 'RETURNING') OR ${t.arriveAt} IS NOT NULL)
    AND (${t.status} <> 'RETURNING' OR ${t.returnReason} IS NOT NULL)
    AND (${t.status} NOT IN ('HOME', 'LOST') OR ${t.resolvedAt} IS NOT NULL)
    AND (${t.arriveAt} IS NULL OR ${t.arriveAt} >= ${t.sentAt})
    AND (${t.heldAt} IS NULL OR ${t.heldAt} >= ${t.sentAt})
    AND ${t.radiationSettledAt} >= ${t.sentAt}`),
]);

/**
 * Physical health/cargo manifest of identical ships in an owned wave. The live
 * population remains in `units`; services must verify its sum against these
 * cohort counts before any settlement/transfer. Ownership and research live once,
 * on the wave. Different health/fill cohorts retain independent identities.
 */
export const monumentShipLots = pgTable('monument_ship_lots', {
  id: uuid('id').primaryKey().defaultRandom(),
  waveId: uuid('wave_id').notNull().references(() => monumentWaves.id, { onDelete: 'cascade' }),
  hull: text('hull').$type<MobileHullId>().notNull(),
  count: integer('count').notNull(),
  damageBp: integer('damage_bp').notNull(),
  remainderBp: doublePrecision('remainder_bp').notNull(),
  deuterium: doublePrecision('deuterium').notNull(),
  returnFuelReserve: doublePrecision('return_fuel_reserve').notNull().default(0),
  fuelRefund: doublePrecision('fuel_refund').notNull().default(0),
}, (t) => [
  index('monument_ship_lots_wave_idx').on(t.waveId),
  check('monument_ship_lots_count_check', sql`${t.count} > 0`),
  check('monument_ship_lots_fuel_check', sql`${t.returnFuelReserve} >= 0 AND ${t.returnFuelReserve} < 'Infinity'::float8
    AND ${t.fuelRefund} >= 0 AND ${t.fuelRefund} < 'Infinity'::float8`),
  check('monument_ship_lots_damage_check', sql`${t.damageBp} BETWEEN 0 AND 9999
    AND ${t.remainderBp} >= 0 AND ${t.remainderBp} < 1`),
  check('monument_ship_lots_cargo_check', sql`${t.deuterium} >= 0 AND ${t.deuterium} < 'Infinity'::float8
    AND (${t.deuterium} = 0 OR ${t.hull} IN ('COURIER', 'WAYFARER', 'ATLAS', 'ARGOSY'))`),
  check('monument_ship_lots_hull_check', sql`${t.hull} IN ('DART', 'PIKE', 'RAMPART', 'WARDEN', 'COURIER',
    'VIPER', 'TALON', 'STRONGHOLD', 'SENTINEL', 'WAYFARER', 'TEMPEST', 'BALLISTA', 'LEVIATHAN',
    'PRAETORIAN', 'ATLAS', 'NULLIFIER', 'GARBAGE_COLLECTOR', 'CATACLYSM', 'CORSAIR', 'CITADEL', 'PALADIN', 'ARGOSY')`),
]);

/** Immutable target/identity snapshots survive world, wave and commander cleanup. */
export const monumentBattles = pgTable('monument_battles', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  monumentId: uuid('monument_id').notNull(),
  monumentOrdinal: integer('monument_ordinal').notNull(),
  monumentPosition: jsonb('monument_position').$type<Vec3>().notNull(),
  triggerWaveId: uuid('trigger_wave_id').notNull(),
  attackerFleet: jsonb('attacker_fleet').$type<Fleet>().notNull(),
  defenderFleet: jsonb('defender_fleet').$type<Fleet>().notNull(),
  attackerSurvivors: jsonb('attacker_survivors').$type<Fleet>().notNull(),
  defenderSurvivors: jsonb('defender_survivors').$type<Fleet>().notNull(),
  grade: text('grade').$type<Grade>().notNull(),
  rounds: jsonb('rounds').$type<CombatRound[]>().notNull(),
  control: text('control').$type<'ATTACKER' | 'DEFENDER' | 'EMPTY'>().notNull(),
  lootDeuterium: doublePrecision('loot_deuterium').notNull(),
  lootValue: bigint('loot_value', { mode: 'number' }).notNull(),
  attackerLossValue: bigint('attacker_loss_value', { mode: 'number' }).notNull(),
  defenderLossValue: bigint('defender_loss_value', { mode: 'number' }).notNull(),
  rulesetVersion: integer('ruleset_version').notNull(),
  eligible: boolean('eligible').notNull(),
  rawExchange: bigint('raw_exchange', { mode: 'number' }).notNull(),
  transfer: bigint('transfer', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex('monument_battles_trigger_idx').on(t.triggerWaveId),
  index('monument_battles_season_time_idx').on(t.seasonId, t.createdAt),
  check('monument_battles_control_check', sql`${t.control} IN ('ATTACKER', 'DEFENDER', 'EMPTY')`),
  check('monument_battles_amounts_check', sql`${t.lootDeuterium} >= 0 AND ${t.lootDeuterium} < 'Infinity'::float8
    AND ${t.lootValue} BETWEEN 0 AND 9007199254740991
    AND ${t.attackerLossValue} BETWEEN 0 AND 9007199254740991
    AND ${t.defenderLossValue} BETWEEN 0 AND 9007199254740991
    AND ${t.rulesetVersion} > 0 AND ${t.transfer} BETWEEN -9007199254740991 AND 9007199254740991
    AND ${t.rawExchange} BETWEEN -9007199254740991 AND 9007199254740991
    AND ((${t.eligible} = false AND ${t.transfer} = 0 AND ${t.rawExchange} = 0)
      OR (${t.eligible} = true AND ${t.rawExchange} = ${t.lootValue} + ${t.defenderLossValue} - ${t.attackerLossValue}
        AND (${t.rulesetVersion} < 7 OR ${t.rawExchange} = ${t.transfer})))`),
]);

/** Personal report and integer journal; player/clan/wave IDs deliberately have no live FK. */
export const monumentBattleParticipants = pgTable('monument_battle_participants', {
  battleId: uuid('battle_id').notNull().references(() => monumentBattles.id, { onDelete: 'cascade' }),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  playerId: uuid('player_id').notNull(),
  /** Immutable identity shown in the participant's own report after cleanup. */
  commanderName: text('commander_name').notNull().default('Unknown commander'),
  clanName: text('clan_name'),
  clanTag: text('clan_tag'),
  clanId: uuid('clan_id'),
  side: text('side').$type<'ATTACK' | 'DEFENCE'>().notNull(),
  waveIds: jsonb('wave_ids').$type<string[]>().notNull(),
  fleet: jsonb('fleet').$type<Fleet>().notNull(),
  survivors: jsonb('survivors').$type<Fleet>().notNull(),
  losses: jsonb('losses').$type<Fleet>().notNull(),
  damage: jsonb('damage').$type<HpDamageLot[]>().notNull(),
  lootDeuterium: doublePrecision('loot_deuterium').notNull(),
  dominionDelta: bigint('dominion_delta', { mode: 'number' }).notNull(),
  /** The commander ship that escorted this commander's wave (Y9); it lends a bonus and is never hit. */
  admiral: jsonb('admiral').$type<AdmiralSnapshot>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.battleId, t.playerId, t.side] }),
  index('monument_participants_season_idx').on(t.seasonId),
  index('monument_participants_player_time_idx').on(t.playerId, t.createdAt),
  check('monument_participants_side_check', sql`${t.side} IN ('ATTACK', 'DEFENCE')`),
  check('monument_participants_amounts_check', sql`${t.dominionDelta} BETWEEN -9007199254740991 AND 9007199254740991
    AND ${t.lootDeuterium} >= 0 AND ${t.lootDeuterium} < 'Infinity'::float8`),
]);

/**
 * Commander-wide research work.
 *
 * A planet only funds the order; it does not own the lane or the result. Keeping
 * this separate from `build_orders` prevents a colony from granting extra
 * research throughput and prevents construction from blocking research (or the
 * reverse). The player row is the queue's serialisation lock.
 */
export const researchOrders = pgTable('research_orders', {
  id: uuid('id').primaryKey().defaultRandom(),
  analyticsAttemptId: uuid('analytics_attempt_id'),
  orderedAt: timestamp('ordered_at', { withTimezone: true }),
  origin: text('origin').$type<'legacy_unknown' | 'manual_http' | 'internal'>().notNull().default('legacy_unknown'),
  actorAccountId: uuid('actor_account_id').references(() => accounts.id, { onDelete: 'set null' }),
  actorPlayerId: uuid('actor_player_id'), actorSeasonId: uuid('actor_season_id'),
  analyticsVisitHash: text('analytics_visit_hash'),
  playerId: uuid('player_id').notNull().references(() => players.id),
  fundingPlanetId: uuid('funding_planet_id').notNull().references(() => planets.id),
  slot: integer('slot').notNull(),
  projectId: text('project_id').$type<ResearchProjectId>().notNull(),
  /** Target ladder level, mirroring `player_research.level`. */
  level: integer('level').notNull(),
  status: text('status').$type<BuildOrderStatus>().notNull().default('BUILDING'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  readyAt: timestamp('ready_at', { withTimezone: true }).notNull(),
  remainingSeconds: integer('remaining_seconds').notNull(),
  cost: jsonb('cost').$type<Resources>().notNull(),
}, (t) => [
  index('research_orders_analytics_order_idx').on(t.orderedAt).where(sql`${t.origin} = 'manual_http' AND ${t.analyticsVisitHash} IS NOT NULL`),
  index('research_orders_analytics_visit_idx').on(t.analyticsVisitHash).where(sql`${t.analyticsVisitHash} IS NOT NULL`),
  uniqueIndex('research_orders_player_slot_active_idx')
    .on(t.playerId, t.slot)
    .where(sql`${t.status} = 'BUILDING'`),
  index('research_orders_player_status_idx').on(t.playerId, t.status),
  index('research_orders_funding_planet_idx').on(t.fundingPlanetId),
  check(
    'research_orders_status_check',
    sql`${t.status} IN ('BUILDING', 'COMPLETED', 'CANCELLED', 'FAILED')`,
  ),
  check('research_orders_slot_check', sql`${t.slot} BETWEEN 0 AND 2`),
  check('research_orders_level_check', sql`${t.level} > 0`),
  check('research_orders_remaining_check', sql`${t.remainingSeconds} >= 0`),
]);

/**
 * THE HEARTBEAT. Anything that must happen at a moment even if nobody is
 * watching. Written in the same transaction as the thing it will resolve, so a
 * fleet can never exist without its arrival being scheduled.
 */
export const scheduledEvents = pgTable('scheduled_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  kind: eventKind('kind').notNull(),
  refId: uuid('ref_id'),
  payload: jsonb('payload').$type<Record<string, unknown>>(),
  /** Optional producer-owned idempotency key; NULL leaves legacy queue semantics unchanged. */
  dedupeKey: text('dedupe_key'),
  resolveAt: timestamp('resolve_at', { withTimezone: true }).notNull(),
  status: eventStatus('status').notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  claimedAt: timestamp('claimed_at', { withTimezone: true }),
  lastError: text('last_error'),
}, (t) => [
  index('events_due_idx').on(t.status, t.resolveAt),
  index('events_claimed_idx').on(t.status, t.claimedAt),
  uniqueIndex('events_one_season_end_idx')
    .on(t.seasonId, t.kind)
    .where(sql`${t.kind} = 'season_end'`),
  uniqueIndex('events_dedupe_key_idx').on(t.dedupeKey),
]);

/* ── outcomes and intel ─────────────────────────────────────── */

export interface ReportAdmiral { side: 'attack' | 'defence'; ship: ShipClass; level: number }
export const battleReports = pgTable('battle_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  /**
   * WHICH FIGHT THIS REPORT IS ABOUT — and there are now three shapes of answer.
   *
   * A report used to be a mission against a world, so both binders were NOT NULL
   * and every reader could dereference them. A pirate battle happens in empty
   * space against something that is not a `missions` row and not a planet, so
   * both had to become nullable and `pirateRaidId` had to be added beside them.
   *
   * NULLABLE IS NOT THE SAME AS OPTIONAL. The CHECK below insists that exactly
   * one binder is filled, matching `targetKind` — a constraint rather than a
   * convention, because "everybody remembers to set one" is how a table ends up
   * with rows nothing can resolve. `reports.ts` reads all three (G3).
   */
  missionId: uuid('mission_id').references(() => missions.id),
  attackerPlayerId: uuid('attacker_player_id').notNull().references(() => players.id),
  defenderPlayerId: uuid('defender_player_id').references(() => players.id),
  targetPlanetId: uuid('target_planet_id').references(() => planets.id),
  /** The pirate raid this report settles. NULL for every world battle. D150. */
  pirateRaidId: uuid('pirate_raid_id').references(() => pirateRaids.id),
  /**
   * THE CLAN OPERATION THIS REPORT SETTLES, AND WHY IT IS NOT A FOURTH BINDER.
   *
   * A joint war still lands as ONE mission against ONE world, so `missionId`,
   * `targetPlanetId` and `targetKind = 'PLAYER'` are filled exactly as they are
   * for an ordinary raid and the exact-one binder CHECK above is untouched. This
   * column says only that the attacking side was a pool rather than a person, and
   * where the per-participant breakdown lives.
   *
   * NULL on every report that is not a joint war, which is every report written
   * before 2026-09-20.
   */
  clanWarOperationId: uuid('clan_war_operation_id').references(
    (): AnyPgColumn => clanWarOperations.id,
  ),
  targetKind: text('target_kind').$type<'PLAYER' | 'NEUTRAL' | 'PIRATE'>().notNull().default('PLAYER'),
  /**
   * THE BODY THE BATTLE WAS FOUGHT FOR (Ay, S2/S6). A moon battle has no ground, no Aegis and no
   * loot; a MOON report with no rounds is the empty moon (S31), which still counts toward the
   * personal raid cooldown like any raid that arrived.
   */
  targetBody: text('target_body').$type<WorldBody>().notNull().default('PLANET'),
  grade: text('grade').$type<Grade>().notNull(),
  rounds: jsonb('rounds').$type<CombatRound[]>().notNull(),
  loot: jsonb('loot').$type<Resources>().notNull(),
  /** The attacker's capsules on this strike, told to both sides (DI-02, plan K11). */
  appliedCapsules: jsonb('applied_capsules').$type<AppliedCapsule[]>().notNull().default(sql`'[]'::jsonb`),
  attackerLosses: jsonb('attacker_losses').$type<Fleet>().notNull(),
  defenderLosses: jsonb('defender_losses').$type<Fleet>().notNull(),
  /**
   * WHAT EACH SIDE HAD ON THE BOARD WHEN THE SHOOTING STARTED. D120.
   *
   * A report used to carry losses and nothing else, so "you lost 12 Wasp" had no
   * denominator: twelve of fifteen is a disaster and twelve of eighty is the cost
   * of doing business, and the report could not tell them apart. Both rosters are
   * stored, and `readBattleReports` hands each side ONLY ITS OWN — the caller's
   * roster minus the caller's losses is the caller's survivors, which they are
   * entitled to, while the same subtraction on the opponent's roster is exactly
   * the disclosure the fog forbids. The fog is enforced in the query.
   *
   * Defaults are empty so every report written before this existed still reads;
   * the client omits the section rather than drawing an empty roster.
   */
  attackerFleet: jsonb('attacker_fleet').$type<Fleet>().notNull().default({}),
  /** The defender's home fleet AND ground guns, as one board. Defender's eyes only. */
  defenderFleet: jsonb('defender_fleet').$type<Fleet>().notNull().default({}),
  /**
   * Ground units rebuilt free from their own wreckage. Defender's eyes only.
   *
   * Without it a defender reads "you lost 7 Bastions" and concludes ground defence
   * is consumable — which is the opposite of the rule it is priced on (60% salvage,
   * and consumable defence made 95% of attacks DECISIVE). The number that makes
   * the loss legible was computed, applied and thrown away.
   */
  defenceSalvage: jsonb('defence_salvage').$type<Fleet>().notNull().default({}),
  /**
   * WHAT EACH SIDE'S SURVIVORS CARRIED OUT OF THE FIGHT. Kalıcı gemi hasarı.
   *
   * The attacker's lots are judged when the wing lands; the defender's were judged on
   * the spot, and the report shows which went to the Repair Station. Each side reads only
   * its own. Empty on every report before ruleset 14.
   */
  attackerDamage: jsonb('attacker_damage').$type<HpDamageLot[]>().notNull().default([]),
  /** Y9: the commander ships that escorted either side; they lend a bonus and never fight (owner 2026-10-25). */
  admirals: jsonb('admirals').$type<ReportAdmiral[]>().notNull().default([]),
  defenderDamage: jsonb('defender_damage').$type<HpDamageLot[]>().notNull().default([]),
  /** Historical compatibility field. New battle reports always write zero. */
  disruptedMinutes: real('disrupted_minutes').notNull().default(0),
  /**
   * Value of the wreckage this fight left in orbit, before anyone harvested it.
   * Since D200, what is left AFTER the attacker's collectors lifted their share —
   * the public field, and nothing a player can no longer fly out and take.
   */
  wreckValue: real('wreck_value').notNull().default(0),
  /** F2 E4 Zafer Kasası: what the defending line's clan purse took from the wreck; null if nothing. */
  clanPurse: jsonb('clan_purse').$type<Resources>(),
  /**
   * What the attacker's surviving Garbage Collectors lifted before the field
   * formed. D200. Zeros on every report without one, and on every report written
   * before the hull existed.
   */
  salvage: jsonb('salvage').$type<Resources>().notNull()
    .default({ alloy: 0, crystal: 0, deuterium: 0 }),
  /** True only when surviving cargo, rather than exposed stock, capped the haul. D94. */
  cargoLimited: boolean('cargo_limited').notNull().default(false),
  /** Auditable combat telemetry; reserved for the Breacher decision, not an unlock yet. */
  shieldAbsorbed: real('shield_absorbed').notNull().default(0),
  /**
   * The attacker's Dominion movement, exactly as the ledger recorded it.
   *
   * Stored rather than recomputed. `defenderLossValue` is NET OF SALVAGE — 60% of
   * destroyed ground defence rebuilds free — so deriving the swing from
   * `defenderLosses` alone overstates it whenever Bastions died, and the report
   * would quietly disagree with the ladder. Nullable because reports written
   * before this column existed cannot be reconstructed; the client omits the line
   * rather than inventing a figure.
   */
  dominionSwing: bigint('dominion_swing', { mode: 'number' }),
  /** Frozen scoring rule and its realised inputs. Null together on legacy/non-player reports. */
  dominionRuleVersion: integer('dominion_rule_version'),
  dominionLootValue: bigint('dominion_loot_value', { mode: 'number' }),
  dominionAttackerLossValue: bigint('dominion_attacker_loss_value', { mode: 'number' }),
  dominionDefenderLossValue: bigint('dominion_defender_loss_value', { mode: 'number' }),
  dominionRawExchange: bigint('dominion_raw_exchange', { mode: 'number' }),
  /** True when scored, false for a competition-exempt operator battle, null on legacy reports. */
  dominionEligible: boolean('dominion_eligible'),
  /**
   * THE DENOMINATOR THE RECOVERY SHIELD WAS DECIDED AGAINST. 2026-09-14.
   *
   * What a DECISIVE raid with unlimited cargo could have taken from this world at
   * the instant before the battle debited it — `raidableStock`, the same figure a
   * probe reports, read from the same transaction snapshot. Stored because it
   * CANNOT be recomputed afterwards: the stores it was measured on have already
   * been debited, and the vault floor, the works exposure and an hour of
   * production all move underneath it.
   *
   * With `loot` beside it this is what makes the grant auditable — the realised
   * share is `sum(loot) / raidableBefore`, which is why the ratio itself is not a
   * fourth column to keep in step. Null on every report that predates the rule and
   * on every battle that is not a commander raiding a commander.
   */
  raidableBefore: bigint('raidable_before', { mode: 'number' }),
  /**
   * WHAT THE RECOVERY SHIELD WAS ACTUALLY DECIDED ON. 2026-09-15.
   *
   * The defeat priced in the defender's own production hours: everything carried
   * off plus every hull destroyed that did not rebuild from its own wreckage,
   * divided separately by hourly Alloy, Crystal and Deuterium output across all
   * worlds, then averaged. `pvpBalance` records the threshold it was compared against.
   *
   * STORED BECAUSE IT CANNOT BE RECOMPUTED. `loot` and `defender_losses` are on
   * the row, but the PRODUCTION RATE at the instant of the fight is nowhere —
   * a Refinery finished an hour later would silently rewrite the verdict.
   *
   * It supersedes `raidable_before` as the decision input; that column stays as
   * world context (what the raid could have taken at best) and because dropping a
   * column is a contraction that would force a deploy stop for nothing.
   */
  recoveryLossHours: real('recovery_loss_hours'),
  /** Applied loot and recovery rules. Null means the standard historical profile. */
  pvpBalance: jsonb('pvp_balance').$type<PvpBalance>(),
  /**
   * The recovery window this battle granted the DEFENDER, or null if it granted
   * none. The other half of the audit trail: without it, a report that cleared
   * both thresholds and a report that was refused for an active outbound raid read
   * identically.
   */
  recoveryShieldUntil: timestamp('recovery_shield_until', { withTimezone: true }),
  /**
   * WHAT THIS DEFEAT BROKE ON THE DEFENDER'S COLONY. Koloni arızaları, `FAULT.attackFaults`.
   *
   * Owner decision: told HERE, not as notifications. Those arrived beside `raided`, did
   * not fold, and never named the raid as their cause — a reader saw "Vantage · Vault leak"
   * and had to guess why.
   *
   * RECORDED, NOT DERIVED: the fault rows are repaired and deleted, so nothing later could
   * say what this fight did. DEFENDER ONLY on the way out (`reports.ts`) — the attacker
   * learning which of a colony's systems just went dark would be a free probe.
   */
  colonyFaults: jsonb('colony_faults').$type<FaultKind[]>().notNull().default([]),
  /**
   * TAKTİK GERİ ÇEKİLME — WHAT THE DEFENDING SHIPS DID. Owner decision, 2026-09-23.
   *
   * `ESCAPED`: the ships lifted off and never stood in the line — `defender_fleet`
   * and `defender_losses` are the guns' alone, and `fuel` came out of the tank before
   * the loot. `STRANDED`: they would have run and the tank could not pay, so the
   * fight on this row is the one they stood in. Null wherever the rule never came
   * into it, and on every row written before it existed.
   *
   * RECORDED, NOT DERIVED: which ships stood at home at the instant of the fight is
   * nowhere else once they have flown on. DEFENDER ONLY in full on the way out
   * (`reports.ts`) — the raider learns that the ships ran, never what they were, and
   * never that a tank was dry.
   */
  fleetEscape: jsonb('fleet_escape').$type<EscapeOutcome>(),
  /**
   * HOW MANY COMMANDERS HELD THE DEFENDING LINE. Klan Savunma Desteği, 2026-10-01.
   *
   * One on every report written before ruleset 15 and on every battle nobody supported.
   * Above one, `defender_*` columns are the WHOLE line and each commander's part lives in
   * `clan_support_battle_results`; the Dominion swing is the head-count-corrected
   * transfer (`adjustJointDominion`), which is the second documented exemption below.
   */
  defenderCount: integer('defender_count').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check('battle_reports_target_body_check', sql`${t.targetBody} in ('PLANET', 'MOON')`),
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('reports_target_planet_idx').on(t.targetPlanetId),
  index('reports_defender_idx').on(t.defenderPlayerId, t.createdAt),
  index('reports_attacker_idx').on(t.attackerPlayerId, t.createdAt),
  uniqueIndex('reports_mission_idx').on(t.missionId),
  uniqueIndex('reports_pirate_raid_idx').on(t.pirateRaidId),
  /** Exactly one target binder, matching the kind. A constraint, not a convention. */
  check(
    'battle_reports_one_target',
    sql`(${t.targetKind} IN ('PLAYER', 'NEUTRAL')
          AND ${t.missionId} IS NOT NULL
          AND ${t.targetPlanetId} IS NOT NULL
          AND ${t.pirateRaidId} IS NULL)
        OR (${t.targetKind} = 'PIRATE'
          AND ${t.pirateRaidId} IS NOT NULL
          AND ${t.missionId} IS NULL
          AND ${t.targetPlanetId} IS NULL)`,
  ),
  /**
   * THE SWING IS THE RAW EXCHANGE — EXCEPT WHERE A RULE SAYS OTHERWISE.
   *
   * Since D2's linear ruleset an ordinary battle's transfer IS its raw exchange,
   * and that equality is what stops a report quietly disagreeing with the ladder.
   * A clan's joint war is the one documented divergence: the team exchange is
   * corrected for the head-count advantage (`adjustJointDominion`), so the swing
   * is deliberately a fraction or a multiple of the raw figure and BOTH are
   * stored so the correction can be audited. The exemption is keyed on the
   * operation binder rather than on a flag, so nothing else can claim it.
   *
   * A SUPPORTED LINE IS THE SECOND (Klan Savunma Desteği): several defenders correct
   * the same way, keyed on `defender_count > 1`. Added NOT VALID and validated apart
   * in migration 0126, so the relaxation never holds the table locked.
   */
  check(
    'battle_reports_dominion_audit_check',
    sql`(${t.dominionEligible} IS NULL
          AND ${t.dominionRuleVersion} IS NULL
          AND ${t.dominionLootValue} IS NULL
          AND ${t.dominionAttackerLossValue} IS NULL
          AND ${t.dominionDefenderLossValue} IS NULL
          AND ${t.dominionRawExchange} IS NULL)
        OR (${t.dominionEligible} = false
          AND ${t.targetKind} = 'PLAYER'
          AND ${t.dominionSwing} = 0
          AND ${t.dominionRuleVersion} IS NULL
          AND ${t.dominionLootValue} IS NULL
          AND ${t.dominionAttackerLossValue} IS NULL
          AND ${t.dominionDefenderLossValue} IS NULL
          AND ${t.dominionRawExchange} IS NULL)
        OR (${t.dominionEligible} = true
          AND ${t.targetKind} = 'PLAYER'
          AND ${t.dominionRuleVersion} > 0
          AND ${t.dominionLootValue} >= 0
          AND ${t.dominionAttackerLossValue} >= 0
          AND ${t.dominionDefenderLossValue} >= 0
          AND ${t.dominionRawExchange} = ${t.dominionLootValue}
            + ${t.dominionDefenderLossValue} - ${t.dominionAttackerLossValue}
          AND ${t.dominionSwing} IS NOT NULL
          AND (${t.dominionRuleVersion} < 7
            OR ${t.clanWarOperationId} IS NOT NULL
            OR ${t.defenderCount} > 1
            OR ${t.dominionRawExchange} = ${t.dominionSwing}))`,
  ),
  check('battle_reports_defender_count_check', sql`${t.defenderCount} >= 1`),
  check(
    'battle_reports_dominion_range_check',
    sql`(${t.dominionSwing} IS NULL
          OR ${t.dominionSwing} BETWEEN -9007199254740991 AND 9007199254740991)
      AND (${t.dominionLootValue} IS NULL
          OR ${t.dominionLootValue} BETWEEN 0 AND 9007199254740991)
      AND (${t.dominionAttackerLossValue} IS NULL
          OR ${t.dominionAttackerLossValue} BETWEEN 0 AND 9007199254740991)
      AND (${t.dominionDefenderLossValue} IS NULL
          OR ${t.dominionDefenderLossValue} BETWEEN 0 AND 9007199254740991)
      AND (${t.dominionRawExchange} IS NULL
          OR ${t.dominionRawExchange} BETWEEN -9007199254740991 AND 9007199254740991)`,
  ),
  /** One report per joint operation; a redelivered settlement must not write a second. */
  uniqueIndex('battle_reports_clan_war_operation_idx')
    .on(t.clanWarOperationId)
    .where(sql`${t.clanWarOperationId} IS NOT NULL`),
]);

/* ── klan savunma desteği ───────────────────────────────────── */

/**
 * WHAT A PROBE READ OF THE CLANMATES' SHIPS STANDING AT A WORLD. Owner K9.
 *
 * The supporter count is exact — who has parked at a world is visible from orbit — and
 * the bands are fuzzed by the same accuracy the home fleet's are, on streams of their
 * own so the home fleet's bands did not move when this was added.
 */
export interface ProbeSupportReading {
  supporters: number;
  defence: { low: number; high: number };
  fleetSize: { low: number; high: number };
  classReading: ClassReading | null;
}

export type ClanSupportWaveStatus = 'OUTBOUND' | 'STATIONED' | 'RETURNING' | 'HOME' | 'LOST';
export type ClanSupportReturnReason =
  | 'RECALLED'
  | 'SENT_BACK'
  | 'HOST_CLOSED'
  | 'EXPIRED'
  | 'BAND'
  | 'MEMBERSHIP'
  | 'WORLD_CHANGED'
  | 'FREEZE';

/**
 * ONE CLANMATE'S WAVE STANDING AT ANOTHER MEMBER'S WORLD. Klan Savunma Desteği,
 * owner decisions 2026-10-01 (`docs/clan-defense-support-plan.md`).
 *
 * The ships never move rows: like a joint war contribution they stay on the ORIGIN
 * world under their owner, in a location of their own, so they keep counting in the
 * sender's personal Hangar and never in the host's — and the host's `home` reader never
 * sees them. Where the wave IS lives here: flying out, standing at the host, flying
 * back, home, or lost. Each send is its own row with its own fuel and its own bay.
 */
/**
 * KLAN ALARMI — one row per raid the clan was called to (F2, owner 2026-11-10). The notification
 * is each member's card; this row is the call itself, so a support wave launched in answer can
 * name it and the Katkı Defteri can count who answered.
 */
export const clanAlarms = pgTable('clan_alarms', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  clanId: uuid('clan_id').notNull().references(() => clans.id),
  missionId: uuid('mission_id').notNull().references(() => missions.id),
  hostPlayerId: uuid('host_player_id').notNull().references(() => players.id),
  hostPlanetId: uuid('host_planet_id').notNull().references(() => planets.id),
  arriveAt: timestamp('arrive_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex('clan_alarms_mission_uq').on(t.missionId),
  index('clan_alarms_clan_idx').on(t.clanId, t.createdAt),
  // Reclaim deletes commanders and worlds; every key into them leads an index.
  index('clan_alarms_host_player_idx').on(t.hostPlayerId),
  index('clan_alarms_host_planet_idx').on(t.hostPlanetId),
]);

export const clanSupportWaves = pgTable('clan_support_waves', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  /** The clan the two shared at dispatch. A snapshot; membership is re-checked live. */
  clanId: uuid('clan_id').notNull().references(() => clans.id),
  senderPlayerId: uuid('sender_player_id').notNull().references(() => players.id),
  hostPlayerId: uuid('host_player_id').notNull().references(() => players.id),
  /** Where the ships' rows live and where they are owed a landing. Re-anchored to the
   *  sender's capital if this world changes hands while the wave is out. */
  originPlanetId: uuid('origin_planet_id').notNull().references(() => planets.id),
  hostPlanetId: uuid('host_planet_id').notNull().references(() => planets.id),
  /** `support:<uuid>` — the `units.location` this wave's ships sit in for its whole life. */
  unitLocation: text('unit_location').notNull(),
  /** Current physical manifest, reduced by radiation losses. More ships require a new wave. */
  fleet: jsonb('fleet').$type<Fleet>().notNull(),
  /** Damage the wave's ships carry — from a flight leg or a battle at the host. */
  damage: jsonb('damage').$type<HpDamageLot[]>(),
  radiationSettledAt: timestamp('radiation_settled_at', { withTimezone: true }),
  /** Room this wave takes in the host's support bay while OUTBOUND or STATIONED. Bulk. */
  reservedBulk: real('reserved_bulk').notNull(),
  /** Deuterium paid once, up front, for the way out and the way back. */
  fuelPaid: real('fuel_paid').notNull(),
  status: text('status').$type<ClanSupportWaveStatus>().notNull().default('OUTBOUND'),
  returnReason: text('return_reason').$type<ClanSupportReturnReason>(),
  outboundMissionId: uuid('outbound_mission_id').notNull().references(() => missions.id),
  /** The flight home from the host. NULL while out, and for a wave turned in flight
   *  (the outbound mission itself turns, as every recall in the game does). */
  returnMissionId: uuid('return_mission_id').references(() => missions.id),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull(),
  arriveAt: timestamp('arrive_at', { withTimezone: true }).notNull(),
  stationedAt: timestamp('stationed_at', { withTimezone: true }),
  /** Arrival plus twelve hours, clipped so the flight home still lands inside the season. */
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  returnAt: timestamp('return_at', { withTimezone: true }),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  /** Battles this wave has stood in at the host. */
  battles: integer('battles').notNull().default(0),
  /**
   * KLAN ALARMI (F2 E1): the call this wave answered, when it was sent from the alarm. Set null
   * if the call's raid is reclaimed away; the wave itself is the clanmate's and outlives it.
   */
  alarmId: uuid('alarm_id').references(() => clanAlarms.id, { onDelete: 'set null' }),
}, (t) => [
  uniqueIndex('clan_support_waves_unit_location_idx').on(t.unitLocation),
  uniqueIndex('clan_support_waves_outbound_idx').on(t.outboundMissionId),
  uniqueIndex('clan_support_waves_return_idx').on(t.returnMissionId),
  index('clan_support_waves_host_idx').on(t.hostPlanetId, t.status),
  index('clan_support_waves_sender_idx').on(t.senderPlayerId, t.status),
  index('clan_support_waves_origin_idx').on(t.originPlanetId, t.status),
  index('clan_support_waves_host_player_idx').on(t.hostPlayerId, t.status),
  index('clan_support_waves_season_idx').on(t.seasonId),
  index('clan_support_waves_alarm_idx').on(t.alarmId),
  check(
    'clan_support_waves_status_check',
    sql`${t.status} IN ('OUTBOUND', 'STATIONED', 'RETURNING', 'HOME', 'LOST')`,
  ),
  check(
    'clan_support_waves_reason_check',
    sql`${t.returnReason} IS NULL OR ${t.returnReason} IN ('RECALLED', 'SENT_BACK',
      'HOST_CLOSED', 'EXPIRED', 'BAND', 'MEMBERSHIP', 'WORLD_CHANGED', 'FREEZE')`,
  ),
  check('clan_support_waves_self_check', sql`${t.senderPlayerId} <> ${t.hostPlayerId}`),
  check(
    'clan_support_waves_amounts_check',
    sql`${t.reservedBulk} >= 0 AND ${t.fuelPaid} >= 0 AND ${t.battles} >= 0`,
  ),
  check(
    'clan_support_waves_lifecycle_check',
    sql`(${t.status} <> 'STATIONED'
          OR (${t.stationedAt} IS NOT NULL AND ${t.expiresAt} IS NOT NULL))
      AND (${t.status} <> 'RETURNING'
          OR (${t.returnAt} IS NOT NULL AND ${t.returnReason} IS NOT NULL))
      AND (${t.status} NOT IN ('HOME', 'LOST') OR ${t.resolvedAt} IS NOT NULL)
      AND (${t.expiresAt} IS NULL OR ${t.stationedAt} IS NULL
          OR ${t.expiresAt} >= ${t.stationedAt})`,
  ),
]);

/**
 * ONE COMMANDER'S PART IN ONE SUPPORTED BATTLE — the host and each supporter, their
 * waves summed. Written only when a wave stood in the line (`defender_count > 1`).
 *
 * What the report projects each defender's share from, what grants a supporter READ
 * access to the report, and what the season's statistics and the recovery lookback read
 * the HOST's own losses from — `battle_reports.defender_losses` is the whole line's.
 */
export const clanSupportBattleResults = pgTable('clan_support_battle_results', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  reportId: uuid('report_id').notNull().references(() => battleReports.id),
  /** A snapshot, deliberately without a foreign key: a reclaimed seat must not erase history. */
  playerId: uuid('player_id').notNull(),
  role: text('role').$type<'HOST' | 'SUPPORT'>().notNull(),
  sent: jsonb('sent').$type<Fleet>().notNull(),
  losses: jsonb('losses').$type<Fleet>().notNull(),
  survivors: jsonb('survivors').$type<Fleet>().notNull(),
  /** `combatValue` this commander brought to the line — the Dominion weight (K6). */
  power: bigint('power', { mode: 'number' }).notNull().default(0),
  /** This commander's permanent loss value, net of salvage for the host. */
  lossValue: bigint('loss_value', { mode: 'number' }).notNull().default(0),
  damage: jsonb('damage').$type<HpDamageLot[]>().notNull().default([]),
  /** The stores the raid took. The host's alone: a wave carries no cargo. */
  lootLost: jsonb('loot_lost').$type<Resources>(),
  dominionDelta: bigint('dominion_delta', { mode: 'number' }).notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('clan_support_battle_results_report_player_idx').on(t.reportId, t.playerId),
  index('clan_support_battle_results_player_idx').on(t.playerId, t.createdAt),
  check('clan_support_battle_results_role_check', sql`${t.role} IN ('HOST', 'SUPPORT')`),
  check(
    'clan_support_battle_results_loot_check',
    sql`${t.role} = 'HOST' OR ${t.lootLost} IS NULL`,
  ),
  check(
    'clan_support_battle_results_amounts_check',
    sql`${t.power} >= 0 AND ${t.lossValue} >= 0`,
  ),
]);

/**
 * THE SCORE JOURNAL OF A SUPPORTED ORDINARY RAID. Klan Savunma Desteği.
 *
 * `dominion_events` insists the transfer IS the raw exchange; a supported raid corrects it
 * for the support (`defendedTransfer`: the host's own fight × line power ÷ host power, the
 * supporters' losses at face value — owner, 2026-10-02). So it writes here instead: the
 * attacker's row and the host's, the only defender whose ledger moves, and the season's
 * ledger audit reads both tables. `defender_count` is the line's head count, kept for the
 * report. A joint war against a supported world writes its rows to
 * `clan_war_dominion_events`, never here. No foreign keys, like `dominion_events`.
 */
export const clanSupportDominionEvents = pgTable('clan_support_dominion_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  missionId: uuid('mission_id').notNull(),
  reportId: uuid('report_id'),
  playerId: uuid('player_id').notNull(),
  role: text('role').$type<'ATTACKER' | 'DEFENDER'>().notNull(),
  rulesetVersion: integer('ruleset_version').notNull(),
  attackerCount: integer('attacker_count').notNull(),
  defenderCount: integer('defender_count').notNull(),
  baseExchange: bigint('base_exchange', { mode: 'number' }).notNull(),
  adjustedTransfer: bigint('adjusted_transfer', { mode: 'number' }).notNull(),
  delta: bigint('delta', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('clan_support_dominion_events_idx').on(t.missionId, t.playerId, t.role),
  index('clan_support_dominion_events_season_idx').on(t.seasonId),
  check('clan_support_dominion_events_role_check', sql`${t.role} IN ('ATTACKER', 'DEFENDER')`),
  check(
    'clan_support_dominion_events_counts_check',
    sql`${t.attackerCount} >= 1 AND ${t.defenderCount} >= 2 AND ${t.rulesetVersion} > 0`,
  ),
  check(
    'clan_support_dominion_events_range_check',
    sql`${t.baseExchange} BETWEEN -9007199254740991 AND 9007199254740991
      AND ${t.adjustedTransfer} BETWEEN -9007199254740991 AND 9007199254740991
      AND ${t.delta} BETWEEN -9007199254740991 AND 9007199254740991`,
  ),
]);

/* ── klan ortak savaşı ──────────────────────────────────────── */

/**
 * KLAN ORTAK SAVAŞI — the persistent state machine. Owner design, 2026-09-20.
 *
 * A joint war is NOT an attack with extra rows. It is an operation with a life of
 * its own: a target is marked, members fly support to the leader's capital and
 * wait there in escrow, the leader launches one combined strike, and every
 * survivor flies home to the world it left from. Each of those is a state a
 * player can see, a worker can resume and a crash can be recovered from, which is
 * why it is a table rather than a flag on a mission.
 *
 * THE FOUR TABLES AND WHAT EACH ONE OWNS:
 *   - `clan_war_operations`    the target, the clock, the state and its close reason
 *   - `clan_war_contributions` one wave: whose it is, what it is, what it paid, how it ended
 *   - `clan_war_missions`      which flight is which leg of which of the two above
 *   - `clan_war_participant_results` one settled commander's aggregate, for the report
 *
 * Nothing here duplicates what another of them already states. A mission's leg is
 * read from the relation rather than stored twice on a contribution, and a wave's
 * outcome lives on the wave rather than in a second result table.
 */
export type ClanWarStatus = 'ASSEMBLING' | 'ATTACKING' | 'RETURNING' | 'COMPLETED';

/** Why an operation stopped being open. NULL while it is still assembling or attacking. */
export type ClanWarCloseReason =
  | 'BATTLE'
  | 'MONUMENT'
  | 'LEADER_CANCEL'
  | 'EXPIRED'
  | 'TARGET_CHANGED'
  | 'FAILED';

export const clanWarOperations = pgTable('clan_war_operations', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  clanId: uuid('clan_id').notNull().references(() => clans.id),
  /** Identity frozen at marking; a rename must not rewrite a historical report. */
  clanName: text('clan_name').notNull(),
  clanTag: text('clan_tag').notNull(),
  leaderPlayerId: uuid('leader_player_id').notNull().references(() => players.id),
  /**
   * THE LEADER'S PROTECTED CAPITAL AS IT STOOD WHEN THE TARGET WAS MARKED.
   *
   * Snapshotted rather than looked up, because members commit fuel for a flight to
   * THIS world: a leader who settles a nearer capital mid-operation must not move
   * the rendezvous under a wave that is already paid for and in the air.
   */
  stagingPlanetId: uuid('staging_planet_id').notNull().references(() => planets.id),
  targetKind: text('target_kind').$type<'PLANET' | 'MONUMENT'>().notNull().default('PLANET'),
  targetPlanetId: uuid('target_planet_id').references(() => planets.id),
  targetPlayerId: uuid('target_player_id').references(() => players.id),
  targetMonumentId: uuid('target_monument_id').references(() => monuments.id),
  /** Target identity frozen for the report and for the clan's own war tab. */
  targetPlanetName: text('target_planet_name').notNull(),
  targetX: real('target_x').notNull(),
  targetY: real('target_y').notNull(),
  targetZ: real('target_z').notNull(),
  status: text('status').$type<ClanWarStatus>().notNull().default('ASSEMBLING'),
  closeReason: text('close_reason').$type<ClanWarCloseReason>(),
  /** Mature launch snapshots, used only for clan Dominion attribution. */
  attackerScoreClanId: uuid('attacker_score_clan_id').references(() => clans.id),
  defenderScoreClanId: uuid('defender_score_clan_id').references(() => clans.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  /** Exactly twenty-four hours after `created_at`; the service owns that equality. */
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('clan_war_operations_staging_idx').on(t.stagingPlanetId),
  index('clan_war_operations_leader_idx').on(t.leaderPlayerId),
  /**
   * ONE OPEN OPERATION PER CLAN, ENFORCED BY THE DATABASE.
   *
   * Two leaders cannot exist, but one leader with two tabs can send two marks, and
   * the losing request must fail rather than strand a second pool of everybody's
   * ships. `COMPLETED` is the only state that releases the clan, which is also the
   * rule that "every return must be home before a new target" is written in.
   */
  uniqueIndex('clan_war_operations_open_idx')
    .on(t.clanId)
    .where(sql`${t.status} <> 'COMPLETED'`),
  index('clan_war_operations_expiry_idx').on(t.seasonId, t.status, t.expiresAt),
  index('clan_war_operations_target_idx').on(t.targetPlanetId, t.status),
  index('clan_war_operations_target_player_idx').on(t.targetPlayerId, t.status),
  check('clan_war_operations_target_check', sql`(${t.targetKind} = 'PLANET' AND ${t.targetPlanetId} IS NOT NULL
    AND ${t.targetPlayerId} IS NOT NULL AND ${t.targetMonumentId} IS NULL)
    OR (${t.targetKind} = 'MONUMENT' AND ${t.targetMonumentId} IS NOT NULL
    AND ${t.targetPlanetId} IS NULL AND ${t.targetPlayerId} IS NULL)`),
  check(
    'clan_war_operations_status_check',
    sql`${t.status} IN ('ASSEMBLING', 'ATTACKING', 'RETURNING', 'COMPLETED')`,
  ),
  check(
    'clan_war_operations_close_reason_check',
    sql`${t.closeReason} IS NULL
      OR ${t.closeReason} IN ('BATTLE', 'MONUMENT', 'LEADER_CANCEL', 'EXPIRED', 'TARGET_CHANGED', 'FAILED')`,
  ),
  check('clan_war_operations_window_check', sql`${t.expiresAt} > ${t.createdAt}`),
  /**
   * THE STATE AND ITS CLOCK CANNOT CONTRADICT EACH OTHER.
   *
   * Every one of these has a recovery path behind it: a worker redelivery writing
   * `COMPLETED` without a reason, a failed launch leaving `started_at` on an
   * assembling row, a cancel claiming a battle that never happened. Each would be
   * a row no reader could explain, so the row is refused instead.
   */
  check(
    'clan_war_operations_lifecycle_check',
    sql`CASE ${t.status}
          WHEN 'ASSEMBLING' THEN ${t.startedAt} IS NULL AND ${t.resolvedAt} IS NULL
            AND ${t.completedAt} IS NULL AND ${t.closeReason} IS NULL
          WHEN 'ATTACKING' THEN ${t.startedAt} IS NOT NULL AND ${t.resolvedAt} IS NULL
            AND ${t.completedAt} IS NULL AND ${t.closeReason} IS NULL
          WHEN 'RETURNING' THEN ${t.closeReason} IS NOT NULL AND ${t.completedAt} IS NULL
          WHEN 'COMPLETED' THEN ${t.closeReason} IS NOT NULL AND ${t.completedAt} IS NOT NULL
          ELSE false
        END`,
  ),
  /** A settled battle is the only thing that can have resolved, and it must have launched. */
  check(
    'clan_war_operations_battle_check',
    sql`(${t.resolvedAt} IS NULL OR ${t.closeReason} IN ('BATTLE', 'MONUMENT'))
      AND (${t.closeReason} IS NULL OR ${t.closeReason} NOT IN ('BATTLE', 'MONUMENT')
        OR (${t.startedAt} IS NOT NULL AND ${t.resolvedAt} IS NOT NULL))
      AND (${t.closeReason} IS DISTINCT FROM 'FAILED' OR ${t.startedAt} IS NOT NULL)`,
  ),
]);

/**
 * ONE WAVE, AND THE BOUNDARY OF EVERYTHING THAT IS CHARGED ONCE.
 *
 * A contribution is created whole and never grown: a commander sending more ships
 * creates another row. That is what keeps fuel, the research snapshot and the
 * idempotency key each attached to exactly one quantity of ships, so a retry can
 * never add a second wave's worth of fuel to a first wave's record.
 */
export type ClanWarContributionStatus =
  | 'OUTBOUND'
  | 'STAGED'
  | 'RECALL_ORDERED'
  | 'IN_BATTLE'
  | 'RETURNING'
  | 'HOME'
  | 'LOST'
  | 'TRANSFERRED';

/**
 * PHYSICAL flies; LEADER_CAPITAL is already standing on the staging world.
 *
 * The leader's own capital fleet is added and removed instantly — no travel, no
 * flight bay, no staging leg of fuel — because it never goes anywhere to join the
 * pool. Every other wave, the leader's own colonies included, flies.
 */
export type ClanWarContributionSource = 'PHYSICAL' | 'LEADER_CAPITAL';

export interface ClanWarFuelLeg {
  leg: JointWarFuelLeg;
  distance: number;
  fuel: number;
}

export const clanWarContributions = pgTable('clan_war_contributions', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  operationId: uuid('operation_id').notNull().references(() => clanWarOperations.id),
  clanId: uuid('clan_id').notNull().references(() => clans.id),
  playerId: uuid('player_id').notNull().references(() => players.id),
  /** Where the wave left from, and where its survivors are owed a landing. */
  originPlanetId: uuid('origin_planet_id').notNull().references(() => planets.id),
  sourceKind: text('source_kind').$type<ClanWarContributionSource>()
    .notNull().default('PHYSICAL'),
  /** The wave as it was sent. Never edited; a bigger wave is a second row. */
  fleet: jsonb('fleet').$type<Fleet>().notNull(),
  /** THE OWNER'S research at the instant they committed. Never the leader's. */
  tech: jsonb('tech').$type<TechLevels>().notNull(),
  /**
   * THE `units.location` THIS WAVE'S SHIPS SIT IN FOR ITS WHOLE LIFE.
   *
   * `units` is keyed `(planet, hull, location)`, so two waves of Darts out of the
   * same world would overwrite one another under a shared location. Each wave gets
   * its own opaque value and the rows stay on the ORIGIN world under the owner —
   * which is precisely what keeps the ships counted in their owner's personal
   * Hangar and out of the staging world's defence.
   */
  unitLocation: text('unit_location').notNull(),
  /** Damage this wave's ships carry across its legs (`missions.damage`, per wave). */
  damage: jsonb('damage').$type<HpDamageLot[]>(),
  radiationSettledAt: timestamp('radiation_settled_at', { withTimezone: true }),
  /** Room taken out of the Klan Hangarı while this wave is live. `hangarLoad` units. */
  reservedBulk: real('reserved_bulk').notNull(),
  /** Deuterium taken once, up front, for every leg this wave will ever fly. */
  fuelPaid: real('fuel_paid').notNull(),
  fuelLegs: jsonb('fuel_legs').$type<ClanWarFuelLeg[]>().notNull(),
  monumentFuelBudget: jsonb('monument_fuel_budget').$type<{ outbound: MonumentFuelReserves; homeward: MonumentFuelReserves; fuelPct?: number }>(),
  status: text('status').$type<ClanWarContributionStatus>().notNull().default('OUTBOUND'),
  /** Consent for the actual PvP monument dispatch; staging itself spends no shield. */
  shieldLossAcknowledged: boolean('shield_loss_acknowledged').notNull().default(false),
  /** Member-owned consent; a leader cannot invent permission to lose this physical wave. */
  radiationLossAcknowledged: boolean('radiation_loss_acknowledged').notNull().default(false),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull(),
  stagedAt: timestamp('staged_at', { withTimezone: true }),
  recalledAt: timestamp('recalled_at', { withTimezone: true }),
  battleAt: timestamp('battle_at', { withTimezone: true }),
  returnAt: timestamp('return_at', { withTimezone: true }),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  /* Settlement snapshots. Null until the combined strike resolves. */
  losses: jsonb('losses').$type<Fleet>(),
  survivors: jsonb('survivors').$type<Fleet>(),
  loot: jsonb('loot').$type<Resources>(),
  salvage: jsonb('salvage').$type<Resources>(),
  /** Post-shield, overkill-capped damage credited to this wave. Feeds Dominion only. */
  hullDamage: real('hull_damage'),
}, (t) => [
  uniqueIndex('clan_war_contributions_unit_location_idx').on(t.unitLocation),
  /** Candidate key for the mission relation's same-operation foreign key. */
  uniqueIndex('clan_war_contributions_id_operation_idx').on(t.id, t.operationId),
  index('clan_war_contributions_operation_idx').on(t.operationId, t.status),
  index('clan_war_contributions_player_idx').on(t.playerId, t.status),
  index('clan_war_contributions_origin_idx').on(t.originPlanetId, t.status),
  check(
    'clan_war_contributions_status_check',
    sql`${t.status} IN ('OUTBOUND', 'STAGED', 'RECALL_ORDERED', 'IN_BATTLE',
      'RETURNING', 'HOME', 'LOST', 'TRANSFERRED')`,
  ),
  check(
    'clan_war_contributions_source_check',
    sql`${t.sourceKind} IN ('PHYSICAL', 'LEADER_CAPITAL')`,
  ),
  check(
    'clan_war_contributions_amounts_check',
    sql`${t.reservedBulk} >= 0 AND ${t.fuelPaid} >= 0`,
  ),
]);

/** Which flight is which leg of which operation. The only place a leg is named. */
export type ClanWarLeg = 'SUPPORT_OUT' | 'SUPPORT_RETURN' | 'COMBINED_ATTACK' | 'BATTLE_RETURN';

export const clanWarMissions = pgTable('clan_war_missions', {
  missionId: uuid('mission_id').primaryKey().references(() => missions.id),
  operationId: uuid('operation_id').notNull().references(() => clanWarOperations.id),
  /** NULL only for the one aggregate strike; every other leg belongs to a wave. */
  contributionId: uuid('contribution_id'),
  leg: text('leg').$type<ClanWarLeg>().notNull(),
}, (t) => [
  foreignKey({
    columns: [t.contributionId, t.operationId],
    foreignColumns: [clanWarContributions.id, clanWarContributions.operationId],
    name: 'clan_war_missions_contribution_operation_fk',
  }),
  /** One combined strike per operation, whatever a redelivered launch tries. */
  uniqueIndex('clan_war_missions_aggregate_idx')
    .on(t.operationId, t.leg)
    .where(sql`${t.contributionId} IS NULL`),
  /** One of each leg per wave, whatever a retried return planner tries. */
  uniqueIndex('clan_war_missions_contribution_leg_idx')
    .on(t.contributionId, t.leg)
    .where(sql`${t.contributionId} IS NOT NULL`),
  index('clan_war_missions_operation_idx').on(t.operationId),
  check(
    'clan_war_missions_leg_check',
    sql`${t.leg} IN ('SUPPORT_OUT', 'SUPPORT_RETURN', 'COMBINED_ATTACK', 'BATTLE_RETURN')`,
  ),
  check(
    'clan_war_missions_binding_check',
    sql`(${t.leg} = 'COMBINED_ATTACK') = (${t.contributionId} IS NULL)`,
  ),
]);

/**
 * ONE COMMANDER'S WHOLE PART IN ONE OPERATION, aggregated across their waves.
 *
 * This is what the report is projected from and what decides who may READ it —
 * authority comes from having been in the battle, not from current membership, so
 * a commander who leaves the clan afterwards keeps their own history.
 */
export const clanWarParticipantResults = pgTable('clan_war_participant_results', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  operationId: uuid('operation_id').notNull().references(() => clanWarOperations.id),
  reportId: uuid('report_id').references(() => battleReports.id),
  /** A snapshot, deliberately without a foreign key: a reclaimed seat must not erase history. */
  playerId: uuid('player_id').notNull(),
  sent: jsonb('sent').$type<Fleet>().notNull(),
  losses: jsonb('losses').$type<Fleet>().notNull(),
  survivors: jsonb('survivors').$type<Fleet>().notNull(),
  loot: jsonb('loot').$type<Resources>().notNull(),
  salvage: jsonb('salvage').$type<Resources>().notNull(),
  hullDamage: real('hull_damage').notNull().default(0),
  /** This commander's damaged survivors as they left the battle. Kalıcı gemi hasarı. */
  damage: jsonb('damage').$type<HpDamageLot[]>().notNull().default([]),
  /** The unnormalised score this commander earned, and the transfer it became. */
  dominionRaw: bigint('dominion_raw', { mode: 'number' }).notNull().default(0),
  dominionDelta: bigint('dominion_delta', { mode: 'number' }).notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex('clan_war_participant_results_idx').on(t.operationId, t.playerId),
  index('clan_war_participant_results_player_idx').on(t.playerId, t.createdAt),
  index('clan_war_participant_results_report_idx').on(t.reportId),
  check(
    'clan_war_participant_results_range_check',
    sql`${t.hullDamage} >= 0
      AND ${t.dominionRaw} BETWEEN -9007199254740991 AND 9007199254740991
      AND ${t.dominionDelta} BETWEEN -9007199254740991 AND 9007199254740991`,
  ),
]);

/**
 * THE JOINT WAR'S OWN SCORE JOURNAL, beside `dominion_events` and never inside it.
 *
 * `dominion_events` is one attacker against one defender and is unique per
 * mission; a joint war moves score for up to five attackers at once. Squeezing
 * that into the older table would have meant relaxing a uniqueness constraint the
 * ordinary lane depends on, so the ordinary lane keeps its shape and this table
 * carries the rest.
 *
 * Ids are snapshots without foreign keys, exactly as `dominion_events` explains:
 * a season freeze must still be able to reproduce a ledger after either seat has
 * been reclaimed.
 */
export const clanWarDominionEvents = pgTable('clan_war_dominion_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  operationId: uuid('operation_id').notNull(),
  reportId: uuid('report_id'),
  playerId: uuid('player_id').notNull(),
  role: text('role').$type<'ATTACKER' | 'DEFENDER'>().notNull(),
  rulesetVersion: integer('ruleset_version').notNull(),
  /** Distinct commanders with at least one hull in the fight, on each side. */
  attackerCount: integer('attacker_count').notNull(),
  defenderCount: integer('defender_count').notNull(),
  /** Team exchange before the head-count correction, and after it. */
  baseExchange: bigint('base_exchange', { mode: 'number' }).notNull(),
  adjustedTransfer: bigint('adjusted_transfer', { mode: 'number' }).notNull(),
  /** This commander's own movement, exactly as the ledger recorded it. */
  delta: bigint('delta', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex('clan_war_dominion_events_idx').on(t.operationId, t.playerId, t.role),
  index('clan_war_dominion_events_season_idx').on(t.seasonId),
  index('clan_war_dominion_events_player_idx').on(t.playerId),
  check('clan_war_dominion_events_role_check', sql`${t.role} IN ('ATTACKER', 'DEFENDER')`),
  check(
    'clan_war_dominion_events_count_check',
    sql`${t.attackerCount} >= 1 AND ${t.defenderCount} >= 1 AND ${t.rulesetVersion} > 0`,
  ),
  check(
    'clan_war_dominion_events_range_check',
    sql`${t.baseExchange} BETWEEN -9007199254740991 AND 9007199254740991
      AND ${t.adjustedTransfer} BETWEEN -9007199254740991 AND 9007199254740991
      AND ${t.delta} BETWEEN -9007199254740991 AND 9007199254740991`,
  ),
]);

/**
 * IMMUTABLE AUDIT BEHIND THE TREASURY BALANCE.
 *
 * Donations are irreversible and a disband burns what is left, so the cached
 * balance on `clans` is the only figure a player ever sees and this is the only
 * record of how it got there. The CHECKs below are the shape of each kind: a
 * donation only ever adds, a level-up only ever spends and climbs exactly one
 * rung, and a burn has no actor because nobody chose it wave by wave. A victory wreck (F2 E4)
 * only ever adds and has no actor either: the defence earned it, nobody donated it.
 */
export type ClanTreasuryEventKind = 'DONATION' | 'LEVEL_UP' | 'DISBAND_BURN' | 'VICTORY_WRECK';

export const clanTreasuryEvents = pgTable('clan_treasury_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  clanId: uuid('clan_id').notNull().references(() => clans.id),
  /** NULL only on a system burn nobody performed resource by resource. */
  actorPlayerId: uuid('actor_player_id').references(() => players.id),
  /** The world a donation came out of. NULL on anything that is not a donation. */
  sourcePlanetId: uuid('source_planet_id').references(() => planets.id),
  kind: text('kind').$type<ClanTreasuryEventKind>().notNull(),
  /** Signed deltas: positive into the purse, negative out of it. */
  alloy: bigint('alloy', { mode: 'number' }).notNull().default(0),
  crystal: bigint('crystal', { mode: 'number' }).notNull().default(0),
  deuterium: bigint('deuterium', { mode: 'number' }).notNull().default(0),
  levelBefore: integer('level_before'),
  levelAfter: integer('level_after'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('clan_treasury_events_source_planet_idx').on(t.sourcePlanetId),
  index('clan_treasury_events_clan_idx').on(t.clanId, t.createdAt),
  index('clan_treasury_events_actor_idx').on(t.actorPlayerId, t.createdAt),
  check(
    'clan_treasury_events_kind_check',
    sql`${t.kind} IN ('DONATION', 'LEVEL_UP', 'DISBAND_BURN', 'VICTORY_WRECK')`,
  ),
  check(
    'clan_treasury_events_shape_check',
    sql`CASE ${t.kind}
          WHEN 'DONATION' THEN ${t.actorPlayerId} IS NOT NULL
            AND ${t.sourcePlanetId} IS NOT NULL
            AND ${t.alloy} >= 0 AND ${t.crystal} >= 0 AND ${t.deuterium} >= 0
            AND ${t.alloy} + ${t.crystal} + ${t.deuterium} > 0
            AND ${t.levelBefore} IS NULL AND ${t.levelAfter} IS NULL
          WHEN 'LEVEL_UP' THEN ${t.actorPlayerId} IS NOT NULL
            AND ${t.sourcePlanetId} IS NULL
            AND ${t.alloy} <= 0 AND ${t.crystal} <= 0 AND ${t.deuterium} <= 0
            AND ${t.levelBefore} BETWEEN 1 AND 9
            AND ${t.levelAfter} = ${t.levelBefore} + 1
          WHEN 'DISBAND_BURN' THEN ${t.sourcePlanetId} IS NULL
            AND ${t.alloy} <= 0 AND ${t.crystal} <= 0 AND ${t.deuterium} <= 0
            AND ${t.levelBefore} IS NULL AND ${t.levelAfter} IS NULL
          WHEN 'VICTORY_WRECK' THEN ${t.actorPlayerId} IS NULL
            AND ${t.sourcePlanetId} IS NULL
            AND ${t.alloy} >= 0 AND ${t.crystal} >= 0 AND ${t.deuterium} >= 0
            AND ${t.alloy} + ${t.crystal} + ${t.deuterium} > 0
            AND ${t.levelBefore} IS NULL AND ${t.levelAfter} IS NULL
          ELSE false
        END`,
  ),
  check(
    'clan_treasury_events_range_check',
    sql`${t.alloy} BETWEEN -9007199254740991 AND 9007199254740991
      AND ${t.crystal} BETWEEN -9007199254740991 AND 9007199254740991
      AND ${t.deuterium} BETWEEN -9007199254740991 AND 9007199254740991`,
  ),
]);

export interface StrategicLevelChange {
  kind: 'BUILDING' | 'INSTRUMENT';
  id: string;
  before: number;
  after: number;
}

export interface StrategicDestroyedOrder {
  kind: BuildOrderKind;
  subject: string;
  count: number;
  cost: Resources;
}

/** A Death Star's durable private history and season damage ledger. D103. */
export const strategicImpacts = pgTable('strategic_impacts', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  missionId: uuid('mission_id').notNull().references(() => missions.id),
  attackerPlayerId: uuid('attacker_player_id').notNull().references(() => players.id),
  defenderPlayerId: uuid('defender_player_id').references(() => players.id),
  targetPlanetId: uuid('target_planet_id').notNull().references(() => planets.id),
  outcome: text('outcome')
    .$type<'FIRST_STRIKE' | 'CAPTURED' | 'INEFFECTIVE' | 'INTERCEPTED' | 'MOON_CRACKED' | 'MOON_DESTROYED'>()
    .notNull(),
  damage: real('damage').notNull().default(0),
  destroyedFleet: jsonb('destroyed_fleet').$type<Fleet>().notNull().default({}),
  /** Exact losses, stored at resolution because none can be reconstructed later. */
  destroyedResources: jsonb('destroyed_resources').$type<Resources>().notNull().default({
    alloy: 0,
    crystal: 0,
    deuterium: 0,
  }),
  levelChanges: jsonb('level_changes').$type<StrategicLevelChange[]>().notNull().default([]),
  destroyedOrders: jsonb('destroyed_orders').$type<StrategicDestroyedOrder[]>().notNull().default([]),
  shieldDestroyed: real('shield_destroyed').notNull().default(0),
  /**
   * WHAT THE HIT DID TO A COLONY'S LOYALTY. Owner, 2026-10-01.
   *
   * Both null on a capital, a caretaker world and an impact that did nothing — only a
   * colony has loyalty to lose. `loyaltyAfter` at zero is the hit that took the world:
   * the secession it books turns it NEUTRAL a moment later.
   */
  loyaltyBefore: real('loyalty_before'),
  loyaltyAfter: real('loyalty_after'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('strategic_impacts_target_idx').on(t.targetPlanetId),
  uniqueIndex('strategic_impacts_mission_idx').on(t.missionId),
  index('strategic_impacts_attacker_idx').on(t.attackerPlayerId, t.createdAt),
  index('strategic_impacts_defender_idx').on(t.defenderPlayerId, t.createdAt),
]);

/**
 * One anti-strategic launch, including the exact eight-second scene clients replay.
 * The mission is already prevented from landing when this row is written; the
 * scheduled impact closes the visual event and delivers its reports exactly once.
 */
export const strategicInterceptions = pgTable('strategic_interceptions', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  missionId: uuid('mission_id').notNull().references(() => missions.id),
  attackerPlayerId: uuid('attacker_player_id').notNull().references(() => players.id),
  defenderPlayerId: uuid('defender_player_id').notNull().references(() => players.id),
  targetPlanetId: uuid('target_planet_id').notNull().references(() => planets.id),
  chargeId: uuid('charge_id').notNull().references(() => strategicAssets.id),
  trigger: text('trigger').$type<'RADAR' | 'TELESCOPE'>().notNull(),
  launchAt: timestamp('launch_at', { withTimezone: true }).notNull(),
  impactAt: timestamp('impact_at', { withTimezone: true }).notNull(),
  launchX: real('launch_x').notNull(),
  launchY: real('launch_y').notNull(),
  launchZ: real('launch_z').notNull(),
  deathStarFromX: real('death_star_from_x').notNull(),
  deathStarFromY: real('death_star_from_y').notNull(),
  deathStarFromZ: real('death_star_from_z').notNull(),
  collisionX: real('collision_x').notNull(),
  collisionY: real('collision_y').notNull(),
  collisionZ: real('collision_z').notNull(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('strategic_interceptions_target_idx').on(t.targetPlanetId),
  index('strategic_interceptions_attacker_idx').on(t.attackerPlayerId),
  uniqueIndex('strategic_interceptions_mission_idx').on(t.missionId),
  index('strategic_interceptions_season_time_idx').on(t.seasonId, t.launchAt, t.impactAt),
  index('strategic_interceptions_defender_idx').on(t.defenderPlayerId, t.launchAt),
  check('strategic_interceptions_trigger_check', sql`${t.trigger} IN ('RADAR', 'TELESCOPE')`),
  check('strategic_interceptions_window_check', sql`${t.impactAt} > ${t.launchAt}`),
]);

/** `originPlanetId` is never exposed below Radar L5. Watching is silent; probing is loud. */
export const scanEvents = pgTable('scan_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  targetPlanetId: uuid('target_planet_id').notNull().references(() => planets.id),
  originPlanetId: uuid('origin_planet_id').notNull().references(() => planets.id),
  detected: boolean('detected').notNull(),
  /** The target's probe battery caught it and shot it down in orbit (2026-11-24). Always detected. */
  shotDown: boolean('shot_down').notNull().default(false),
  bearing: text('bearing'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('scans_target_idx').on(t.targetPlanetId, t.createdAt),
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('scans_origin_idx').on(t.originPlanetId),
]);

/**
 * ONE WORLD'S PROBE DEFENCE BATTERY. Owner, 2026-11-24 (`docs/sonda-bataryasi-plani-2026-11-24.md`).
 *
 * World hardware: it stays with the world when the world changes hands and goes when the
 * world row goes, hence the cascade. Nothing here is ticked. The battery is built at
 * `readyAt`, and `charges` stood at `chargedAt`; `probeBatteryCharges` derives the rest.
 */
export const probeBatteries = pgTable('probe_batteries', {
  planetId: uuid('planet_id').primaryKey().references(() => planets.id, { onDelete: 'cascade' }),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  readyAt: timestamp('ready_at', { withTimezone: true }).notNull(),
  charges: integer('charges').notNull(),
  chargedAt: timestamp('charged_at', { withTimezone: true }).notNull(),
  /** The working level (owner, 2026-11-24: four levels). */
  level: integer('level').notNull().default(1),
  /** An upgrade under way: the level it brings and when it lands. Folded in lazily (`settleProbeBattery`). */
  upgradeLevel: integer('upgrade_level'),
  upgradeStartedAt: timestamp('upgrade_started_at', { withTimezone: true }),
  upgradeReadyAt: timestamp('upgrade_ready_at', { withTimezone: true }),
});

/** A probe a battery shot down: the attacker's loss line, the galaxy's moment, the measurement (§7.1). */
export const probeShots = pgTable('probe_shots', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  missionId: uuid('mission_id').notNull().references(() => missions.id, { onDelete: 'cascade' }),
  attackerPlayerId: uuid('attacker_player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  defenderPlayerId: uuid('defender_player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  targetPlanetId: uuid('target_planet_id').notNull().references(() => planets.id, { onDelete: 'cascade' }),
  /** When the last round hit the craft. */
  shotAt: timestamp('shot_at', { withTimezone: true }).notNull(),
  /** Where on the probe's approach it was hit, in game units (`probeShotMoment`). */
  x: real('x').notNull(),
  y: real('y').notNull(),
  z: real('z').notNull(),
  /** When the battery opened fire, `fireLeadSeconds` before the hit, and where the craft was then. */
  firedAt: timestamp('fired_at', { withTimezone: true }).notNull(),
  fromX: real('from_x').notNull(),
  fromY: real('from_y').notNull(),
  fromZ: real('from_z').notNull(),
}, (t) => [
  uniqueIndex('probe_shots_mission_idx').on(t.missionId),
  index('probe_shots_attacker_idx').on(t.attackerPlayerId, t.shotAt),
  index('probe_shots_target_idx').on(t.targetPlanetId, t.shotAt),
  index('probe_shots_defender_idx').on(t.defenderPlayerId),
  // The galaxy's traffic read: every shot of a season inside the witness window.
  index('probe_shots_season_idx').on(t.seasonId, t.shotAt),
]);

/**
 * What a probe brought back, for the OBSERVER's eyes only.
 *
 * Deliberately a separate table from `scan_events`. Those two rows describe the
 * same event from opposite sides — this one names the target and its contents,
 * that one names the origin. Merging them would put the fog enforcement one
 * mistaken `select *` away from telling a defender exactly who scanned them.
 *
 * Values are stored as bands, already fuzzed by probe accuracy. The true numbers
 * are never persisted here, so even a leak of this table reveals only what the
 * observer was entitled to see.
 */
export const probeReports = pgTable('probe_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  observerPlayerId: uuid('observer_player_id').notNull().references(() => players.id),
  targetPlanetId: uuid('target_planet_id').notNull().references(() => planets.id),
  missionId: uuid('mission_id').notNull().references(() => missions.id),
  /** 0.30–1.00. Shown to the player so they know how much to trust the bands. */
  accuracy: real('accuracy').notNull(),
  stock: jsonb('stock').$type<{ low: number; high: number }>().notNull(),
  /** Null until the observer has earned isotope spectroscopy. */
  deuteriumStock: jsonb('deuterium_stock').$type<{ low: number; high: number }>(),
  defence: jsonb('defence').$type<{ low: number; high: number }>().notNull(),
  fleetSize: jsonb('fleet_size').$type<{ low: number; high: number }>().notNull(),
  /**
   * THE THREE READINGS D199 ADDED, each null on a report written before it.
   *
   *   · `classReading` — the counter-cycle shape of what fires, as far as this
   *     probe's accuracy could tell (`classReading` in the rules).
   *   · `shield` — the Aegis charge at arrival, after its regeneration.
   *   · `unarmed` — hulls in the defending line that fire nothing: a DECISIVE raid
   *     still has to sink every one.
   */
  classReading: jsonb('class_reading').$type<ClassReading>(),
  shield: jsonb('shield').$type<{ low: number; high: number }>(),
  unarmed: jsonb('unarmed').$type<{ low: number; high: number }>(),
  fleetHome: boolean('fleet_home').notNull(),
  /**
   * KLAN SAVUNMA DESTEĞİ, 2026-10-01 (owner K9). The world's defence posture, exact —
   * a setting is outside, not inside — and the clanmates' waves standing there as a
   * reading of their own, fuzzed like the home fleet's. Null on every report from a
   * season without the feature; `support` null on a world nobody supported.
   */
  posture: text('posture').$type<DefencePosture>(),
  support: jsonb('support').$type<ProbeSupportReading>(),
  /**
   * KLAN PERKLERİ (F2 E5, owner 2026-11-10). The target clan's level at the look — what its
   * alarm and corridor make of a raid. Null outside a clan, in a levelless clan, and on every
   * report written before it.
   */
  clanLevel: integer('clan_level'),
  strategicStatus: text('strategic_status').$type<'READY' | 'BUILDING' | 'NONE' | 'UNKNOWN'>(),
  /** Whether the target's radar caught it — the observer learns this too. */
  detected: boolean('detected').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  /**
   * WHAT THE WORLD LOOKED LIKE FROM OUTSIDE, AT THE MOMENT OF THE PROBE. D127.
   *
   * Everything above is a BAND — stock, defence, fleet size, fuzzed by accuracy.
   * This is the other half, and it is exact rather than fuzzed because it is what
   * a craft in orbit can simply SEE: whose flag is on the world, how developed it
   * is, what is in orbit, whether a dome is up.
   *
   * It exists because D127 made all of that private. It used to be on
   * `/api/galaxy` for every world in the disc, so there was nothing to record; now
   * a world outside a commander's Telescope reach is an unmarked point until a
   * probe has been there, and this is what the probe brings home.
   *
   * FROZEN, AND THAT IS THE FEATURE. The observer goes on seeing these values
   * until they probe again, however much the target builds in the meantime — the
   * city you visited once and never returned to. It needs no expiry for the same
   * reason: an old record decays in value on its own as its subject grows past it,
   * which punishes exactly the commander who stopped looking.
   *
   * Null on reports written before D127, which render as they always did.
   */
  silhouette: jsonb('silhouette').$type<{
    skin?: { id: PlanetSkinId; status: PlanetSkinStatus };
    owner: string;
    /** Optional frozen identity for records created before country labels. */
    country?: CountryCode;
    controllerPlayerId: string | null;
    clan: { id: string; name: string; tag: string } | null;
    kind: 'CAPITAL' | 'COLONY' | 'NEUTRAL';
    coreLevel: number;
    satellites: string[];
    shielded: boolean;
    /** The moon at the look (S23, S53): its rarity exactly, its fleet as a band. Absent where there is none. */
    /** A base season's world read as a base (G6b): the loot this sender would find, the guns, the fleet at home (a band per type since 2026-12-16). */
    base?: BaseReading;
    moon?: ProbeMoonReading;
    /** The rarity the observer now remembers (S53); kept when the record becomes a world memory. */
    moonRarity?: MoonRarity;
    /**
     * WHAT THIS COMMANDER HAS RESEARCHED INTO THEIR HULLS. T9 · D124.
     *
     * A 56% multiplier (D169) nobody can see would silently eat the value of every
     * scouting flight, and D124 is blunt: a rule the player cannot SEE is not a
     * rule. So the doctrines are a PROBE product — earned, never public — and
     * they freeze at the look like everything else here. Absent on reports
     * written before this existed, which read as no research at all.
     *
     * Written only before combat v3; a newer report carries `research` instead.
     */
    doctrines?: Partial<Record<ResearchProjectId, number>>;
    /** Combat research as windows holding each level (combat v3, owner 2026-10-25). */
    research?: Partial<Record<ResearchProjectId, { low: number; high: number }>>;
    /**
     * HOW MANY DEATH STARS THIS WORLD CAN SHOOT DOWN. T10 · owner, 2026-10-01.
     *
     * The READY charges on the pad at the look — one charge downs one weapon — and
     * what turns a strategic strike from a pure resource decision into an
     * INTELLIGENCE one. Never public, so the only way to know is to have looked.
     * Reports written before the count carried an `interceptor` flag instead; they
     * read as never measured.
     */
    interceptors?: number;
    /**
     * THE PROBE BATTERY AT THE LOOK (2026-11-24): ready charges of its capacity, exact like
     * the interceptor count; null when the world had none built. Absent on older reports.
     */
    probeBattery?: { ready: number; capacity: number } | null;
    /**
     * A COLONY'S LOYALTY AT THE LOOK, rounded up. Owner, 2026-10-01: a Death Star takes
     * twenty and a colony at twenty or less goes NEUTRAL. Absent on capitals and neutrals.
     */
    loyalty?: number;
    /** Bildirim Merkezi as the probe read it: one rung of the ladder, or UNKNOWN (decision 8). */
    notificationCenter?: CenterReading;
  }>(),
  /**
   * When the probe got home with it. NULL means still in the air.
   *
   * The snapshot is taken on arrival — that is the moment being measured, and it
   * is also when the target's radar has its chance — but the observer cannot read
   * any of it until the craft is back. Intel that teleports home is not a journey
   * anyone has to plan around.
   */
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('probe_reports_target_idx').on(t.targetPlanetId),
  index('probe_reports_observer_idx').on(t.observerPlayerId, t.createdAt),
  /**
   * THE GALAXY READ'S OWN INDEX. D127.
   *
   * `rememberedWorlds` runs on every `/api/galaxy` and asks for one commander's
   * reports newest-delivered first. The index above is on `createdAt`, so it
   * cannot serve that ordering — a season's worth of probes would be sorted from
   * scratch on the hottest read in the game.
   */
  index('probe_reports_memory_idx').on(t.observerPlayerId, t.deliveredAt),
  uniqueIndex('probe_reports_mission_idx').on(t.missionId),
  check(
    'probe_reports_posture_check',
    sql`${t.posture} IS NULL OR ${t.posture} IN ('ESCAPE', 'SUPPORT', 'HOLD', 'ESCAPE_SUPPORT')`,
  ),
]);

/**
 * WHAT ONE COMMANDER LAST HAD EYES ON, PER WORLD. D127 · D151.
 *
 * The table name predates D151 and is now narrower than the thing it holds: this
 * is no longer "the newest probe report per target" but the newest LOOK, whatever
 * craft took it. A raiding fleet crosses the same distance a probe does, arrives
 * at the same coordinates and fights in that world's orbit — and until D151 it
 * brought back nothing the map would draw, so the disc went on showing a probe
 * record from three owners ago while its owner had literally just been there.
 * Renaming the table would cost a migration on a live season for a word; the
 * column below states the source instead.
 *
 * `probe_reports` remains the complete Intel-centre history, and a probe row still
 * points at the report it came from. A battle row points at none: there is no
 * report behind it, only the fact that a fleet was there.
 *
 * THE SILHOUETTE IS HELD HERE RATHER THAN JOINED. It used to be read through
 * `reportId`, which made the record structurally unable to come from anything but
 * a probe. `seenAt` duplicates the observation instant deliberately: it is the age
 * of the frozen facts, and it lets concurrent arrivals replace this pointer
 * atomically only when the candidate observation is newer.
 *
 * No foreign key cascades. Seasonal wipes and seat reclamation delete this child
 * explicitly, like the rest of this schema's audit-facing graph.
 */
export const probeWorldMemories = pgTable('probe_world_memories', {
  invalidatedAt: timestamp('invalidated_at', { withTimezone: true }),
  observerPlayerId: uuid('observer_player_id').notNull().references(() => players.id),
  targetPlanetId: uuid('target_planet_id').notNull().references(() => planets.id),
  /** The probe report this came from. NULL when a fleet took the look. */
  reportId: uuid('report_id').references(() => probeReports.id),
  /** Which craft's eyes these were. Never shown; it is here to be debuggable. */
  source: text('source').$type<'PROBE' | 'BATTLE' | 'SCAN'>().notNull().default('PROBE'),
  /**
   * The outside of the world as it was at `seenAt`. Same shape a probe report
   * carries, minus the two readings only a probe takes — a battle learns what a
   * world LOOKS like, never its research or what is on its interceptor pad.
   */
  silhouette: jsonb('silhouette').$type<{
    skin?: { id: PlanetSkinId; status: PlanetSkinStatus };
    owner: string;
    /** Same snapshot identity as the recorded owner, never today's controller. */
    country?: CountryCode;
    controllerPlayerId: string | null;
    clan: { id: string; name: string; tag: string } | null;
    kind: 'CAPITAL' | 'COLONY' | 'NEUTRAL';
    coreLevel: number;
    satellites: string[];
    shielded: boolean;
    doctrines?: Partial<Record<ResearchProjectId, number>>;
    research?: Partial<Record<ResearchProjectId, { low: number; high: number }>>;
    interceptors?: number;
    probeBattery?: { ready: number; capacity: number } | null;
    loyalty?: number;
    /** Frozen like the rest (S53, D127): a moon that later changed is read again only by looking again. */
    moonRarity?: MoonRarity;
  }>().notNull(),
  seenAt: timestamp('seen_at', { withTimezone: true }).notNull(),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('probe_world_memories_target_idx').on(t.targetPlanetId),
  primaryKey({ columns: [t.observerPlayerId, t.targetPlanetId] }),
  uniqueIndex('probe_world_memories_report_idx').on(t.reportId),
]);

/** Telescope assignments. The target is NEVER told this row exists. */
export const watches = pgTable('watches', {
  detachedAt: timestamp('detached_at', { withTimezone: true }),
  observerPlayerId: uuid('observer_player_id').notNull().references(() => players.id),
  observerPlanetId: uuid('observer_planet_id').notNull().references(() => planets.id),
  slot: integer('slot').notNull(),
  targetPlanetId: uuid('target_planet_id').notNull().references(() => planets.id),
  lastStatus: text('last_status'),
  lastConfirmedAt: timestamp('last_confirmed_at', { withTimezone: true }),
  /**
   * When this slot may be pointed somewhere new. D18.
   *
   * NULL means free. Set only when a slot that already held a target is
   * re-pointed — filling an empty slot costs nothing, because the price is
   * changing your mind rather than looking.
   *
   * The target is still never told anything: a cooldown is a cost the OBSERVER
   * pays, and nothing about it is readable from the watched planet's side.
   */
  cooldownUntil: timestamp('cooldown_until', { withTimezone: true }),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('watches_target_idx').on(t.targetPlanetId),
  primaryKey({ columns: [t.observerPlanetId, t.slot] }),
  index('watches_observer_player_idx').on(t.observerPlayerId),
]);

/**
 * THE COMMANDERS THIS ONE IS KEEPING AN EYE ON. D183.
 *
 * It was two columns on `players` — one planet, one commander — and D183 raised
 * the ceiling to `RIVAL.max` on the owner's instruction, which a pair of columns
 * cannot express. A row per mark, with the SLOT stored, because the slot is what
 * the disc draws the colour from: a mark that changed colour when an unrelated one
 * was cleared would be a different bookmark every time the list moved.
 *
 * NO FOREIGN KEY ON THE PLANET, deliberately, and the reason is D91's: a world can
 * be reclaimed, and a mark is a memory rather than a reference. The commander id
 * is the load-bearing half anyway — D97, a marked colony changing hands must not
 * silently re-point the mark at its new owner.
 *
 * IT GRANTS NOTHING AND REVEALS NOTHING. Exactly as the columns it replaces: D127
 * still decides what any of these worlds will tell the marker, and `isRivalNode`
 * refuses to draw a reticle on a world outside current sight.
 */
export const playerRivals = pgTable('player_rivals', {
  id: uuid('id').primaryKey().defaultRandom(),
  playerId: uuid('player_id').notNull().references(() => players.id),
  /** Where the mark was placed. The anchor a player recognises, never the rule. */
  planetId: uuid('planet_id').notNull(),
  /** Who it is really about. Survives that world changing hands. D97. */
  targetPlayerId: uuid('target_player_id').notNull(),
  /** 0..RIVAL.max-1. Fixed for the life of the mark, because it IS the colour. */
  slot: integer('slot').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  /** One mark per commander marked: pressing a second world of theirs is the same mark. */
  uniqueIndex('player_rivals_target_idx').on(t.playerId, t.targetPlayerId),
  /** And one mark per colour, which is what makes the slot a colour at all. */
  uniqueIndex('player_rivals_slot_idx').on(t.playerId, t.slot),
]);

/**
 * How much ore has been taken out of a rock. D19.
 *
 * THE ONLY THING STORED ABOUT AN ASTEROID. The field itself — where every rock
 * enters, how fast it crosses, how much it carries, when it leaves — is a pure
 * function of the season seed and is regenerated identically on the server, in the
 * simulator and on the client (A5). What a formula and a clock cannot derive is how
 * much somebody else already mined, so that is the one fact with a row.
 *
 * A row appears the first time anyone reaches that rock; no row means untouched.
 */
export const asteroidClaims = pgTable('asteroid_claims', {
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  /** Index into the generated field for this season's seed. */
  index: integer('index').notNull(),
  oreTaken: real('ore_taken').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
}, (t) => [primaryKey({ columns: [t.seasonId, t.index] })]);

/**
 * KİŞİSEL KAYALAR (plan 2026-11-20 §5.2, Faz 3). The two rocks a first game's landing lays beside the
 * capital, seen and mined by that commander alone. `index` is negative and drawn from its own sequence, so a
 * personal rock shares the season's claim ledger (`asteroid_claims`) and a run's `asteroid_index` without
 * ever meeting a rock of the shared field, whose indexes are never negative. Both keys cascade: a reclaimed
 * seat or a wiped season takes its rocks with it.
 */
export const personalRockIndexSeq = pgSequence('personal_rock_index_seq');
export const personalRocks = pgTable('personal_rocks', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  playerId: uuid('player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  index: integer('index').notNull().default(sql`-nextval('personal_rock_index_seq')`),
  spec: jsonb('spec').$type<Omit<AsteroidSpec, 'index'>>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex('personal_rocks_index_idx').on(t.index),
  index('personal_rocks_player_idx').on(t.playerId, t.expiresAt),
  check('personal_rocks_index_check', sql`${t.index} < 0`),
]);

/**
 * İNİŞ SONRASI İLK SAAT GÖREVLERİ (plan 2026-11-20 §5.3, Faz 4; playtest 2026-11-23).
 *
 * One row per first-game commander: tracks authentic player-driven step progression and holds the
 * commander's personal pirate spec under a negative index (`pirate_index < 0`, mirroring
 * `personal_rocks`) so it shares `pirate_state` and `pirate_raids` without ever colliding with the
 * shared pirate lane. Cascade-deleted with the player or season.
 */
export const personalPirateIndexSeq = pgSequence('personal_pirate_index_seq');
export const newcomerScenario = pgTable('newcomer_scenario', {
  playerId: uuid('player_id').primaryKey().references(() => players.id, { onDelete: 'cascade' }),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  step: text('step').$type<'LANDING' | 'MINE' | 'PIRATE' | 'PROBE' | 'WRAP_UP' | 'DONE' | 'DISMISSED'>().notNull(),
  pirateIndex: integer('pirate_index').notNull().default(sql`-nextval('personal_pirate_index_seq')`),
  pirateSpec: jsonb('pirate_spec').$type<Omit<PirateSpec, 'index'>>(),
  pirateSpawnedAt: timestamp('pirate_spawned_at', { withTimezone: true }),
  pirateDefeatedAt: timestamp('pirate_defeated_at', { withTimezone: true }),
  probeSentAt: timestamp('probe_sent_at', { withTimezone: true }),
  dismissedAt: timestamp('dismissed_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex('newcomer_scenario_pirate_index_idx').on(t.pirateIndex),
  index('newcomer_scenario_season_step_idx').on(t.seasonId, t.step),
  check('newcomer_scenario_pirate_index_check', sql`${t.pirateIndex} < 0`),
]);

/**
 * ONE HOUR OF THE DYNAMIC ASTEROID FIELD. 2026-09-16.
 *
 * The stored generation facts for a dynamic rock are the hour it belongs to: how
 * many commanders were active when the hour opened, when spawning could begin, the
 * lanes `planAsteroidHour` made, and the level weights in force then. Every rock is
 * re-derived from this row and the season secret, identically in every process, so
 * a row is written once and never updated — changing one would move rocks already
 * in the sky.
 */
/** A planned asteroid or pirate birth the spawn gate skipped. Never re-decided. */
export const spawnGateSkips = pgTable('spawn_gate_skips', {
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'ASTEROID' | 'PIRATE'>().notNull(),
  index: integer('index').notNull(),
  appearsAt: timestamp('appears_at', { withTimezone: true }).notNull(),
  decidedAt: timestamp('decided_at', { withTimezone: true }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.seasonId, t.kind, t.index] }),
  index('spawn_gate_skips_window_idx').on(t.seasonId, t.kind, t.appearsAt),
  check('spawn_gate_skips_kind_check', sql`${t.kind} IN ('ASTEROID', 'PIRATE')`),
]);

export const asteroidSpawnHours = pgTable('asteroid_spawn_hours', {
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  hourStartsAt: timestamp('hour_starts_at', { withTimezone: true }).notNull(),
  spawnFrom: timestamp('spawn_from', { withTimezone: true }).notNull(),
  /**
   * THE FIGURE THIS HOUR SPAWNED AGAINST — a rolling mean of recent eligible counts, frozen here
   * with the lanes so a rock's identity survives every later balance change.
   */
  activePlayers: integer('active_players').notNull(),
  /**
   * WHAT THE GALAXY ACTUALLY HELD THIS HOUR: commanders past the Sybil gate who played in the
   * window. Plan §15.6.
   *
   * Separate from `activePlayers` because the rolling window averages the RAW counts — averaging
   * its own smoothed output would filter twice, and a genuine rise in population would crawl
   * toward the truth without ever arriving.
   *
   * Hours written before the column existed are BACKFILLED from `activePlayers` by migration 0111,
   * never left at 0: the rolling window reads this figure, and a zero there is an empty galaxy —
   * after a mid-season deploy it would have spawned five hours against a sixth of the sky.
   */
  eligiblePlayers: integer('eligible_players').notNull().default(0),
  lanes: jsonb('lanes').$type<AsteroidHourLane[]>().notNull(),
  /** Frozen generation input; changing balance must not reroll an existing rock. */
  levelWeights: jsonb('level_weights').$type<readonly number[]>().notNull()
    .default(sql`'[0, 0.4, 0.27, 0.18, 0.1, 0.05]'::jsonb`),
  /** Null only for old-image hours; the reader uses the immutable pre-release v1 fallback. */
  generation: jsonb('generation').$type<AsteroidGeneration>(),
  /**
   * The hour's dynamic pirate lane (`PIRATE.dynamic`, ruleset 9+), written once with
   * the rock lanes. Null in a season on the derived per-seat lane, and in any hour
   * written before the column existed.
   */
  pirateLane: jsonb('pirate_lane').$type<PirateHourLane>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.seasonId, t.hourStartsAt] }),
  check('asteroid_spawn_hours_active_players_check', sql`${t.activePlayers} >= 0`),
]);

/**
 * WHAT HAS BEEN SHOT OFF A PIRATE, AND WHETHER IT IS GONE. D150.
 *
 * The rest of a pirate — its orbit, its roster, its hoard, its life — is a pure
 * function of the season key and is never stored (A5), exactly as `asteroid_claims`
 * stores only the ore somebody already took. What cannot be derived is what other
 * commanders have done to it, so that is the whole of this table.
 *
 * NO ROW MEANS UNTOUCHED. The living crew is always `roster(spec) − losses`, which
 * is why `losses` defaults to an empty fleet rather than being nullable: a caller
 * that forgets the row is missing gets an empty subtraction, not a crash.
 *
 * THERE IS DELIBERATELY NO DISCOVERY MEMORY HERE, and that absence is the feature.
 * A rock is remembered once seen (`sensor_epochs`, D143); a pirate is a CRAFT, and
 * a craft outside your circles does not exist for you (D123). Adding a discovered-at
 * column here — the reflex when copying the asteroid file — would quietly convert a
 * live sighting into permanent knowledge and punch a hole through the fog.
 */
export const pirateState = pgTable('pirate_state', {
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  /** Index into the generated pirate lane for this season's key. Server-only. */
  index: integer('index').notNull(),
  /** Cumulative hulls destroyed across every commander who has hit it. */
  losses: jsonb('losses').$type<Fleet>().notNull().default({}),
  /** Hoard already loaded by all raids, excluding separately recovered wreckage. */
  lootPaid: jsonb('loot_paid').$type<Resources>().notNull().default({ alloy: 0, crystal: 0, deuterium: 0 }),
  /** Set once, by the raid that wiped it out. */
  destroyedAt: timestamp('destroyed_at', { withTimezone: true }),
  destroyedByPlayerId: uuid('destroyed_by_player_id').references(() => players.id),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.seasonId, t.index] }),
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('pirate_state_destroyed_by_idx').on(t.destroyedByPlayerId),
]);

/**
 * WRECKAGE LEFT BY A BATTLE. D32.
 *
 * Sits at the DEFENDER's planet — that is what makes it a landmark at a known
 * address, and what makes it public information about who was fought.
 *
 * NOTHING ABOUT ITS CURRENT VALUE IS STORED (A5). The initial piles and the clock
 * give the decay; `takenAlloy`/`takenCrystal` give what has already been carried
 * off. `debrisRemaining()` in `@astera/rules` is the only thing that combines
 * them, so the server, the client and any test all read the same number.
 *
 * There is no `expiresAt` and no scheduled event to expire one. A field that
 * nobody harvests simply stops being worth anything, and the row is swept with the
 * season.
 */
export const debrisFields = pgTable('debris_fields', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  /**
   * THE WORLD THIS WRECKAGE IS IN ORBIT AROUND — and since D150 there may be none.
   *
   * Every battle used to happen at an address, so this was NOT NULL and both the
   * harvest launch and the renderer read the coordinates off the planet row. A
   * pirate battle happens at a rendezvous in open space, which has no address, so
   * the column is nullable and the position moved into this table (see `x/y/z`).
   *
   * It is kept rather than replaced: a wreck over a world still orbits that world,
   * and the ring is drawn against its radius.
   */
  planetId: uuid('planet_id').references(() => planets.id),
  /**
   * WHERE THE WRECKAGE ACTUALLY IS. Always set, including over a world.
   *
   * Populated for every field rather than only for the void ones, so no reader has
   * to branch on which kind it is holding — one position, one code path. A planet
   * never moves, so copying its coordinates at creation cannot go stale, and the
   * alternative (resolve through `planetId` when present, else these) is exactly
   * the sort of two-answer question this codebase keeps paying for.
   */
  x: real('x').notNull(),
  y: real('y').notNull(),
  z: real('z').notNull(),
  /** The battle that made it, so a report can point at its own wreckage. */
  missionId: uuid('mission_id').references(() => missions.id),
  /** The pirate raid that made it. NULL on every world battle. D150. */
  pirateRaidId: uuid('pirate_raid_id').references((): AnyPgColumn => pirateRaids.id),
  /** Ay §4.2: drawn beside the moon when a moon broke. Drawing only; the field is still collected at the world. */
  body: text('body').$type<WorldBody>().notNull().default('PLANET'),
  alloy: real('alloy').notNull(),
  crystal: real('crystal').notNull(),
  deuterium: real('deuterium').notNull().default(0),
  takenAlloy: real('taken_alloy').notNull().default(0),
  takenCrystal: real('taken_crystal').notNull().default(0),
  takenDeuterium: real('taken_deuterium').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('debris_mission_idx').on(t.missionId),
  index('debris_season_idx').on(t.seasonId, t.createdAt),
  index('debris_planet_idx').on(t.planetId),
  index('debris_pirate_raid_idx').on(t.pirateRaidId),
  check('debris_fields_body_check', sql`${t.body} in ('PLANET', 'MOON')`),
  /**
   * Exactly one anchor, and it is a constraint rather than a convention.
   *
   * A field with neither is unreachable by `reclaim`, and a field with both would
   * let two cleanup paths disagree about who owns it. `reports.ts` and
   * `reclaim.ts` both key off this being true.
   */
  check(
    'debris_fields_one_anchor',
    sql`(${t.planetId} is not null and ${t.pirateRaidId} is null)
        or (${t.planetId} is null and ${t.pirateRaidId} is not null)`,
  ),
]);

export const pirateRaidStatus = pgEnum('pirate_raid_status', ['outbound', 'returning', 'done']);

/**
 * ONE WORLD'S RAID AT ONE PIRATE. D150.
 *
 * Deliberately NOT a `missions` row, and for the reason written over `mining_runs`
 * one screen down: `missions.{originPlanetId, targetPlanetId}` are both NOT NULL
 * foreign keys to `planets`, and every query over that table assumes a fight
 * between two addresses. A pirate has no address. Bolting a nullable target planet
 * onto `missions` would put that assumption one forgotten `WHERE` clause away from
 * being wrong inside the fog layer, which is the most expensive place in this
 * codebase to be wrong.
 *
 * IT IS STILL A RAID, NOT A MINING RUN. The origin world reads `AWAY` for the
 * whole flight, the home-defence bar drops, and the fleet is a combat fleet under
 * `units.location = pirate:<id>` — the same namespaced parking `mining` uses, so a
 * raid fleet can never be double-counted as garrison or mistaken for a mission.
 *
 * `interceptX/Y/Z` is the point the fleet was aimed at, STORED rather than
 * re-derived. The rendezvous depends on the fleet's speed at launch and on where
 * the pirate was at that instant; re-solving it later would silently teleport a
 * flight onto a new course every time the pirate moved.
 */
export const pirateRaids = pgTable('pirate_raids', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...dispatchProvenanceColumns(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  /** Where it left from, and where its squadron is parked for the trip. */
  planetId: uuid('planet_id').notNull().references(() => planets.id),
  /**
   * WHO COMMITTED THE FLEET — WHICH IS NOT "WHOEVER HOLDS THE PAD WHEN IT LANDS".
   *
   * A raid parks its squadron off-world for the whole trip and its origin is an
   * ordinary colony, so the world can change hands mid-flight. Without this column
   * the return leg could only ask `planets.controller_player_id`, and the answer
   * on a captured world is the commander who just took it — the raid would hand
   * the squadron, the hoard and the towed hull to the attacker.
   *
   * `missions.owner_player_id` has carried exactly this for the same reason since
   * the first return leg existed; `safeHomePlanet` is the shared answer for where
   * that commander's fleet is actually delivered.
   */
  ownerPlayerId: uuid('owner_player_id').notNull().references(() => players.id),
  /** Index into this season's private pirate lane. Never serialised. */
  pirateIndex: integer('pirate_index').notNull(),
  status: pirateRaidStatus('status').notNull().default('outbound'),
  fleet: jsonb('fleet').$type<Fleet>().notNull(),
  /** Attacker doctrine, frozen at launch. D137. */
  tech: jsonb('tech').$type<TechLevels>(),
  interceptX: real('intercept_x').notNull(),
  interceptY: real('intercept_y').notNull(),
  interceptZ: real('intercept_z').notNull(),
  departAt: timestamp('depart_at', { withTimezone: true }).notNull(),
  arriveAt: timestamp('arrive_at', { withTimezone: true }).notNull(),
  /** NULL until it turns for home; NULL for ever if nothing survived. */
  homeAt: timestamp('home_at', { withTimezone: true }),
  loot: jsonb('loot').$type<Resources>(),
  /**
   * Wreck the squadron's Garbage Collectors lifted at the rendezvous. D200.
   * NULL when none came home — and on every raid written before the hull existed.
   */
  salvage: jsonb('salvage').$type<Resources>(),
  /** One hull towed home from a DECISIVE win, or NULL. */
  capturedHull: text('captured_hull').$type<HullId>(),
  /** Damage the hunting fleet carries home (`missions.damage`). Null: all whole. */
  damage: jsonb('damage').$type<HpDamageLot[]>(),
  radiationSettledAt: timestamp('radiation_settled_at', { withTimezone: true }),
  returnDepartAt: timestamp('return_depart_at', { withTimezone: true }),
  /**
   * WHEN ITS COMMANDER CALLED IT BACK, IF THEY DID. Owner, 2026-10-08.
   *
   * Set once by `recallPirateRaid`, before the engagement; the homecoming reads it to say
   * "called back" rather than "empty-handed", because nothing was fought.
   */
  recalledAt: timestamp('recalled_at', { withTimezone: true }),
}, (t) => [
  index('pirate_raids_analytics_order_idx').on(t.orderedAt).where(sql`${t.commandSource} = 'manual_http' AND ${t.analyticsVisitHash} IS NOT NULL`),
  index('pirate_raids_analytics_visit_idx').on(t.analyticsVisitHash).where(sql`${t.analyticsVisitHash} IS NOT NULL`),
  index('pirate_raids_planet_idx').on(t.planetId, t.status),
  index('pirate_raids_season_idx').on(t.seasonId, t.status),
  index('pirate_raids_owner_depart_idx').on(t.ownerPlayerId, t.departAt),
  /**
   * ONE RAID PER WORLD PER PIRATE, and the database is what guarantees it.
   *
   * A check inside the launch transaction would still lose a race between two
   * requests from the same world arriving in the same millisecond on two replicas.
   * The partial unique index refuses the second insert outright, so the rule holds
   * without the service having to be clever about it.
   */
  uniqueIndex('pirate_raids_planet_target_idx')
    .on(t.planetId, t.pirateIndex)
    .where(sql`status <> 'done'`),
]);

export type UnknownSignalStatus = 'open' | 'outbound' | 'returning' | 'done' | 'expired' | 'recalled' | 'lost';

/** Personal discoveries never belong in public galaxy/sensor queries. Seed and reward stay server-owned. */
export const unknownSignals = pgTable('unknown_signals', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  playerId: uuid('player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  seed: text('seed').notNull(),
  x: doublePrecision('x').notNull(), y: doublePrecision('y').notNull(), z: doublePrecision('z').notNull(),
  appearedAt: timestamp('appeared_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  status: text('status').$type<UnknownSignalStatus>().notNull().default('open'),
  originPlanetId: uuid('origin_planet_id').references(() => planets.id, { onDelete: 'set null' }),
  origin: jsonb('origin').$type<Vec3>(),
  fleet: jsonb('fleet').$type<Fleet>(),
  tech: jsonb('tech').$type<TechLevels>(),
  damage: jsonb('damage').$type<HpDamageLot[]>(),
  tierAtDispatch: integer('tier_at_dispatch'),
  departAt: timestamp('depart_at', { withTimezone: true }),
  arriveAt: timestamp('arrive_at', { withTimezone: true }),
  returnDepartAt: timestamp('return_depart_at', { withTimezone: true }),
  returnAt: timestamp('return_at', { withTimezone: true }),
  recalledAt: timestamp('recalled_at', { withTimezone: true }),
  radiationSettledAt: timestamp('radiation_settled_at', { withTimezone: true }),
  outcome: jsonb('outcome').$type<UnknownSignalOutcome>(),
  /** A base's signal (v2): what the Prospector finds, fixed as it leaves. `outcome` stays null there: others' traffic reads it. */
  content: jsonb('content').$type<SignalFind>(),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  /** A first game's first signal: its roll never ambushes (owner, 2026-10-20). */
  pirateFree: boolean('pirate_free').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex('unknown_signals_one_open_idx').on(t.playerId).where(sql`${t.status} = 'open'`),
  index('unknown_signals_owner_idx').on(t.playerId, t.status, t.appearedAt),
  index('unknown_signals_origin_idx').on(t.originPlanetId, t.status),
  index('unknown_signals_season_idx').on(t.seasonId, t.status),
  check('unknown_signals_status_check', sql`${t.status} in ('open','outbound','returning','done','expired','recalled','lost')`),
]);

/** Wall-clock discovery timers intentionally do not shift during vacation. Null nextAt stops a chain. */
export const unknownSignalState = pgTable('unknown_signal_state', {
  playerId: uuid('player_id').primaryKey().references(() => players.id, { onDelete: 'cascade' }),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  nextAt: timestamp('next_at', { withTimezone: true }),
  sequence: integer('sequence').notNull().default(0),
  /** Set by a first-game join; the first signal that actually appears spends it. */
  firstSignalSpared: boolean('first_signal_spared').notNull().default(false),
}, t => [index('unknown_signal_state_next_idx').on(t.nextAt)]);

export const tradeRunStatus = pgEnum('trade_run_status', ['outbound', 'returning', 'done']);

/**
 * A CONVOY SENT TO THE TİCARET GEMİSİ. D156.
 *
 * Deliberately NOT a `missions` row, for the reason written over `pirateRaids` one
 * screen up: `missions.{originPlanetId, targetPlanetId}` are both NOT NULL foreign
 * keys to `planets`, and every query over that table assumes a fight between two
 * addresses. A merchant has no address. Bolting a nullable target planet onto
 * `missions` would put that assumption one forgotten `WHERE` clause away from
 * being wrong inside the fog layer.
 *
 * THERE IS NO `trade_state` TABLE, AND THAT IS A DESIGN FACT RATHER THAN AN
 * OMISSION. A pirate has a crew that gets shot off and a hoard that gets taken
 * once, so `pirate_state` holds the one thing that cannot be derived — and D150
 * had to learn the hard way that `SELECT ... FOR UPDATE` cannot lock a row that
 * does not exist, so the row must be seeded before it is locked or two first hits
 * both fight a full crew and both collect the hoard. The merchant's stock is
 * unlimited and its rate is frozen on the occurrence: there is nothing about it
 * that a convoy mutates, so this lane has no row to seed and cannot reach that
 * race at all.
 *
 * `interceptX/Y/Z` is the point the fleet was aimed at, STORED rather than
 * re-derived, exactly as a pirate raid stores it. The rendezvous depends on the
 * convoy's speed at launch and on where the merchant was at that instant;
 * re-solving it later would silently teleport a flight onto a new course every
 * time the ship moved along its orbit.
 */
export const tradeRuns = pgTable('trade_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...dispatchProvenanceColumns(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  /** Which appearance of the merchant this convoy was sent to. */
  occurrenceId: uuid('occurrence_id').notNull().references(() => galaxyEventOccurrences.id),
  /** Where it left from, and where its squadron is parked for the trip. */
  planetId: uuid('planet_id').notNull().references(() => planets.id),
  /**
   * WHO COMMITTED THE FLEET — WHICH IS NOT "WHOEVER HOLDS THE PAD WHEN IT LANDS".
   *
   * The same column, for the same reason, as `pirate_raids.owner_player_id` (D150):
   * a convoy parks its squadron off-world for the whole trip and its origin may be
   * an ordinary colony, so the world can change hands mid-flight. Asking
   * `planets.controller_player_id` on the return leg would hand the squadron and
   * the goods to the commander who had just captured the pad. `safeHomePlanet` is
   * the shared answer for where this commander's fleet is actually delivered.
   */
  ownerPlayerId: uuid('owner_player_id').notNull().references(() => players.id),
  status: tradeRunStatus('status').notNull().default('outbound'),
  fleet: jsonb('fleet').$type<Fleet>().notNull(),
  /** What the convoy carries out. Already debited from the origin at launch. */
  give: jsonb('give').$type<Resources>().notNull(),
  /** HP seasons freeze armor/cargo with the physical launch, independently of live return propulsion. */
  tech: jsonb('tech').$type<TechLevels>(),
  damage: jsonb('damage').$type<HpDamageLot[]>(),
  radiationSettledAt: timestamp('radiation_settled_at', { withTimezone: true }),
  /** What it brings home. Credited on the return leg, never before. */
  want: jsonb('want').$type<Resources>().notNull(),
  /** Net want is frozen at launch; existing and recalled trades stay commission-free. */
  honorCommissionPct: integer('honor_commission_pct').$type<0 | 7 | 14>().notNull().default(0),
  /**
   * The occurrence's rate, frozen at launch — the D137 discipline applied to a
   * price. What was quoted on the launch screen is what the return leg pays, even
   * if the constant table moves underneath a live season.
   */
  rate: jsonb('rate').$type<TradeRate>().notNull(),
  interceptX: real('intercept_x').notNull(),
  interceptY: real('intercept_y').notNull(),
  interceptZ: real('intercept_z').notNull(),
  departAt: timestamp('depart_at', { withTimezone: true }).notNull(),
  arriveAt: timestamp('arrive_at', { withTimezone: true }).notNull(),
  /** NULL until it turns for home. */
  homeAt: timestamp('home_at', { withTimezone: true }),
  /** Outbound recall turns at this frozen point; existing normal trades keep their dock clock. */
  recalledAt: timestamp('recalled_at', { withTimezone: true }),
  recallFrom: jsonb('recall_from').$type<Vec3 & { home: Vec3 }>(),
}, (t) => [
  index('trade_runs_analytics_order_idx').on(t.orderedAt).where(sql`${t.commandSource} = 'manual_http' AND ${t.analyticsVisitHash} IS NOT NULL`),
  index('trade_runs_analytics_visit_idx').on(t.analyticsVisitHash).where(sql`${t.analyticsVisitHash} IS NOT NULL`),
  // F1.8 N6: deleting the row this points at (reclaim) checks this key by index, not by a table scan.
  index('trade_runs_owner_idx').on(t.ownerPlayerId),
  index('trade_runs_planet_idx').on(t.planetId, t.status),
  index('trade_runs_season_idx').on(t.seasonId, t.status),
  /*
    NO UNIQUE INDEX ON (planet_id, occurrence_id), AND THAT IS THE DECISION.

    `pirate_raids` carries `pirate_raids_planet_target_idx` because D150 caps a
    world at one raid per pirate and the database is what guarantees it. The
    merchant has no such cap: the owner ruled out a quota, a fee and a per-world
    convoy limit, because hold size, flight bays and prepaid fuel (D136) are
    already the brakes and they are the brakes the rest of the game runs on. A
    world may run as many convoys at one appearance as it can pay for.

    Written down rather than left absent so the gap reads as a decision. Should
    that ever change, the index to add is
    `uniqueIndex('trade_runs_planet_occurrence_idx').on(t.planetId, t.occurrenceId)
      .where(sql`status <> 'done'`)`.
  */
]);

export const intergalacticConvoyRunStatus = pgEnum('intergalactic_convoy_run_status', [
  'outbound', 'returning', 'done',
]);

/**
 * ONE WORLD'S ONCE-PER-OCCURRENCE STRIKE AT THE INTERGALACTIC CONVOY. D201.
 *
 * The launch roster and every point/timestamp are immutable snapshots. The
 * target keeps moving during the five-second engagement, so the first intercept
 * and the engagement-end return point are deliberately separate. Rewards are
 * NULL only until that engagement resolves; an empty prize is persisted as `{}`
 * so a retry can distinguish "rolled nothing" from "not rolled yet".
 */
export const intergalacticConvoyRuns = pgTable('intergalactic_convoy_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  occurrenceId: uuid('occurrence_id').notNull().references(() => galaxyEventOccurrences.id),
  /** Physical launch pad. Its active lock survives a change of controller. */
  planetId: uuid('planet_id').notNull().references(() => planets.id),
  /** The commander who committed the fleet, frozen independently from the pad. */
  ownerPlayerId: uuid('owner_player_id').notNull().references(() => players.id),
  status: intergalacticConvoyRunStatus('status').notNull().default('outbound'),
  fleet: jsonb('fleet').$type<Fleet>().notNull(),
  tech: jsonb('tech').$type<TechLevels>().notNull(),
  interceptX: doublePrecision('intercept_x').notNull(),
  interceptY: doublePrecision('intercept_y').notNull(),
  interceptZ: doublePrecision('intercept_z').notNull(),
  engagementEndX: doublePrecision('engagement_end_x').notNull(),
  engagementEndY: doublePrecision('engagement_end_y').notNull(),
  engagementEndZ: doublePrecision('engagement_end_z').notNull(),
  /** Immutable origin position; safe-home rerouting does not rewrite the visual path. */
  returnX: doublePrecision('return_x').notNull(),
  returnY: doublePrecision('return_y').notNull(),
  returnZ: doublePrecision('return_z').notNull(),
  departAt: timestamp('depart_at', { withTimezone: true }).notNull(),
  arriveAt: timestamp('arrive_at', { withTimezone: true }).notNull(),
  engagementEndsAt: timestamp('engagement_ends_at', { withTimezone: true }).notNull(),
  homeAt: timestamp('home_at', { withTimezone: true }).notNull(),
  productionCap: jsonb('production_cap').$type<Resources>().notNull(),
  resourceQualityFactor: doublePrecision('resource_quality_factor').notNull(),
  shipQualityFactor: doublePrecision('ship_quality_factor').notNull(),
  quotedResourceReward: jsonb('quoted_resource_reward').$type<Resources>().notNull(),
  /** Frozen independently from later Honor changes; old flights receive no modifier. */
  honorResourcePct: integer('honor_resource_pct').$type<-30 | -15 | 0 | 15 | 30>().notNull().default(0),
  damage: jsonb('damage').$type<HpDamageLot[]>(),
  radiationSettledAt: timestamp('radiation_settled_at', { withTimezone: true }),
  resourceReward: jsonb('resource_reward').$type<Resources>(),
  awardedFleet: jsonb('awarded_fleet').$type<Fleet>(),
  /**
   * THE STRIKE NEVER HAPPENED, AND THE WORLD IS NOT CHARGED FOR IT. D201.
   *
   * Set only by the outbound recovery path, when a `convoy_arrival` event failed
   * permanently and the wing was flown safely home without ever firing. The
   * occurrence quota is a ration of PLAYER decisions — one strike per world per
   * crossing — and a server fault is not one of those decisions, so a run that
   * ended this way must not hold the world's single shot for the rest of the
   * window. Fuel is a separate matter and stays spent: D136 refunds nothing, ever.
   *
   * Null on every ordinary row, which is what keeps the quota index below honest
   * for the runs that did fire.
   */
  abandonedAt: timestamp('abandoned_at', { withTimezone: true }),
}, (t) => [
  index('intergalactic_convoy_runs_season_status_idx').on(t.seasonId, t.status),
  index('intergalactic_convoy_runs_owner_status_idx').on(t.ownerPlayerId, t.status),
  uniqueIndex('intergalactic_convoy_runs_planet_active_idx')
    .on(t.planetId)
    .where(sql`${t.status} <> 'done'`),
  /**
   * ONE STRIKE PER WORLD PER CROSSING, FOR EVERY STRIKE THAT ACTUALLY HAPPENED.
   *
   * Partial on `abandoned_at IS NULL` since D201: an abandoned outbound run is
   * kept for its history and its notification, and releases the ration it never
   * spent.
   */
  uniqueIndex('intergalactic_convoy_runs_planet_occurrence_idx')
    .on(t.planetId, t.occurrenceId)
    .where(sql`${t.abandonedAt} IS NULL`),
  check(
    'intergalactic_convoy_runs_quality_check',
    sql`${t.resourceQualityFactor} BETWEEN 0 AND 1
      AND ${t.shipQualityFactor} BETWEEN 0 AND 1`,
  ),
  check(
    'intergalactic_convoy_runs_time_order_check',
    sql`${t.departAt} <= ${t.arriveAt}
      AND ${t.arriveAt} < ${t.engagementEndsAt}
      AND ${t.engagementEndsAt} = ${t.arriveAt} + INTERVAL '5 seconds'
      AND ${t.engagementEndsAt} <= ${t.homeAt}`,
  ),
  check(
    'intergalactic_convoy_runs_coordinates_check',
    sql`${t.interceptX} > '-Infinity'::double precision
      AND ${t.interceptX} < 'Infinity'::double precision
      AND ${t.interceptY} > '-Infinity'::double precision
      AND ${t.interceptY} < 'Infinity'::double precision
      AND ${t.interceptZ} > '-Infinity'::double precision
      AND ${t.interceptZ} < 'Infinity'::double precision
      AND ${t.engagementEndX} > '-Infinity'::double precision
      AND ${t.engagementEndX} < 'Infinity'::double precision
      AND ${t.engagementEndY} > '-Infinity'::double precision
      AND ${t.engagementEndY} < 'Infinity'::double precision
      AND ${t.engagementEndZ} > '-Infinity'::double precision
      AND ${t.engagementEndZ} < 'Infinity'::double precision
      AND ${t.returnX} > '-Infinity'::double precision
      AND ${t.returnX} < 'Infinity'::double precision
      AND ${t.returnY} > '-Infinity'::double precision
      AND ${t.returnY} < 'Infinity'::double precision
      AND ${t.returnZ} > '-Infinity'::double precision
      AND ${t.returnZ} < 'Infinity'::double precision`,
  ),
  check(
    'intergalactic_convoy_runs_reward_state_check',
    sql`(${t.status} = 'outbound'
          AND ${t.resourceReward} IS NULL
          AND ${t.awardedFleet} IS NULL)
      OR (${t.status} <> 'outbound'
          AND ${t.resourceReward} IS NOT NULL
          AND ${t.awardedFleet} IS NOT NULL)`,
  ),
  check(
    'intergalactic_convoy_runs_production_cap_check',
    sql`COALESCE((${t.productionCap}->>'alloy')::numeric >= 0, false)
      AND COALESCE((${t.productionCap}->>'crystal')::numeric >= 0, false)
      AND COALESCE((${t.productionCap}->>'deuterium')::numeric >= 0, false)`,
  ),
  check(
    'intergalactic_convoy_runs_quoted_reward_check',
    sql`COALESCE((${t.quotedResourceReward}->>'alloy')::numeric >= 0, false)
      AND COALESCE((${t.quotedResourceReward}->>'crystal')::numeric >= 0, false)
      AND COALESCE((${t.quotedResourceReward}->>'deuterium')::numeric >= 0, false)`,
  ),
  check(
    'intergalactic_convoy_runs_resource_reward_check',
    sql`${t.resourceReward} IS NULL OR (
      COALESCE((${t.resourceReward}->>'alloy')::numeric >= 0, false)
      AND COALESCE((${t.resourceReward}->>'crystal')::numeric >= 0, false)
      AND COALESCE((${t.resourceReward}->>'deuterium')::numeric >= 0, false))`,
  ),
]);

export const miningStatus = pgEnum('mining_status', ['outbound', 'returning', 'done']);

/**
 * A Prospector run at a passing rock. D19.
 *
 * Deliberately NOT a `missions` row. A mission flies between two planets and every
 * query over that table assumes it; a mining run has one planet and one moving
 * target, carries no combat fleet, and must never make its origin read `AWAY`.
 * Bolting a nullable target planet onto `missions` would have put that assumption
 * one forgotten `WHERE` clause away from being wrong in the fog layer.
 *
 * `interceptX/Y/Z` is the point the craft was aimed at, stored rather than
 * re-derived: the aim depends on the Drill level AT LAUNCH, and a player who
 * upgrades mid-flight must not have their craft silently teleport onto a new
 * course.
 */
export const miningRuns = pgTable('mining_runs', {
  id: uuid('id').primaryKey().defaultRandom(),
  ...dispatchProvenanceColumns(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  planetId: uuid('planet_id').notNull().references(() => planets.id),
  /** Launch actor; later control or placement changes cannot rewrite attribution. */
  ownerPlayerId: uuid('owner_player_id').references(() => players.id),
  /**
   * WHAT THIS RUN IS AIMED AT. D32.
   *
   * A harvest is the same shape as a mining run — craft leave, arrive, claim what
   * is left, come home — so it reuses this table rather than duplicating the
   * resolution path, the claim race, the traffic contact and the flight rendering.
   * Exactly one of `asteroidIndex` and `debrisFieldId` is set; the CHECK below is
   * what stops that from being a convention people forget.
   */
  targetKind: text('target_kind').notNull().default('asteroid').$type<'asteroid' | 'debris'>(),
  asteroidIndex: integer('asteroid_index'),
  debrisFieldId: uuid('debris_field_id').references(() => debrisFields.id),
  status: miningStatus('status').notNull().default('outbound'),
  /** How many craft went, and what one of them could carry when it left. */
  craft: integer('craft').notNull(),
  holdEach: real('hold_each').notNull(),
  interceptX: real('intercept_x').notNull(),
  interceptY: real('intercept_y').notNull(),
  interceptZ: real('intercept_z').notNull(),
  departAt: timestamp('depart_at', { withTimezone: true }).notNull(),
  arriveAt: timestamp('arrive_at', { withTimezone: true }).notNull(),
  /** Set only when the commander turns an outbound squadron around before contact. */
  recalledAt: timestamp('recalled_at', { withTimezone: true }),
  /** NULL until it turns for home. */
  homeAt: timestamp('home_at', { withTimezone: true }),
  /** What it actually got. Zero means it arrived to find the rock stripped. */
  minedAlloy: real('mined_alloy').notNull().default(0),
  minedCrystal: real('mined_crystal').notNull().default(0),
  minedDeuterium: real('mined_deuterium').notNull().default(0),
}, (t) => [
  index('mining_runs_analytics_order_idx').on(t.orderedAt).where(sql`${t.commandSource} = 'manual_http' AND ${t.analyticsVisitHash} IS NOT NULL`),
  index('mining_runs_analytics_visit_idx').on(t.analyticsVisitHash).where(sql`${t.analyticsVisitHash} IS NOT NULL`),
  index('mining_planet_idx').on(t.planetId, t.status),
  index('mining_season_idx').on(t.seasonId, t.status),
  index('mining_owner_depart_idx').on(t.ownerPlayerId, t.departAt),
  // Multiple independent craft may share a target. Origin-lock inventory and
  // bay checks, not target uniqueness, enforce launch capacity.
  check(
    'mining_one_target',
    sql`(asteroid_index is not null and debris_field_id is null)
     or (asteroid_index is null and debris_field_id is not null)`,
  ),
]);

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  playerId: uuid('player_id').notNull().references(() => players.id),
  kind: notificationKind('kind').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  seen: boolean('seen').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  /**
   * WHAT THIS IS ABOUT — a mission id, a mining run id, or nothing. D45.
   *
   * It exists to make a notification IDEMPOTENT, which nothing here was. A worker
   * that commits its transaction and is killed before `complete()` has its event
   * returned to the queue by the reaper and handled again; `mission_arrival`
   * survives that because `claimMission` flips a status, but the radar warning had
   * no such guard and a redelivery wrote a second "incoming fleet" with a fresh
   * ETA. Measured, not theorised.
   *
   * No foreign key: the id names a row in one of several tables, and no column can
   * reference two. Nullable, because an unlock is about nothing but the player —
   * and PostgreSQL treats NULLs as distinct, so those rows are simply outside the
   * unique index rather than colliding with each other.
   */
  refId: uuid('ref_id'),
}, (t) => [
  index('notifications_analytics_time_idx').on(t.createdAt),
  index('notifications_player_idx').on(t.playerId, t.seen, t.createdAt),
  // The mailbox page in its exact order (listNotifications), read without a sort. Q1.
  // NULLS FIRST is what a plain DESC means; drizzle's default NULLS LAST would not match it.
  index('notifications_player_time_idx').on(t.playerId, t.createdAt.desc().nullsFirst(), t.id.desc().nullsFirst()),
  uniqueIndex('notifications_ref_idx').on(t.playerId, t.kind, t.refId),
]);

/* ── Bildirim Merkezi (docs/bildirim-merkezi-plani-2026-10-30.md) ───────── */

export const alertTiming = pgEnum('alert_timing', ['T3', 'T5', 'T15', 'RADAR']);

/**
 * THE COMMANDER'S NOTIFICATION CENTRE AND ITS WALLET. Built once per season; the
 * wallet only ever fills from a world's store (one way, confirmed) and empties into
 * alerts. Not on a planet, so a raid can never take it.
 */
export const notificationCenters = pgTable('notification_centers', {
  playerId: uuid('player_id').primaryKey().references(() => players.id),
  builtAt: timestamp('built_at', { withTimezone: true }).notNull(),
  /** Whole deuterium. */
  wallet: integer('wallet').notNull().default(0),
  timing: alertTiming('timing').notNull().default('T5'),
  /** Which paid kinds the commander buys; a kind missing here is on. */
  muted: jsonb('muted').$type<PaidAlertKind[]>().notNull().default([]),
}, (t) => [check('notification_centers_wallet_check', sql`${t.wallet} >= 0`)]);

/** An app install that can receive a push; an account's, so it outlives seasons. */
export const pushDevices = pgTable('push_devices', {
  token: text('token').primaryKey(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  platform: text('platform').notNull(),
  /** The app's language when it last registered: the push is written in it. */
  locale: text('locale').$type<'en' | 'tr' | 'de' | 'fr' | 'es' | 'ja'>().notNull(),
  utcOffsetMinutes: integer('utc_offset_minutes').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),
}, (t) => [
  index('push_devices_account_idx').on(t.accountId),
  check('push_devices_offset_check', sql`${t.utcOffsetMinutes} BETWEEN -840 AND 840`),
  check('push_devices_locale_check', sql`${t.locale} in ('en','tr','de','fr','es','ja')`),
]);

export const paidAlertStatus = pgEnum('paid_alert_status', ['PENDING', 'SENT', 'UNFUNDED', 'CANCELLED', 'NO_DEVICE']);

/**
 * ONE ALERT, ONE ROW: the ledger and the outbox. Unique per (player, kind, subject),
 * so a redelivered radar warning can never arm or charge a second time.
 */
export const paidAlerts = pgTable('paid_alerts', {
  id: uuid('id').primaryKey().defaultRandom(),
  playerId: uuid('player_id').notNull().references(() => players.id),
  kind: text('kind').$type<PaidAlertKind>().notNull(),
  /** The mission it is about. */
  refId: uuid('ref_id').notNull(),
  /** Null for an instant kind. */
  timing: alertTiming('timing'),
  sendAt: timestamp('send_at', { withTimezone: true }).notNull(),
  /** What was charged; set when settled. */
  price: integer('price'),
  status: paidAlertStatus('status').notNull().default('PENDING'),
  /** The push text's facts (target world, arrival). */
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  settledAt: timestamp('settled_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('paid_alerts_ref_idx').on(t.playerId, t.kind, t.refId),
  index('paid_alerts_player_time_idx').on(t.playerId, t.createdAt),
  index('paid_alerts_analytics_settled_idx').on(t.settledAt).where(sql`${t.settledAt} IS NOT NULL`),
]);

/** Dedupes retried actions — a flaky mobile connection must not double-launch. */
export const requestLog = pgTable('request_log', {
  id: uuid('id').primaryKey().defaultRandom(),
  idempotencyKey: text('idempotency_key').notNull(),
  playerId: uuid('player_id').notNull().references(() => players.id),
  operation: text('operation').notNull(),
  requestHash: text('request_hash').notNull(),
  response: jsonb('response').$type<unknown>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('request_log_scope_idx').on(t.playerId, t.operation, t.idempotencyKey),
  index('request_log_created_idx').on(t.createdAt),
]);

/**
 * A REWARD THAT HAS BEEN UNLOCKED, AND WHETHER IT HAS BEEN TAKEN.
 *
 * One row per (player, tier), and the primary key is the whole of the
 * once-only rule: a second claim is a duplicate-key violation rather than an
 * application check that two concurrent taps could both pass.
 *
 * THE TABLE DOES TWO JOBS BECAUSE THEY ARE THE SAME JOB SEEN FROM TWO ENDS.
 *
 *   · For the ten EARNED chains a row is written at the moment of claiming, with
 *     `claimedAt` set. Eligibility itself is never stored — it is counted from
 *     missions, runs and levels every time the panel is read — so a row here
 *     means "paid", full stop.
 *   · `SOCIAL` NO LONGER LIVES HERE — see `accountRewards` directly below. It is
 *     the one reward that is paid once per PERSON rather than once per season,
 *     and a row keyed on `players` cannot express that: the player row is deleted
 *     by a wipe and by the idle-seat reclaim, so the grant went with it and the
 *     same commander could be paid again every fortnight for one follow.
 *
 * The amounts are stored rather than re-read from `@astera/rules` at display
 * time, for the reason every ledger stores them: what a tier pays may be retuned,
 * and a receipt that changes retroactively is not a receipt.
 */
export const rewardGrants = pgTable('reward_grants', {
  playerId: uuid('player_id').notNull().references(() => players.id),
  /** `CHAIN:GOAL`, built by `rewardId()` in @astera/rules. Text, so retiring a
   *  chain leaves old rows readable instead of failing an enum cast. */
  rewardId: text('reward_id').notNull(),
  alloy: real('alloy').notNull().default(0),
  crystal: real('crystal').notNull().default(0),
  deuterium: real('deuterium').notNull().default(0),
  /** NULL means unlocked and waiting. Season-scoped tiers are only ever written claimed. */
  claimedAt: timestamp('claimed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.playerId, t.rewardId] })]);

/**
 * GÜNLÜK GÖREVLER (owner, 2026-11-24): the claim and nothing else. Progress is counted from the
 * day's own rows (`missions`, `mining_runs`, `battle_reports`, `arena_ships.last_sortie_at`), so
 * the only thing written is that a quest was paid on a UTC day — and the primary key makes a
 * second payment for the same quest and day impossible.
 */
export const dailyQuestClaims = pgTable('daily_quest_claims', {
  playerId: uuid('player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  /** `YYYY-MM-DD`, the UTC day the quest was done and paid. */
  day: text('day').notNull(),
  questId: text('quest_id').notNull(),
  alloy: real('alloy').notNull().default(0),
  crystal: real('crystal').notNull().default(0),
  /** Only v2's probe job pays it (owner 2026-12-26). */
  deuterium: real('deuterium').notNull().default(0),
  /** Micro-Honor this claim paid (owner 2026-11-24), frozen here so a later change of the amount rewrites nothing. */
  honorMicros: integer('honor_micros').notNull(),
  claimedAt: timestamp('claimed_at', { withTimezone: true }).notNull(),
}, (t) => [primaryKey({ columns: [t.playerId, t.day, t.questId] })]);

/**
 * A REWARD THAT IS PAID ONCE PER PERSON, FOR EVER. Owner instruction: *"twitter
 * takip bonusu kişiye 1 kez verilebilmeli. her sezon her sezon alamaz."*
 *
 * IT IS THE SAME SHAPE AS `reward_grants` KEYED ONE LEVEL UP, and that is the
 * whole feature. The account is the only identity in this database that outlives
 * a galaxy: `players` is deleted by `wipeAllServers` and by the idle-seat reclaim
 * (D70), which is exactly right for progress counted off a world that no longer
 * exists, and exactly wrong for an act performed on Twitter by a human being.
 *
 * SO NOTHING MAY DELETE FROM THIS TABLE. Not the wipe, not the reclaim, not the
 * season rollover. A row here is the sentence "this person has already been paid
 * for following us", and it is only true for as long as it is kept — which is why
 * the wipe's `delete(rewardGrants)` is deliberately NOT mirrored here, and why
 * that omission is stated at both sites rather than left to be noticed.
 *
 * `claimedAt` NULL means the operator has confirmed the follow and the commander
 * has not yet pressed the button. It stays NULL across a rollover, so somebody who
 * was granted the bonus on the last day of a season can still take it on the first
 * day of the next — paid once, but not lost.
 */
export const accountRewards = pgTable('account_rewards', {
  accountId: uuid('account_id').notNull().references(() => accounts.id),
  /** `CHAIN:GOAL`, built by `rewardId()`. Only chains with `scope: 'account'` land here. */
  rewardId: text('reward_id').notNull(),
  alloy: real('alloy').notNull().default(0),
  crystal: real('crystal').notNull().default(0),
  deuterium: real('deuterium').notNull().default(0),
  /** NULL means granted and waiting to be taken. */
  claimedAt: timestamp('claimed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.accountId, t.rewardId] })]);

/**
 * ONE REWARDED AD, FROM THE TICKET TO THE REWARD. 2026-11-10.
 *
 * The row id is the ticket and travels to AdMob as `custom_data`. Opening a ticket
 * spends nothing: only `verified_at`, written when Google's signed callback arrives,
 * counts against the account caps (`adAllowance`). Nothing else is counted anywhere.
 * `transaction_id` is Google's, so a retried callback lands on the same row.
 */
export const adWatches = pgTable('ad_watches', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  /** The seat the reward is aimed at, as it stood when the ticket was opened. */
  playerId: uuid('player_id').references(() => players.id, { onDelete: 'set null' }),
  placement: text('placement').notNull(),
  /** Placement-specific target; its handler parses it. */
  context: jsonb('context').$type<Record<string, unknown>>().notNull().default({}),
  status: text('status').$type<'ISSUED' | 'VERIFIED' | 'GRANTED' | 'VOID'>().notNull().default('ISSUED'),
  issuedAt: timestamp('issued_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  grantedAt: timestamp('granted_at', { withTimezone: true }),
  transactionId: text('transaction_id'),
  adUnit: text('ad_unit'),
  /** What the reward was, or why none came. */
  outcome: jsonb('outcome').$type<Record<string, unknown>>(),
}, (t) => [
  uniqueIndex('ad_watches_transaction_idx').on(t.transactionId),
  index('ad_watches_verified_idx').on(t.accountId, t.verifiedAt).where(sql`${t.verifiedAt} IS NOT NULL`),
  index('ad_watches_issued_idx').on(t.issuedAt),
  // A deleted commander sets its watches' seat to null; the key needs its own index for that.
  index('ad_watches_player_idx').on(t.playerId),
  check('ad_watches_status_check', sql`${t.status} IN ('ISSUED', 'VERIFIED', 'GRANTED', 'VOID')`),
  // Only an unconfirmed ticket lacks Google's confirmation; a VOID watch was still watched.
  check('ad_watches_verified_check', sql`(${t.status} = 'ISSUED') = (${t.verifiedAt} IS NULL)`),
  check('ad_watches_transaction_check', sql`(${t.verifiedAt} IS NULL) = (${t.transactionId} IS NULL)`),
  check('ad_watches_granted_check', sql`(${t.status} = 'GRANTED') = (${t.grantedAt} IS NOT NULL)`),
]);

/** Durable cadence/cursor shared by every worker replica. */
export const silentSpaceMaintenance = pgTable('silent_space_maintenance', {
  id: integer('id').primaryKey(),
  nextRunAt: timestamp('next_run_at', { withTimezone: true }).notNull(),
  cursorPlayerId: uuid('cursor_player_id'),
  lastRunAt: timestamp('last_run_at', { withTimezone: true }),
  lastResult: jsonb('last_result').$type<Record<string, unknown>>(),
});

/** Account-scoped, independently selected chat restrictions. Null expiry means permanent. */
export const chatMutes = pgTable('chat_mutes', {
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  channel: text('channel').$type<'general' | 'clan' | 'dm'>().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  actorAccountId: uuid('actor_account_id').references(() => accounts.id, { onDelete: 'set null' }),
}, (t) => [
  primaryKey({ columns: [t.accountId, t.channel] }),
  check('chat_mutes_channel_check', sql`${t.channel} IN ('general', 'clan', 'dm')`),
]);

/** Operator-only history; original masked text never appears in public projections. */
export const adminActions = pgTable('admin_actions', {
  id: uuid('id').primaryKey().defaultRandom(),
  actorAccountId: uuid('actor_account_id').references(() => accounts.id, { onDelete: 'set null' }),
  targetAccountId: uuid('target_account_id').references(() => accounts.id, { onDelete: 'cascade' }),
  action: text('action').notNull(),
  details: jsonb('details').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [index('admin_actions_target_idx').on(t.targetAccountId, t.createdAt)]);

/**
 * Permanent purchase/grant ledger for every cosmetic kind (planet skins today).
 * One right equips any number of owned worlds. The row outlives its account: a
 * deleted buyer leaves an anonymous record, so a fulfilled order stays fulfilled.
 */
export const cosmeticEntitlements = pgTable('cosmetic_entitlements', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'set null' }),
  cosmeticId: text('cosmetic_id').notNull(),
  source: text('source').notNull(),
  orderRef: text('order_ref').notNull(),
  grantedByAccountId: uuid('granted_by_account_id').references(() => accounts.id, { onDelete: 'set null' }),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('cosmetic_entitlements_account_cosmetic_idx').on(t.accountId, t.cosmeticId).where(sql`${t.revokedAt} IS NULL`),
  uniqueIndex('cosmetic_entitlements_order_idx').on(t.source, t.orderRef),
]);

/**
 * A COMMANDER'S YARIK SHIP (Y6a, plan 14 §7). One per commander, so a wipe that deletes the
 * commander deletes the ship: a new season chooses again. Repair and maintenance are stored as
 * their end only and read against the clock; `sortie_id` is the flight in the air, and ending a
 * flight clears it in the same transaction that lands the hold, which makes that landing happen once.
 */
export const arenaShips = pgTable('arena_ships', {
  playerId: uuid('player_id').primaryKey().references(() => players.id, { onDelete: 'cascade' }),
  ship: text('ship').$type<ShipClass>().notNull(),
  chosenAt: timestamp('chosen_at', { withTimezone: true }).notNull(),
  /** The one free change, once made (KG-X31: within 24 h of the first choice). */
  changedAt: timestamp('changed_at', { withTimezone: true }),
  fuel: doublePrecision('fuel').notNull(),
  ammo: doublePrecision('ammo').notNull(),
  /** Cargo still aboard: only a deploy recall leaves any (KG-A15). */
  holdAlloy: doublePrecision('hold_alloy').notNull().default(0),
  holdCrystal: doublePrecision('hold_crystal').notNull().default(0),
  holdDeuterium: doublePrecision('hold_deuterium').notNull().default(0),
  holdAsterium: doublePrecision('hold_asterium').notNull().default(0),
  /** Generation of the currently pending completion notice; superseded flights cannot notify it. */
  readyNoticeId: uuid('ready_notice_id'),
  /** One active admiral task; its native legs are in arena_admiral_legs. */
  admiralId: uuid('admiral_id'),
  readyAt: timestamp('ready_at', { withTimezone: true }),
  readyReason: text('ready_reason').$type<'repair' | 'service'>(),
  sortieId: uuid('sortie_id'),
  /** When the ship last flew into the Yarık: the one fact "enter the Yarık today" is counted from. */
  lastSortieAt: timestamp('last_sortie_at', { withTimezone: true }),
  /** The UTC day `sent_*` count for; another day starts them from zero. */
  transferDay: text('transfer_day'),
  sentAlloy: doublePrecision('sent_alloy').notNull().default(0),
  sentCrystal: doublePrecision('sent_crystal').notNull().default(0),
  sentDeuterium: doublePrecision('sent_deuterium').notNull().default(0),
  /** Y6b: the ship's level and the XP in its bar towards the next (never past a full bar). */
  level: integer('level').notNull().default(1),
  xp: integer('xp').notNull().default(0),
  /** Purchases per ability, separate from the class's free affinity rank (Y6c). */
  abilities: jsonb('abilities').$type<AbilityPoints>().notNull().default({}),
  /** Owner 2026-10-27: what a launch tops the tank and the magazine up to, in percent (rules LOADOUT). */
  fuelPlan: integer('fuel_plan').notNull().default(100),
  ammoPlan: integer('ammo_plan').notNull().default(100),
}, (t) => [
  check('arena_ships_ship_check', sql`${t.ship} IN ('akinci', 'muhafiz', 'kilavuz')`),
  check('arena_ships_ready_check', sql`(${t.readyAt} IS NULL) = (${t.readyReason} IS NULL)`),
  check('arena_ships_level_check', sql`${t.level} BETWEEN 1 AND 20 AND ${t.xp} >= 0`),
  check('arena_ships_plan_check', sql`${t.fuelPlan} IN (25, 50, 75, 100) AND ${t.ammoPlan} IN (0, 25, 50, 75, 100)`),
]);

/** One frozen commander task, independent of the native fleet tables and their return forks. */
export const arenaAdmirals = pgTable('arena_admirals', {
  id: uuid('id').primaryKey().defaultRandom(),
  playerId: uuid('player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  ship: text('ship').$type<ShipClass>().notNull(),
  level: integer('level').notNull(),
  status: text('status').$type<'active' | 'returned'>().notNull().default('active'),
  fought: boolean('fought').notNull().default(false),
  landedShips: integer('landed_ships').notNull().default(0), xp: integer('xp').notNull().default(0),
  /** Owner 2026-10-25: a lost battle sends the admiral to repair; XP follows the value both sides lost. */
  lost: boolean('lost').notNull().default(false), lostValue: integer('lost_value').notNull().default(0),
  /** When it turned home alone (its fleet lost, or left in a monument); `finishedAt` is then its landing. */
  homeDepartAt: timestamp('home_depart_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
}, t => [
  uniqueIndex('arena_admirals_active_player_idx').on(t.playerId).where(sql`${t.status} = 'active'`),
  check('arena_admirals_state_check', sql`${t.status} IN ('active','returned') AND ${t.level} BETWEEN 1 AND 20 AND ${t.landedShips} >= 0 AND ${t.xp} >= 0`),
  check('arena_admirals_lost_value_check', sql`${t.lostValue} >= 0`),
  check('arena_admirals_ship_check', sql`${t.ship} IN ('akinci','muhafiz','kilavuz')`),
]);
export const arenaAdmiralLegs = pgTable('arena_admiral_legs', {
  id: uuid('id').primaryKey().defaultRandom(),
  admiralId: uuid('admiral_id').notNull().references(() => arenaAdmirals.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<AdmiralFlightKind>().notNull(),
  refId: uuid('ref_id').notNull(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
}, t => [
  uniqueIndex('arena_admiral_leg_ref_idx').on(t.kind, t.refId),
  index('arena_admiral_leg_task_idx').on(t.admiralId),
  check('arena_admiral_leg_kind_check', sql`${t.kind} IN ('mission','pirate','mining','trade','convoy','monument','signal','defence')`),
]);

/** Y7: one forming/flying lobby per clan; completed matches keep their immutable loot ledger. */
export const arenaTeams = pgTable('arena_teams', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  clanId: uuid('clan_id').notNull().references(() => clans.id, { onDelete: 'cascade' }),
  solo: boolean('solo').notNull().default(false),
  state: text('state').$type<'forming' | 'flying' | 'finished' | 'cancelled'>().notNull().default('forming'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
}, t => [
  uniqueIndex('arena_teams_active_clan_idx').on(t.clanId).where(sql`${t.state} IN ('forming', 'flying')`),
  index('arena_teams_season_state_idx').on(t.seasonId, t.state),
  check('arena_teams_state_check', sql`${t.state} IN ('forming', 'flying', 'finished', 'cancelled')`),
]);

export const arenaTeamMembers = pgTable('arena_team_members', {
  id: uuid('id').primaryKey().defaultRandom(),
  teamId: uuid('team_id').notNull().references(() => arenaTeams.id, { onDelete: 'cascade' }),
  playerId: uuid('player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  ready: boolean('ready').notNull().default(false),
  fingerprint: text('fingerprint'),
  tactic: text('tactic').$type<Tactic>().notNull().default('smoke'),
  tactic2: text('tactic2').$type<Tactic>(),
  joinedAt: timestamp('joined_at', { withTimezone: true }).notNull(),
  releasedAt: timestamp('released_at', { withTimezone: true }),
  sortieId: uuid('sortie_id'),
  launch: jsonb('launch').$type<SortieLoadout>(),
  connectedAt: timestamp('connected_at', { withTimezone: true }),
  outcome: text('outcome').$type<SortieOutcome>(),
  extracted: jsonb('extracted').$type<ArenaResources>().notNull().default({ alloy: 0, crystal: 0, deuterium: 0 }),
  share: jsonb('share').$type<ArenaResources>(),
  claimedAt: timestamp('claimed_at', { withTimezone: true }),
  receipt: jsonb('receipt').$type<{ deposit: ArenaResources; overflow: ArenaResources }>(),
}, t => [
  uniqueIndex('arena_team_members_roster_idx').on(t.teamId, t.playerId),
  uniqueIndex('arena_team_members_active_player_idx').on(t.playerId).where(sql`${t.releasedAt} IS NULL`),
  uniqueIndex('arena_team_members_sortie_idx').on(t.sortieId).where(sql`${t.sortieId} IS NOT NULL`),
  index('arena_team_members_claim_idx').on(t.playerId, t.claimedAt),
  check('arena_team_members_tactic2_check', sql`${t.tactic2} IS NULL OR (${t.tactic2} IN ('smoke', 'cloak', 'illusion', 'radar') AND ${t.tactic2} <> ${t.tactic})`),
  check('arena_team_members_tactic_check', sql`${t.tactic} IN ('smoke', 'cloak', 'illusion', 'radar')`),
  check('arena_team_members_outcome_check', sql`${t.outcome} IS NULL OR ${t.outcome} IN ('extracted', 'dead', 'towed', 'recalled', 'test')`),
]);

/** Local intent binds a signed Paddle transaction to an account and the chosen offer. */
export const paddleSkinOrders = pgTable('paddle_skin_orders', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'set null' }),
  /** Kept as skin_id for compatibility with the tested, stashed sandbox ledger. */
  itemId: text('skin_id').notNull(),
  priceId: text('price_id').notNull(),
  transactionId: text('transaction_id'),
  customerId: text('customer_id'),
  status: text('status').$type<'PENDING' | 'COMPLETED' | 'REVOKED' | 'FAILED'>().notNull().default('PENDING'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('paddle_skin_orders_transaction_idx').on(t.transactionId),
  uniqueIndex('paddle_skin_orders_pending_idx').on(t.accountId, t.itemId)
    .where(sql`${t.status} = 'PENDING' AND ${t.accountId} IS NOT NULL`),
]);

export const paddleWebhookEvents = pgTable('paddle_webhook_events', {
  id: text('id').primaryKey(),
  eventType: text('event_type').notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
});

/** A refund can arrive before a completion; keep its transaction ID permanently. */
export const paddleReversals = pgTable('paddle_reversals', {
  transactionId: text('transaction_id').primaryKey(),
  action: text('action').notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Polar checkout intent. Kept separate from the historical Paddle ledger. */
export const polarSkinOrders = pgTable('polar_skin_orders', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'set null' }),
  itemId: text('item_id').notNull(),
  productId: uuid('product_id').notNull(),
  checkoutId: uuid('checkout_id'),
  checkoutUrl: text('checkout_url'),
  orderId: uuid('order_id'),
  status: text('status').$type<'PENDING' | 'COMPLETED' | 'REVOKED' | 'FAILED'>().notNull().default('PENDING'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('polar_skin_orders_checkout_idx').on(t.checkoutId),
  uniqueIndex('polar_skin_orders_order_idx').on(t.orderId),
  uniqueIndex('polar_skin_orders_pending_idx').on(t.accountId, t.itemId)
    .where(sql`${t.status} = 'PENDING' AND ${t.accountId} IS NOT NULL`),
]);

/** Polar identifies deliveries in the webhook-id header, independent of order ID. */
export const polarWebhookEvents = pgTable('polar_webhook_events', {
  id: text('id').primaryKey(),
  eventType: text('event_type').notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Persist full refunds even if their paid event has not arrived yet. */
export const polarReversals = pgTable('polar_reversals', {
  orderId: uuid('order_id').primaryKey(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * SHOPIER CANNOT KNOW THE COMMANDER (owner 2026-10-29). Its order has no account field, so each
 * press opens a hidden, single-stock Shopier product for this commander and look; the paid
 * order's `productId` names the buyer. Rows are never deleted: a paid order on any of them
 * delivers whatever its status. `removedAt` records that the product is gone from Shopier.
 */
export const shopierCheckouts = pgTable('shopier_checkouts', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'set null' }),
  itemId: text('item_id').notNull(),
  /** Kuruş, fixed at the press: the product on Shopier carries this price. */
  amount: integer('amount').notNull(),
  status: text('status').$type<'PENDING' | 'OPEN' | 'PAID' | 'EXPIRED' | 'CANCELLED' | 'FAILED'>().notNull().default('PENDING'),
  productId: text('product_id'),
  url: text('url'),
  orderId: text('order_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  removedAt: timestamp('removed_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('shopier_checkouts_product_idx').on(t.productId),
  uniqueIndex('shopier_checkouts_live_idx').on(t.accountId, t.itemId)
    .where(sql`${t.status} IN ('PENDING', 'OPEN') AND ${t.accountId} IS NOT NULL`),
  index('shopier_checkouts_status_idx').on(t.status, t.expiresAt),
]);

/**
 * Every Shopier order seen once, by Shopier's order ID. Doubles as the operator's queue:
 * an order no product of ours could bind waits here as UNMATCHED with its reason. A refund that
 * arrives first leaves a REFUNDED row, so the later order can never grant.
 */
export const shopierOrders = pgTable('shopier_orders', {
  orderId: text('order_id').primaryKey(),
  status: text('status').$type<'MATCHED' | 'UNMATCHED' | 'RESOLVED' | 'DISMISSED' | 'REFUNDED' | 'REVOKED'>().notNull(),
  reason: text('reason'),
  itemId: text('item_id'),
  accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'set null' }),
  checkoutId: uuid('checkout_id').references(() => shopierCheckouts.id, { onDelete: 'set null' }),
  note: text('note'),
  total: text('total'),
  currency: text('currency'),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  /** When Shopier accepted the digital delivery; its payout waits for this. */
  closedAt: timestamp('closed_at', { withTimezone: true }),
}, (t) => [index('shopier_orders_status_idx').on(t.status, t.receivedAt)]);

/** Shopier keeps `Shopier-Webhook-Id` across retries. */
export const shopierWebhookEvents = pgTable('shopier_webhook_events', {
  id: text('id').primaryKey(),
  eventType: text('event_type').notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Immutable move history also serves as a transactional notification outbox. No live-player FK. */
export const commanderTransfers = pgTable('commander_transfers', {
  id: uuid('id').primaryKey().defaultRandom(),
  playerId: uuid('player_id').notNull(),
  accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'set null' }),
  cycleId: uuid('cycle_id').notNull().references(() => seasonCycles.id),
  sourceSeasonId: uuid('source_season_id').notNull().references(() => seasons.id),
  targetSeasonId: uuid('target_season_id').notNull().references(() => seasons.id),
  fromVersion: integer('from_version').notNull(),
  toVersion: integer('to_version').notNull(),
  direction: text('direction').$type<'OUT' | 'RETURN'>().notNull(),
  applicationId: uuid('application_id'),
  worlds: jsonb('worlds').$type<{ id: string; kind: string; from: { index: number; x: number; y: number; z: number }; to: { index: number; x: number; y: number; z: number } }[]>().notNull(),
  committedAt: timestamp('committed_at', { withTimezone: true }).notNull(),
  emittedAt: timestamp('emitted_at', { withTimezone: true }),
}, (t) => [uniqueIndex('commander_transfers_version_idx').on(t.playerId, t.fromVersion),
  index('commander_transfers_analytics_time_idx').on(t.committedAt),
  index('commander_transfers_outbox_idx').on(t.emittedAt),
  check('commander_transfers_version_check', sql`${t.toVersion} = ${t.fromVersion} + 1`)]);

/** Only recorded departures create a return address. History survives world/player deletion. */
export const mainVacancies = pgTable('main_vacancies', {
  id: uuid('id').primaryKey().defaultRandom(),
  cycleId: uuid('cycle_id').notNull().references(() => seasonCycles.id),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  departureTransferId: uuid('departure_transfer_id').notNull().references(() => commanderTransfers.id),
  kind: text('kind').$type<'CAPITAL' | 'COLONY'>().notNull(),
  slotIndex: integer('slot_index').notNull(),
  x: real('x').notNull(), y: real('y').notNull(), z: real('z').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  consumedReason: text('consumed_reason'),
}, (t) => [uniqueIndex('main_vacancies_open_idx').on(t.seasonId, t.slotIndex).where(sql`${t.consumedAt} IS NULL`)]);

/** Opt-in per season. No migration enables scoring or changes an existing reward promise. */
export const honorSeasons = pgTable('honor_seasons', {
  seasonId: uuid('season_id').primaryKey().references(() => seasons.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  mode: text('mode').$type<'SHADOW' | 'ACTIVE'>().notNull(),
  /** Opt-in frozen economic program; adding the column never changes existing prices. */
  benefitsVersion: integer('benefits_version'),
  /** New dispatches only; existing snapshots and earned retaliation stay frozen. */
  retaliationLootPercent: integer('retaliation_loot_percent').$type<20 | 40>().notNull().default(20),
  catalogue: jsonb('catalogue').$type<HonorCatalogue>().notNull(),
  shieldCatalogue: jsonb('shield_catalogue').$type<number[]>().notNull(),
  strategicCatalogue: jsonb('strategic_catalogue').$type<HonorStrategicCatalogue>(),
  /** Frozen at activation: real outgoing attacks that had no Honor launch contract. */
  legacySources: text('legacy_sources').array().notNull().default(sql`ARRAY[]::text[]`),
  /** Rebuildable projection, atomically updated under this row's transaction lock. */
  state: jsonb('state').$type<HonorAccountingState>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  /** Announced race boundary. Observation history keeps its original createdAt. */
  rankedAt: timestamp('ranked_at', { withTimezone: true }),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  /** A hidden race the operator promised to the next cycle; it carries like an ACTIVE one. */
  successorAnnounced: boolean('successor_announced').notNull().default(false),
}, (t) => [
  check('honor_seasons_version_check', sql`${t.version} > 0`),
  check('honor_seasons_mode_check', sql`${t.mode} IN ('SHADOW', 'ACTIVE')`),
  check('honor_seasons_loot_percent_check', sql`${t.retaliationLootPercent} IN (20, 40)`),
  check('honor_seasons_ranked_boundary_check', sql`${t.rankedAt} IS NULL OR ${t.rankedAt} >= ${t.createdAt}`),
]);

/** Immutable evidence plus rebuildable receipt; never stored in a Dominion journal. */
export const honorEvents = pgTable('honor_events', {
  seasonId: uuid('season_id').notNull().references(() => honorSeasons.seasonId, { onDelete: 'cascade' }),
  source: text('source').$type<HonorEvidence['source']>().notNull(),
  sourceId: text('source_id').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull(),
  evidenceHash: text('evidence_hash').notNull(),
  evidence: jsonb('evidence').$type<HonorEvidence>().notNull(),
  outcome: jsonb('outcome').$type<HonorAccountedEvent>().notNull(),
  /** Trial evidence is retained but excluded from public receipts and ranked replay. */
  ranked: boolean('ranked').notNull().default(true),
}, (t) => [
  primaryKey({ columns: [t.seasonId, t.source, t.sourceId] }),
  index('honor_events_time_idx').on(t.seasonId, t.at, t.source, t.sourceId),
  check('honor_events_source_check', sql`${t.source} IN ('WORLD', 'CLAN_WAR', 'MONUMENT', 'STRATEGIC_IMPACT', 'STRATEGIC_INTERCEPTION')`),
  check('honor_events_hash_check', sql`length(${t.evidenceHash}) = 64`),
]);

/** Player ids are historical snapshots: commander deletion cannot erase the season audit. */
export const honorTotals = pgTable('honor_totals', {
  seasonId: uuid('season_id').notNull().references(() => honorSeasons.seasonId, { onDelete: 'cascade' }),
  playerId: uuid('player_id').notNull(),
  score: bigint('score', { mode: 'number' }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.seasonId, t.playerId] }),
  index('honor_totals_rank_idx').on(t.seasonId, t.score),
  check('honor_totals_score_check', sql`${t.score} BETWEEN -9007199254740991 AND 9007199254740991`),
]);

/**
 * THE HONOR THE DAILY QUESTS PAID, per season and commander like the ledger's own totals (owner 2026-11-24:
 * ordinary Honor). Beside the ledger, never in it: the ledger replays battles and rewrites `honor_totals` on every
 * settlement. Added in the claim's own transaction (it equals the season's `daily_quest_claims.honor_micros`) and
 * added to the ledger's total by the four readers. Keyed by season, so a commander who moves galaxy leaves it behind.
 */
export const honorQuestTotals = pgTable('honor_quest_totals', {
  seasonId: uuid('season_id').notNull().references(() => honorSeasons.seasonId, { onDelete: 'cascade' }),
  playerId: uuid('player_id').notNull(),
  micros: bigint('micros', { mode: 'number' }).notNull(),
}, (t) => [primaryKey({ columns: [t.seasonId, t.playerId] })]);

/** State changes only; movement between locations does not create extra navy value. */
export const honorObservations = pgTable('honor_observations', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  seasonId: uuid('season_id').notNull().references(() => honorSeasons.seasonId, { onDelete: 'cascade' }),
  playerId: uuid('player_id').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull(),
  navy: bigint('navy', { mode: 'number' }).notNull(),
  coreTier: integer('core_tier').notNull(),
}, (t) => [
  index('honor_observations_owner_time_idx').on(t.seasonId, t.playerId, t.at, t.id),
  check('honor_observations_values_check', sql`${t.navy} BETWEEN 0 AND 9007199254740991 AND ${t.coreTier} > 0`),
]);

/** Launch conditions survive later tier, fleet and relationship changes. */
export const vacations = pgTable('vacations', {
  id: uuid('id').primaryKey().defaultRandom(),
  playerId: uuid('player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  requestId: uuid('request_id').notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  endedAt: timestamp('ended_at', { withTimezone: true }),
  days: integer('days').notNull(),
  cost: integer('cost').notNull(),
  paidStore: doublePrecision('paid_store').notNull(),
  paidBuffer: doublePrecision('paid_buffer').notNull(),
  quote: jsonb('quote').$type<{ worlds: { id: string; coreLevel: number; capital: boolean; referenceLevel: number; hours: number; rate: number; cost: number }[]; total: number }>().notNull(),
}, t => [
  uniqueIndex('vacations_request_idx').on(t.playerId, t.requestId),
  uniqueIndex('vacations_open_idx').on(t.playerId).where(sql`${t.endedAt} is null`),
  index('vacations_due_idx').on(t.endsAt).where(sql`${t.endedAt} is null`),
  check('vacations_days_check', sql`${t.days} between 1 and 7`),
  check('vacations_payment_check', sql`${t.cost} >= 0 and ${t.paidStore} >= 0 and ${t.paidBuffer} >= 0 and ${t.paidStore} + ${t.paidBuffer} = ${t.cost}`),
  check('vacations_time_check', sql`${t.endsAt} > ${t.startedAt} and (${t.endedAt} is null or ${t.endedAt} between ${t.startedAt} and ${t.endsAt})`),
]);

export const honorCommitments = pgTable('honor_commitments', {
  seasonId: uuid('season_id').notNull().references(() => honorSeasons.seasonId, { onDelete: 'cascade' }),
  source: text('source').$type<HonorEvidence['source']>().notNull(),
  sourceId: text('source_id').notNull(),
  snapshot: jsonb('snapshot').$type<HonorCommitment>().notNull(),
}, (t) => [
  primaryKey({ columns: [t.seasonId, t.source, t.sourceId] }),
  check('honor_commitments_source_check', sql`${t.source} IN ('WORLD', 'CLAN_WAR', 'MONUMENT', 'STRATEGIC_IMPACT', 'STRATEGIC_INTERCEPTION')`),
]);

/** Native-only rotating credentials; browser HttpOnly-cookie sessions remain separate. */
export const nativeSessions = pgTable('native_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  refreshHash: text('refresh_hash').notNull(),
  previousHash: text('previous_hash'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, t => [index('native_sessions_account_idx').on(t.accountId), index('native_sessions_expiry_idx').on(t.expiresAt)]);

/** Short-lived account security proofs. A pending target never reserves an address. */
export const securityOperations = pgTable('security_operations', {
  id: uuid('id').primaryKey(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  purpose: text('purpose').$type<'bind' | 'change_old' | 'change_new' | 'reset'>().notNull(),
  target: text('target').notNull(),
  codeHash: text('code_hash').notNull(),
  locale: text('locale').notNull(),
  attempts: integer('attempts').notNull().default(0),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  deadline: timestamp('deadline', { withTimezone: true }).notNull(),
  resendAt: timestamp('resend_at', { withTimezone: true }).notNull(),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, t => [index('security_operations_account_idx').on(t.accountId), index('security_operations_expiry_idx').on(t.expiresAt)]);

/** Atomic shared abuse counters; keys contain keyed digests rather than email addresses. */
export const securityCounters = pgTable('security_counters', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});
export const mailOutbox = pgTable('mail_outbox', {
  id: uuid('id').primaryKey(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  operationId: uuid('operation_id').references(() => securityOperations.id, { onDelete: 'set null' }),
  codeHash: text('code_hash'),
  recipientKey: text('recipient_key').notNull(),
  payload: text('payload'),
  status: text('status').$type<'queued' | 'sending' | 'sent' | 'delivered' | 'failed' | 'cancelled'>().notNull().default('queued'),
  providerId: text('provider_id'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull(),
  claimedAt: timestamp('claimed_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, t => [index('mail_outbox_due_idx').on(t.status, t.nextAttemptAt), uniqueIndex('mail_outbox_provider_idx').on(t.providerId)]);
export const mailSuppressions = pgTable('mail_suppressions', {
  recipientKey: text('recipient_key').primaryKey(),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
});
export const mailWebhookEvents = pgTable('mail_webhook_events', {
  id: text('id').primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
});

/** Content-free security audit. Account deletion removes the link, not the event. */
export const securityAudit = pgTable('security_audit', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'set null' }),
  kind: text('kind').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, t => [index('security_audit_created_idx').on(t.createdAt)]);

/** Upload ownership and claims outlive season players; files live on the shared media volume. */
export const chatMediaAssets = pgTable('chat_media_assets', {
  id: uuid('id').primaryKey(),
  ownerAccountId: uuid('owner_account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'image' | 'video'>().notNull(),
  mimeType: text('mime_type').notNull(),
  byteSize: integer('byte_size').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  claimedAt: timestamp('claimed_at', { withTimezone: true }),
  channel: text('channel').$type<'general' | 'clan' | 'dm'>(),
  messageId: uuid('message_id'),
}, t => [index('chat_media_assets_pending_idx').on(t.claimedAt, t.createdAt)]);

/** Private immutable telemetry, kept out of ordinary report-list SELECTs. */
export const battleReplays = pgTable('battle_replays', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  battleReportId: uuid('battle_report_id').references(() => battleReports.id, { onDelete: 'cascade' }),
  monumentBattleId: uuid('monument_battle_id').references(() => monumentBattles.id, { onDelete: 'cascade' }),
  attackerVisible: boolean('attacker_visible').notNull(),
  /** Server-only owner lookup; the public packet contains only per-battle aliases. */
  participants: jsonb('participants').$type<{ playerId: string; alias: string }[]>().notNull().default([]),
  status: text('status').$type<'AVAILABLE' | 'TOO_LARGE' | 'NOT_RECORDED'>().notNull(),
  data: jsonb('data').$type<BattleReplayData | PhysicalReplayData>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, t => [
  uniqueIndex('battle_replays_report_idx').on(t.battleReportId),
  uniqueIndex('battle_replays_monument_idx').on(t.monumentBattleId),
  index('battle_replays_season_idx').on(t.seasonId),
  check('battle_replays_source_check', sql`num_nonnulls(${t.battleReportId}, ${t.monumentBattleId}) = 1`),
  check('battle_replays_data_check', sql`(${t.status} = 'AVAILABLE' AND ${t.data} IS NOT NULL)
    OR (${t.status} IN ('TOO_LARGE', 'NOT_RECORDED') AND ${t.data} IS NULL)`),
]);

/**
 * A PLANNED MAINTENANCE WINDOW. Scaling plan F0.9, owner K5/K7.
 *
 * Created at least `MAINTENANCE.noticeHours` ahead, which is the announcement: from
 * then on no hostile arrival may land inside it. Cancelled rows stay for the record.
 */
export const maintenanceWindows = pgTable('maintenance_windows', {
  id: uuid('id').primaryKey().defaultRandom(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
}, (t) => [
  index('maintenance_windows_ends_idx').on(t.endsAt),
  check('maintenance_windows_span_check', sql`${t.endsAt} > ${t.startsAt}`),
]);

/** Account-scoped evidence intentionally has no reference to a disposable player or world. */
export const legacyFacts = pgTable('legacy_facts', {
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  metric: text('metric').$type<LegacyMetric>().notNull(),
  sourceKey: text('source_key').notNull(),
  origin: text('origin').$type<'EVENT' | 'RESTORED' | 'ARCHIVE'>().notNull().default('EVENT'),
  amount: bigint('amount', { mode: 'number' }).notNull(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
  /** An archive can prove an amount without proving the exact day it happened. */
  dateKnown: boolean('date_known').notNull().default(true),
}, t => [
  primaryKey({ columns: [t.accountId, t.seasonId, t.metric, t.sourceKey] }),
  index('legacy_facts_season_idx').on(t.seasonId, t.accountId),
  /** The hot path's goal-crossing sum reads one account's one metric. */
  index('legacy_facts_metric_idx').on(t.accountId, t.metric),
  check('legacy_facts_amount_check', sql`${t.amount} BETWEEN 1 AND 9007199254740991`),
  check('legacy_facts_origin_check', sql`${t.origin} IN ('EVENT', 'RESTORED', 'ARCHIVE')`),
]);

/** One growing interval per physical HOLD wave; concurrent waves are unioned at evaluation. */
export const legacyMonumentIntervals = pgTable('legacy_monument_intervals', {
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  sourceKey: text('source_key').notNull(),
  from: timestamp('from_at', { withTimezone: true }).notNull(),
  to: timestamp('to_at', { withTimezone: true }).notNull(),
}, t => [
  primaryKey({ columns: [t.accountId, t.seasonId, t.sourceKey] }),
  index('legacy_monument_intervals_season_idx').on(t.seasonId),
  check('legacy_monument_interval_check', sql`${t.to} > ${t.from}`),
]);

export const legacyParticipation = pgTable('legacy_participation', {
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  joinedAt: timestamp('joined_at', { withTimezone: true }).notNull(),
}, t => [primaryKey({ columns: [t.accountId, t.seasonId] })]);

/** Orders count a day; opening a browser, polling an API and chatting never do. */
export const legacyActivityDays = pgTable('legacy_activity_days', {
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  day: integer('day').notNull(),
  firstActionAt: timestamp('first_action_at', { withTimezone: true }).notNull(),
}, t => [
  primaryKey({ columns: [t.accountId, t.seasonId, t.day] }),
  check('legacy_activity_day_check', sql`${t.day} >= 0`),
]);

/** A durable cosmetic receipt. Reversal is retained as an audit, never silently deleted. */
export const legacyAwards = pgTable('legacy_awards', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  definitionId: text('definition_id').notNull(),
  tier: integer('tier').notNull(),
  edition: text('edition').notNull(),
  sourceSeasonId: uuid('source_season_id').references(() => seasons.id),
  rarity: text('rarity').$type<LegacyRarity>().notNull(),
  ruleVersion: integer('rule_version').notNull(),
  earnedAt: timestamp('earned_at', { withTimezone: true }),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull(),
  evidence: jsonb('evidence').$type<Record<string, unknown>>().notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  revocationReason: text('revocation_reason').$type<'INELIGIBLE' | 'ADMIN'>(),
  /** When its owner watched the piece being revealed. Null keeps it in their reveal queue. */
  revealedAt: timestamp('revealed_at', { withTimezone: true }),
}, t => [
  index('legacy_awards_reveal_idx').on(t.accountId).where(sql`${t.revealedAt} IS NULL AND ${t.revokedAt} IS NULL`),
  uniqueIndex('legacy_awards_edition_idx').on(t.accountId, t.definitionId, t.tier, t.edition),
  uniqueIndex('legacy_awards_owner_id_idx').on(t.accountId, t.id),
  index('legacy_awards_collection_idx').on(t.accountId, t.grantedAt, t.id),
  index('legacy_awards_owners_idx').on(t.definitionId, t.tier, t.edition).where(sql`${t.revokedAt} IS NULL`),
  check('legacy_awards_tier_check', sql`${t.tier} > 0 AND ${t.ruleVersion} > 0`),
  check('legacy_awards_rarity_check', sql`${t.rarity} IN ('COMMON', 'RARE', 'EPIC', 'LEGENDARY')`),
  check('legacy_awards_reversal_check', sql`(${t.revokedAt} IS NULL) = (${t.revocationReason} IS NULL)`),
]);

export const legacyProfiles = pgTable('legacy_profiles', {
  accountId: uuid('account_id').primaryKey().references(() => accounts.id, { onDelete: 'cascade' }),
  publicId: uuid('public_id').notNull().defaultRandom(),
  activeTitleAwardId: uuid('active_title_award_id'),
  portrait: text('portrait').notNull().default('commander'),
  backdrop: text('backdrop').notNull().default('nebula'),
}, t => [
  uniqueIndex('legacy_profiles_public_idx').on(t.publicId),
  foreignKey({ columns: [t.accountId, t.activeTitleAwardId], foreignColumns: [legacyAwards.accountId, legacyAwards.id] }),
]);

export const legacyShowcaseSlots = pgTable('legacy_showcase_slots', {
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  slot: integer('slot').notNull(),
  awardId: uuid('award_id').notNull(),
}, t => [
  primaryKey({ columns: [t.accountId, t.slot] }),
  uniqueIndex('legacy_showcase_award_idx').on(t.accountId, t.awardId),
  foreignKey({ columns: [t.accountId, t.awardId], foreignColumns: [legacyAwards.accountId, legacyAwards.id] }),
  check('legacy_showcase_slot_check', sql`${t.slot} BETWEEN 0 AND 5`),
]);

/** Launch-time tiers survive later upgrades, recalls and disappearance of a seasonal player. */
export const legacyAttackIntents = pgTable('legacy_attack_intents', {
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  sourceKey: text('source_key').notNull(),
  opponentAccountId: uuid('opponent_account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  attackerTier: integer('attacker_tier').notNull(),
  defenderTier: integer('defender_tier').notNull(),
  committedAt: timestamp('committed_at', { withTimezone: true }).notNull(),
  settledAt: timestamp('settled_at', { withTimezone: true }),
}, t => [
  primaryKey({ columns: [t.accountId, t.seasonId, t.sourceKey, t.opponentAccountId] }),
  index('legacy_attack_intents_source_idx').on(t.seasonId, t.sourceKey),
  check('legacy_attack_intents_tiers_check', sql`${t.attackerTier} > 0 AND ${t.defenderTier} > ${t.attackerTier}`),
  check('legacy_attack_intents_time_check', sql`${t.settledAt} IS NULL OR ${t.settledAt} >= ${t.committedAt}`),
]);


/** Optional first-party observations. No player/season FK: rollover cannot erase a visit. */
export const analyticsDailyAggregates = pgTable('analytics_daily_aggregates', {
  id: text('id').primaryKey(), day: timestamp('day', { withTimezone: true }).notNull(),
  name: text('name').notNull(), mode: text('mode').$type<AnalyticsEvent['mode']>().notNull(),
  events: integer('events').notNull(), visitors: integer('visitors').notNull(),
}, t => [index('analytics_daily_day_idx').on(t.day)]);

export const analyticsVisitors = pgTable('analytics_visitors', {
  id: uuid('id').primaryKey().defaultRandom(),
  credentialHash: text('credential_hash').notNull().unique(),
  contextId: uuid('context_id').notNull(),
  accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'cascade' }),
  metadata: jsonb('metadata').$type<AnalyticsVisitor>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, t => [index('analytics_visitors_account_idx').on(t.accountId), index('analytics_visitors_expiry_idx').on(t.expiresAt),
  index('analytics_visitors_created_idx').on(t.createdAt)]);

export const analyticsSessions = pgTable('analytics_sessions', {
  id: uuid('id').primaryKey(),
  visitorId: uuid('visitor_id').notNull().references(() => analyticsVisitors.id, { onDelete: 'cascade' }),
  accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'cascade' }),
  contextId: uuid('context_id').notNull(),
  firstAt: timestamp('first_at', { withTimezone: true }).notNull(),
  lastAt: timestamp('last_at', { withTimezone: true }).notNull(),
}, t => [index('analytics_sessions_account_time_idx').on(t.accountId, t.lastAt), index('analytics_sessions_visitor_idx').on(t.visitorId)]);

export const analyticsEvents = pgTable('analytics_events', {
  id: uuid('id').primaryKey(),
  visitorId: uuid('visitor_id').notNull().references(() => analyticsVisitors.id, { onDelete: 'cascade' }),
  sessionId: uuid('session_id').notNull().references(() => analyticsSessions.id, { onDelete: 'cascade' }),
  accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'cascade' }),
  playerId: uuid('player_id'), seasonId: uuid('season_id'), shardId: uuid('shard_id'),
  name: text('name').notNull(), mode: text('mode').$type<AnalyticsEvent['mode']>().notNull(),
  source: text('source').$type<'client_observation' | 'server_fact'>().notNull(),
  sequence: integer('sequence').notNull(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull(),
  timeTrusted: boolean('time_trusted').notNull(),
  clientAt: doublePrecision('client_at'),
  payloadHash: text('payload_hash').notNull(),
  properties: jsonb('properties').$type<AnalyticsEvent['properties']>().notNull(),
}, t => [index('analytics_events_account_time_idx').on(t.accountId, t.occurredAt),
  index('analytics_events_session_sequence_idx').on(t.sessionId, t.sequence),
  index('analytics_events_visitor_idx').on(t.visitorId), index('analytics_events_received_idx').on(t.receivedAt)]);

/* ── the starter galaxy ─────────────────────────────────────── */

/**
 * A SHIP IS NOT A PLANET AND ITS COMMANDER IS NOT A PLAYER. docs/baslangic-galaksisi-plani-2026-11-04.md §5.3.
 *
 * No table here references `players`, `planets` or `seasons`: a ship outlives the season wipe, and
 * a `players` row would spend the account's first-season package before the landing. Identity is
 * the account. `wipeAllServers` does not touch these tables and needs no line about them.
 */
export const vesselStatus = pgEnum('vessel_status', ['ACTIVE', 'DORMANT', 'DEPARTING', 'DEPARTED']);

export const starterEventKind = pgEnum('starter_event_kind', [
  'vessel_order_complete',
  'vessel_repair_notice',
  'vessel_push',
  'vessel_mission_arrival',
  'vessel_mission_return',
  'vessel_radar_warning',
  'site_respawn',
  'npc_raid_launch',
  'pvp_shield_warning',
]);

export const starterGalaxies = pgTable('starter_galaxies', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Restricted, not cascading: a shard row outlives every season, and the wipe keeps it. */
  shardId: uuid('shard_id').notNull().references(() => shards.id),
  ordinal: integer('ordinal').notNull(),
  seed: integer('seed').notNull(),
  /** Where this galaxy's clock starts; a ship's lazy tick counts minutes from here. */
  epoch: timestamp('epoch', { withTimezone: true }).notNull(),
  capacity: integer('capacity').notNull(),
  status: text('status').$type<'OPEN' | 'CLOSED'>().notNull().default('OPEN'),
}, (t) => [uniqueIndex('starter_galaxies_shard_ordinal_idx').on(t.shardId, t.ordinal)]);

export const vessels = pgTable('vessels', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Unique and kept after the jump: one ship per account, ever. */
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  starterGalaxyId: uuid('starter_galaxy_id').notNull().references(() => starterGalaxies.id),
  /** Up to when the return story has been told. */
  returnSeenAt: timestamp('return_seen_at', { withTimezone: true }),
  /** How far its owner has read this galaxy's channel. */
  chatReadAt: timestamp('chat_read_at', { withTimezone: true }),
  /** Null once the berth is given up, by leaving or by a long sleep. */
  slotIndex: integer('slot_index'),
  x: real('x').notNull(),
  y: real('y').notNull(),
  z: real('z').notNull(),
  name: text('name').notNull(),
  alloy: real('alloy').notNull(),
  crystal: real('crystal').notNull(),
  deuterium: real('deuterium').notNull().default(0),
  bufferAlloy: real('buffer_alloy').notNull().default(0),
  bufferCrystal: real('buffer_crystal').notNull().default(0),
  bufferDeuterium: real('buffer_deuterium').notNull().default(0),
  /** In this galaxy's units: `vesselAegisHp`, never `shieldHp`. */
  shield: real('shield').notNull().default(0),
  lastTickMinutes: doublePrecision('last_tick_minutes').notNull(),
  modules: jsonb('modules').$type<VesselModules>().notNull(),
  research: jsonb('research').$type<Partial<Record<ResearchProjectId, number>>>().notNull().default({}),
  facts: jsonb('facts').$type<VesselFact[]>().notNull().default([]),
  parts: integer('parts').notNull().default(0),
  fuel: real('fuel').notNull().default(0),
  status: vesselStatus('status').notNull().default('ACTIVE'),
  /** Null until the Aegis is repaired, and nobody may attack before it is. */
  pvpOpenAt: timestamp('pvp_open_at', { withTimezone: true }),
  recoveryUntil: timestamp('recovery_until', { withTimezone: true }),
  /** Openings already announced. What IS open is derived from the ship and never stored. */
  unlocksSeen: jsonb('unlocks_seen').$type<StarterFeature[]>().notNull().default([]),
  /** Salvage crates already opened (`STARTER_CRATES` ids). Which are ready is derived from the ship. */
  cratesOpened: jsonb('crates_opened').$type<string[]>().notNull().default([]),
  /** Earliest observation from this berth; reset when a dormant ship moves. Server only. */
  sightSince: timestamp('sight_since', { withTimezone: true }).notNull().defaultNow(),
  enlistedAt: timestamp('enlisted_at', { withTimezone: true }).notNull(),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull(),
  /** Only what moves the ship on counts, as in the main game: a login or a collect does not. */
  lastProgressAt: timestamp('last_progress_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('vessels_account_idx').on(t.accountId),
  uniqueIndex('vessels_berth_idx').on(t.starterGalaxyId, t.slotIndex).where(sql`${t.status} <> 'DEPARTED'`),
  index('vessels_galaxy_status_idx').on(t.starterGalaxyId, t.status),
  index('vessels_quiet_idx').on(t.lastProgressAt).where(sql`${t.status} = 'ACTIVE'`),
]);

/** The one record of how many ships a vessel holds, and where they are. */
export const vesselUnits = pgTable('vessel_units', {
  vesselId: uuid('vessel_id').notNull().references(() => vessels.id, { onDelete: 'cascade' }),
  hull: text('hull').$type<HullId>().notNull(),
  location: text('location').$type<'HOME' | 'DOCK'>().notNull(),
  count: integer('count').notNull(),
  /** The wounded among them, in the main game's lots. A ship listed nowhere is at full hull. */
  damage: jsonb('damage').$type<HpDamageLots>().notNull().default([]),
}, (t) => [primaryKey({ columns: [t.vesselId, t.hull, t.location] })]);

export const vesselOrders = pgTable('vessel_orders', {
  id: uuid('id').primaryKey().defaultRandom(),
  vesselId: uuid('vessel_id').notNull().references(() => vessels.id, { onDelete: 'cascade' }),
  queue: text('queue').$type<'CONSTRUCTION' | 'YARD' | 'DOCK' | 'RESEARCH'>().notNull(),
  slot: integer('slot').notNull(),
  /** The module being repaired, the hull being built, or the project being researched. */
  subject: text('subject').notNull(),
  stage: integer('stage').notNull(),
  count: integer('count').notNull().default(1),
  status: text('status').$type<'BUILDING' | 'DONE' | 'CANCELLED'>().notNull().default('BUILDING'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  readyAt: timestamp('ready_at', { withTimezone: true }).notNull(),
  /** Full duration, so that later orders can be re-timed after a cancellation. */
  remainingSeconds: integer('remaining_seconds').notNull(),
  cost: jsonb('cost').$type<Resources>().notNull(),
  /** When it was given; `started_at` moves with the queue. Null on rows from before it was kept. */
  orderedAt: timestamp('ordered_at', { withTimezone: true }),
  /** The permitted visit that gave the order, for analytics only (`vesselProvenance`). */
  analyticsVisitHash: text('analytics_visit_hash'),
  analyticsAttemptId: uuid('analytics_attempt_id'),
}, (t) => [
  index('vessel_orders_active_idx').on(t.vesselId, t.status, t.queue, t.slot),
  index('vessel_orders_analytics_order_idx').on(t.orderedAt).where(sql`${t.analyticsVisitHash} IS NOT NULL`),
  index('vessel_orders_analytics_visit_idx').on(t.analyticsVisitHash).where(sql`${t.analyticsVisitHash} IS NOT NULL`),
]);

export const vesselNotifications = pgTable('vessel_notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  vesselId: uuid('vessel_id').notNull().references(() => vessels.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  /** What it is about. Unique with the kind, so a redelivered event tells nobody twice. */
  refId: uuid('ref_id').notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  seen: boolean('seen').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex('vessel_notifications_once_idx').on(t.vesselId, t.kind, t.refId),
  index('vessel_notifications_recent_idx').on(t.vesselId, t.createdAt),
]);

/**
 * THE JUMP, STEP BY STEP. Plan §5.8. `player_id` and `planet_id` are not foreign keys on purpose: a
 * season wipe must not be held up by a ship, and a planet that a wipe took is how a half-finished
 * jump finds out it has to hand the ship back.
 */
export const vesselMigrations = pgTable('vessel_migrations', {
  vesselId: uuid('vessel_id').primaryKey().references(() => vessels.id, { onDelete: 'cascade' }),
  status: text('status').$type<'DEPARTING' | 'DONE' | 'FAILED'>().notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  slotChoice: integer('slot_choice'),
  cargo: jsonb('cargo').$type<MigrationCargo>().notNull(),
  cargoLanded: boolean('cargo_landed').notNull().default(false),
  playerId: uuid('player_id'),
  planetId: uuid('planet_id'),
  shardCode: text('shard_code'),
  shardName: text('shard_name'),
  seasonId: uuid('season_id'),
  arrivalSeenAt: timestamp('arrival_seen_at', { withTimezone: true }),
  lastError: text('last_error'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
}, (t) => [
  index('vessel_migrations_departing_idx').on(t.startedAt).where(sql`${t.status} = 'DEPARTING'`),
  // Retention plan Y1: each locked main-game read asks whether its commander landed this week.
  index('vessel_migrations_player_idx').on(t.playerId).where(sql`${t.status} = 'DONE'`),
]);

/** The departure board. Keeps a copy of the name, so it goes with the account. */
export const starterDepartures = pgTable('starter_departures', {
  id: uuid('id').primaryKey().defaultRandom(),
  starterGalaxyId: uuid('starter_galaxy_id').notNull().references(() => starterGalaxies.id),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  displayName: text('display_name').notNull(),
  countryCode: char('country_code', { length: 2 }).$type<CountryCode>().notNull(),
  /** Where the ship stood, so the neighbours can watch the streak leave from there. */
  x: real('x').notNull(),
  y: real('y').notNull(),
  z: real('z').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull(),
}, (t) => [index('starter_departures_recent_idx').on(t.starterGalaxyId, t.at)]);

/** What flies here. A pirate has no owner; a probe has no fleet. */
export type VesselMissionKind = 'PROBE' | 'ATTACK' | 'RAID_SITE' | 'MINE' | 'SCOUT' | 'PIRATE' | 'PASSING';

/**
 * EVERYTHING IN THE AIR IN THIS GALAXY. The ships aboard are taken out of `vessel_units` at launch
 * and go back on the return, so a fleet is counted in exactly one place.
 */
export const vesselMissions = pgTable('vessel_missions', {
  id: uuid('id').primaryKey().defaultRandom(),
  starterGalaxyId: uuid('starter_galaxy_id').notNull().references(() => starterGalaxies.id),
  /** Null on a pirate, which belongs to nobody. */
  ownerVesselId: uuid('owner_vessel_id').references(() => vessels.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<VesselMissionKind>().notNull(),
  targetVesselId: uuid('target_vessel_id').references(() => vessels.id, { onDelete: 'set null' }),
  targetSiteId: uuid('target_site_id'),
  fromX: real('from_x').notNull(),
  fromY: real('from_y').notNull(),
  fromZ: real('from_z').notNull(),
  toX: real('to_x').notNull(),
  toY: real('to_y').notNull(),
  toZ: real('to_z').notNull(),
  fleet: jsonb('fleet').$type<Fleet>().notNull().default({}),
  /** Wounds the fleet flies with, in the main game's lot shape. */
  damage: jsonb('damage').$type<HpDamageLots>().notNull().default([]),
  /** What it carries home. */
  cargo: jsonb('cargo').$type<Resources>().notNull().default({ alloy: 0, crystal: 0, deuterium: 0 }),
  /** A thrust part taken on this run. */
  carriesPart: boolean('carries_part').notNull().default(false),
  /** A mining run that reached its rock and dug, even for nothing: one called back on its way out did not (plan 2026-11-13 §5.1). */
  dug: boolean('dug').notNull().default(false),
  fuelPaid: integer('fuel_paid').notNull().default(0),
  departAt: timestamp('depart_at', { withTimezone: true }).notNull(),
  arriveAt: timestamp('arrive_at', { withTimezone: true }).notNull(),
  returnAt: timestamp('return_at', { withTimezone: true }),
  status: text('status').$type<'OUTBOUND' | 'RETURNING' | 'DONE' | 'CANCELLED'>().notNull().default('OUTBOUND'),
  idempotencyKey: text('idempotency_key'),
  /** The launch; `depart_at` moves when a run is called back. Null on a pirate. */
  orderedAt: timestamp('ordered_at', { withTimezone: true }),
  analyticsVisitHash: text('analytics_visit_hash'),
  analyticsAttemptId: uuid('analytics_attempt_id'),
}, (t) => [
  uniqueIndex('vessel_missions_once_idx').on(t.ownerVesselId, t.idempotencyKey),
  index('vessel_missions_analytics_order_idx').on(t.orderedAt).where(sql`${t.analyticsVisitHash} IS NOT NULL`),
  index('vessel_missions_analytics_visit_idx').on(t.analyticsVisitHash).where(sql`${t.analyticsVisitHash} IS NOT NULL`),
  index('vessel_missions_target_idx').on(t.targetVesselId, t.status),
  index('vessel_missions_owner_idx').on(t.ownerVesselId, t.status),
  index('vessel_missions_galaxy_idx').on(t.starterGalaxyId, t.status),
]);

/** Shared places. Plan §3.5. Asteroids come and go; wrecks and outposts stand for the galaxy's life. */
export const starterSites = pgTable('starter_sites', {
  id: uuid('id').primaryKey().defaultRandom(),
  starterGalaxyId: uuid('starter_galaxy_id').notNull().references(() => starterGalaxies.id),
  kind: text('kind').$type<'ASTEROID' | 'WRECK' | 'OUTPOST' | 'BATTLE_WRECK'>().notNull(),
  x: real('x').notNull(),
  y: real('y').notNull(),
  z: real('z').notNull(),
  level: integer('level').notNull().default(1),
  /** What is left to take. An outpost refills to `stockFull` when it respawns. */
  alloy: real('alloy').notNull().default(0),
  crystal: real('crystal').notNull().default(0),
  deuterium: real('deuterium').notNull().default(0),
  stockFull: real('stock_full').notNull().default(0),
  /** Who holds an outpost, and what is left of them. */
  guard: jsonb('guard').$type<Fleet>(),
  guardFull: jsonb('guard_full').$type<Fleet>(),
  hasPart: boolean('has_part').notNull().default(false),
  /** Empty and out of play until then. */
  respawnAt: timestamp('respawn_at', { withTimezone: true }),
  /** A battle's wreck and a rock do not come back. */
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [index('starter_sites_galaxy_idx').on(t.starterGalaxyId, t.kind)]);

/** What a probe saw, at the moment it saw it. Never updated. */
export const vesselProbeReports = pgTable('vessel_probe_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  observerVesselId: uuid('observer_vessel_id').notNull().references(() => vessels.id, { onDelete: 'cascade' }),
  /** Set null when that ship's account goes: the report is still what was seen. */
  targetVesselId: uuid('target_vessel_id').references(() => vessels.id, { onDelete: 'set null' }),
  targetSiteId: uuid('target_site_id'),
  missionId: uuid('mission_id').notNull(),
  targetName: text('target_name').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull(),
  accuracy: real('accuracy').notNull(),
  snapshot: jsonb('snapshot').$type<Record<string, unknown>>().notNull(),
  detected: boolean('detected').notNull(),
  /**
   * When the probe brought it home (owner 2026-11-07, as the main galaxy's `probe_reports.delivered_at`):
   * read at the target on arrival, readable once the probe is back. Null while it flies home.
   */
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
}, (t) => [
  index('vessel_probe_reports_observer_idx').on(t.observerVesselId, t.at),
  index('vessel_probe_reports_target_idx').on(t.targetVesselId, t.at),
]);

export const vesselWatches = pgTable('vessel_watches', {
  observerVesselId: uuid('observer_vessel_id').notNull().references(() => vessels.id, { onDelete: 'cascade' }),
  slot: integer('slot').notNull(),
  targetVesselId: uuid('target_vessel_id').notNull().references(() => vessels.id, { onDelete: 'cascade' }),
  cooldownUntil: timestamp('cooldown_until', { withTimezone: true }),
}, (t) => [primaryKey({ columns: [t.observerVesselId, t.slot] })]);

/** The radar log: who looked at this ship, as far as its radar could say. */
export const vesselScanEvents = pgTable('vessel_scan_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  targetVesselId: uuid('target_vessel_id').notNull().references(() => vessels.id, { onDelete: 'cascade' }),
  at: timestamp('at', { withTimezone: true }).notNull(),
  detected: boolean('detected').notNull(),
  bearing: text('bearing'),
}, (t) => [index('vessel_scan_events_target_idx').on(t.targetVesselId, t.at)]);

/** Both sides read one row. Written once, in the battle's own transaction. */
export const vesselBattleReports = pgTable('vessel_battle_reports', {
  id: uuid('id').primaryKey().defaultRandom(),
  starterGalaxyId: uuid('starter_galaxy_id').notNull().references(() => starterGalaxies.id),
  missionId: uuid('mission_id').notNull(),
  attackerVesselId: uuid('attacker_vessel_id').references(() => vessels.id, { onDelete: 'set null' }),
  defenderVesselId: uuid('defender_vessel_id').references(() => vessels.id, { onDelete: 'set null' }),
  siteId: uuid('site_id'),
  attackerName: text('attacker_name').notNull(),
  defenderName: text('defender_name').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull(),
  grade: text('grade').$type<Grade>().notNull(),
  result: jsonb('result').$type<StarterBattleRecord>().notNull(),
  replay: jsonb('replay').$type<BattleReplayData>(),
  rulesetVersion: integer('ruleset_version').notNull(),
}, (t) => [
  uniqueIndex('vessel_battle_reports_mission_idx').on(t.missionId),
  index('vessel_battle_reports_attacker_idx').on(t.attackerVesselId, t.at),
  index('vessel_battle_reports_defender_idx').on(t.defenderVesselId, t.at),
]);

/**
 * THIS GALAXY'S OWN QUEUE. `scheduled_events.season_id` is required, `wipeAllServers` empties that
 * table wholesale, and its handlers read `event.seasonId`. A separate table keeps a fault here from
 * ever delaying a main-galaxy fleet (`worker/starterQueue.ts`).
 */
export const starterEvents = pgTable('starter_events', {
  id: uuid('id').primaryKey().defaultRandom(),
  starterGalaxyId: uuid('starter_galaxy_id').notNull().references(() => starterGalaxies.id),
  kind: starterEventKind('kind').notNull(),
  refId: uuid('ref_id'),
  payload: jsonb('payload').$type<Record<string, unknown>>(),
  dedupeKey: text('dedupe_key'),
  resolveAt: timestamp('resolve_at', { withTimezone: true }).notNull(),
  status: eventStatus('status').notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  claimedAt: timestamp('claimed_at', { withTimezone: true }),
  lastError: text('last_error'),
}, (t) => [
  index('starter_events_due_idx').on(t.status, t.resolveAt),
  index('starter_events_claimed_idx').on(t.status, t.claimedAt),
  uniqueIndex('starter_events_dedupe_key_idx').on(t.dedupeKey),
]);

/**
 * A SHIP THE SERVER PLAYS. Plan §3.12. Read here and nowhere else: no view joins this table, so there
 * is nothing about it to reach a client. Sits apart from `vessels` for exactly that reason.
 */
export const vesselBotState = pgTable('vessel_bot_state', {
  vesselId: uuid('vessel_id').primaryKey().references(() => vessels.id, { onDelete: 'cascade' }),
  persona: text('persona').notNull(),
  nextActionAt: timestamp('next_action_at', { withTimezone: true }).notNull(),
  sessionUntilAt: timestamp('session_until_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [index('vessel_bot_state_due_idx').on(t.nextActionAt)]);

/** A ship galaxy's own channel. Nothing here reaches the main game's chat, and nothing there reaches it (K1). */
export const starterChatMessages = pgTable('starter_chat_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  starterGalaxyId: uuid('starter_galaxy_id').notNull().references(() => starterGalaxies.id),
  authorAccountId: uuid('author_account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  authorVesselId: uuid('author_vessel_id').notNull().references(() => vessels.id, { onDelete: 'cascade' }),
  username: text('username').notNull(),
  language: text('language').$type<ChatLanguage>().notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  /** A moderator's decision: the row stays for the audit, the words do not. */
  maskedAt: timestamp('masked_at', { withTimezone: true }),
}, (t) => [index('starter_chat_room_idx').on(t.starterGalaxyId, t.language, t.createdAt)]);

/** Phone messages held until the device's morning; deleting a token also forgets its messages. */
export const deferredPushes = pgTable('deferred_pushes', {
  id: text('id').primaryKey(),
  token: text('token').notNull().references(() => pushDevices.token, { onDelete: 'cascade' }),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  message: jsonb('message').$type<Record<string, unknown>>().notNull(),
  deliverAt: timestamp('deliver_at', { withTimezone: true }).notNull(),
}, t => [index('deferred_pushes_due_idx').on(t.deliverAt)]);

/** Next affordability appointment and the two factual summaries for the current absence. */
export const returnReminders = pgTable('return_reminders', {
  accountId: uuid('account_id').primaryKey().references(() => accounts.id, { onDelete: 'cascade' }),
  vesselId: uuid('vessel_id'),
  planetId: uuid('planet_id'),
  subject: text('subject'),
  nextRepairAt: timestamp('next_repair_at', { withTimezone: true }),
  lastFundedAt: timestamp('last_funded_at', { withTimezone: true }),
  absenceAt: timestamp('absence_at', { withTimezone: true }).notNull(),
  summaryStage: integer('summary_stage').notNull().default(0),
  nextCheckAt: timestamp('next_check_at', { withTimezone: true }),
}, t => [index('return_reminders_due_idx').on(t.nextRepairAt), index('return_reminders_check_idx').on(t.nextCheckAt)]);

/**
 * NEW COMMANDER 7 DAYS (plan 2026-11-06 §7.2). One row an account, written on its first box: how many
 * boxes it has opened and when the last one was. Boxes are counted, not days; there is no streak.
 */
export const welcomeWeek = pgTable('welcome_week', {
  accountId: uuid('account_id').primaryKey().references(() => accounts.id, { onDelete: 'cascade' }),
  opened: integer('opened').notNull().default(0),
  lastOpenedAt: timestamp('last_opened_at', { withTimezone: true }).notNull(),
});

/**
 * A WORLD'S MOON (ay planı S1–S56, entegrasyon planı §4.1). At most one a world, so the planet id is the key.
 *
 * No season column: a commander transfer moves the planet row between seasons, and the moon goes with it.
 * The row changes only under the planet lock. `cracks` is the raw counter; read it through `effectiveCracks`,
 * which heals 24 hours after `lastHitAt` without any event clearing it.
 */
/** What a probe reads of a moon (S23): the rarity exactly, the fleet standing on it as a band. */
export interface ProbeMoonReading {
  rarity: MoonRarity;
  cracks: number;
  lastHitAt: string | null;
  closedUntil: string | null;
  gateReadyAt?: string | null;
  fleet: { low: number; high: number };
  /** A hop between the bodies was under way at the look (V10). */
  hopping: boolean;
}

export const moons = pgTable('moons', {
  planetId: uuid('planet_id').primaryKey().references(() => planets.id, { onDelete: 'cascade' }),
  rarity: text('rarity').$type<MoonRarity>().notNull(),
  /** Owner-only (§8): how this moon came to be. */
  origin: text('origin').$type<'SEED' | 'BUILT' | 'BATTLE'>().notNull(),
  cracks: integer('cracks').notNull().default(0),
  /** Public (S53): the client heals the cracks itself from this instant. */
  lastHitAt: timestamp('last_hit_at', { withTimezone: true }),
  /** A Death Star hit shuts the gate and the Gözcü until this instant (S19). */
  closedUntil: timestamp('closed_until', { withTimezone: true }),
  /** The gate's own charge (S51). */
  gateReadyAt: timestamp('gate_ready_at', { withTimezone: true }),
  /** Surface and orbit come from this, so every client draws the same moon. */
  visualSeed: integer('visual_seed').notNull(),
  bornAt: timestamp('born_at', { withTimezone: true }).notNull(),
  /** The battle a moon was born in, for its report and the Chronicle. */
  bornMissionId: uuid('born_mission_id'),
  /** Asteryum made up to here has been paid to the holder; the fraction below one unit rides on (plan §3.3). */
  asteriumSyncedAt: timestamp('asterium_synced_at', { withTimezone: true }).notNull().defaultNow(),
  asteriumFraction: doublePrecision('asterium_fraction').notNull().default(0),
  /** Whole units this moon has paid its current holder (owner 2026-11-25: the moon says what it made); 0 for a new one. */
  asteriumProduced: integer('asterium_produced').notNull().default(0),
}, (t) => [
  check('moons_asterium_fraction_check', sql`${t.asteriumFraction} >= 0 AND ${t.asteriumFraction} < 1`),
  check('moons_asterium_produced_check', sql`${t.asteriumProduced} >= 0`),
  check('moons_rarity_check', sql`${t.rarity} in ('COMMON', 'RARE', 'EPIC', 'LEGENDARY')`),
  check('moons_origin_check', sql`${t.origin} in ('SEED', 'BUILT', 'BATTLE')`),
  check('moons_cracks_check', sql`${t.cracks} >= 0`),
]);

/**
 * ASTERYUM: A COMMANDER'S OWN STRATEGIC STOCK (plan 2026-11-24 §3.1, K2). Per season (a player is a
 * season seat), never cargo, loot, salvage, trade or Wealth; nobody can take it.
 */
export const playerAsterium = pgTable('player_asterium', {
  playerId: uuid('player_id').primaryKey().references(() => players.id, { onDelete: 'cascade' }),
  balance: integer('balance').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [check('player_asterium_balance_check', sql`${t.balance} >= 0`)]);

/** Capsules made and not yet pressed onto a launch (plan §3.4, K7: usable from any world). */
export const playerCapsules = pgTable('player_capsules', {
  playerId: uuid('player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  capsuleId: text('capsule_id').$type<CapsuleId>().notNull(),
  quantity: integer('quantity').notNull().default(0),
}, (t) => [
  primaryKey({ columns: [t.playerId, t.capsuleId] }),
  check('player_capsules_id_check', sql`${t.capsuleId} in ('OPTIC_VEIL', 'SILENT_THRUST')`),
  check('player_capsules_quantity_check', sql`${t.quantity} >= 0`),
]);

/**
 * THE ONE RUNNING SENTEZ (K6): the primary key is the commander. A batch makes `quantity` capsules one
 * by one; `delivered` of them are already in the inventory. `paid_*` is what was actually paid, so a
 * cancel refunds from it rather than from today's price (ML-06).
 */
export const synthesisJobs = pgTable('synthesis_jobs', {
  playerId: uuid('player_id').primaryKey().references(() => players.id, { onDelete: 'cascade' }),
  /** This batch's own id: its completion event and its notice point at it, so a cancelled batch's event never finishes the next. */
  id: uuid('id').notNull().defaultRandom().unique(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  capsuleId: text('capsule_id').$type<CapsuleId>().notNull(),
  quantity: integer('quantity').notNull(),
  delivered: integer('delivered').notNull().default(0),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  completesAt: timestamp('completes_at', { withTimezone: true }).notNull(),
  paidAlloy: integer('paid_alloy').notNull(),
  paidCrystal: integer('paid_crystal').notNull(),
  paidDeuterium: integer('paid_deuterium').notNull(),
  paidAsterium: integer('paid_asterium').notNull(),
}, (t) => [
  check('synthesis_jobs_capsule_check', sql`${t.capsuleId} in ('OPTIC_VEIL', 'SILENT_THRUST')`),
  check('synthesis_jobs_quantity_check', sql`${t.quantity} BETWEEN 1 AND 50`),
  check('synthesis_jobs_delivered_check', sql`${t.delivered} >= 0 AND ${t.delivered} <= ${t.quantity}`),
  check('synthesis_jobs_paid_check', sql`${t.paidAlloy} >= 0 AND ${t.paidCrystal} >= 0 AND ${t.paidDeuterium} >= 0 AND ${t.paidAsterium} >= 0`),
]);

/**
 * SLOTS THAT HAVE ALREADY HAD THEIR SEEDED MOON (§6.3). Written when a seeded moon first stands in a slot,
 * so a moon destroyed or carried away never comes back when the census reopens that slot.
 */
export const moonSeedLedger = pgTable('moon_seed_ledger', {
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  slotIndex: integer('slot_index').notNull(),
}, (t) => [primaryKey({ columns: [t.seasonId, t.slotIndex] })]);

/**
 * A FLEET MOVING BETWEEN A WORLD'S TWO BODIES (§4.1, S13, S37). Not a mission: it never leaves its world
 * and no other commander's screen shows it as traffic. While it moves its ships stand at `hop:<id>`,
 * counted on no body. `fleet` and `damage` are what left; the landing writes them onto the other body.
 */
export const moonMoves = pgTable('moon_moves', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id),
  ownerPlayerId: uuid('owner_player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'HOP_UP' | 'HOP_DOWN' | 'JUMP'>().notNull(),
  fromPlanetId: uuid('from_planet_id').notNull().references(() => planets.id, { onDelete: 'cascade' }),
  toPlanetId: uuid('to_planet_id').notNull().references(() => planets.id, { onDelete: 'cascade' }),
  fleet: jsonb('fleet').$type<Fleet>().notNull(),
  damage: jsonb('damage').$type<HpDamageLot[]>().notNull().default([]),
  departAt: timestamp('depart_at', { withTimezone: true }).notNull(),
  arriveAt: timestamp('arrive_at', { withTimezone: true }).notNull(),
  /**
   * PENDING → LANDED; RETURNED when the fleet came down somewhere else (V36); a JUMP is CANCELLED when the far
   * moon or world is gone (E6, V8: ships stay, fuel stays spent) and LOST when nobody was left to carry (E4).
   */
  status: text('status').$type<'PENDING' | 'LANDED' | 'RETURNED' | 'CANCELLED' | 'LOST'>().notNull().default('PENDING'),
  /** Only a JUMP pays fuel; a hop is free (S49). */
  fuelPaid: real('fuel_paid').notNull().default(0),
}, (t) => [
  check('moon_moves_kind_check', sql`${t.kind} in ('HOP_UP', 'HOP_DOWN', 'JUMP')`),
  check('moon_moves_status_check', sql`${t.status} in ('PENDING', 'LANDED', 'RETURNED', 'CANCELLED', 'LOST')`),
  // Reclaim and account deletion read a commander's moves; every key into a commander has its own index.
  index('moon_moves_owner_idx').on(t.ownerPlayerId),
  index('moon_moves_from_pending_idx').on(t.fromPlanetId).where(sql`${t.status} = 'PENDING'`),
  index('moon_moves_to_pending_idx').on(t.toPlanetId).where(sql`${t.status} = 'PENDING'`),
  index('moon_moves_season_jump_arrive_idx').on(t.seasonId, t.arriveAt).where(sql`${t.kind} = 'JUMP'`),
]);

/** One route a Gözcü photographed (S14, S33): never the flight's kind, only its direction and rough size. */
export interface MoonScanRow {
  direction: 'IN' | 'OUT';
  otherPlanetId: string;
  arriveAt: string;
  size: FleetSizeClass;
}

/**
 * GÖZCÜ REPORTS (Ay F5, plan §4.1, §6.12). The planet ids are NOT foreign keys: a report is the record of a
 * moment and adds no work to the delete paths; a world that is gone is drawn as gone.
 */
export const moonScans = pgTable('moon_scans', {
  id: uuid('id').primaryKey().defaultRandom(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  scannerPlayerId: uuid('scanner_player_id').notNull().references(() => players.id, { onDelete: 'cascade' }),
  scannerPlanetId: uuid('scanner_planet_id').notNull(),
  targetPlanetId: uuid('target_planet_id').notNull(),
  scannedAt: timestamp('scanned_at', { withTimezone: true }).notNull(),
  fuelPaid: real('fuel_paid').notNull(),
  /** A Legendary moon saw through the moons' cloak too (S20). */
  pierced: boolean('pierced').notNull(),
  rows: jsonb('rows').$type<{ v: 1; rows: MoonScanRow[] }>().notNull(),
}, (t) => [
  index('moon_scans_scanner_idx').on(t.scannerPlayerId, t.scannedAt.desc()),
  index('moon_scans_scanner_planet_idx').on(t.scannerPlanetId, t.scannedAt.desc()),
]);

/**
 * ASTERA v2 (plan §6.1, notebook §10.2f). One permanent base per account: the whole base is one
 * document the rules functions read and write under this row's lock; beside it only what other
 * players' searches read (KM, trophies, shield, sector) and the raid that is landing on it now.
 */
export const v2Bases = pgTable('v2_bases', {
  accountId: uuid('account_id').primaryKey().references(() => accounts.id, { onDelete: 'cascade' }),
  /** The galaxy world it stands on: resources and ships live there (`services/v2/world.ts`). */
  planetId: uuid('planet_id').notNull().unique().references(() => planets.id, { onDelete: 'cascade' }),
  doc: jsonb('doc').$type<BaseDoc>().notNull(),
  km: integer('km').notNull().default(1),
  trophies: integer('trophies').notNull().default(0),
  /** Highest trophy count ever reached by this base (Kupa Yolu permanent unlocks never relock on loss). */
  peakTrophies: integer('peak_trophies').notNull().default(0),
  /** Consecutive Daily PvP Victory Chest opens without a Jackpot (pity guarantees Jackpot at 25). */
  victoryChestPity: integer('victory_chest_pity').notNull().default(0),
  shieldUntil: timestamp('shield_until', { withTimezone: true }),
  guardUntil: timestamp('guard_until', { withTimezone: true }),
  underAttackRaidId: uuid('under_attack_raid_id'),
  /** The last time its commander opened the game (stamped at most hourly, `services/v2/silentSpace.ts`). */
  seenAt: timestamp('seen_at', { withTimezone: true }).notNull().defaultNow(),
  /** Set while the base is in Silent Space (owner 2026-12-09): off the galaxy, not a target. Null: on the galaxy. */
  silentSince: timestamp('silent_since', { withTimezone: true }),
  /** Bumped on every write, so a client can tell a stale view. */
  version: integer('version').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check('v2_bases_km', sql`${t.km} between 1 and 10`),
  check('v2_bases_trophies', sql`${t.trophies} >= 0`),
  check('v2_bases_peak_trophies', sql`${t.peakTrophies} >= 0`),
  check('v2_bases_victory_chest_pity', sql`${t.victoryChestPity} >= 0`),
  index('v2_bases_trophies_idx').on(t.trophies),
  index('v2_bases_seen_idx').on(t.seenAt).where(sql`${t.silentSince} is null`),
]);

/**
 * INVITE A FRIEND (owner 2026-12-23). A commander's code: one an account, made the first time they open the invite panel.
 */
export const referralCodes = pgTable('referral_codes', {
  accountId: uuid('account_id').primaryKey().references(() => accounts.id, { onDelete: 'cascade' }),
  code: text('code').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
});

/** `STEPS`: the friend's two steps are open. `REVIEW`: both done, more play days wanted. `READY` and `REFUSED` are final. */
export type ReferralState = 'STEPS' | 'REVIEW' | 'READY' | 'REFUSED';

/**
 * One friend brought by one commander. The row outlives both accounts: `mail_key` (a keyed digest) is what stops one mailbox
 * from counting twice, a deleted account included. Each side takes its reward once, in its own time.
 */
export const referrals = pgTable('referrals', {
  id: uuid('id').primaryKey().defaultRandom(),
  inviterId: uuid('inviter_id').references(() => accounts.id, { onDelete: 'set null' }),
  friendId: uuid('friend_id').references(() => accounts.id, { onDelete: 'set null' }),
  state: text('state').$type<ReferralState>().notNull().default('STEPS'),
  /** Why it was held or refused: for support only. No API answer carries it. */
  verdict: text('verdict').$type<'BANNED' | 'DEVICE' | 'DISPOSABLE_MAIL' | 'MAILBOX' | 'IP'>(),
  mailKey: text('mail_key').unique(),
  /** Different UTC days the friend has played since taking the code, and the last of them. */
  playDays: integer('play_days').notNull().default(1),
  lastPlayDay: date('last_play_day', { mode: 'string' }).notNull(),
  /** Which of the inviter's rewards this friend paid (1–3). */
  tier: integer('tier'),
  inviterClaimedAt: timestamp('inviter_claimed_at', { withTimezone: true }),
  friendClaimedAt: timestamp('friend_claimed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex('referrals_friend_uniq').on(t.friendId),
  uniqueIndex('referrals_inviter_tier_uniq').on(t.inviterId, t.tier),
  check('referrals_state', sql`${t.state} in ('STEPS', 'REVIEW', 'READY', 'REFUSED')`),
  check('referrals_tier', sql`${t.tier} between 1 and 3 and (${t.tier} is null) = (${t.inviterClaimedAt} is null)`),
]);

/**
 * Where an account was seen from while invites are open, as keyed digests, never the raw address. Kept 90 days
 * (`services/v2/referrals.ts`).
 */
export const accountTraces = pgTable('account_traces', {
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'ip' | 'device'>().notNull(),
  key: text('key').notNull(),
  seenAt: timestamp('seen_at', { withTimezone: true }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.accountId, t.kind, t.key] }),
  index('account_traces_key_idx').on(t.kind, t.key),
  index('account_traces_seen_idx').on(t.seenAt),
]);

/**
 * Every gem in or out (gems are sold for money, owner 2026-12-02): the balance after each line.
 * Refunds on already-spent gems create negative gem debt (owner 2026-12-18, CoC model); positive
 * credits pay that debt down while normal spending (`delta < 0`, non-refund) requires `balance >= 0`.
 */
export const v2GemLedger = pgTable('v2_gem_ledger', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  delta: integer('delta').notNull(),
  balance: integer('balance').notNull(),
  reason: text('reason').notNull(),
  ref: text('ref'),
  at: timestamp('at', { withTimezone: true }).notNull(),
  /** When its commander was shown this purchase (owner 2026-12-23); null: not yet. Only a paid pack's line uses it. */
  seenAt: timestamp('seen_at', { withTimezone: true }),
}, (t) => [
  check(
    'v2_gem_ledger_balance',
    sql`${t.balance} >= 0 OR ${t.delta} > 0 OR ${t.reason} IN ('IAP_REFUND', 'POLAR_REFUND', 'SHOPIER_REFUND')`,
  ),
  index('v2_gem_ledger_account_idx').on(t.accountId, t.at),
  uniqueIndex('v2_gem_ledger_reason_ref_uniq').on(t.reason, t.ref).where(sql`${t.ref} IS NOT NULL`),
  index('v2_gem_ledger_unseen_idx').on(t.accountId)
    .where(sql`${t.seenAt} IS NULL AND ${t.reason} IN ('IAP_REVENUECAT', 'POLAR', 'SHOPIER')`),
]);

/**
 * RevenueCat IAP webhook & REST-sync ledger (owner 2026-12-18).
 * Every Google Play / App Store transaction is deduplicated by both `id` (event id) and
 * `(store_transaction_id, type)` so retried webhooks and client syncs never double-grant (EN-03, EN-09).
 */
export const revenuecatEvents = pgTable('revenuecat_events', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'set null' }),
  productId: text('product_id').notNull(),
  storeTransactionId: text('store_transaction_id'),
  environment: text('environment').notNull(),
  currency: text('currency'),
  priceInPurchasedCurrency: real('price_in_purchased_currency'),
  priceUsd: real('price_usd'),
  status: text('status').$type<'PROCESSED' | 'IGNORED' | 'REVERSED'>().notNull(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  processedAt: timestamp('processed_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check('revenuecat_events_status_check', sql`${t.status} IN ('PROCESSED', 'IGNORED', 'REVERSED')`),
  uniqueIndex('revenuecat_events_tx_type_uniq').on(t.storeTransactionId, t.type).where(sql`${t.storeTransactionId} IS NOT NULL`),
  index('revenuecat_events_account_idx').on(t.accountId, t.processedAt),
]);

/** Over the target (`ORBIT_READY`), looking (`SCOUTING`), fighting (`ACTIVE`); fought (`RESOLVED`) or sent home unfought (`TURNED`). The flights either side are `missions`. */
export type V2RaidStatus = 'ORBIT_READY' | 'SCOUTING' | 'ACTIVE' | 'RESOLVED' | 'TURNED';
/** What the siege was fought on, frozen at commit: the defender's layout and held ships. */
export interface V2RaidSnapshot { layout: LayoutItem[]; garrisons: { buildingId: string; ships: EquippedShip[] }[]; loot: LootTable;
  /** An EMP held the base when the battle opened (owner 2026-12-03): its guns and barrier are silent in it. */
  silenced?: boolean;
  /** Defender specialisation boosts frozen at scout (G2). */
  boosts?: SiegeBoosts;
  /** How the home fleet lines up on the field (meydan plan §2): hidden from the attacker until the battle. */
  formation?: Formation;
  /** A pirate fleet's battle: the field is all of it, no base stands behind (`BattleInput.fieldOnly`). */
  fieldOnly?: true;
  /** Frozen Commander Ships participating in this battle (Faz 1.3). */
  attackerCommander?: BattleCommander;
  defenderCommander?: BattleCommander; }
/** How a raid ended: turned home before a fight (`aborted`), or the fight's outcome (step 3.7). */
export interface V2RaidResult {
  aborted?: 'SHIELDED' | 'RECALLED' | 'EXPIRED' | 'RESTING' | 'CLANMATE';
  /** Ships flying home, with their wounds; absent = the whole fleet. */
  survivors?: ArmyShip[];
  stars?: number;
  percent?: number;
  commandCenterDestroyed?: boolean;
  ccDamagePct?: number;
  /** A battle with a pirate fleet, won or lost: it has no stars and no destruction. */
  won?: boolean;
  /** Loot flying home with the fleet (CoC: it is the attacker's whatever ships survive). */
  loot?: Record<StoredResource, number>;
  /** All the cargo rocket had room for, Wide Hold included (owner 2026-12-29): the attacker's own, the defender is not told. */
  hold?: Record<StoredResource, number>;
  /** When the flight home lands; absent on a raid that turned back before its fight. */
  homeAt?: string;
  /** Trophy change: the attacker's and the defender's. */
  trophies?: number;
  /** The attacker gave up in the battle's first 30 s (owner 2026-12-08, `isEarlyQuit`): upset fleet, target off limits. */
  quit?: boolean;
  defenderTrophies?: number;
  /** Battle capsules landed during the siege (G7). */
  capsulesUsed?: CapsuleCounts;
  ticks?: number;
  /** Whether the attacker's Commander Ship survived the battle (present when Commander joined). */
  commanderSurvived?: boolean;
  /** Normalized combat XP earned by the attacker's Commander Ship in this battle. */
  commanderXp?: number;
  /** What a player defender got and lost (Faz 5 G8); absent on neutral raids. */
  defence?: V2DefenceReport;
}
/** The defence report's block (Faz 5 G8): it reports what the server settled, no rule of its own. */
export interface V2DefenceReport {
  /** Granted by this defence (`protectionAfterDefence`); absent when none was. */
  shieldUntil?: string;
  guardUntil?: string;
  /** Faster production until then (`RAID_BOOST_PERCENT`). */
  boostUntil?: string;
  /** Home ships shot down: wrecks for the Repair Yard. */
  wrecks: Partial<Record<ShipType, number>>;
  /** What rebuilding them costs and takes at the yard's level (`rebuildBill`). */
  rebuild: { cost: Record<StoredResource, number>; seconds: number };
  /** What the defender really lost, and the most the raid could have taken (frozen at the scout). */
  lootLost: Record<StoredResource, number>;
  lootCap: Record<StoredResource, number>;
}

/**
 * THE BASE A PROBE SAW (owner 2026-12-16): its layout at the probe's moment, without traps and hidden guns, for the
 * scout view. Kept beside its report rather than in it, so the intel list does not carry every layout.
 */
export const v2ProbeLayouts = pgTable('v2_probe_layouts', {
  reportId: uuid('report_id').primaryKey().references(() => probeReports.id, { onDelete: 'cascade' }),
  layout: jsonb('layout').$type<LayoutItem[]>().notNull(),
});

/** Per-world raid state for a neutral ready base (G4): created lazily on first raid. */
export const v2NeutralBases = pgTable('v2_neutral_bases', {
  planetId: uuid('planet_id').primaryKey().references(() => planets.id, { onDelete: 'cascade' }),
  restUntil: timestamp('rest_until', { withTimezone: true }),
  underAttackRaidId: uuid('under_attack_raid_id'),
  raidsWon: integer('raids_won').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check('v2_neutral_bases_raids_won', sql`${t.raidsWon} >= 0`),
]);

export type V2PirateStatus = 'COMING' | 'HERE' | 'BEATEN' | 'GONE';
/**
 * A ROAMING PIRATE FLEET (owner 2026-12-26, docs/v2-buyume/faz-10-korsan-filosu.md). One of each strength at a time in a
 * galaxy: waiting its hour (`COMING`), standing at its world (`HERE`), then beaten or gone, and the next one waits. Its
 * `planets` row (kind `PIRATE`) is what flights and battles hang on: made when it arrives, kept after it, its address given
 * back (`slot_index` becomes minus its `number`).
 */
export const v2PirateFleets = pgTable('v2_pirate_fleets', {
  id: uuid('id').primaryKey().defaultRandom(),
  number: serial('number').notNull(),
  seasonId: uuid('season_id').notNull().references(() => seasons.id, { onDelete: 'cascade' }),
  strength: text('strength').$type<PirateStrength>().notNull(),
  /** Everything about it that is not written here is read from this (`pirateRoll`, `pirateFleet`). */
  seed: integer('seed').notNull(),
  status: text('status').$type<V2PirateStatus>().notNull().default('COMING'),
  opensAt: timestamp('opens_at', { withTimezone: true }).notNull(),
  /** Set as it arrives: a server that was down opens it late, and it stays its whole time. */
  leavesAt: timestamp('leaves_at', { withTimezone: true }),
  planetId: uuid('planet_id').unique().references(() => planets.id, { onDelete: 'cascade' }),
  /** The ships left. What a battle took stays lost, for the next commander too. */
  ships: jsonb('ships').$type<ArmyShip[]>().notNull().default([]),
  closedAt: timestamp('closed_at', { withTimezone: true }),
}, (t) => [
  check('v2_pirate_fleets_strength', sql`${t.strength} in ('SMALL','MEDIUM','LARGE')`),
  check('v2_pirate_fleets_status', sql`${t.status} in ('COMING','HERE','BEATEN','GONE')`),
  check('v2_pirate_fleets_place', sql`(${t.status} = 'COMING') = (${t.planetId} is null) and (${t.status} = 'COMING') = (${t.leavesAt} is null)`),
  uniqueIndex('v2_pirate_fleets_one_each').on(t.seasonId, t.strength).where(sql`${t.status} in ('COMING','HERE')`),
]);

/** A live raid (plan §4.3): flight → orbit → scout → live drop → result → flight home. */
export const v2Raids = pgTable('v2_raids', {
  id: uuid('id').primaryKey().defaultRandom(),
  engineVersion: text('engine_version').notNull().default('v2.1'),
  /** The attack that brought the fleet; it stays `in_flight` while the fleet is over the target. */
  missionId: uuid('mission_id').notNull().unique().references(() => missions.id, { onDelete: 'cascade' }),
  attackerAccountId: uuid('attacker_account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  /** Null when the target is a neutral ready base (G4) or a pirate fleet. */
  defenderAccountId: uuid('defender_account_id').references(() => accounts.id, { onDelete: 'cascade' }),
  status: text('status').$type<V2RaidStatus>().notNull(),
  seed: integer('seed').notNull(),
  /** The raider's ships, their parts frozen at orbit (Faz 3, C1). */
  fleet: jsonb('fleet').$type<EquippedShip[]>().notNull(),
  /** Battle capsules carried into orbit with the raid fleet (G7). */
  capsules: jsonb('capsules').$type<CapsuleCounts>(),
  /** Attacker's Commander Ship carried into orbit with the raid fleet (Faz 1.3). */
  commander: jsonb('commander').$type<BattleCommander & { hurt?: true }>(),
  arrivesAt: timestamp('arrives_at', { withTimezone: true }).notNull(),
  orbitExpiresAt: timestamp('orbit_expires_at', { withTimezone: true }).notNull(),
  scoutedAt: timestamp('scouted_at', { withTimezone: true }),
  committedAt: timestamp('committed_at', { withTimezone: true }),
  ttlAt: timestamp('ttl_at', { withTimezone: true }),
  lastHeartbeatAt: timestamp('last_heartbeat_at', { withTimezone: true }),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  snapshot: jsonb('snapshot').$type<V2RaidSnapshot>(),
  commands: jsonb('commands').$type<BattleCommand[]>().notNull().default([]),
  result: jsonb('result').$type<V2RaidResult>(),
  /** The fleet attacked on its own, nobody took command in time (owner 2026-12-26). `lastHeartbeatAt` stays null until its commander joins. */
  auto: boolean('auto').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check('v2_raids_status', sql`${t.status} in ('ORBIT_READY','SCOUTING','ACTIVE','RESOLVED','TURNED')`),
  index('v2_raids_attacker_idx').on(t.attackerAccountId, t.status),
  index('v2_raids_defender_idx').on(t.defenderAccountId, t.status),
  index('v2_raids_status_idx').on(t.status),
]);

/**
 * A BATTLE SHARED ON X (owner 2026-12-25, docs/savas-videosu-paylasim-plani-2026-12-25.md): one post, waiting out its day.
 * `GONE`: X did not have it any more, so it pays nothing and its week is free for another, or for the same one found again. A post counts once in the whole
 * game; in a week an account, and an X author, have one that waits or paid.
 */
export const v2BattleShares = pgTable('v2_battle_shares', {
  id: uuid('id').primaryKey().defaultRandom(),
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  /** `challengeWeek` of the moment it was handed in. */
  week: integer('week').notNull(),
  postId: text('post_id').notNull(),
  /** The post's X name, in lower case; null when X did not answer as it was handed in. */
  author: text('author'),
  state: text('state').$type<'WAITING' | 'PAID' | 'GONE'>().notNull().default('WAITING'),
  dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
  /** When the worker looks next. */
  lookAt: timestamp('look_at', { withTimezone: true }).notNull(),
  /** Looks in a row that did not find it. */
  misses: integer('misses').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  settledAt: timestamp('settled_at', { withTimezone: true }),
  /** When its commander was shown the gems. */
  seenAt: timestamp('seen_at', { withTimezone: true }),
}, (t) => [
  check('v2_battle_shares_state', sql`${t.state} in ('WAITING','PAID','GONE') and (${t.state} = 'WAITING') = (${t.settledAt} is null)`),
  uniqueIndex('v2_battle_shares_post_uniq').on(t.postId),
  uniqueIndex('v2_battle_shares_week_uniq').on(t.accountId, t.week).where(sql`${t.state} <> 'GONE'`),
  uniqueIndex('v2_battle_shares_author_uniq').on(t.author, t.week).where(sql`${t.state} <> 'GONE'`),
  index('v2_battle_shares_look_idx').on(t.lookAt).where(sql`${t.state} = 'WAITING'`),
]);

/**
 * THE TEACHING BATTLES A COMMANDER HAS WON (v2 growth phase 11): one row a lesson and account, written once the server has
 * won the battle again itself (`services/v2/lessons.ts`). The row's own mark says whether its reward was taken.
 */
export const v2LessonPasses = pgTable('v2_lesson_passes', {
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  lesson: text('lesson').notNull(),
  passedAt: timestamp('passed_at', { withTimezone: true }).notNull(),
  claimedAt: timestamp('claimed_at', { withTimezone: true }),
}, (t) => [primaryKey({ columns: [t.accountId, t.lesson] })]);

/**
 * CLAN HELP (owner 2026-12-26, v2 growth phase 12; `services/v2/clanHelp.ts`): one row a touch. A building is raised to a
 * level once, so building and level name the upgrade, and the key keeps each mate's touch on it to one.
 */
export const v2ClanHelps = pgTable('v2_clan_helps', {
  helpedAccountId: uuid('helped_account_id').notNull().references(() => v2Bases.accountId, { onDelete: 'cascade' }),
  building: text('building').notNull(),
  /** The level it was going up to. */
  level: integer('level').notNull(),
  helperAccountId: uuid('helper_account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  reducedMs: integer('reduced_ms').notNull(),
  helpedAt: timestamp('helped_at', { withTimezone: true }).notNull(),
}, (t) => [
  primaryKey({ name: 'v2_clan_helps_pk', columns: [t.helpedAccountId, t.building, t.level, t.helperAccountId] }),
  check('v2_clan_helps_reduced', sql`${t.reducedMs} > 0`),
  // A helper's touches of the day.
  index('v2_clan_helps_helper_idx').on(t.helperAccountId, t.helpedAt),
]);

/**
 * A CLAN'S WEEK (owner 2026-12-26, v2 growth phase 13; `services/v2/clanWeek.ts`), opened by the first of the clan that looks.
 * The points are counted from the game's own rows and never written; what stands here may not change any more once it was
 * seen: the target, the steps that were filled, and the level the full week gave.
 */
export const v2ClanWeeks = pgTable('v2_clan_weeks', {
  clanId: uuid('clan_id').notNull().references(() => clans.id, { onDelete: 'cascade' }),
  /** The weekly challenge's number of the week (`challengeWeek`). */
  week: integer('week').notNull(),
  /** Members at its first moment, and the points they are asked for. */
  members: integer('members').notNull(),
  target: integer('target').notNull(),
  steps: integer('steps').notNull().default(0),
  /** The level it raised the clan to; null: it was not full, or the clan stood at the top. */
  level: integer('level'),
  leveledAt: timestamp('leveled_at', { withTimezone: true }),
  openedAt: timestamp('opened_at', { withTimezone: true }).notNull(),
}, (t) => [
  primaryKey({ name: 'v2_clan_weeks_pk', columns: [t.clanId, t.week] }),
  check('v2_clan_weeks_range', sql`${t.week} >= 1 and ${t.members} >= 0 and ${t.target} >= 4 and ${t.steps} between 0 and 4`),
  check('v2_clan_weeks_level', sql`(${t.level} is null) = (${t.leveledAt} is null) and (${t.level} is null or (${t.steps} = 4 and ${t.level} between 2 and 10))`),
]);

/** A step's reward taken: once an account, week and step, whichever clan it was filled in. It names no clan, so that paying it waits for none. */
export const v2ClanWeekClaims = pgTable('v2_clan_week_claims', {
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  week: integer('week').notNull(),
  /** 0 to 3. */
  step: integer('step').notNull(),
  alloy: integer('alloy').notNull(),
  crystal: integer('crystal').notNull(),
  gems: integer('gems').notNull(),
  claimedAt: timestamp('claimed_at', { withTimezone: true }).notNull(),
}, (t) => [
  primaryKey({ name: 'v2_clan_week_claims_pk', columns: [t.accountId, t.week, t.step] }),
  check('v2_clan_week_claims_step', sql`${t.step} between 0 and 3`),
]);

/** The week's base with a loaned fleet, or a clan mate's base with a copy of one's own (C2). */
export type V2MockKind = 'CHALLENGE' | 'FRIENDLY';
/** Looking (`SCOUTING`, a friendly battle only), fighting (`ACTIVE`), fought (`DONE`); never fought or never settled (`DROPPED`). */
export type V2MockStatus = 'SCOUTING' | 'ACTIVE' | 'DONE' | 'DROPPED';
/** What came of it beside its score: the fleet's ships that lived, as a raid's result tells them. */
export type V2MockResult = Required<Pick<V2RaidResult, 'survivors' | 'commandCenterDestroyed'>> & Pick<V2RaidResult, 'capsulesUsed'>;

/**
 * A BATTLE THAT COSTS NOTHING (C2): the weekly challenge's attacks and friendly battles. Fought and settled as a raid is,
 * from this row alone: no base, mission or raid knows of it. Every time in it comes from the app's clock. An attack that
 * could not be settled (`DROPPED`) is given back, so its number is free again.
 */
export const v2MockBattles = pgTable('v2_mock_battles', {
  id: uuid('id').primaryKey().defaultRandom(),
  kind: text('kind').$type<V2MockKind>().notNull(),
  /** The attacker. */
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  /** The clan mate whose base it is a copy of. */
  hostAccountId: uuid('host_account_id').references(() => accounts.id, { onDelete: 'cascade' }),
  /** The challenge week it started in, and which of the week's attacks it is. */
  week: integer('week'),
  attempt: integer('attempt'),
  status: text('status').$type<V2MockStatus>().notNull(),
  engineVersion: text('engine_version').notNull(),
  seed: integer('seed').notNull(),
  fleet: jsonb('fleet').$type<EquippedShip[]>().notNull(),
  capsules: jsonb('capsules').$type<CapsuleCounts>().notNull(),
  snapshot: jsonb('snapshot').$type<Omit<V2RaidSnapshot, 'loot'>>().notNull(),
  commands: jsonb('commands').$type<BattleCommand[]>().notNull().default([]),
  scoutedAt: timestamp('scouted_at', { withTimezone: true }),
  committedAt: timestamp('committed_at', { withTimezone: true }),
  ttlAt: timestamp('ttl_at', { withTimezone: true }),
  lastHeartbeatAt: timestamp('last_heartbeat_at', { withTimezone: true }),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  stars: integer('stars'),
  percent: integer('percent'),
  ticks: integer('ticks'),
  result: jsonb('result').$type<V2MockResult>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
}, (t) => [
  check('v2_mock_battles_kind', sql`${t.kind} in ('CHALLENGE', 'FRIENDLY')`),
  check('v2_mock_battles_status', sql`${t.status} in ('SCOUTING', 'ACTIVE', 'DONE', 'DROPPED')`),
  check('v2_mock_battles_shape', sql`case when ${t.kind} = 'CHALLENGE'
    then ${t.week} is not null and ${t.week} >= 1 and ${t.attempt} is not null and ${t.attempt} between 1 and 3 and ${t.hostAccountId} is null
    else ${t.week} is null and ${t.attempt} is null and ${t.hostAccountId} is not null and ${t.hostAccountId} <> ${t.accountId} end`),
  check('v2_mock_battles_score', sql`case when ${t.status} = 'DONE'
    then num_nonnulls(${t.stars}, ${t.percent}, ${t.ticks}, ${t.result}, ${t.resolvedAt}) = 5
    else num_nonnulls(${t.stars}, ${t.percent}, ${t.ticks}, ${t.result}) = 0 end`),
  uniqueIndex('v2_mock_battles_attempt_uniq').on(t.accountId, t.week, t.attempt).where(sql`${t.kind} = 'CHALLENGE' and ${t.status} <> 'DROPPED'`),
  uniqueIndex('v2_mock_battles_open_uniq').on(t.accountId).where(sql`${t.status} in ('SCOUTING', 'ACTIVE')`),
  // The week's ranking: each account's best attack first.
  index('v2_mock_battles_rank_idx').on(t.week, t.accountId, t.stars.desc().nullsFirst(), t.percent.desc().nullsFirst(), t.ticks, t.resolvedAt, t.id).where(sql`${t.kind} = 'CHALLENGE' and ${t.status} = 'DONE'`),
  // The friendly log from either side; the attacker's also counts the hour's battles and the day's scouted bases.
  index('v2_mock_battles_attacker_idx').on(t.accountId, t.createdAt),
  index('v2_mock_battles_host_idx').on(t.hostAccountId, t.resolvedAt),
  // The sweeps: what is open, and what is old.
  index('v2_mock_battles_due_idx').on(t.createdAt).where(sql`${t.status} in ('SCOUTING', 'ACTIVE')`),
  index('v2_mock_battles_created_idx').on(t.createdAt),
]);

/** One-time Kupa Yolu (Trophy Road) milestone claim (2.2a): once per account and stop, unlocked by `peakTrophies`. */
export interface V2TrophyRoadRewardRecord {
  alloy: number;
  crystal: number;
  deuterium: number;
  gems: number;
  capsules?: CapsuleCounts;
  cosmeticId?: string;
}

export const v2TrophyRoadClaims = pgTable('v2_trophy_road_claims', {
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  stop: integer('stop').notNull(),
  claimedAt: timestamp('claimed_at', { withTimezone: true }).notNull(),
  reward: jsonb('reward').$type<V2TrophyRoadRewardRecord>().notNull(),
}, (t) => [
  primaryKey({ name: 'v2_trophy_road_claims_pk', columns: [t.accountId, t.stop] }),
]);

/** Daily PvP Victory Chest claim (2.2b): once per account and UTC day, with optional 1/day rewarded-ad gem bonus. */
export interface V2VictoryChestRewardRecord {
  base: { alloy: number; crystal: number; deuterium: number; gems: number };
  surprise: {
    kind: 'EXTRA_RESOURCES' | 'CAPSULES' | 'GEM_POUCH' | 'COMMANDER_XP' | 'JACKPOT';
    alloy?: number;
    crystal?: number;
    deuterium?: number;
    gems?: number;
    capsules?: CapsuleCounts;
    commanderXp?: number;
  };
  total: {
    alloy: number;
    crystal: number;
    deuterium: number;
    gems: number;
    capsules?: CapsuleCounts;
    commanderXp?: number;
  };
  adGems: number;
}

export const v2VictoryChestClaims = pgTable('v2_victory_chest_claims', {
  accountId: uuid('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  /** UTC day key `YYYY-MM-DD`. */
  day: text('day').notNull(),
  claimedAt: timestamp('claimed_at', { withTimezone: true }).notNull(),
  adClaimedAt: timestamp('ad_claimed_at', { withTimezone: true }),
  reward: jsonb('reward').$type<V2VictoryChestRewardRecord>().notNull(),
}, (t) => [
  primaryKey({ name: 'v2_victory_chest_claims_pk', columns: [t.accountId, t.day] }),
]);
