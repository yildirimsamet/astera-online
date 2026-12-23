/**
 * EVERY CACHE KEY IN THE CLIENT, AND NOTHING ELSE IN THIS FILE.
 *
 * Split out of `queries.ts` because a second module needs it and must not drag
 * React in to get it: `shardEvents.ts` maps a galaxy-wide event to the reads it
 * moves, and that mapping is pinned against the server's own namespace by a test
 * in `apps/server`. Importing it through the hooks file pulled `context.tsx` — and
 * therefore JSX — into a package that does not compile JSX.
 *
 * A table of constants with no imports has no such problem, and it was never a
 * hooks concern to begin with.
 */
export const keys = {
  communityBlocks: ['community', 'blocks'],
  communityPolicy: ['community', 'policy'],
  commanderShip: ['commander-ship'],
  vacation: ['vacation'],
  notificationCenter: ['notification-center'],
  returnStatus: ['return-status'],
  servers: ['servers'],
  v2Base: ['v2', 'base'],
  v2GemPurchases: ['v2', 'gem-purchases'],
  v2Raids: ['v2', 'raids'],
  v2RaidLog: ['v2', 'raids', 'log'],
  v2RaidComeback: (id: string) => ['v2', 'raids', id, 'comeback'] as const,
  season: ['season'],
  planets: ['planets'],
  mainSky: ['main-sky'],
  migration: ['starter-migration'],
  departures: ['starter-departures'],
  inbound: ['starter-inbound'],
  arrival: ['starter-arrival'],
  universe: ['universe'],
  planet: ['planet'],
  planetById: (planetId: string) => ['planet', planetId] as const,
  galaxy: ['galaxy'],
  monuments: ['monuments'],
  unknownSignals: ['unknown-signals'],
  newcomerScenario: ['newcomer-scenario'],
  skins: ['skins'],
  skinShop: ['skins', 'shop'],
  skinPricing: ['skins', 'pricing'],
  polarShop: ['skins', 'polar-shop'],
  polarPricing: ['skins', 'polar-pricing'],
  shopierShop: ['skins', 'shopier-shop'],
  shopierQueue: ['admin', 'shopier-orders'],
  /** Not under `galaxy`: every map refresh re-read the calendar through that prefix (F1.8 Q14). */
  galaxyEvents: ['galaxy-events'],
  maintenance: ['maintenance'],
  intel: ['intel'],
  leaderboard: ['leaderboard'],
  honorTarget: (planetId: string) => ['honor-target', planetId] as const,
  seasonArchive: ['season-archive'],
  archivedLeaderboard: (seasonId: string) => ['season-archive', 'leaderboard', seasonId] as const,
  seasonCommanderProfile: (resultId: string) => ['season-archive', 'profile', resultId] as const,
  /** Komutan Mirası. Every read is keyed under one prefix so a showcase edit refreshes them all. */
  legacy: ['legacy'],
  legacyMe: ['legacy', 'me'],
  legacyProfile: (source: string) => ['legacy', 'profile', source] as const,
  legacyCollection: (publicId: string) => ['legacy', 'collection', publicId] as const,
  legacyAward: (publicId: string, awardId: string) => ['legacy', 'award', publicId, awardId] as const,
  legacySeasons: (publicId: string) => ['legacy', 'seasons', publicId] as const,
  legacyProgress: ['legacy', 'progress'],
  legacyReveals: ['legacy', 'reveals'],
  clanBadge: ['clan', 'badge'],
  clanHome: ['clan', 'home'],
  clanSuggestion: ['clan', 'suggestion'],
  welcome: ['welcome'],
  clanStrength: ['clan', 'strength'],
  clanDirectory: (search: string) => ['clan', 'directory', search.trim()] as const,
  clanLeaderboard: ['clan', 'leaderboard'],
  /** One clan's public profile — the roster somebody is deciding against. D183. */
  clanProfile: (clanId: string) => ['clan', 'profile', clanId] as const,
  clanEvents: ['clan', 'events'],
  clanDepot: ['clan', 'depot'],
  clanAid: ['clan', 'aid'],
  clanWar: ['clan', 'war'],
  clanLedger: ['clan', 'ledger'],
  /** My clan support waves still out — the Fleet page's group. Klan Savunma Desteği. */
  clanSupport: ['clan', 'support'],
  clanChat: ['clan', 'chat'],
  chatMessages: ['chat', 'messages'],
  chatMessagesFor: (language: ChatLanguage) => ['chat', 'messages', language] as const,
  chatUnread: ['chat', 'unread'],
  chatUnreadFor: (language: ChatLanguage) => ['chat', 'unread', language] as const,
  dmConversations: ['dm', 'conversations'],
  dmUnread: ['dm', 'unread'],
  dmMessages: ['dm', 'messages'],
  dmMessagesFor: (conversationId: string) => ['dm', 'messages', conversationId] as const,
  dmContacts: (query: string) => ['dm', 'contacts', query.trim()] as const,
  chronicle: ['chronicle'],
  announcements: ['announcements'],
  adminFeedback: ['admin', 'feedback'],
  notifications: ['notifications'],
  unlocks: ['unlocks'],
  pending: ['pending'],
  /** The return story, read once a session (E10). */
  returnStory: ['session', 'return'],
  traffic: ['traffic'],
  reports: ['reports'],
  rewards: ['rewards'],
  dailyQuests: ['dailyQuests'],
  synthesis: ['synthesis'],
  /** Rewarded ads: the account's rights and every offered placement. */
  ads: ['ads'],
  mining: ['mining'],
  /** The pirates this commander can see, from one of their worlds. D150. */
  pirates: ['pirates'],
  piratesFrom: (planetId: string) => ['pirates', planetId] as const,
  miningField: ['mining', 'field'],
  miningStatus: ['mining', 'status'],
  miningStatusById: (planetId: string) => ['mining', 'status', planetId] as const,
} as const;
import type { ChatLanguage } from '@astera/rules';
