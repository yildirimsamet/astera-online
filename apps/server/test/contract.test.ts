import { randomUUID } from 'node:crypto';
import { COMBAT, COMMUNITY_POLICY_VERSION } from '@astera/rules';
import { legacyAwardDetailSchema, legacyCatalogueSchema, legacyProfileSchema, legacyCollectionSchema, legacyProgressSchema, legacySeasonsSchema } from '../../web/src/api/legacySchemas.js';
import { recordLegacyFact } from '../src/services/legacy.js';
import { forceSeasonEnd } from '../src/worker/handlers.js';
import type { FastifyInstance } from 'fastify';
import { pino } from 'pino';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { and, desc, eq } from 'drizzle-orm';
import {
  ANTI_STRATEGIC,
  BUILDING_IDS,
  HULLS,
  INSTRUMENT_IDS,
  RESEARCH_PROJECT_IDS,
  SATELLITE_IDS,
  SENSOR, MULTI_WORLD,
  CLAN, DEATH_STAR, DISRUPTION, GALAXY_EVENTS, REWARD_CHAINS, SHIELD, TRADE, alloyRate, flightSlots,
  MISSION_PACES,
  groundLoad,
  groundSlots, hangarCapacity, hangarCeiling, hangarLoad, rewardId, shieldHp,
  asteroidPosition,
  vaultProtects,
  TRAFFIC,
} from '@astera/rules';
import {
  arenaShips,
  accounts,
  accountRewards,
  battleReports,
  monuments,
  monumentWaves,
  monumentShipLots,
  cosmeticEntitlements,
  clanMemberships,
  buildings,
  botProfiles,
  clanLootShares,
  galaxyEventOccurrences,
  galaxyEvents,
  honorSeasons,
  miningRuns,
  missions,
  neutralPlanetState,
  notifications,
  pirateRaids,
  planets,
  players,
  probeReports,
  shards,
  seasons,
  scheduledEvents,
  strategicAssets,
  units,
} from '../src/db/schema.js';
import { EventWorker } from '../src/worker/loop.js';
import { resolveMonumentArrival } from '../src/services/monumentArrival.js';
import { launchAttack } from '../src/services/mission.js';
import { resolveRadiationBomb } from '../src/services/radiationBomb.js';
import { launchProbe, rememberWorld } from '../src/services/intel.js';
import { launchMining } from '../src/services/mining.js';
import { writeHomeHealth } from '../src/services/homeHealth.js';
import { landHpShips } from '../src/services/shipDamage.js';
import { privatePirateField, pirateId } from '../src/services/pirateField.js';
import { refreshSensorEpoch, sensorHistoryForPlayer } from '../src/services/sensorHistory.js';
import { buildApp } from '../src/app.js';
import { nextPublicGalaxyEvent } from '../src/services/galaxyEvents.js';
import { SHARD_PREFIX } from '../src/stream/bus.js';
import { TokenService } from '../src/auth/tokens.js';
import { prepareHonorSeason } from '../src/services/honorLedger.js';
import { honorTargetSchema } from '../../web/src/api/schemas.js';
import { devUnknownSignal } from '../src/services/unknownSignal.js';
import { unknownSignalsSchema, unknownSignalDetailsSchema, unknownSignalLaunchSchema, unknownSignalRecallSchema } from '../../web/src/api/schemas.js';
import {
  buildSchema,
  brandRecallSchema,
  brandRecallAnswerSchema,
  activeGalaxyEventsSchema,
  announcementsPageSchema,
  buildCancelSchema,
  clanAidLaunchSchema,
  clanAidPolicySchema,
  clanAidQuoteSchema,
  clanAidSchema,
  clanBadgeSchema,
  clanChatPageSchema,
  clanChatPostSchema,
  clanChatReadSchema,
  clanCreatedSchema,
  clanDepotClaimSchema,
  clanDepotSchema,
  clanDirectorySchema,
  clanDisbandSchema,
  clanEventsPageSchema,
  clanHomeSchema,
  clanKickSchema,
  clanLeadershipSchema,
  clanLeaderboardSchema,
  clanLeaveSchema,
  clanRequestAcceptedSchema,
  clanRequestClosedSchema,
  clanRequestCreatedSchema,
  clanSeenSchema,
  clanSettingsSchema,
  clanStrengthSchema,
  clanWarSchema,
  clanWarTargetResultSchema,
  clanWarContributionResultSchema,
  clanWarStartResultSchema,
  messageReactionDetailsSchema,
  chatPageSchema,
  chatPostSchema,
  chatReadSchema,
  chatUnreadSchema,
  supporterStatusSchema,
  chroniclePageSchema,
  planetClaimSchema,
  collectSchema,
  colonyAbandonmentSchema,
  colonyAbandonedSchema,
  galaxySchema,
  instrumentRaiseSchema,
  intelSchema,
  launchSchema,
  leaderboardSchema,
  seasonArchiveSchema,
  seasonArchiveLeaderboardSchema,
  seasonCommanderProfileSchema,
  markedSchema,
  meSchema,
  miningLaunchSchema,
  miningRecallSchema,
  miningFieldSchema,
  piratesSchema,
  pirateRaidSchema,
  pirateRecallSchema,
  tradeLaunchSchema,
  tradeRecallSchema,
  miningSchema,
  miningStatusSchema,
  movementLaunchSchema,
  notificationsSchema,
  okSchema,
  pendingSchema,
  placementSchema,
  planetSchema,
  maintenanceSchema,
  repairStartSchema,
  planetsSchema,
  previewSchema,
  publicClanSchema,
  probeSchema,
  reportsSchema,
  researchCompleteSchema,
  returnSchema,
  returnSeenSchema,
  rewardClaimSchema,
  dailyQuestsSchema,
  dailyQuestClaimSchema,
  rivalSetSchema,
  rewardsSchema,
  satelliteInstallSchema,
  seasonSchema,
  sessionSchema,
  skinCollectionSchema,
  cosmeticEquipSchema,
  serverListSchema,
  trafficSchema,
  unlocksSchema,
  upgradeSchema,
  watchSchema,
  deathStarLaunchSchema,
  deathStarBuildSchema,
  radiationBombBuildSchema,
  radiationBombLaunchSchema,
  interceptorBuildSchema,
} from '../../web/src/api/schemas.js';
import { describeNotification } from '../../web/src/lib/notifications.js';
import { adminPlayersSchema } from '../../web/src/api/adminSchemas.js';
import {
  SHARD_PREFIX as CLIENT_SHARD_PREFIX,
  isShardEvent,
} from '../../web/src/session/shardEvents.js';
import { giveInstrument, giveResearch, giveSatellite, giveUnits, grant, levelWorld, placeAt, seedWorld, setLevel, settledAt, testDb, testEnv, type Fixture, giveDebris } from './helpers.js';
import { onSeasonEnd } from '../src/worker/handlers.js';

/**
 * THE CLIENT'S PARSER, RUN AGAINST THE SERVER'S REAL ANSWER.
 *
 * This file exists because of a specific failure that every other kind of test we
 * have was structurally incapable of catching, and it is worth stating exactly how
 * it got through:
 *
 *   · D25 renamed a field on `GET /api/mining` — `drill: number` became
 *     `derrick: boolean` — and the client's Zod schema was not updated with it.
 *   · TYPECHECK PASSED. A Zod schema is a runtime value; nothing in the client's
 *     types is derived from the server's route handler, so the two cannot disagree
 *     at compile time.
 *   · SERVER TESTS PASSED. The endpoint answered correctly.
 *   · CLIENT TESTS PASSED. They parse fixtures the client itself wrote, and those
 *     fixtures were updated to match the schema rather than the server.
 *   · THE REQUEST EVEN RETURNED 200. Zod rejected the body at the boundary, the
 *     query resolved to an error, and `data` stayed undefined.
 *
 * The visible result was that every asteroid disappeared from the galaxy, with no
 * error in the console and nothing red anywhere in the repo. A whole system went
 * dark on a green build.
 *
 * So: the boundary is now tested from BOTH sides at once. The web's own schemas —
 * imported here by path, because the client is what has to survive the payload —
 * are pointed at a real app, a real database and a real planet. If a route's shape
 * moves without its schema, this is what goes red.
 *
 * ADDING A ROUTE THE CLIENT PARSES MEANS ADDING IT HERE.
 *
 * The import reaches across packages on purpose, and `apps/server/tsconfig.json`
 * widens `rootDir` to the monorepo so it resolves. That is the cost of the test and
 * it is a small one — the server has no build step, so `outDir` is never written —
 * and the alternative is a second copy of the expected shape, which is the same
 * two-sources-of-truth problem in a new costume.
 */

const silent = pino({ level: 'silent' });
const TRADE_DURATION = GALAXY_EVENTS.definitions.TRADE_SHIP.windows[0].endsAtLocalMinute
  - GALAXY_EVENTS.definitions.TRADE_SHIP.windows[0].startsAtLocalMinute;

afterAll(async () => {
  const { close } = await testDb();
  await close();
});

describe('every payload the client parses', () => {
  let f: Fixture;
  let app: FastifyInstance;
  let built: ReturnType<typeof buildApp>;
  let auth: { authorization: string };

  it('parses the permanent commander legacy endpoints with the actual client contracts', async () => {
    f.clock.advance(12 * 24 * 60);
    await f.db.transaction(tx => recordLegacyFact(tx, { accountId: f.accountIds[0]!, seasonId: f.seasonId,
      metric: 'PROBES', sourceKey: 'contract:probes', amount: 10, at: f.clock.now() }));
    const profile = legacyProfileSchema.parse(await get('/api/legacy/me'));
    expect(profile.self).toBe(true);
    expect(legacyCatalogueSchema.parse(await get('/api/legacy/catalogue')).definitions.length).toBeGreaterThan(20);
    legacyProgressSchema.parse(await get('/api/legacy/me/progress'));
    const collection = legacyCollectionSchema.parse(await get(`/api/legacy/profiles/${profile.publicId}/collection`));
    legacyAwardDetailSchema.parse(await get(`/api/legacy/profiles/${profile.publicId}/awards/${collection.awards[0]!.id}`));
    expect(legacyProfileSchema.parse(await get(`/api/legacy/players/${f.playerIds[0]!}`)).publicId).toBe(profile.publicId);
    await forceSeasonEnd({ db: f.db, clock: f.clock }, f.seasonId);
    const history = legacySeasonsSchema.parse(await get(`/api/legacy/profiles/${profile.publicId}/seasons`));
    expect(legacyProfileSchema.parse(await get(`/api/legacy/results/${history.seasons[0]!.resultId}`)).publicId).toBe(profile.publicId);
  });

  it('parses radiation bomb production, launch, occupied stock, own flight and impact sources with client contracts', async () => {
    const origin = f.planetIds[0]!;
    const target = f.planetIds[1]!;
    await f.db.update(seasons).set({ rulesetVersion: 18, radiationBombStartsAt: f.clock.now() }).where(eq(seasons.id, f.seasonId));
    await f.db.update(players).set({ newcomerShieldUntil: null, recoveryShieldUntil: null });
    for (const planetId of [origin, target]) await setLevel(f.db, planetId, 'CORE', 13);
    await setLevel(f.db, origin, 'SHIPYARD', 5);
    await f.db.update(planets).set({ alloy: 400000, crystal: 200000, deuterium: 40000 }).where(eq(planets.id, origin));
    const asset = radiationBombBuildSchema.parse(await post(`/api/planets/${origin}/radiation-bombs/build`, { level: 2 }));
    expect(asset.planet.radiationBombs).toMatchObject([{ id: asset.assetId, level: 2, status: 'BUILDING' }]);
    await f.db.update(strategicAssets).set({ status: 'READY' }).where(eq(strategicAssets.id, asset.assetId));
    const response = await app.inject({ method: 'POST', url: '/api/radiation-bombs/launch',
      headers: { ...auth, 'idempotency-key': 'contract-radiation-bomb-launch' },
      payload: { originPlanetId: origin, level: 2, target: { kind: 'PLANET', id: target }, acknowledgeShieldLoss: true } });
    expect(response.statusCode, response.body).toBe(200);
    const flight = radiationBombLaunchSchema.parse(response.json());
    expect(planetSchema.parse(await get(`/api/planets/${origin}`)).radiationBombs)
      .toMatchObject([{ id: asset.assetId, level: 2, status: 'LAUNCHED' }]);
    expect(pendingSchema.parse(await get('/api/session/pending')).pending)
      .toContainEqual(expect.objectContaining({ id: flight.flightId, kind: 'radiation_bomb', radiationBombLevel: 2 }));
    f.clock.set(flight.arriveAt);
    await resolveRadiationBomb(f.db, flight.flightId, f.clock);
    const galaxy = galaxySchema.parse(await get('/api/galaxy'));
    expect(galaxy.hpRadiation).toContainEqual(expect.objectContaining({ origin: 'BOMB', level: 2,
      target: { kind: 'PLANET', id: target }, intensityHpPerMinute: 12.5 }));
  });

  it('parses manual workshop entry, partial paid repair and home scrapping with client schemas', async () => {
    await f.db.update(seasons).set({ rulesetVersion: 14 }).where(eq(seasons.id, f.seasonId));
    const planetId = f.planetIds[0]!;
    await f.db.transaction(tx => landHpShips(tx, { planetId, ownerPlayerId: f.playerIds[0]!,
      fleet: { DART: 2 }, damage: [{ hull: 'DART', count: 2, damageBp: 1000, remainderBp: 0.25 }], at: f.clock.now() }));
    const entry = await app.inject({ method: 'POST', url: `/api/planets/${planetId}/maintenance`,
      headers: { ...auth, 'idempotency-key': 'contract-maintenance-entry' },
      payload: { action: 'DOCK', selection: { source: 'HOME', groups: [{ hull: 'DART', count: 1, damageBp: 1000, remainderBp: 0.25 }] } } });
    expect(entry.statusCode, entry.body).toBe(200);
    const moved = maintenanceSchema.parse(entry.json());
    const lot = moved.planet.dock?.lots[0];
    expect(lot).toMatchObject({ hull: 'DART', count: 1, damageBp: 1000, remainderBp: 0.25 });
    if (!lot) throw new Error('Missing workshop contract lot');
    const repair = await app.inject({ method: 'POST', url: `/api/planets/${planetId}/repairs`,
      headers: { ...auth, 'idempotency-key': 'contract-maintenance-repair' },
      payload: { lots: [{ id: lot.id, count: 1, damageBp: lot.damageBp, remainderBp: lot.remainderBp ?? 0 }] } });
    expect(repair.statusCode, repair.body).toBe(200);
    expect(repairStartSchema.parse(repair.json()).planet.dock?.lots[0]?.repairing).toBe(true);
    const scrap = await app.inject({ method: 'POST', url: `/api/planets/${planetId}/maintenance`,
      headers: { ...auth, 'idempotency-key': 'contract-maintenance-scrap' },
      payload: { action: 'SCRAP', selection: { source: 'HOME', groups: [{ hull: 'DART', count: 1, damageBp: 1000, remainderBp: 0.25 }] } } });
    expect(scrap.statusCode, scrap.body).toBe(200);
    expect(maintenanceSchema.parse(scrap.json()).returned.alloy).toBeGreaterThan(0);
  });

  it('parses the admin players total with the client contract on every page', async () => {
    await built.close();
    await f.db.update(accounts).set({ username: 'operator' }).where(eq(accounts.id, f.accountIds[0]!));
    await f.db.update(players).set({ lastActiveAt: f.clock.now() });
    built = buildApp({ env: testEnv({ ADMIN_USERNAMES: 'operator' }), logger: silent, db: f.db, clock: f.clock });
    app = built.app;
    await app.ready();
    const first = await app.inject({ method: 'GET', url: '/api/admin/players?limit=1', headers: auth });
    expect(first.statusCode).toBe(200);
    const page = adminPlayersSchema.parse(first.json());
    expect(page).toMatchObject({ total: 3 });
    expect(page.players).toHaveLength(1);
    expect(page.nextBefore).not.toBeNull();
    const next = await app.inject({ method: 'GET', url: `/api/admin/players?limit=1&before=${page.nextBefore!}`, headers: auth });
    expect(next.statusCode).toBe(200);
    expect(adminPlayersSchema.parse(next.json())).toMatchObject({ total: 3 });
  });

  it('parses account cosmetics and equipment while preserving the legacy planet collection contract', async () => {
    const initial = await app.inject({ method: 'GET', url: '/api/skins', headers: auth });
    expect(initial.statusCode).toBe(200);
    expect(skinCollectionSchema.parse(initial.json())).toMatchObject({ ownedSkinIds: [], ownedCosmeticIds: [], equipment: {} });
    await f.db.insert(cosmeticEntitlements).values([
      { accountId: f.accountIds[0]!, cosmeticId: 'ship-red-dragon', source: 'MANUAL', orderRef: 'contract-dragon' },
      { accountId: f.accountIds[0]!, cosmeticId: 'ring-helios', source: 'MANUAL', orderRef: 'contract-ring' },
    ]);
    for (const [category, cosmeticId] of [['SHIP', 'ship-red-dragon'], ['RING', 'ring-helios']]) {
      const equipped = await app.inject({ method: 'POST', url: '/api/cosmetics/equip', headers: auth, payload: { category, cosmeticId } });
      expect(equipped.statusCode).toBe(200);
      expect(cosmeticEquipSchema.parse(equipped.json())).toMatchObject({ category, cosmeticId });
    }
    const response = await app.inject({ method: 'GET', url: '/api/skins', headers: auth });
    expect(response.statusCode).toBe(200);
    const collection = skinCollectionSchema.parse(response.json());
    expect(collection.ownedCosmeticIds?.sort()).toEqual(['ring-helios', 'ship-red-dragon']);
    expect(collection).toMatchObject({ ownedSkinIds: [], equipment: { SHIP: { CORSAIR: 'ship-red-dragon' }, RING: 'ring-helios' } });
    expect(collection.planets.some(planet => planet.id === f.planetIds[0])).toBe(true);
  });

  it('brand quiz status and reward use the client contract and reject caller-supplied payouts', async () => {
    await f.db.insert(accountRewards).values({ accountId: f.accountIds[0]!, rewardId: 'BRAND_RECALL:1', createdAt: f.clock.now() });
    const status = await app.inject({ method: 'GET', url: '/api/session/brand-recall', headers: auth });
    expect(status.statusCode).toBe(200);
    expect(brandRecallSchema.parse(status.json())).toMatchObject({ eligible: true, completed: false });
    expect((await app.inject({ method: 'GET', url: '/api/session/brand-recall' })).statusCode).toBe(401);
    f.clock.advance(3);
    const invalid = await app.inject({ method: 'POST', url: '/api/session/brand-recall', headers: auth, payload: { answer: 'asteraonline.space', alloy: 999999 } });
    expect(invalid.statusCode).toBe(400);
    const claim = await app.inject({ method: 'POST', url: '/api/session/brand-recall', headers: auth, payload: { answer: 'asteraonline.space' } });
    expect(claim.statusCode).toBe(200);
    expect(brandRecallAnswerSchema.parse(claim.json())).toMatchObject({ correct: true, completed: true, granted: { alloy: 100, crystal: 50, deuterium: 20 } });
  });

  beforeEach(async () => {
    f = await seedWorld(3, 4242, { pirates: true });
    built = buildApp({ env: testEnv(), logger: silent, db: f.db, clock: f.clock });
    app = built.app;
    await app.ready();

    const tokens = new TokenService('test-secret-that-is-long-enough', 15, 30);
    auth = { authorization: `Bearer ${await tokens.issueAccess(f.accountIds[0]!)}` };

    // A planet with something in every column the schemas describe, so a field
    // that is only present when non-empty is still exercised.
    const [mine, theirs] = f.planetIds as [string, string];
    await setLevel(f.db, mine, 'CORE', 6);
    await setLevel(f.db, mine, 'SHIPYARD', 4);
    await grant(f.db, mine, 400_000, 200_000);
    await giveUnits(f.db, mine, { DART: 12, COURIER: 2, BASTION: 3, THORN: 5, PROSPECTOR: 3 });
    await giveSatellite(f.db, mine, 'UPLINK');
    await giveSatellite(f.db, mine, 'DERRICK');
    await giveInstrument(f.db, mine, 'TELESCOPE', 2);
    await giveInstrument(f.db, mine, 'AEGIS', 3);
    await giveInstrument(f.db, theirs, 'AEGIS', 1);
    // Far enough in that the asteroid field has actually spawned rocks.
    f.clock.advance(600);
  });

  /**
   * EVERY APP THIS FILE BUILDS HOLDS CONNECTIONS, AND THEY HAVE TO GO BACK.
   *
   * `beforeEach` stands up a whole app per test — seventy-nine of them — and
   * nothing ever tore one down, so Postgres eventually answered `sorry, too many
   * clients already` (53300). It surfaced as an unrelated route returning 500,
   * landing on whichever test ran after the ceiling was reached: it read first as
   * a mining bug, then as a pirate one, and moved whenever the file's timing did.
   *
   * `built.close()` RATHER THAN `app.close()`, and the difference is the whole
   * fix: the Fastify instance borrows the suite's shared pool, but `EventBus`
   * opens a `LISTEN` connection of its OWN, and only the builder's own teardown
   * knows about it — along with the worker, the rate-limit backend and the
   * metrics observers.
   */
  afterEach(async () => {
    await built.close();
  });

  const get = async (url: string): Promise<unknown> => {
    const res = await app.inject({ method: 'GET', url, headers: auth });
    expect(res.statusCode, `${url} answered ${String(res.statusCode)}: ${res.body.slice(0, 300)}`).toBe(200);
    return res.json();
  };

  it('parses the dispatch Honor loot weight from the authenticated target route', async () => {
    await f.db.transaction(tx => prepareHonorSeason(tx, f.seasonId, 'SHADOW', f.clock));
    await f.db.update(honorSeasons).set({ mode: 'ACTIVE', rankedAt: f.clock.now() });
    const result = honorTargetSchema.parse(await get(`/api/honor/targets/${f.planetIds[1]!}`));
    expect(result).toMatchObject({ enabled: true, eligible: true, retaliationLootPercent: 40 });
  });

  it('parses personal unknown signal reads, launch and recall with the client schemas', async () => {
    const signal = await devUnknownSignal(f.db, f.playerIds[0]!, 'ENERGY', f.clock, 'test');
    const listed = unknownSignalsSchema.parse(await get('/api/unknown-signals'));
    expect(listed.signals[0]?.id).toBe(signal.id);
    expect(listed.radar).toMatchObject({ capitalPlanetId: f.planetIds[0], level: 0, range: 2700 });
    expect(listed.tier).toBe(3);
    expect(unknownSignalDetailsSchema.parse(await get(`/api/unknown-signals/${signal.id}`)).signal.id).toBe(signal.id);
    const foreign = await devUnknownSignal(f.db, f.playerIds[1]!, 'PIRATES', f.clock, 'test');
    expect((await app.inject({ method: 'GET', url: `/api/unknown-signals/${foreign.id}`, headers: auth })).statusCode).toBe(404);
    const launched = await app.inject({ method: 'POST', url: `/api/unknown-signals/${signal.id}/dispatch`,
      headers: { ...auth, 'idempotency-key': 'contract-unknown-signal-launch' },
      payload: { originPlanetId: f.planetIds[0], fleet: { DART: 1, COURIER: 1 } } });
    expect(launched.statusCode, launched.body).toBe(200);
    expect(unknownSignalLaunchSchema.parse(launched.json()).signalId).toBe(signal.id);
    const recalled = await app.inject({ method: 'POST', url: `/api/unknown-signals/${signal.id}/recall`,
      headers: { ...auth, 'idempotency-key': 'contract-unknown-signal-recall' }, payload: {} });
    expect(recalled.statusCode, recalled.body).toBe(200);
    expect(unknownSignalRecallSchema.parse(recalled.json()).signalId).toBe(signal.id);
  });

  it('keeps personal signals out of foreign reads and public galaxy payloads', async () => {
    const before = await get('/api/galaxy');
    await devUnknownSignal(f.db, f.playerIds[1]!, 'SKIN', f.clock, 'test');
    expect(await get('/api/galaxy')).toEqual(before);
    expect(unknownSignalsSchema.parse(await get('/api/unknown-signals')).signals).toEqual([]);
  });

  it('protects unknown signal routes against anonymous, malformed and forged reward requests', async () => {
    const signal = await devUnknownSignal(f.db, f.playerIds[0]!, 'RESOURCES', f.clock, 'test');
    for (const url of ['/api/unknown-signals', `/api/unknown-signals/${signal.id}/dispatch`, `/api/unknown-signals/${signal.id}/recall`]) {
      const result = await app.inject({ method: url === '/api/unknown-signals' ? 'GET' : 'POST', url, payload: url === '/api/unknown-signals' ? undefined : {} });
      expect(result.statusCode).toBe(401);
    }
    const url = `/api/unknown-signals/${signal.id}/dispatch`;
    const valid = { originPlanetId: f.planetIds[0], fleet: { DART: 1, COURIER: 1 } };
    for (const payload of [{ ...valid, outcome: { kind: 'SKIN', cosmeticId: 'planet-lava' } },
      { ...valid, fleet: { DART: 1, COURIER: 1, VIPER: 1 } }, { ...valid, fleet: { DART: -1, COURIER: 1 } }]) {
      expect((await app.inject({ method: 'POST', url, headers: { ...auth, 'idempotency-key': 'bad-signal' }, payload })).statusCode).toBe(400);
    }
    expect((await app.inject({ method: 'POST', url, headers: auth, payload: valid })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/api/unknown-signals?playerId=other', headers: auth })).statusCode).toBe(400);
    expect(unknownSignalsSchema.parse(await get('/api/unknown-signals')).signals[0]?.status).toBe('open');
  });

  it('does not register the unknown signal dev trigger in production', async () => {
    const production = buildApp({ env: testEnv({ NODE_ENV: 'production' }), logger: silent, db: f.db, clock: f.clock });
    try {
      await production.app.ready();
      const response = await production.app.inject({ method: 'POST', url: '/api/dev/unknown-signal', headers: auth, payload: { outcome: 'SKIN' } });
      expect(response.statusCode).toBe(404);
    } finally { await production.close(); }
  });

  it('parses colony abandonment eligibility and the confirmed capital snapshot', async () => {
    const colony = f.planetIds[2]!;
    await f.db.update(planets).set({ kind: 'COLONY', controllerPlayerId: f.playerIds[0]! }).where(eq(planets.id, colony));
    await f.db.update(units).set({ ownerPlayerId: f.playerIds[0]! }).where(eq(units.planetId, colony));
    expect(colonyAbandonmentSchema.parse(await get(`/api/planets/${colony}/abandon`)))
      .toEqual({ planetId: colony, allowed: true, reasons: [] });
    const result = await app.inject({ method: 'POST', url: `/api/planets/${colony}/abandon`, headers: auth, payload: { confirm: true } });
    expect(result.statusCode, result.body).toBe(200);
    expect(colonyAbandonedSchema.parse(result.json())).toMatchObject({ abandonedPlanetId: colony, capital: { planet: { id: f.planetIds[0] } } });
  });

  /** Arrange one real, non-isotope target inside this commander's current eyes. */
  const exposeMineableAsteroid = async (): Promise<{ appearsAt: number; radius: number }> => {
    const seasonStart = new Date('2026-01-01T00:00:00.000Z');
    let minute = (f.clock.now().getTime() - seasonStart.getTime()) / 60_000;
    let rock = f.asteroids.find((candidate) =>
      !candidate.isotopeRich
      && candidate.appearsAt <= minute
      && candidate.expiresAt - minute > 20);
    if (!rock) {
      rock = f.asteroids.find((candidate) =>
        !candidate.isotopeRich && candidate.appearsAt > minute);
      if (!rock) throw new Error('private asteroid field has no mineable target');
      minute = rock.appearsAt + 0.01;
      f.clock.set(new Date(seasonStart.getTime() + minute * 60_000));
    }
    const mine = f.planetIds[0]!;
    await placeAt(f.db, mine, asteroidPosition(rock, minute));
    await refreshSensorEpoch(f.db, mine, f.clock.now());
    return rock;
  };

  /**
   * A MUTATION'S ANSWER IS A PARSED PAYLOAD TOO.
   *
   * This file only ever exercised GET, and every POST response went unchecked —
   * which is how `miningLaunchSchema` came to require an `asteroidIndex` that a
   * harvest response has never carried. The client rejected every successful
   * harvest the server returned, and nothing anywhere went red.
   */
  const post = async (url: string, body: Record<string, unknown>): Promise<unknown> => {
    const res = await app.inject({ method: 'POST', url, headers: auth, payload: body });
    expect(res.statusCode, `${url} answered ${String(res.statusCode)}: ${res.body.slice(0, 300)}`).toBe(200);
    return res.json();
  };

  let clanWriteSequence = 0;
  const clanPost = async (
    url: string,
    body: Record<string, unknown>,
    headers: { authorization: string } = auth,
  ): Promise<unknown> => {
    clanWriteSequence += 1;
    const res = await app.inject({
      method: 'POST',
      url,
      headers: {
        ...headers,
        'idempotency-key': `contract-clan-${String(clanWriteSequence)}`,
      },
      payload: body,
    });
    expect(res.statusCode, `${url} answered ${String(res.statusCode)}: ${res.body.slice(0, 300)}`).toBe(200);
    return res.json();
  };

  it('GET /api/planet parses', async () => {
    const parsed = planetSchema.parse(await get('/api/planet'));
    expect(parsed.planet).toHaveProperty('snapshotAt', f.clock.now());
    // Spot-check the D25 split rather than only that it parsed: a schema can be
    // loose enough to accept the wrong shape silently.
    expect(parsed.instruments.TELESCOPE).toBe(2);
    expect(parsed.orbit).toContain('UPLINK');
    expect(parsed.orbitSlots).toBeGreaterThan(0);
    /*
      ACADEMY STEP IS PRESENT, NOT MERELY PARSEABLE.

      It is optional in the schema for a rolling deploy, so `parse` alone would
      pass just as happily on a server that never sends it — and the client reads
      `== null` to mean "this commander is established", so a missing field would
      silently hide the coaching card from every new player instead of from every
      old one. The key has to be there; its value is legitimately null here,
      because this fixture's world was not claimed through the Academy.
    */
    expect(parsed).toHaveProperty('academyStep');
    expect(parsed.academyStep).toBeNull();
    expect(parsed.planet.vaultCapacity).toEqual(
      vaultProtects(
        parsed.buildings.VAULT ?? 0,
        parsed.buildings.REFINERY ?? 0,
        parsed.buildings.EXTRACTOR ?? 0,
        parsed.buildings.DEUTERIUM_PLANT ?? 0,
      ),
    );
    expect(parsed.planet.vaultProtected.alloy).toBeLessThanOrEqual(parsed.planet.alloy);
    expect(parsed.planet.vaultProtected.crystal).toBeLessThanOrEqual(parsed.planet.crystal);
    // Zero on THIS world because it has no plant, and the floor is hours of a
    // resource's own production — not because deuterium is a special case. T5.
    expect(parsed.buildings.DEUTERIUM_PLANT ?? 0).toBe(0);
    expect(parsed.planet.vaultProtected.deuterium).toBe(0);
    expect(parsed.planet.shieldMax).toBe(shieldHp(3));
    expect(parsed.planet.shieldPerHour).toBe(Math.round(shieldHp(3) * SHIELD.regenPerHour));
    // Both ground guns, because D27 made ground defence a composition and a payload
    // that can only carry one of them would hide half of it.
    expect(parsed.ground.BASTION).toBe(3);
    // Bays are on the payload and priced by the Core, not invented by the client.
    // Derived from the Core the payload actually reports, not from the level the
    // fixture asked for: `grant` raises buildings to hold what it grants, so a
    // hardcoded figure here tests the helper rather than the route.
    const core = parsed.buildings.CORE;
    expect(core).toBeGreaterThan(0);
    expect(parsed.flight.total).toBe(flightSlots(core ?? 0));
    expect(parsed.flight.used).toBe(0);
    expect(parsed.ground.THORN).toBe(5);
    /*
      BOTH CEILINGS AND BOTH LOADS, ON THE PAYLOAD. T4/T4b.

      The order screen greys a hull the server would refuse, which it can only do
      from figures it is sent. Read off the same rules the server enforces with —
      a hardcoded number here would test the fixture rather than the route — and
      the loads are asserted against the two POOLS separately, because the whole
      design is that they do not share.
    */
    expect(parsed.capacity).toEqual({
      hangar: hangarCapacity(parsed.buildings.HANGAR ?? 0),
      hangarUsed: hangarLoad(parsed.fleet),
      hangarCeiling: hangarCeiling(core ?? 0),
      ground: groundSlots(core ?? 0),
      groundUsed: groundLoad(parsed.ground),
    });
    expect(parsed.capacity!.hangarUsed).toBeGreaterThan(0);
    expect(parsed.capacity!.groundUsed).toBeGreaterThan(0);
  });

  it('never accepts another commander planet id on explicit reads or mutations', async () => {
    const foreign = f.planetIds[1]!;
    const read = await app.inject({
      method: 'GET',
      url: `/api/planets/${foreign}`,
      headers: auth,
    });
    expect(read.statusCode).toBe(403);
    expect(read.json()).toMatchObject({ error: 'PLANET_NOT_OWNED' });

    const mutate = await app.inject({
      method: 'POST',
      url: `/api/planets/${foreign}/upgrade`,
      headers: auth,
      payload: { type: 'CORE' },
    });
    expect(mutate.statusCode).toBe(403);
    expect(mutate.json()).toMatchObject({ error: 'PLANET_NOT_OWNED' });
  });

  it('GET /api/planets and the explicit planet view parse', async () => {
    const list = planetsSchema.parse(await get('/api/planets'));
    expect(list.capitalPlanetId).toBe(f.planetIds[0]);
    expect(list.planets).toHaveLength(1);
    expect(list.planets[0]?.planet.kind).toBe('CAPITAL');
    expect(list.planets[0]?.planet).toHaveProperty('snapshotAt', f.clock.now());
    planetSchema.parse(await get(`/api/planets/${list.capitalPlanetId}`));
  });

  it('serves overlapping world-list and explicit reads without a lock-upgrade deadlock', async () => {
    const planetId = f.planetIds[0]!;
    const requests = Array.from({ length: 12 }, (_, index) => app.inject({
      method: 'GET',
      url: index % 2 === 0 ? '/api/planets' : `/api/planets/${planetId}`,
      headers: auth,
    }));
    const responses = await Promise.all(requests);
    expect(responses.map((response) => response.statusCode)).toEqual(Array(12).fill(200));
  });

  it('an explicit planet mutation returns the exact explicit GET view', async () => {
    const planetId = f.planetIds[0]!;
    f.clock.advance(120);
    const mutated = collectSchema.parse(await post(`/api/planets/${planetId}/collect`, {}));
    expect(mutated.planet.planet).toHaveProperty('snapshotAt', f.clock.now());
    const fetched = planetSchema.parse(await get(`/api/planets/${planetId}`));
    expect(mutated.planet).toEqual(fetched);
  });

  it('GET /api/galaxy parses', async () => {
    const parsed = galaxySchema.parse(await get('/api/galaxy'));
    expect(parsed.planets.length).toBeGreaterThan(0);
    expect(parsed.planets.some((p) => p.shielded)).toBe(true);
  });

  it('GET /api/galaxy carries the authoritative successive EMP hit count', async () => {
    const id = f.planetIds[0]!;
    await f.db.update(planets).set({ empHits: 5, empUntil: new Date(f.clock.now().getTime() + 3_600_000) }).where(eq(planets.id, id));
    const parsed = galaxySchema.parse(await get('/api/galaxy'));
    expect(parsed.planets.find(planet => planet.id === id)?.state).toMatchObject({ kind: 'EMP', hits: 5 });
  });

  it('GET /api/leaderboard marks only the caller as a bot for reward eligibility', async () => {
    await f.db.insert(botProfiles).values({
      accountId: f.accountIds[0]!,
      ordinal: 0,
      persona: 'RAIDER',
      nextActionAt: f.clock.now(),
      createdAt: f.clock.now(),
    });
    const parsed = leaderboardSchema.parse(await get('/api/leaderboard'));
    expect(parsed.you?.isBot).toBe(true);
    expect(parsed.ladder[0]).not.toHaveProperty('isBot');
  });

  it('GET /api/galaxy/events parses without exposing private future occurrences', async () => {
    const parsed = activeGalaxyEventsSchema.parse(await get('/api/galaxy/events'));
    expect(parsed.events).toEqual([]);
    expect(parsed.next).toBeNull();
  });

  it('GET /api/galaxy/events reports the next start from the persisted public calendar', async () => {
    await f.db.update(seasons).set({ rulesetVersion: MULTI_WORLD.rulesetVersion })
      .where(eq(seasons.id, f.seasonId));
    const startsAt = new Date(f.clock.now().getTime() + 30_000);
    await f.db.insert(galaxyEventOccurrences).values({
      seasonId: f.seasonId,
      sequence: 999,
      kind: 'TRADE_SHIP',
      definitionVersion: GALAXY_EVENTS.definitions.TRADE_SHIP.version,
      startsAt,
      endsAt: new Date(startsAt.getTime() + TRADE_DURATION * 60_000),
      effect: { rate: TRADE.rate },
      createdAt: f.clock.now(),
    });

    expect(await nextPublicGalaxyEvent(f.db, f.accountIds[0]!, f.clock)).toMatchObject({ kind: 'TRADE_SHIP', startsAt });
    const parsed = activeGalaxyEventsSchema.parse(await get('/api/galaxy/events'));
    expect(parsed.next).toMatchObject({ kind: 'TRADE_SHIP', startsAt });
  });

  /**
   * THE FAILURE THIS TEST EXISTS TO CATCH IS A SILENT ONE. D156.
   *
   * `activeGalaxyEventsSchema` drops any row whose `kind` it does not know, on
   * purpose — a server that learns a new event kind must not blank the chip on an
   * older client. The cost is that a trade ship the server publishes correctly and
   * the client fails to describe simply never appears, with no error anywhere. So
   * the route is parsed by the client's own schema with a live merchant on it, and
   * the orbit the launch screen aims at is asserted to survive the trip.
   */
  it('GET /api/galaxy/events parses a live trade ship with its orbit', async () => {
    const startsAt = new Date(f.clock.now().getTime() - 60_000);
    const [occurrence] = await f.db.insert(galaxyEventOccurrences).values({
      seasonId: f.seasonId,
      sequence: 0,
      kind: 'TRADE_SHIP',
      definitionVersion: GALAXY_EVENTS.definitions.TRADE_SHIP.version,
      startsAt,
      endsAt: new Date(
        startsAt.getTime() + TRADE_DURATION * 60_000,
      ),
      effect: { rate: TRADE.rate },
      createdAt: startsAt,
    }).returning();

    const parsed = activeGalaxyEventsSchema.parse(await get('/api/galaxy/events'));
    const merchant = parsed.events.find((event) => event.kind === 'TRADE_SHIP');
    expect(merchant, 'the trade ship was dropped on the way out').toBeDefined();
    if (merchant?.kind !== 'TRADE_SHIP') throw new Error('unreachable');
    expect(merchant.id).toBe(occurrence!.id);
    expect(merchant.rate).toEqual(TRADE.rate);
    expect(merchant.orbit.speed).toBe(TRADE.speed);
    expect(merchant.orbit.radius).toBeGreaterThanOrEqual(TRADE.orbitMin);
    expect(merchant.orbit.radius).toBeLessThanOrEqual(TRADE.orbitMax);
    expect(merchant.expiresAtMinute - merchant.appearsAtMinute)
      .toBeCloseTo(TRADE_DURATION, 6);
  });

  /**
   * ALL THREE INTEL SHAPES, IN ONE PAYLOAD, THROUGH THE CLIENT'S OWN SCHEMA. D127.
   *
   * THIS TEST EXISTS BECAUSE ITS ABSENCE SHIPPED A BLANK GALAXY. D127 gave a world
   * three payload shapes and the contract suite only ever saw the fully resolved
   * one, so nothing noticed when the unknown shape started carrying a PARTIAL
   * `neutral` object: `z.coerce.date()` turned its missing `nextReinforcementAt`
   * into an Invalid Date, Zod rejected the whole response, and every world in the
   * galaxy disappeared — the caller's own capital included. A shape that only one
   * of three branches produces is a shape no unit test reaches.
   *
   * `parse` rather than `safeParse` on purpose: the failure this guards is the
   * whole payload being thrown away, so the assertion has to be that it survives.
   */
  it('GET /api/galaxy parses every intel state the route can produce', async () => {
    const [mine, theirs] = f.planetIds as [string, string];
    // Far enough that the naked-eye reach cannot cover it, so the disc has to
    // produce an unknown world alongside the caller's own resolved one.
    await placeAt(f.db, mine, { x: 0 });
    await placeAt(f.db, theirs, { x: SENSOR.maxRadius * 2 });
    // A live claim window is the one public moment an unknown world still carries.
    await f.db
      .insert(neutralPlanetState)
      .values({
        planetId: theirs,
        tier: 2,
        profileSeed: 1,
        economyAnchorAt: f.clock.now(),
        claimUntil: new Date(f.clock.now().getTime() + 3_600_000),
      })
      .onConflictDoUpdate({
        target: neutralPlanetState.planetId,
        set: { claimUntil: new Date(f.clock.now().getTime() + 3_600_000) },
      });

    const parsed = galaxySchema.parse(await get('/api/galaxy'));
    const states = new Set(parsed.planets.map((planet) => planet.intel));

    expect(parsed.planets.length).toBeGreaterThan(1);
    expect(states.has('RESOLVED'), 'the caller always resolves their own world').toBe(true);
    expect(states.has('UNKNOWN'), 'nothing produced an unknown world to parse').toBe(true);

    const unknown = parsed.planets.find((planet) => planet.intel === 'UNKNOWN')!;
    // The gaps are filled by the schema, so downstream never sees a missing field.
    expect(unknown.name).toBe('');
    expect(unknown.coreTier).toBe(1);
    expect(unknown.satellites).toEqual([]);
  });

  it('the clan journey parses with the client schemas, route by route', async () => {
    await f.db.update(seasons).set({ rulesetVersion: 3 }).where(eq(seasons.id, f.seasonId));
    const tokens = new TokenService('test-secret-that-is-long-enough', 15, 30);
    const authFor = async (index: number): Promise<{ authorization: string }> => ({
      authorization: `Bearer ${await tokens.issueAccess(f.accountIds[index]!)}`,
    });
    const second = await authFor(1);
    const third = await authFor(2);

    expect(clanBadgeSchema.parse(await get('/api/clan/badge')).membership).toBeNull();
    expect(clanHomeSchema.parse(await get('/api/clan/me')).state).toBe('OUTSIDE');
    clanDirectorySchema.parse(await get('/api/clans'));
    clanLeaderboardSchema.parse(await get('/api/clans/leaderboard'));

    const [mine, theirs] = f.planetIds as [string, string];
    await setLevel(f.db, mine, 'CORE', CLAN.founderCoreLevel);
    await setLevel(f.db, theirs, 'SHIPYARD', 4);
    // The receiver's four-hour production allowance must cover the test gift.
    await setLevel(f.db, theirs, 'REFINERY', 12);
    await setLevel(f.db, theirs, 'EXTRACTOR', 12);
    const founded = clanCreatedSchema.parse(await clanPost('/api/clan/create', {
      name: 'Orbit Wardens',
      tag: 'ORB',
      description: 'Watch the rim. Bring everyone home.',
      recruiting: true,
    }));
    expect(founded.planet.planet.id).toBe(mine);

    expect(clanBadgeSchema.parse(await get('/api/clan/badge')).membership?.tag).toBe('ORB');
    expect(clanHomeSchema.parse(await get('/api/clan/me')).state).toBe('MEMBER');
    /*
      A CLAN IS A PUBLIC INSTITUTION, AND ITS ROSTER IS PART OF IT. D183, owner
      report: *"Sıradan bir kullanıcı bir klanda kimler var onu bile göremiyor."*

      Names and score only. Commander identity and Dominion are already galaxy-wide
      on `/api/leaderboard` (D76), so this reveals nothing new — what it does is
      collect it under the clan somebody is deciding whether to apply to. WORLDS
      are the line: where a member lives is a probe's product (D127) and stays off
      this payload however public the clan is.
    */
    const profile = publicClanSchema.parse(await get(`/api/clans/${founded.clanId}`));
    expect(profile.tag).toBe('ORB');
    expect(profile.members.map((member) => member.role)).toContain('LEADER');
    expect(profile.members).toHaveLength(profile.memberCount);
    expect(JSON.stringify(profile)).not.toContain('planet');
    expect(clanDirectorySchema.parse(await get('/api/clans')).clans[0]?.tag).toBe('ORB');
    expect(clanLeaderboardSchema.parse(await get('/api/clans/leaderboard')).clans[0]?.self).toBe(true);
    expect(galaxySchema.parse(await get('/api/galaxy')).planets.find((planet) => planet.id === mine)?.clan?.tag)
      .toBe('ORB');
    expect(leaderboardSchema.parse(await get('/api/leaderboard')).you?.clan?.tag).toBe('ORB');

    const withdrawn = clanRequestCreatedSchema.parse(await clanPost(
      `/api/clans/${founded.clanId}/apply`, {}, second,
    ));
    expect(clanRequestClosedSchema.parse(await clanPost(
      `/api/clan/requests/${withdrawn.requestId}/withdraw`, {}, second,
    )).status).toBe('WITHDRAWN');

    const declined = clanRequestCreatedSchema.parse(await clanPost(
      `/api/clans/${founded.clanId}/apply`, {}, second,
    ));
    expect(clanRequestClosedSchema.parse(await clanPost(
      `/api/clan/requests/${declined.requestId}/reject`, {},
    )).status).toBe('REJECTED');

    const application = clanRequestCreatedSchema.parse(await clanPost(
      `/api/clans/${founded.clanId}/apply`, {}, second,
    ));
    clanRequestAcceptedSchema.parse(await clanPost(
      `/api/clan/requests/${application.requestId}/accept`, { acknowledgeHostile: false },
    ));

    const invitation = clanRequestCreatedSchema.parse(await clanPost(
      '/api/clan/invite', { playerId: f.playerIds[2] },
    ));
    clanRequestAcceptedSchema.parse(await clanPost(
      `/api/clan/requests/${invitation.requestId}/accept`, { acknowledgeHostile: false }, third,
    ));

    const clanGalaxy = galaxySchema.parse(await get('/api/galaxy'));
    expect(clanGalaxy.clanPresence?.members.map((member) => member.playerId))
      .toEqual(expect.arrayContaining([f.playerIds[0], f.playerIds[1], f.playerIds[2]]));

    f.clock.advance(CLAN.adaptationMinutes);
    clanEventsPageSchema.parse(await get('/api/clan/events'));
    // Sentry API-3's twin: an older page by cursor must not 500 on a Date parameter.
    const newestEvent = clanEventsPageSchema.parse(await get('/api/clan/events?limit=1')).events[0];
    expect(newestEvent).toBeDefined();
    clanEventsPageSchema.parse(await get(`/api/clan/events?limit=1&before=${newestEvent!.id}`));
    clanDepotSchema.parse(await get('/api/clan/depot'));
    clanAidSchema.parse(await get('/api/clan/aid'));
    clanChatPageSchema.parse(await get('/api/clan/chat'));
    const strength = clanStrengthSchema.parse(await get('/api/clan/strength'));
    expect(strength.members).toHaveLength(3);

    clanSettingsSchema.parse(await clanPost('/api/clan/settings', {
      description: 'Bring everyone home.',
      recruiting: false,
    }));
    clanAidPolicySchema.parse(await clanPost('/api/clan/aid-policy', { enabled: true }));
    const message = clanChatPostSchema.parse(await clanPost('/api/clan/chat/messages', {
      content: 'Rim clear.',
    }));
    expect(message.message).toHaveProperty('clanTag', founded.tag);
    expect(clanChatPageSchema.parse(await get('/api/clan/chat')).messages[0])
      .toHaveProperty('clanTag', founded.tag);
    clanChatReadSchema.parse(await clanPost('/api/clan/chat/read', { messageId: message.message.id }));
    clanSeenSchema.parse(await clanPost('/api/clan/read', {}));
    await f.db.insert(clanLootShares).values({
      seasonId: f.seasonId,
      sourceMissionId: f.playerIds[0]!,
      clanId: founded.clanId,
      playerId: f.playerIds[0]!,
      alloy: 10,
      remainingAlloy: 10,
      createdAt: f.clock.now(),
    });
    /*
      AND THE CAPITAL HAS TO HAVE ROOM FOR THE SHARE. `claimDepot` refuses when
      nothing fits, and this fixture's capital is granted far past its Vault-0
      store — so the claim was answered 409 by a rule working correctly against a
      world the fixture had already filled. Ten alloy needs ten alloy of headroom.
    */
    await f.db.update(planets).set({ alloy: 0, crystal: 0 })
      .where(eq(planets.id, f.planetIds[0]!));
    clanDepotClaimSchema.parse(await clanPost('/api/clan/depot/claim', {}));

    const aidPayload = {
      originPlanetId: mine,
      recipientPlayerId: f.playerIds[1],
      targetPlanetId: theirs,
      fleet: { DART: 1 },
      cargo: { alloy: 0, crystal: 0, deuterium: 0 },
    };
    expect(clanAidQuoteSchema.parse(await post('/api/clan/aid/quote', aidPayload)).withinAllowance)
      .toBe(true);
    clanAidLaunchSchema.parse(await clanPost('/api/clan/aid/launch', aidPayload));
    expect(clanAidSchema.parse(await get('/api/clan/aid')).transfers).toHaveLength(1);

    clanLeadershipSchema.parse(await clanPost('/api/clan/leadership', {
      playerId: f.playerIds[1],
    }));
    clanKickSchema.parse(await clanPost('/api/clan/kick', {
      playerId: f.playerIds[2],
    }, second));
    clanLeadershipSchema.parse(await clanPost('/api/clan/leadership', {
      playerId: f.playerIds[0],
    }, second));
    clanLeaveSchema.parse(await clanPost('/api/clan/leave', {}, second));
    clanDisbandSchema.parse(await clanPost('/api/clan/disband', {}));
  });

  /**
   * THE ONE ROUTE WITH NO CALLER. D56.
   *
   * `/api/preview` is parsed by a visitor who has no token, so nothing downstream
   * will refuse a request that reads it — which makes it the single most important
   * shape in this file to hold. It is also assembled from three of the schemas
   * above, deliberately: the rehearsal answers `/api/season`, `/api/galaxy` and
   * `/api/galaxy/traffic` out of this one payload.
   */
  it('GET /api/preview parses, with no authorization at all', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/preview' });
    expect(res.statusCode, res.body.slice(0, 300)).toBe(200);

    const parsed = previewSchema.parse(res.json());
    expect(parsed.galaxy.planets.length).toBeGreaterThan(0);
    // The reserved world is drawn among the real ones and is the caller's `you`.
    expect(parsed.galaxy.you.planetId).toBe(parsed.reserved.id);
    expect(parsed.galaxy.planets.filter((w) => w.isSelf)).toHaveLength(1);
    // Sub-payloads parse as the production schemas, which is the point of the shape.
    seasonSchema.parse(parsed.season);
    galaxySchema.parse(parsed.galaxy);
    trafficSchema.parse(parsed.traffic);
  });

  /**
   * The claim answers with a whole planet view, like every other mutation (D53),
   * and with a per-step verdict the interface has to be able to read.
   */
  it('POST /api/onboarding/claim parses', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/onboarding/claim',
      payload: { communityPolicyVersion: COMMUNITY_POLICY_VERSION,
        username: 'contract_claimer',
        password: 'correct-horse-battery',
        intents: [
          { kind: 'upgrade', building: 'CORE' },
          { kind: 'upgrade', building: 'REFINERY' },
        ],
      },
    });
    expect(res.statusCode, res.body.slice(0, 300)).toBe(200);

    const parsed = planetClaimSchema.parse(res.json());
    expect(parsed.applied).toEqual([
      { kind: 'upgrade', ok: false, error: 'ALREADY_OPENED' },
      { kind: 'upgrade', ok: false, error: 'ALREADY_OPENED' },
    ]);
    expect(parsed.planet.buildings.CORE).toBe(3);
    expect(parsed.planet.queues?.CONSTRUCTION.map((order) => order.subject))
      .toEqual([]);
    expect(parsed.placement.planetName).not.toBe('');
    // The session half is the same shape `/api/auth/register` answers with.
    sessionSchema.parse({
      accountId: parsed.accountId,
      username: parsed.username,
      displayName: parsed.displayName,
      country: parsed.country,
      accessToken: parsed.accessToken,
    });
  });

  /** The one that went dark. A live season, a real field, the client's own parser. */
  it('GET /api/mining carries wreck fields as well as rocks', async () => {
    // D32 added `debris` to a payload the client already parsed. A route whose
    // shape moves without its schema answers 200 and goes dark — which is exactly
    // how the asteroid field vanished on a green build and why this file exists.
    const parsed = miningSchema.parse(await get('/api/mining'));
    expect(Array.isArray(parsed.debris)).toBe(true);
    // The discriminator survives the round trip: Zod would reject an unknown value
    // and the query would resolve to undefined rather than to an error.
    for (const r of parsed.runs) expect(r.targetKind).toBeDefined();
  });

  it('GET /api/mining parses, and carries rocks', async () => {
    await exposeMineableAsteroid();
    const parsed = miningSchema.parse(await get('/api/mining'));
    expect(parsed.derrick).toBe(true);
    expect(parsed.craftHold).toBeGreaterThan(0);
    expect(
      parsed.asteroids.length,
      'no rocks in a ten-hour-old season — the field or the clock is wrong',
    ).toBeGreaterThan(0);
  });

  /**
   * THE SILENT FAILURE T7 NEARLY SHIPPED.
   *
   * `GET /api/mining` gated its isotope reading on a join against the world's own
   * research row. After research moved to the commander that join can only ever
   * miss — and it misses QUIETLY, reporting every anomaly as unreadable to a player
   * who had paid for the project. Nothing else in the suite covered the route with
   * research held, so nothing went red. This asserts the gate reads the commander.
   */
  it('GET /api/mining/status reads the isotope gate off the commander, not the world', async () => {
    // Put a real active anomaly through this commander's live sensor sphere. The
    // old test only advanced the clock and accidentally assumed every anomaly was
    // globally known — precisely the information leak this feature removes.
    const anomaly = f.asteroids.find((rock) => rock.isotopeRich);
    if (!anomaly) throw new Error('private asteroid field has no isotope anomaly');
    const seenAt = anomaly.appearsAt + 0.01;
    f.clock.set(new Date(new Date('2026-01-01T00:00:00.000Z').getTime() + seenAt * 60_000));
    await placeAt(f.db, f.planetIds[0]!, asteroidPosition(anomaly, seenAt));
    await refreshSensorEpoch(f.db, f.planetIds[0]!, f.clock.now());
    expect(miningStatusSchema.parse(await get('/api/mining/status')).isotopes).toEqual([]);

    await giveResearch(f.db, f.planetIds[0]!, 'ISOTOPE_SPECTROMETRY');

    const parsed = miningStatusSchema.parse(await get('/api/mining/status'));
    expect(parsed.isotopes, 'spectrometry is held, so the anomalies must be readable')
      .not.toEqual([]);
  });

  /**
   * THE COOLDOWN HAS TO REACH THE SCREEN, OR IT IS NOT A RULE. D183 · D124.
   *
   * The refusal alone would be "a timer with nothing on screen", which is what
   * `PROSPECTOR.returnSpeedFactor`'s note refuses outright. The instant is on the
   * private mining payload so the send control is dead before it is pressed, and
   * this asserts it survives the client's own parser — the same silent-shape
   * failure this file was written for.
   */
  it('GET /api/mining/status carries when this world\'s drills are free again', async () => {
    const parsed = miningStatusSchema.parse(await get('/api/mining/status'));
    expect('craftReadyAt' in parsed).toBe(true);
    // Nothing has flown, so nothing is resting: null is the ordinary answer.
    expect(parsed.craftReadyAt).toBeNull();
    expect(parsed.craftCooldowns).toEqual([]);
  });

  it('GET /api/mining/status preserves separate cooldown batches through the client parser', async () => {
    const mine = f.planetIds[0]!;
    const now = f.clock.now().getTime();
    const field = await giveDebris(f.db, f.seasonId, mine, { alloy: 10_000, crystal: 0, createdAt: f.clock.now() });
    const runs = await f.db.insert(miningRuns).values([10_000, 1_000].map((ago) => ({
      seasonId: f.seasonId, planetId: mine, targetKind: 'debris' as const, debrisFieldId: field.id,
      craft: 1, holdEach: 300, interceptX: 0, interceptY: 0, interceptZ: 0,
      departAt: new Date(now - ago - 5_000), arriveAt: new Date(now - ago),
      homeAt: new Date(now - ago), status: 'done' as const,
    }))).returning();
    const parsed = miningStatusSchema.parse(await get('/api/mining/status'));
    expect(parsed.craftCooldowns).toEqual(runs.map((run) => ({
      runId: run.id, craft: 1, readyAt: new Date(run.homeAt!.getTime() + 60_000),
    })));
    const raw = await get('/api/mining/status');
    // The previous deployed parser strips extra keys; no already-open client
    // loses its field over the new independent batches.
    expect(miningStatusSchema.omit({ craftCooldowns: true }).safeParse(raw).success).toBe(true);
  });

  it('GET /api/mining/field and /status preserve the public/private split', async () => {
    await exposeMineableAsteroid();
    const field = miningFieldSchema.parse(await get('/api/mining/field'));
    const status = miningStatusSchema.parse(await get('/api/mining/status'));
    expect(field.asteroids.length).toBeGreaterThan(0);
    expect(field.nextFieldChangeAt === null || field.nextFieldChangeAt instanceof Date).toBe(true);
    expect(field.asteroids.every((asteroid) => typeof asteroid.id === 'string')).toBe(true);
    expect(field.asteroids.every((asteroid) => !('index' in asteroid))).toBe(true);
    expect(field.asteroids.every((asteroid) => !asteroid.isotopeRich)).toBe(true);
    expect(status.derrick).toBe(true);
    expect(status.isotopes).toEqual([]);
  });

  /**
   * THE TWO LAUNCHES, WHICH SHARE ONE SCHEMA AND DO NOT SHARE ONE SHAPE.
   *
   * A haul IS a mining run — same table, same resolution path, same client
   * rendering — but a wreck field is not in the generated asteroid field and has no
   * index. `miningLaunchSchema` required one, so every harvest the server answered
   * successfully was rejected by the client's parser. Both are asserted here, and
   * the harvest case asserts the ABSENCE explicitly rather than only that it
   * parsed: a schema loose enough to accept either shape would otherwise let the
   * field quietly come back as required.
   */
  it('POST /api/mining/launch and its Prospector recall parse', async () => {
    const [mine] = f.planetIds as [string];
    await exposeMineableAsteroid();
    // The visibility helper deliberately parks on the rock. Move the launch pad
    // after that sighting so recall exercises a real outbound leg rather than a
    // zero-distance arrival that is correctly already too late to turn.
    const [pad] = await f.db
      .select({ x: planets.x, y: planets.y, z: planets.z })
      .from(planets)
      .where(eq(planets.id, mine));
    await placeAt(f.db, mine, { x: pad!.x + 25, y: pad!.y, z: pad!.z });
    const field = miningSchema.parse(await get('/api/mining'));
    // Not every rock in the disc can still be reached; take the first that can.
    let launched: unknown = null;
    for (const rock of field.asteroids) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/mining/launch',
        headers: auth,
        payload: { asteroidId: rock.id, craft: 1 },
      });
      if (res.statusCode === 200) {
        launched = res.json();
        break;
      }
    }
    expect(launched, 'no rock in the field could be intercepted at all').not.toBeNull();

    const parsed = miningLaunchSchema.parse(launched);
    expect(parsed.asteroidId).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(parsed.capacity).toBeGreaterThan(0);
    expect(parsed.intercept).toBeDefined();
    expect(parsed.planet.planet.id).toBe(mine);
    expect(parsed.mining.runs.some((run) => run.id === parsed.runId)).toBe(true);
    // These are not hand-built launch fragments: each equals the GET surface it
    // replaces, while the transaction still guarantees the new run was included.
    expect(parsed.mining).toEqual(miningStatusSchema.parse(await get('/api/mining/status')));
    expect(parsed.planet).toEqual(planetSchema.parse(await get('/api/planet')));
    expect(parsed.pending).toEqual(
      pendingSchema.parse(await get('/api/session/pending')).pending,
    );

    const recalled = miningRecallSchema.parse(
      await post(`/api/mining/runs/${parsed.runId}/recall`, {}),
    );
    const recalledRun = recalled.mining.runs.find((run) => run.id === parsed.runId);
    expect(recalledRun).toMatchObject({ status: 'returning' });
    expect(recalledRun?.recalledAt).toBeInstanceOf(Date);
    expect(recalled.homeAt).toEqual(recalledRun?.homeAt);
    expect(recalled.planet).toEqual(planetSchema.parse(await get('/api/planet')));
    expect(recalled.pending).toEqual(
      pendingSchema.parse(await get('/api/session/pending')).pending,
    );
  });

  it('POST /api/mining/harvest parses, and carries no asteroid id', async () => {
    const [mine] = f.planetIds as [string];
    const wreck = await giveDebris(f.db, f.seasonId, mine, {
        alloy: 9_000,
        crystal: 3_000,
        createdAt: f.clock.now(),
      });

    const parsed = miningLaunchSchema.parse(
      await post('/api/mining/harvest', { fieldId: wreck.id, craft: 1 }),
    );
    expect(parsed.asteroidId).toBeUndefined();
    expect(parsed.runId).toBeTruthy();
    expect(parsed.capacity).toBeGreaterThan(0);
    expect(parsed.mining.runs.some((run) => run.id === parsed.runId)).toBe(true);
    expect(parsed.mining).toEqual(miningStatusSchema.parse(await get('/api/mining/status')));
    expect(parsed.planet).toEqual(planetSchema.parse(await get('/api/planet')));
    expect(parsed.pending).toEqual(
      pendingSchema.parse(await get('/api/session/pending')).pending,
    );
  });

  /**
   * THE CAPS ON THIS PAYLOAD ARE THE ONES THE ECONOMY ACTUALLY USES. D52a.
   *
   * `advanceEconomy` fills the works to `collectorCap(rate × productionMult)` and
   * `collect` fills storage to `storageCap(rate × productionMult)`; `/api/planet`
   * published all six figures from the BARE rate. With a Foundry in orbit the works
   * therefore legitimately held more than the ceiling they were shown against, so
   * the Works widget pinned at 100% and Signals announced "production is being
   * thrown away" while it was still running.
   *
   * The assertion is `held <= cap` after the works have had time to fill: it is the
   * one relation the whole D16 interface is built on, and it was false.
   */
  it('GET /api/planet never reports more in the works than it says they hold', async () => {
    const [mine] = f.planetIds as [string];
    await giveSatellite(f.db, mine, 'FOUNDRY');
    // Long enough that the works are pinned at their true ceiling.
    f.clock.advance(60 * 24 * 7);

    const parsed = planetSchema.parse(await get('/api/planet'));
    const p = parsed.planet;
    expect(p.bufferAlloy).toBeLessThanOrEqual(p.bufferAlloyCap);
    expect(p.bufferCrystal).toBeLessThanOrEqual(p.bufferCrystalCap);

    // And the satellite it was bought for is visible in the rate it sells.
    expect(p.alloyPerHour).toBeGreaterThan(Math.round(alloyRate(parsed.buildings.REFINERY!)));
  });

  /**
   * THE THIRD TARGET CLASS, END TO END. D150.
   *
   * A plain parse can only ever reach the fields a quiet payload carries, and the
   * whole ladder here lives in the OPTIONAL ones — the level and the crew arrive
   * with Telescope sight and with nothing less. So the parse is followed by a case
   * that actually stands a commander next to a pirate.
   */
  it('GET /api/pirates parses', async () => {
    piratesSchema.parse(await get('/api/pirates'));
  });

  it('GET /api/pirates identifies a pirate standing inside the Telescope circle', async () => {
    const { PIRATE, piratePosition, pirateActive, sensorSphere, sensorZone } =
      await import('@astera/rules');
    const [season] = await f.db.select().from(seasons).where(eq(seasons.id, f.seasonId));
    const field = privatePirateField(season!.asteroidKey);
    const [world] = await f.db.select().from(planets).where(eq(planets.id, f.planetIds[0]!));
    const eye = sensorSphere({ x: world!.x, y: world!.y, z: world!.z }, 0, 0, f.planetIds[0]);

    let found: { index: number; minute: number } | null = null;
    outer: for (const spec of field) {
      for (let minute = Math.ceil(spec.appearsAt) + 1; minute < spec.expiresAt; minute += 1) {
        if (!pirateActive(spec, minute)) continue;
        if (sensorZone([eye], piratePosition(spec, minute)) !== 'IDENTIFIED') continue;
        found = { index: spec.index, minute };
        break outer;
      }
    }
    expect(found, 'no pirate ever comes inside the naked eye this season').not.toBeNull();
    f.clock.set(new Date(season!.startsAt.getTime() + found!.minute * 60_000));

    const parsed = piratesSchema.parse(await get('/api/pirates'));
    const seen = parsed.pirates.find((p) => p.id === pirateId(season!.asteroidKey, found!.index));
    expect(seen, 'the pirate was not on the payload at all').toBeDefined();
    expect(seen!.zone).toBe('IDENTIFIED');
    expect(seen!.level).toBe(field[found!.index]!.level);
    expect(seen!.damageMult).toBe(PIRATE.damageMult[field[found!.index]!.level]);
    expect(Object.keys(seen!.fleet ?? {}).length).toBeGreaterThan(0);
    expect(seen!.hoard).toEqual(field[found!.index]!.hoard);
    expect(seen!.lootPaid).toEqual({ alloy: 0, crystal: 0, deuterium: 0 });
    expect(seen!.expiresInMinutes).toBeGreaterThan(0);
    // No orbit, under any name: those five numbers ARE the route.
    const wire = JSON.stringify(seen);
    for (const forbidden of ['radius', 'period', 'phase', 'inclination', 'ascendingNode']) {
      expect(wire).not.toContain(forbidden);
    }
  });

  it('keeps a Radar-only pirate anonymous on the disc and out of the named pirate list', async () => {
    const { pirateActive, piratePosition, pirateZone, sensorSphere } = await import('@astera/rules');
    const mine = f.planetIds[0]!;
    await giveInstrument(f.db, mine, 'RADAR', 5);
    await refreshSensorEpoch(f.db, mine, f.clock.now());
    const [season] = await f.db.select().from(seasons).where(eq(seasons.id, f.seasonId));
    const [world] = await f.db.select().from(planets).where(eq(planets.id, mine));
    const eye = sensorSphere({ x: world!.x, y: world!.y, z: world!.z }, 2, 5, mine);
    const epochs = await sensorHistoryForPlayer(f.db, f.playerIds[0]!, f.seasonId);
    const currentMinute = (f.clock.now().getTime() - season!.startsAt.getTime()) / 60_000;
    const target = privatePirateField(season!.asteroidKey).find((spec) => {
      const minute = Math.ceil(spec.appearsAt) + 1;
      return spec.appearsAt > currentMinute
        && pirateActive(spec, minute)
        && pirateZone([eye], spec, piratePosition(spec, minute), epochs, minute) === 'CONTACT';
    });
    expect(target).toBeDefined();
    f.clock.set(new Date(season!.startsAt.getTime() + (Math.ceil(target!.appearsAt) + 1) * 60_000));

    const id = pirateId(season!.asteroidKey, target!.index);
    const traffic = trafficSchema.parse(await get('/api/galaxy/traffic'));
    expect(traffic.contacts.find((contact) => contact.id === id)?.kind).toBe('unknown');
    const list = piratesSchema.parse(await get('/api/pirates'));
    expect(list.pirates.some((pirate) => pirate.id === id)).toBe(false);
  });

  /**
   * THE POINT THE FLEET IS ACTUALLY AIMED AT, ON THE WIRE. D155.
   *
   * `reach` already carried the minute and the leg length, and the player still could
   * not see WHERE any of it was: they committed a bay, both legs of fuel and a
   * frozen doctrine to a coordinate the payload never named, and then watched the
   * squadron fly off at an angle to the pirate on the disc. D124 calls that a rule
   * the player cannot see, and D142 says a quantity a player has to judge is
   * DRAWN, not only written — the mining lane has drawn its rendezvous since D40.
   *
   * IT IS NOT A NEW READING. `distance` and `minutes` were already published for
   * every hull at this world, off a pirate the caller can currently SEE, and the
   * two of them pin the point already. This states it instead of implying it.
   */
  it('GET /api/pirates names the rendezvous each hull would fly to', async () => {
    const { HULLS, distance, interceptOrbit, piratePosition, pirateActive, sensorSphere, sensorZone } =
      await import('@astera/rules');
    const [season] = await f.db.select().from(seasons).where(eq(seasons.id, f.seasonId));
    const field = privatePirateField(season!.asteroidKey);
    const [world] = await f.db.select().from(planets).where(eq(planets.id, f.planetIds[0]!));
    const origin = { x: world!.x, y: world!.y, z: world!.z };
    const eye = sensorSphere(origin, 0, 0, f.planetIds[0]);

    let found: { index: number; minute: number } | null = null;
    outer: for (const spec of field) {
      for (let minute = Math.ceil(spec.appearsAt) + 1; minute < spec.expiresAt; minute += 1) {
        if (!pirateActive(spec, minute)) continue;
        if (sensorZone([eye], piratePosition(spec, minute)) === 'NONE') continue;
        found = { index: spec.index, minute };
        break outer;
      }
    }
    expect(found).not.toBeNull();
    f.clock.set(new Date(season!.startsAt.getTime() + found!.minute * 60_000));
    await giveUnits(f.db, f.planetIds[0]!, { DART: 5 });

    const parsed = piratesSchema.parse(await get('/api/pirates'));
    const seen = parsed.pirates.find((p) => p.id === pirateId(season!.asteroidKey, found!.index));
    expect(seen, 'the pirate was not on the payload at all').toBeDefined();
    const row = seen!.reach.find((entry) => entry.hull === 'DART');
    expect(row, 'a Dart stands at this world and could not be quoted').toBeDefined();

    // The same solve the launch will run, from the same two coordinates.
    const spec = field[found!.index]!;
    const solved = interceptOrbit(
      origin,
      HULLS.DART.speed,
      spec,
      spec.expiresAt,
      found!.minute,
    );
    expect(solved).not.toBeNull();
    expect(row!.at.x).toBeCloseTo(solved!.at.x, 6);
    expect(row!.at.y).toBeCloseTo(solved!.at.y, 6);
    expect(row!.at.z).toBeCloseTo(solved!.at.z, 6);
    // And it is the leg the fuel quote is charged against, so the two agree.
    expect(distance(origin, row!.at)).toBeCloseTo(row!.distance, 6);
    // The pirate is really there when the fleet is: a meeting, not a heading.
    expect(distance(piratePosition(spec, found!.minute + row!.minutes), row!.at))
      .toBeLessThan(1e-6);

    // A point is not an orbit. Those five numbers remain the route.
    const wire = JSON.stringify(seen);
    for (const forbidden of ['radius', 'period', 'phase', 'inclination', 'ascendingNode']) {
      expect(wire).not.toContain(forbidden);
    }
  });

  it('POST /api/pirates/raid parses, and answers with the strip and the world', async () => {
    const { piratePosition, pirateActive, sensorSphere, sensorZone } = await import('@astera/rules');
    const [season] = await f.db.select().from(seasons).where(eq(seasons.id, f.seasonId));
    const field = privatePirateField(season!.asteroidKey);
    const [world] = await f.db.select().from(planets).where(eq(planets.id, f.planetIds[0]!));
    const eye = sensorSphere({ x: world!.x, y: world!.y, z: world!.z }, 0, 0, f.planetIds[0]);

    let found: { index: number; minute: number } | null = null;
    outer: for (const spec of field) {
      for (let minute = Math.ceil(spec.appearsAt) + 1; minute < spec.expiresAt; minute += 1) {
        if (!pirateActive(spec, minute)) continue;
        if (sensorZone([eye], piratePosition(spec, minute)) === 'NONE') continue;
        found = { index: spec.index, minute };
        break outer;
      }
    }
    expect(found).not.toBeNull();
    f.clock.set(new Date(season!.startsAt.getTime() + found!.minute * 60_000));
    await giveUnits(f.db, f.planetIds[0]!, { DART: 20 });

    /*
      THE QUOTE RIDES THE BODY, AND THE BODY IS `.strict()`. D183.

      The launch carries the flight time the player was looking at so the server can
      refuse a rendezvous that has moved onto another lap of the orbit. A strict
      parser rejects any field it does not declare, so a client that sends this
      against a server that does not know it gets a 400 on the one irreversible
      control in the game — which is exactly the silent shape drift this file exists
      to catch. The quote is taken from the SAME `GET /api/pirates` reach table the
      client reads, which is what makes this a contract test rather than a guess:
      the two ends agree about where a quote comes FROM, not merely about a type.
      `pirate-raid.test.ts` holds the tolerance itself.
    */
    const target = pirateId(season!.asteroidKey, found!.index);
    const listed = piratesSchema.parse(await get('/api/pirates'));
    const quoted = listed.pirates
      .find((contact) => contact.id === target)
      ?.reach.find((entry) => entry.hull === 'DART');
    expect(quoted, 'the reach table the client quotes from has no Dart row').toBeDefined();

    const parsed = pirateRaidSchema.parse(await post('/api/pirates/raid', {
      pirateId: target,
      fleet: { DART: 20 },
      quotedMinutes: quoted!.minutes,
    }));
    expect(parsed.fleet).toEqual({ DART: 20 });
    expect(parsed.fuel).toBeGreaterThan(0);
    expect(parsed.arriveAt.getTime()).toBeGreaterThan(f.clock.now().getTime());
    // The strip already has it, so the craft is drawn on this very frame. D53.
    const thread = parsed.pending.find((p) => p.id === parsed.raidId);
    expect(thread, 'the launch answered without its own craft on the strip').toBeDefined();
    expect(thread!.kind).toBe('pirate');
    expect(thread!.pirate?.level).toBe(parsed.level);
    // And the raw lane index never reaches the wire.
    expect(JSON.stringify(parsed)).not.toContain('pirateIndex');
    const [row] = await f.db.select().from(pirateRaids).where(eq(pirateRaids.id, parsed.raidId));
    expect(row!.pirateIndex).toBe(found!.index);

    f.clock.set(new Date((f.clock.now().getTime() + parsed.arriveAt.getTime()) / 2));
    const recalled = pirateRecallSchema.parse(await post(`/api/pirates/raids/${parsed.raidId}/recall`, {}));
    expect(recalled.raidId).toBe(parsed.raidId);
    expect(recalled.homeAt!.getTime()).toBeGreaterThan(f.clock.now().getTime());
  });

  /**
   * POST /api/trade/launch, THROUGH THE CLIENT'S OWN SCHEMA. D53 · D156.
   *
   * The launch answers with the strip and the world, like every other committing
   * action, so the convoy is drawn on the frame the response lands. The `trade`
   * thread kind is the part that bites if it is missed: `pendingThread` is strict
   * about `kind`, so a server that publishes a kind the client cannot name blanks
   * the ENTIRE mission strip for that commander — their raids and transfers with it
   * — and nothing anywhere reports an error.
   */
  it('POST /api/trade/launch parses, and puts the convoy on the strip', async () => {
    const startsAt = new Date(f.clock.now().getTime() - 60_000);
    const [occurrence] = await f.db.insert(galaxyEventOccurrences).values({
      seasonId: f.seasonId,
      sequence: 1,
      kind: 'TRADE_SHIP',
      definitionVersion: GALAXY_EVENTS.definitions.TRADE_SHIP.version,
      startsAt,
      endsAt: new Date(
        startsAt.getTime() + TRADE_DURATION * 60_000,
      ),
      effect: { rate: TRADE.rate },
      createdAt: startsAt,
    }).returning();
    await giveUnits(f.db, f.planetIds[0]!, { COURIER: 4 });

    const parsed = tradeLaunchSchema.parse(await post('/api/trade/launch', {
      occurrenceId: occurrence!.id,
      fleet: { COURIER: 4 },
      give: { alloy: 900, crystal: 0, deuterium: 0 },
      want: { alloy: 0, crystal: 300, deuterium: 0 },
    }));
    expect(parsed.fleet).toEqual({ COURIER: 4 });
    expect(parsed.rate).toEqual(TRADE.rate);
    expect(parsed.fuel).toBeGreaterThan(0);
    expect(parsed.arriveAt.getTime()).toBeGreaterThan(f.clock.now().getTime());

    const thread = parsed.pending.find((p) => p.id === parsed.runId);
    expect(thread, 'the launch answered without its own convoy on the strip').toBeDefined();
    expect(thread!.kind).toBe('trade');
    expect(thread!.leg).toBe('outbound');
    // No world on the far end, and no sentence written by the server.
    expect(thread!.targetPlanetId).toBeUndefined();
    expect(thread!.targetName).toBe('TRADE_SHIP');

    expect(thread!.recallable).toBe(true);
    f.clock.advance(0.1);
    const recalled = tradeRecallSchema.parse(await post(`/api/trade/runs/${parsed.runId}/recall`, {}));
    expect(recalled.runId).toBe(parsed.runId);
    expect(recalled.homeAt!.getTime()).toBeGreaterThan(f.clock.now().getTime());
    const returning = pendingSchema.parse(await get('/api/session/pending')).pending.find(row => row.id === parsed.runId);
    expect(returning?.leg).toBe('return');
    expect(returning?.recallable).toBeUndefined();

    // A point is not an orbit: the rendezvous travels, the route never does.
    const wire = JSON.stringify(parsed);
    for (const forbidden of ['radius', 'period', 'phase', 'inclination', 'ascendingNode']) {
      expect(wire).not.toContain(forbidden);
    }
  });

  it('GET /api/galaxy/traffic parses', async () => {
    trafficSchema.parse(await get('/api/galaxy/traffic'));
  });

  /**
   * AND IT PARSES WHILE A BATTLE IS ON IT. D52.
   *
   * `engagement` only appears for the ten seconds a raid is standing on a world, so
   * the plain parse above can never reach it — which is exactly the shape of gap
   * this file exists to close. Without it the client's disc goes dark at the one
   * moment the whole galaxy is meant to be watching.
   */
  it('GET /api/galaxy/traffic parses a raid that is landing right now', async () => {
    const [, theirs, third] = f.planetIds as [string, string, string];
    await giveUnits(f.db, theirs, { DART: 20 });
    const launch = await launchAttack(f.db, theirs, third, { DART: 20 }, f.clock);
    f.clock.set(new Date(launch.arriveAt.getTime() + 2_000));

    const parsed = trafficSchema.parse(await get('/api/galaxy/traffic'));
    const battle = parsed.contacts.find((c) => c.engagement !== undefined);
    expect(battle, 'a landing raid was not on the payload at all').toBeDefined();
    expect(battle?.engagement?.target).toBeDefined();
    expect(battle?.engagement?.endsAt.getTime()).toBeGreaterThan(
      battle!.engagement!.arriveAt.getTime(),
    );
  });

  /**
   * AND IT CARRIES THE FLAG THAT DECIDES HOW THE CRAFT IS DRAWN ON APPROACH.
   *
   * `landing` says the window's far point is the craft's stopping place rather than
   * a heading, so the client holds there instead of coasting through the world. It
   * is optional on the schema — an older server simply behaves as it did — which
   * means a plain parse can never prove it arrives. This does.
   */
  it('GET /api/galaxy/traffic marks a contact on final approach as landing', async () => {
    const [, theirs, third] = f.planetIds as [string, string, string];
    await giveUnits(f.db, theirs, { DART: 20 });
    const launch = await launchAttack(f.db, theirs, third, { DART: 20 }, f.clock);
    /*
      INSIDE THE FINAL WINDOW, DERIVED RATHER THAN TYPED. It was "half a minute
      out", against a floor that was a flat sixty seconds — and that floor was a
      poll interval written on the wrong side of the wire. It is the refetch
      cadence now, so the instant this test needs is read from the same constant
      the server floors the window at.
    */
    f.clock.set(new Date(launch.arriveAt.getTime() - TRAFFIC.refreshMs / 2));

    const parsed = trafficSchema.parse(await get('/api/galaxy/traffic'));
    const approaching = parsed.contacts.find((c) => c.id === launch.missionId);
    expect(approaching, 'the craft was not on the payload at all').toBeDefined();
    expect(approaching?.landing).toBe(true);
    expect(approaching?.endAt.getTime()).toBe(launch.arriveAt.getTime());
  });

  /**
   * THE VOLLEY'S SEED, ON BOTH SIDES OF THE SAME RAID. D52.
   *
   * The bombardment is generated from the mission id, and the attacker draws from
   * `pending` while everybody else draws from `traffic`. If the two payloads ever
   * stopped naming the same string, the same battle would be two different volleys.
   */
  it('names the same mission on the attacker’s pending list and on everyone’s traffic', async () => {
    const [mine, theirs] = f.planetIds as [string, string];
    // The fixture's own world is heavily developed and the frontier rule is ±2
    // tiers (D49), so the target is levelled to match rather than to a constant.
    const [ownCore] = await f.db
      .select({ level: buildings.level })
      .from(buildings)
      .where(and(eq(buildings.planetId, mine), eq(buildings.type, 'CORE')));
    await setLevel(f.db, theirs, 'CORE', ownCore!.level);
    const launch = await launchAttack(f.db, mine, theirs, { DART: 6 }, f.clock);
    const parsed = pendingSchema.parse(await get('/api/session/pending'));
    const thread = parsed.pending.find((t) => t.kind === 'fleet');
    expect(thread?.id).toBe(launch.missionId);
  });

  it('GET /api/reports preserves every monument round without leaking owner telemetry', async () => {
    const now = f.clock.now();
    const [monument] = await f.db.insert(monuments).values({ seasonId: f.seasonId, ordinal: 1,
      x: 6000, y: 0, z: 0, capacity: 7270, productionPerMinute: 0, garrison: {}, garrisonTemplate: {},
      controllerPlayerId: f.playerIds[1]!, settledAt: now }).returning();
    // A pinned attacker id freezes the dice: combat v3 lets an even fight end before the last round.
    const ids = ['00000000-0000-4000-8000-000000000021', randomUUID()];
    for (const owner of [0, 1]) {
      const [home] = await f.db.select().from(planets).where(eq(planets.id, f.planetIds[owner]!));
      const id = ids[owner]!;
      await f.db.insert(monumentWaves).values({ id, seasonId: f.seasonId, monumentId: monument!.id,
        playerId: f.playerIds[owner]!, originPlanetId: home!.id, unitLocation: `monument:${id}`, purpose: 'ATTACK',
        sentFleet: { CITADEL: 20 }, tech: { SHIP_SHIELDS: 4 }, sentAt: now, radiationSettledAt: now, fuelPaid: 0,
        status: owner === 0 ? 'OUTBOUND' : 'HOLD', arriveAt: owner === 0 ? now : null, heldAt: owner === 1 ? now : null,
        route: [{ from: { x: home!.x, y: home!.y, z: home!.z }, to: { x: 6000, y: 0, z: 0 }, startMs: now.getTime() - 60000, endMs: now.getTime() }] });
      await f.db.insert(monumentShipLots).values({ waveId: id, hull: 'CITADEL', count: 20, damageBp: 0, remainderBp: 0, deuterium: 0 });
      await f.db.insert(units).values({ planetId: home!.id, ownerPlayerId: f.playerIds[owner]!, location: `monument:${id}`, hull: 'CITADEL', count: 20 });
    }
    await f.db.transaction(tx => resolveMonumentArrival(tx, { waveId: ids[0]!, generation: 0, at: now, adminUsernames: [] }));
    const parsed = reportsSchema.parse(await get('/api/reports?limit=20'));
    const report = parsed.reports.find(report => report.kind === 'MONUMENT');
    if (report?.kind !== 'MONUMENT') throw new Error('missing monument report');
    expect(report.roundCount).toBeGreaterThan(0);
    expect(report.roundCount).toBeLessThanOrEqual(COMBAT.rounds);
    expect(report.rounds).toHaveLength(report.roundCount);
    expect(report.rounds?.every(round => round.distributedFire)).toBe(true);
    for (const round of report.rounds ?? []) {
      expect(round).not.toHaveProperty('retreats');
      expect(round).not.toHaveProperty('casualties');
      expect(round).not.toHaveProperty('playerId');
    }
    expect(report).not.toHaveProperty('theirDamage');
    expect(report).not.toHaveProperty('theirSurvivors');
    expect(report).toMatchObject({ enemyFleetVisibility: 'FULL', theirFleet: { CITADEL: 20 } });
  });

  it('GET /api/reports parses', async () => {
    reportsSchema.parse(await get('/api/reports?limit=20'));
  });

  it('GET /api/reports keeps old fractional damage readable alongside newer battles for both players', async () => {
    const [mine, theirs] = f.planetIds as [string, string];
    const earlier = new Date(f.clock.now().getTime() - 60_000);
    const attackerDamage = [{ hull: 'CATACLYSM' as const, count: 1, damageBp: 0, remainderBp: 0.8857506709106965 }];
    const defenderDamage = [{ hull: 'DART' as const, count: 1, damageBp: 2000, remainderBp: Number.MIN_VALUE }];
    const missionValues = {
      fuelPaid: 1, seasonId: f.seasonId, kind: 'attack' as const, status: 'resolved' as const,
      ownerPlayerId: f.playerIds[0]!, originPlanetId: mine, targetPlanetId: theirs,
      fleet: { CATACLYSM: 1 }, distance: 100,
    };
    const [oldMission, newMission] = await f.db.insert(missions).values([
      { ...missionValues, departAt: earlier, arriveAt: earlier },
      { ...missionValues, departAt: f.clock.now(), arriveAt: f.clock.now() },
    ]).returning();
    const reportValues = {
      seasonId: f.seasonId, attackerPlayerId: f.playerIds[0]!, defenderPlayerId: f.playerIds[1]!,
      targetPlanetId: theirs, targetKind: 'PLAYER' as const, grade: 'PARTIAL' as const,
      rounds: [], loot: { alloy: 0, crystal: 0, deuterium: 0 }, attackerLosses: {}, defenderLosses: {},
      attackerFleet: { CATACLYSM: 1 }, defenderFleet: { DART: 1 },
    };
    await f.db.insert(battleReports).values([
      { ...reportValues, missionId: oldMission!.id, attackerDamage, defenderDamage, createdAt: earlier },
      { ...reportValues, missionId: newMission!.id, createdAt: f.clock.now() },
    ]);

    const attacker = reportsSchema.parse(await get('/api/reports?limit=50'));
    expect(attacker.reports).toMatchObject([{ missionId: newMission!.id }, { missionId: oldMission!.id }]);
    expect(attacker.reports[1]).toMatchObject({ attacking: true, yourDamage: attackerDamage });

    const tokens = new TokenService('test-secret-that-is-long-enough', 15, 30);
    const response = await app.inject({ method: 'GET', url: '/api/reports?limit=50',
      headers: { authorization: `Bearer ${await tokens.issueAccess(f.accountIds[1]!)}` } });
    expect(response.statusCode).toBe(200);
    const defender = reportsSchema.parse(response.json());
    expect(defender.reports[1]).toMatchObject({ attacking: false, yourDamage: defenderDamage });
  });

  /**
   * THE GALAXY COUNTS THE PERSON ASKING.
   *
   * `online` is optional on the client's schema, so a server that stops sending it
   * parses perfectly and the corner of the disc simply goes blank — the same shape
   * of silent failure the notification payloads had. The table below would not
   * notice, so the figure gets an assertion of its own.
   *
   * Asserted through `requireAuth`, which is where presence is stamped: a caller
   * who has just made an authenticated request IS in the galaxy, by definition, so
   * the count can never honestly be zero here.
   */
  it('GET /api/season counts who is in the galaxy, including the caller', async () => {
    const parsed = seasonSchema.parse(await get('/api/season'));
    expect(parsed.online, 'the online figure was not sent at all').toBeDefined();
    expect(parsed.online).toBeGreaterThanOrEqual(1);
    expect(parsed.online).toBeLessThanOrEqual(parsed.players);
  });

  it('parses the season archive, completed leaderboard and commander profile contracts', async () => {
    seasonArchiveSchema.parse(await get('/api/season-archive?limit=12'));
    const [season] = await f.db.select().from(seasons).where(eq(seasons.id, f.seasonId));
    const [event] = await f.db
      .select()
      .from(scheduledEvents)
      .where(eq(scheduledEvents.kind, 'season_end'));
    if (!season || !event) throw new Error('contract season fixture is incomplete');
    f.clock.set(season.endsAt);
    await onSeasonEnd({ db: f.db, clock: f.clock }, event);

    const leaderboard = seasonArchiveLeaderboardSchema.parse(
      await get(`/api/season-archive/${f.seasonId}/leaderboard`),
    );
    const resultId = leaderboard.ladder[0]?.resultId;
    if (!resultId) throw new Error('completed leaderboard returned no commander');
    seasonCommanderProfileSchema.parse(
      await get(`/api/season-archive/results/${resultId}`),
    );
  });

  /**
   * EVERY OTHER GET THE CLIENT PARSES, in one table.
   *
   * These are one-liners because the interesting assertion is simply "the client's
   * parser accepts what the server sends". The four above get their own tests
   * because each has a field worth checking the MEANING of, not only the shape.
   *
   * A route the client parses and this table does not name is a route that can go
   * dark on a green build. That is not hypothetical — see the header.
   */
  it.each([
    ['/api/auth/me', meSchema],
    ['/api/servers', serverListSchema],
    ['/api/season', seasonSchema],
    ['/api/leaderboard', leaderboardSchema],
    ['/api/chat/messages', chatPageSchema],
    ['/api/chat/unread', chatUnreadSchema],
    ['/api/chronicle', chroniclePageSchema],
    ['/api/announcements', announcementsPageSchema],
    ['/api/intel', intelSchema],
    ['/api/notifications', notificationsSchema],
    ['/api/session/return', returnSchema],
    ['/api/session/pending', pendingSchema],
    ['/api/session/unlocks', unlocksSchema],
  ] as const)('GET %s parses', async (url, schema) => {
    schema.parse(await get(url));
  });

  /**
   * THE PROBE'S FULL PRODUCT REACHES THE CLIENT. T9 · T10 · D137.
   *
   * `resolveProbe` has written the target's combat doctrine and whether they can
   * shoot a strategic weapon down into every report's silhouette since those
   * features shipped, and the route dropped both on the way out — so the two most
   * expensive readings in the game were collected and never delivered. Parsing the
   * schema is not enough here; the MEANING has to arrive, so this asserts the
   * values rather than the shape.
   */
  it('GET /api/intel delivers the doctrine and interceptor a probe recorded', async () => {
    const [mine, theirs] = f.planetIds as [string, string];

    // What the probe is meant to come home with, put on the target world.
    await giveResearch(f.db, theirs, 'SHIP_POWER', 2);
    await f.db.insert(strategicAssets).values({
      planetId: theirs,
      type: 'INTERCEPTOR',
      status: 'READY',
      startedAt: f.clock.now(),
      readyAt: f.clock.now(),
    });
    await grant(f.db, mine, 20_000, 5_000);
    await setLevel(f.db, mine, 'SHIPYARD', 3);

    // Fly it there and back, because delivery is what gates the reading.
    const launch = await launchProbe(f.db, mine, theirs, f.clock);
    const worker = new EventWorker(
      f.db, f.clock, { pollMs: 1000, batch: 100, staleMinutes: 5 }, silent,
    );
    f.clock.advance(launch.flightMinutes * 3);
    await worker.tick();
    f.clock.advance(launch.flightMinutes * 3);
    await worker.tick();

    const parsed = intelSchema.parse(await get('/api/intel'));
    const report = parsed.probeReports.find((r) => r.targetPlanetId === theirs);
    expect(report, 'the delivered report never reached the payload').toBeDefined();
    expect(report).toMatchObject({ missionId: launch.missionId });
    expect(report?.research?.SHIP_POWER, 'the research reading was dropped on the way out')
      .toSatisfy((window: { low: number; high: number }) => window.low <= 2 && window.high >= 2);
    expect(report).not.toHaveProperty('doctrines');
    expect(report?.interceptors, 'the interceptor count was dropped on the way out')
      .toBe(1);
    // A capital has no loyalty, so the reading is absent rather than invented.
    expect(report?.loyalty).toBeUndefined();
  });

  /** A colony's loyalty travels too: a Death Star takes a colony at twenty or less. */
  it('GET /api/intel delivers the loyalty a probe read off a colony', async () => {
    const [mine, theirs] = f.planetIds as [string, string];
    await f.db.update(planets).set({ kind: 'COLONY' }).where(eq(planets.id, theirs));
    await grant(f.db, mine, 20_000, 5_000);

    const launch = await launchProbe(f.db, mine, theirs, f.clock);
    const worker = new EventWorker(
      f.db, f.clock, { pollMs: 1000, batch: 100, staleMinutes: 5 }, silent,
    );
    f.clock.set(launch.arriveAt);
    await f.db.update(planets).set({ loyalty: 37, lastTickAt: f.clock.now() })
      .where(eq(planets.id, theirs));
    await worker.tick();
    f.clock.advance(launch.flightMinutes * 3);
    await worker.tick();

    const parsed = intelSchema.parse(await get('/api/intel'));
    const report = parsed.probeReports.find((r) => r.targetPlanetId === theirs);
    expect(report?.loyalty).toBe(37);
  });

  /**
   * THE THREE READINGS D199 ADDED REACH THE CLIENT TOO — and a report written before
   * them says nothing rather than zero. An absent shield band is "never measured";
   * `{ low: 0, high: 0 }` is "measured, and empty", and a launch sheet that could not
   * tell the two apart would draw an undefended world out of a missing field.
   */
  it('GET /api/intel delivers the shape, the charge and the unarmed hulls — and omits them on an old report', async () => {
    const [mine, theirs] = f.planetIds as [string, string];
    await giveUnits(f.db, theirs, { BASTION: 2, DART: 3, ATLAS: 2 });
    await grant(f.db, mine, 20_000, 5_000);
    await setLevel(f.db, mine, 'SHIPYARD', 4);

    const launch = await launchProbe(f.db, mine, theirs, f.clock);
    const worker = new EventWorker(
      f.db, f.clock, { pollMs: 1000, batch: 100, staleMinutes: 5 }, silent,
    );
    f.clock.advance(launch.flightMinutes * 3);
    await worker.tick();
    f.clock.advance(launch.flightMinutes * 3);
    await worker.tick();

    const fresh = intelSchema.parse(await get('/api/intel'))
      .probeReports.find((r) => r.targetPlanetId === theirs);
    expect(fresh?.classReading).toMatchObject({ kind: 'RANGES', shares: { LANCE: { low: 0 } } });
    // This fixture hands the target an Aegis 1 at full charge (see `beforeEach`).
    expect(fresh?.shield?.low).toBeLessThanOrEqual(shieldHp(1));
    expect(fresh?.shield?.high).toBeGreaterThanOrEqual(shieldHp(1));
    expect(fresh?.unarmed?.low).toBeLessThanOrEqual(2);
    expect(fresh?.unarmed?.high).toBeGreaterThanOrEqual(2);

    // The same report as it would have been written before D199.
    await f.db.update(probeReports).set({ classReading: null, shield: null, unarmed: null });
    const old = intelSchema.parse(await get('/api/intel'))
      .probeReports.find((r) => r.targetPlanetId === theirs);
    expect(old).toBeDefined();
    expect(old).not.toHaveProperty('classReading');
    expect(old).not.toHaveProperty('shield');
    expect(old).not.toHaveProperty('unarmed');
  });

  it('GET /api/chronicle parses every public event variant', async () => {
    const [planetId] = f.planetIds as [string];
    const identity = { planetName: 'Kestrel', commanderName: 'Tester0' };
    await f.db.insert(galaxyEvents).values([
      { seasonId: f.seasonId, kind: 'isotope_exhausted', refId: 'iso', subjectPlanetId: null, payload: {}, occurredAt: f.clock.now() },
      { seasonId: f.seasonId, kind: 'wreck_formed', refId: 'wreck-new', subjectPlanetId: planetId, payload: identity, occurredAt: f.clock.now() },
      { seasonId: f.seasonId, kind: 'wreck_exhausted', refId: 'wreck-gone', subjectPlanetId: planetId, payload: identity, occurredAt: f.clock.now() },
      { seasonId: f.seasonId, kind: 'dominion_leader', refId: 'leader', subjectPlanetId: planetId, payload: identity, occurredAt: f.clock.now() },
      { seasonId: f.seasonId, kind: 'season_act', refId: 'act', subjectPlanetId: null, payload: { act: 'war' }, occurredAt: f.clock.now() },
      { seasonId: f.seasonId, kind: 'neutral_claim', refId: 'claim', subjectPlanetId: planetId, payload: { planetName: 'Neutral', tier: 1, claimUntil: f.clock.now().toISOString() }, occurredAt: f.clock.now() },
      { seasonId: f.seasonId, kind: 'death_star_impact', refId: 'impact', subjectPlanetId: planetId, payload: { planetName: 'Kestrel', outcome: 'FIRST_STRIKE', capturable: true }, occurredAt: f.clock.now() },
      { seasonId: f.seasonId, kind: 'control_transfer', refId: 'control', subjectPlanetId: planetId, payload: identity, occurredAt: f.clock.now() },
    ]);

    const page = chroniclePageSchema.parse(await get('/api/chronicle'));
    expect(new Set(page.events.map((event) => event.kind))).toEqual(new Set([
      'isotope_exhausted',
      'wreck_formed',
      'wreck_exhausted',
      'dominion_leader',
      'season_act',
      'neutral_claim',
      'death_star_impact',
      'control_transfer',
    ]));
    expect(JSON.stringify(page.events.find((event) => event.kind === 'isotope_exhausted')))
      .not.toContain('asteroidIndex');
  });

  it('POST /api/chat/messages and /api/chat/read parse', async () => {
    const sent = chatPostSchema.parse(await post('/api/chat/messages', { content: 'hello galaxy' }));
    messageReactionDetailsSchema.parse(await get(`/api/chat/reactions?channel=general&messageId=${sent.message.id}`));
    expect(sent.message.self).toBe(true);
    expect(sent.message).toHaveProperty('clanTag');
    const marked = chatReadSchema.parse(await post('/api/chat/read', { messageId: sent.message.id }));
    expect(marked.ok).toBe(true);
  });

  it('preserves a permanent supporter in chat history and immediate responses through the web schemas', async () => {
    const { accounts } = await import('../src/db/schema.js');
    const { setSupporterStatus } = await import('../src/services/supporters.js');
    const [account] = await f.db.select().from(accounts).where(eq(accounts.id, f.accountIds[0]!));
    const granted = supporterStatusSchema.parse(await setSupporterStatus(f.db, f.clock, f.accountIds[1]!, account!.username, true));
    expect(granted.supporter).toBe(true);
    const sent = chatPostSchema.parse(await post('/api/chat/messages', { content: 'A permanent supporter' }));
    expect(sent.message.supporter).toBe(true);
    const page = chatPageSchema.parse(await get('/api/chat/messages'));
    expect(page.messages.find((row) => row.id === sent.message.id)?.supporter).toBe(true);
    await setSupporterStatus(f.db, f.clock, f.accountIds[1]!, account!.username, false);
    expect(chatPageSchema.parse(await get('/api/chat/messages')).messages.find((row) => row.id === sent.message.id)?.supporter).toBeUndefined();
  });

  it('POST /api/rival parses', async () => {
    const parsed = rivalSetSchema.parse(await post('/api/rival', { planetId: f.planetIds[1] }));
    // The whole set comes back, so the disc never has to work out what changed. D183.
    expect(parsed.rivals).toContainEqual(
      expect.objectContaining({ planetId: f.planetIds[1], slot: 0 }),
    );
  });

  /**
   * EVERY MUTATION THE CLIENT PARSES, WHICH IS THE HALF THIS FILE WAS MISSING.
   *
   * The header's rule is "every route the client parses is in here", and it was
   * being read as "every GET". Eleven POSTs answered straight into a Zod schema
   * with nothing checking the two agreed — and one of them had ALREADY DRIFTED:
   * `satelliteInstallSchema` lost its `level` field when D25 gave satellites no
   * ladder, which is exactly the failure the rule names. It typechecked, both
   * suites were green, and the only thing that would have caught it is this.
   *
   * Each gets its own case because `beforeEach` reseeds: a launch commits units and
   * a probe spends resources, so sharing a world would make the order load-bearing.
   */
  it('POST /api/planet/upgrade parses', async () => {
    // The Vault, because `grant` raises the Refinery until it can HOLD the grant —
    // so the fixture's richest building is also its most expensive to raise.
    const parsed = upgradeSchema.parse(await post('/api/planet/upgrade', { type: 'VAULT' }));
    expect(parsed.type).toBe('VAULT');
    expect(parsed.level).toBeGreaterThan(0);
  });

  it('publishes colony fault protection in upgrade and subsequent planet responses', async () => {
    const colony = f.planetIds[0]!;
    await f.db.update(planets).set({ kind: 'COLONY' }).where(eq(planets.id, colony));
    const until = new Date(f.clock.now().getTime() + 12 * 60 * 60_000);
    const parsed = upgradeSchema.parse(await post(`/api/planets/${colony}/upgrade`, { type: 'VAULT' }));
    expect(parsed.planet.faultProtectedUntil).toEqual(until);
    expect(planetSchema.parse(await get(`/api/planets/${colony}`)).faultProtectedUntil).toEqual(until);
  });

  it('POST /api/planet/build parses', async () => {
    const parsed = buildSchema.parse(await post('/api/planet/build', { hull: 'DART', count: 2 }));
    expect(parsed.built).toBe(2);
  });

  it('POST /api/planet/research parses', async () => {
    f.clock.advance(42 * 60);
    const parsed = researchCompleteSchema.parse(
      await post('/api/planet/research', { projectId: 'ISOTOPE_SPECTROMETRY' }),
    );
    expect(parsed.projectId).toBe('ISOTOPE_SPECTROMETRY');
  });

  /**
   * THE GATE HAS TO SURVIVE THE PARSE, not only the query. Zod drops what the
   * schema does not declare, so a reading the server computes and the client
   * schema has never heard of is a reading nobody will ever see — and this one
   * cost a live commander an unbuyable card with a spent countdown on it.
   */
  it('carries both prerequisite gates through the planet schema', async () => {
    const parsed = planetSchema.parse(await get('/api/planet'));
    const behind = parsed.research.find((row) => row.id === 'SHIP_POWER');
    expect(behind?.prerequisite).toBe('STARSHIP_ENGINEERING');
    expect(behind?.prerequisiteMet).toBe(false);
    expect(behind?.queuePrerequisiteMet).toBe(false);
    const free = parsed.research.find((row) => row.id === 'EMPLACEMENT_DOCTRINE');
    expect(free?.prerequisite).toBeNull();
    expect(free?.prerequisiteMet).toBe(true);
  });

  it('refuses to cancel a commander research commitment', async () => {
    const placed = researchCompleteSchema.parse(
      await post('/api/planet/research', { projectId: 'DEUTERIUM_SYNTHESIS' }),
    );
    const order = placed.planet.researchQueue?.[0];
    if (!order) throw new Error('research contract setup created no order');

    const planetId = f.planetIds[0]!;
    for (const url of [
      `/api/planet/research-orders/${order.id}/cancel`,
      `/api/planets/${planetId}/research-orders/${order.id}/cancel`,
    ]) {
      const response = await app.inject({
        method: 'POST',
        url,
        headers: auth,
        payload: {},
      });
      expect(response.statusCode, url).toBe(409);
      expect(response.json<{ error?: string }>().error, url)
        .toBe('RESEARCH_CANNOT_BE_CANCELLED');
    }
  });

  it('POST /api/planet/collect parses', async () => {
    f.clock.advance(120);
    const parsed = collectSchema.parse(await post('/api/planet/collect', {}));
    expect(parsed).toBeDefined();
  });

  it('POST /api/planet/instrument parses', async () => {
    const parsed = instrumentRaiseSchema.parse(
      await post('/api/planet/instrument', { type: 'TELESCOPE' }),
    );
    expect(parsed.type).toBe('TELESCOPE');
    expect(parsed.level).toBe(3);
  });

  /** The one that had already drifted. D25 removed the level; the schema followed. */
  it('POST /api/planet/satellite parses, with no level on it', async () => {
    const parsed = satelliteInstallSchema.parse(
      await post('/api/planet/satellite', { type: 'FOUNDRY' }),
    );
    expect(parsed.type).toBe('FOUNDRY');
    expect(parsed.slot).toBeGreaterThanOrEqual(0);
    expect(parsed).not.toHaveProperty('level');
  });

  it('parses joint strike speeds before staging, after staging and after launch', async () => {
    const [origin, target] = f.planetIds as [string, string];
    await f.db.update(seasons).set({ rulesetVersion: MULTI_WORLD.clanJointWarRulesetVersion })
      .where(eq(seasons.id, f.seasonId));
    await setLevel(f.db, origin, 'CORE', CLAN.founderCoreLevel);
    await levelWorld(f.db, f.planetIds);
    await placeAt(f.db, origin, { x: 0, y: 0, z: 0 });
    await placeAt(f.db, target, { x: 1_000, y: 0, z: 0 });
    clanCreatedSchema.parse(await clanPost('/api/clan/create', {
      name: 'Pace Guard', tag: 'PAC', description: 'Bring everyone home.', recruiting: true,
    }));
    const joinedAt = new Date(f.clock.now().getTime() - 13 * 3_600_000);
    await f.db.update(clanMemberships).set({ joinedAt,
      matureAt: new Date(joinedAt.getTime() + CLAN.adaptationMinutes * 60_000) });
    await f.db.transaction((tx) => rememberWorld(tx, {
      observerPlayerId: f.playerIds[0]!, targetPlanetId: target, seasonId: f.seasonId,
      seenAt: f.clock.now(), source: 'PROBE',
    }));
    const marked = clanWarTargetResultSchema.parse(await clanPost('/api/clan/war/target', { targetPlanetId: target }));
    expect(marked.operation.pool).toMatchObject({ strikeMinutes: null, paces: [] });
    await f.db.transaction(tx => writeHomeHealth(tx, origin, { DART: 12, COURIER: 2, BASTION: 3, THORN: 5, PROSPECTOR: 3 },
      [{ hull: 'DART', count: 12, damageBp: 2000, remainderBp: 0.25 }]));
    const staged = clanWarContributionResultSchema.parse(await clanPost('/api/clan/war/contributions', {
      originPlanetId: origin, fleet: { DART: 4 }, acknowledgeShieldLoss: true,
    }));
    expect(staged.war.pool.paces).toEqual(MISSION_PACES);
    const read = clanWarSchema.parse(await get('/api/clan/war'));
    expect(read.operation?.pool.paces).toEqual(MISSION_PACES);
    expect(staged.war.contributions[0]?.damage).toEqual([{ hull: 'DART', count: 4, damageBp: 2000, remainderBp: 0.25 }]);
    expect(read.operation?.contributions[0]?.damage).toEqual(staged.war.contributions[0]?.damage);
    const launched = clanWarStartResultSchema.parse(await clanPost('/api/clan/war/start', {
      acknowledgeShieldLoss: true, pace: 0.5,
    }));
    expect(launched.operation.pool).toMatchObject({ strikeMinutes: null, paces: [] });
  });

  it('POST /api/fleet/launch parses', async () => {
    const [mine, theirs] = f.planetIds as [string, string];
    await levelWorld(f.db, f.planetIds);
    const parsed = launchSchema.parse(
      await post('/api/fleet/launch', { targetPlanetId: theirs, fleet: { DART: 4 } }),
    );
    expect(parsed.missionId).toBeTruthy();
    expect(parsed.arriveAt.getTime()).toBeGreaterThan(f.clock.now().getTime());
    expect(mine).toBeTruthy();

    /**
     * AND THE FLEET IS IN THE ANSWER, so the disc can draw it without asking again.
     * D53. A launch that came back without its own mission would leave the client
     * writing an empty list over a cache that had the flight in it — worse than the
     * round trip it replaced.
     */
    expect(parsed.pending.some((t) => t.arriveAt.getTime() === parsed.arriveAt.getTime())).toBe(
      true,
    );
  });

  it('POST /api/fleet/transfer parses with a full origin view and pending flight', async () => {
    const [origin, , colony] = f.planetIds as [string, string, string];
    await f.db.update(planets)
      .set({ controllerPlayerId: f.playerIds[0], kind: 'COLONY' })
      .where(eq(planets.id, colony));
    await f.db.update(units).set({ ownerPlayerId: f.playerIds[0] }).where(eq(units.planetId, colony));

    const parsed = movementLaunchSchema.parse(await post('/api/fleet/transfer', {
      originPlanetId: origin,
      targetPlanetId: colony,
      fleet: { DART: 1, COURIER: 1 },
      cargo: { alloy: 1, crystal: 0, deuterium: 0 },
    }));
    expect(parsed.pending.some((thread) => thread.id === parsed.missionId)).toBe(true);
    expect(parsed.planet.planet.id).toBe(origin);
    const [mission] = await f.db.select().from(missions).where(eq(missions.id, parsed.missionId));
    expect(mission?.returnFleet).toEqual({ COURIER: 1 });
  });

  it('POST /api/fleet/settle parses the shared movement contract', async () => {
    const [origin, , target] = f.planetIds as [string, string, string];
    await f.db.update(planets)
      .set({ controllerPlayerId: null, kind: 'NEUTRAL' })
      .where(eq(planets.id, target));
    await f.db.update(units).set({ ownerPlayerId: null }).where(eq(units.planetId, target));
    await f.db.insert(neutralPlanetState).values({
      planetId: target,
      tier: 1,
      profileSeed: 7,
      claimUntil: new Date(f.clock.now().getTime() + 30 * 60_000),
      nextReinforcementAt: null,
      economyAnchorAt: f.clock.now(),
    });

    const parsed = movementLaunchSchema.parse(await post('/api/fleet/settle', {
      originPlanetId: origin,
      targetPlanetId: target,
    }));
    expect(parsed.pending.some((thread) => thread.id === parsed.missionId)).toBe(true);
  });

  it('builds a Death Star through the enabled craft route and launches it', async () => {
    const [origin, target] = f.planetIds as [string, string];
    await setLevel(f.db, origin, 'CORE', DEATH_STAR.requiredCore);
    await setLevel(f.db, origin, 'SHIPYARD', DEATH_STAR.requiredShipyard);
    await f.db.update(planets)
      .set({ alloy: 400_000, crystal: 200_000, deuterium: 40_000 })
      .where(eq(planets.id, origin));
    // D168: a Death Star strike answers to the same development band as a raid.
    await levelWorld(f.db, f.planetIds);
    // The retired research chain cannot be bought; the live build route must work without it.
    const built = deathStarBuildSchema.parse(await post(`/api/planets/${origin}/death-star/build`, {}));
    expect(built.planet.planet.id).toBe(origin);
    expect(built.planet.deathStars).toContainEqual(expect.objectContaining({
      id: built.assetId,
      status: 'BUILDING',
    }));
    await f.db.update(strategicAssets)
      .set({ status: 'READY', readyAt: f.clock.now(), remainingSeconds: 0 })
      .where(eq(strategicAssets.id, built.assetId));
    await f.db.update(planets).set({ kind: 'COLONY' }).where(eq(planets.id, target));
    const launched = deathStarLaunchSchema.parse(await post('/api/death-star/launch', {
      originPlanetId: origin,
      targetPlanetId: target,
    }));
    expect(launched.pending.some((thread) => thread.id === launched.missionId)).toBe(true);
  });

  /** A reachable interceptor build returns the same parsed asset lifecycle as a weapon. */
  it('builds an interceptor through the enabled craft route', async () => {
    const [origin] = f.planetIds as [string];
    await f.db.update(planets)
      .set({ alloy: 400_000, crystal: 200_000, deuterium: 40_000 })
      .where(eq(planets.id, origin));
    await giveSatellite(f.db, origin, 'UPLINK');
    await giveInstrument(f.db, origin, 'RADAR', ANTI_STRATEGIC.requiredRadar);

    const built = interceptorBuildSchema.parse(await post(`/api/planets/${origin}/interceptor/build`, {}));
    expect(built.planet.planet.id).toBe(origin);
    expect(built.planet.interceptors).toContainEqual(expect.objectContaining({
      id: built.assetId,
      status: 'BUILDING',
    }));
  });

  it('refuses an interceptor without its effective Radar requirement', async () => {
    const [origin] = f.planetIds as [string];
    await f.db.update(planets)
      .set({ alloy: 400_000, crystal: 200_000, deuterium: 40_000 })
      .where(eq(planets.id, origin));
    // The shared fixture has an Uplink, but no Radar rung that can intercept.

    const res = await app.inject({
      method: 'POST',
      url: `/api/planets/${origin}/interceptor/build`,
      headers: auth,
      payload: {},
    });
    expect(res.statusCode).toBe(403);
    expect(res.json<{ error?: string }>().error).toBe('INTERCEPTOR_LOCKED');
  });

  /**
   * THE ROUTE ACCEPTS EXACTLY WHAT THE GAME HAS, AND NOTHING WAS TYPED TWICE.
   *
   * Every id list on `routes/planet.ts` was hand-written beside a generated enum in
   * `packages/rules`, and three of them had fallen behind — so the server answered
   * 400 to things it fully implements:
   *
   *   · the HANGAR, which is the fleet ceiling the whole of T4 is built on
   *   · the DEUTERIUM_PLANT, the only steady source of fuel
   *   · eleven of the fifteen research projects
   *
   * Zod threw at the boundary, which is a 400 and looks like a malformed request
   * rather than a missing case. Nothing typechecked it: a `z.enum` of string literals
   * is valid TypeScript whatever it omits.
   */
  describe('the route boundary knows every id the rules have', () => {
    it('accepts every building', async () => {
      const [planetId] = f.planetIds as [string];
      for (const type of BUILDING_IDS) {
        const res = await app.inject({
          method: 'POST',
          url: `/api/planets/${planetId}/upgrade`,
          headers: auth,
          payload: { type },
        });
        // Any game refusal is fine — a 400 from the parser is not.
        expect(res.json<{ error?: string }>().error, type).not.toBe('BAD_REQUEST');
      }
    });

    it('accepts every research project', async () => {
      const [planetId] = f.planetIds as [string];
      for (const projectId of RESEARCH_PROJECT_IDS) {
        const res = await app.inject({
          method: 'POST',
          url: `/api/planets/${planetId}/research`,
          headers: auth,
          payload: { projectId },
        });
        expect(res.json<{ error?: string }>().error, projectId).not.toBe('BAD_REQUEST');
      }
    });

    it('accepts every hull the yard builds', async () => {
      const [planetId] = f.planetIds as [string];
      for (const hull of Object.keys(HULLS)) {
        const res = await app.inject({
          method: 'POST',
          url: `/api/planets/${planetId}/build`,
          headers: auth,
          payload: { hull, count: 1 },
        });
        expect(res.json<{ error?: string }>().error, hull).not.toBe('BAD_REQUEST');
      }
    });

    it('accepts every instrument and satellite', async () => {
      const [planetId] = f.planetIds as [string];
      for (const type of INSTRUMENT_IDS) {
        const res = await app.inject({
          method: 'POST', url: `/api/planets/${planetId}/instrument`, headers: auth, payload: { type },
        });
        expect(res.json<{ error?: string }>().error, type).not.toBe('BAD_REQUEST');
      }
      for (const type of SATELLITE_IDS) {
        const res = await app.inject({
          method: 'POST', url: `/api/planets/${planetId}/satellite`, headers: auth, payload: { type },
        });
        expect(res.json<{ error?: string }>().error, type).not.toBe('BAD_REQUEST');
      }
    });
  });

  /**
   * THE VIEW A MUTATION RETURNS IS THE VIEW THE GET WOULD HAVE RETURNED. D53.
   *
   * This is the whole safety property of answering with the world instead of
   * refetching it. The client writes the mutation's payload straight into the
   * cache, so if the two ever disagreed the interface would show one thing and
   * then silently correct itself on the next unrelated refetch — the hardest class
   * of bug to see and the easiest to introduce, because the obvious optimisation
   * here is to build the answer from the objects the mutation already has in hand.
   *
   * Asserted for every mutation that carries one, and against the real GET.
   */
  it('answers every mutation with exactly what GET /api/planet would say', async () => {
    f.clock.advance(42 * 60);
    // A Vault rung long enough to queue, so a cancel has an order to answer; the Radar's first rung is
    // under five minutes and finishes in its answer (owner, 2026-11-20) — both answers are checked.
    await setLevel(f.db, f.planetIds[0]!, 'VAULT', 5);
    const cases: { url: string; body: Record<string, unknown> }[] = [
      { url: '/api/planet/upgrade', body: { type: 'VAULT' } },
      { url: '/api/planet/build', body: { hull: 'DART', count: 1 } },
      { url: '/api/planet/research', body: { projectId: 'ISOTOPE_SPECTROMETRY' } },
      { url: '/api/planet/collect', body: {} },
      { url: '/api/planet/instrument', body: { type: 'RADAR' } },
      { url: '/api/rewards/claim', body: { id: rewardId('CORE', 3) } },
    ];

    for (const { url, body } of cases) {
      const answered = planetSchema.parse(
        (await post(url, body) as { planet: unknown }).planet,
      );
      const fetched = planetSchema.parse(await get('/api/planet'));
      expect(answered, `${url} answered with a view GET disagrees with`).toEqual(fetched);
    }

    const activePlanet = planetSchema.parse(await get('/api/planet'));
    const construction = activePlanet.queues?.CONSTRUCTION ?? [];
    const first = construction[0];
    if (!first) throw new Error('contract setup did not create a construction order');
    const cancelled = buildCancelSchema.parse(
      await post(`/api/planet/build-orders/${first.id}/cancel`, {}),
    );
    expect(cancelled.planet).toEqual(planetSchema.parse(await get('/api/planet')));

    const planetId = f.planetIds[0]!;
    await grant(f.db, planetId, 10_000, 5_000);
    const placed = upgradeSchema.parse(
      await post(`/api/planets/${planetId}/upgrade`, { type: 'VAULT' }),
    );
    const order = placed.planet.queues?.CONSTRUCTION.at(-1);
    if (!order) throw new Error('multi-world contract setup did not create an order');
    const cancelledById = buildCancelSchema.parse(
      await post(`/api/planets/${planetId}/build-orders/${order.id}/cancel`, {}),
    );
    expect(cancelledById.planet).toEqual(
      planetSchema.parse(await get(`/api/planets/${planetId}`)),
    );
  });

  /**
   * THE REWARD PANEL, WHICH IS THE ONE PAYLOAD WITH AN OPEN VOCABULARY IN IT.
   *
   * `chains[].id` and `metric` are parsed as plain STRINGS on the client, on the
   * same reasoning as a notification kind: a chain added on the server one deploy
   * ahead of a phone must cost that phone one unrenderable card, not the whole
   * panel. That only holds if the server is actually sending strings the schema
   * accepts, which is what this checks — and the spot-check below is what stops
   * the schema being loose enough to accept the wrong shape in silence.
   */
  it('GET /api/rewards parses, and states progress in the units it is measured in', async () => {
    const parsed = rewardsSchema.parse(await get('/api/rewards'));

    /**
     * A LEVEL CHAIN REPORTS THE LEVEL THE WORLD IS ACTUALLY STANDING AT — read
     * off `/api/planet` rather than written down here, because `grant()` raises
     * the Core to whatever will hold the money it is asked for and a literal
     * would be pinned to that helper's arithmetic instead of to the rule.
     */
    const planet = planetSchema.parse(await get('/api/planet'));
    const core = parsed.chains.find((c) => c.id === 'CORE');
    expect(core?.metric).toBe('level');
    expect(core?.progress).toBe(planet.buildings.CORE);
    expect(core?.tiers.every((t) => t.state === 'claimable')).toBe(true);
    expect(parsed.claimable).toBeGreaterThan(0);

    /**
     * AND THE OTHER END OF THE GRADIENT, which is the half that could pass by
     * accident. This fixture puts units on the planet with a direct insert, so
     * nothing was ever BUILT here — and `builtEver` counts building, not holding.
     * A ships chain reading anything but zero would mean the tally had been wired
     * to the live unit count, which is the exact mistake the column exists to
     * avoid.
     */
    const ships = parsed.chains.find((c) => c.id === 'SHIPS');
    expect(ships?.metric).toBe('count');
    expect(ships?.progress).toBe(0);
    expect(ships?.tiers.every((t) => t.state === 'locked')).toBe(true);

    // Every chain the rules declare is on the wire; a missing one is a card the
    // player can never see and progress that silently stops being counted.
    expect(parsed.chains).toHaveLength(REWARD_CHAINS.length);

    /**
     * AND EVERY CHAIN SAYS HOW LONG IT REMEMBERS. The card for the follow bonus
     * reads `scope` to decide whether "Taken" means this galaxy or for ever, and
     * the field is optional on the client so an older server costs one plain
     * sentence rather than an empty panel — which is exactly the shape that could
     * go dark without this line: the server could stop sending it, everything
     * would parse, and the card would quietly start saying the wrong thing.
     */
    for (const chain of parsed.chains) {
      expect(chain.scope, `${chain.id} sent no scope`).toBe(
        REWARD_CHAINS.find((c) => c.id === chain.id)?.scope,
      );
    }
    expect(parsed.chains.find((c) => c.id === 'SOCIAL')?.scope).toBe('account');
  });

  it('GET /api/daily-quests parses, names the day and when it starts again, and lists the four quests locked', async () => {
    const parsed = dailyQuestsSchema.parse(await get('/api/daily-quests'));
    expect(parsed.quests.map((row) => row.id)).toEqual(['PROBES', 'RIFT', 'PIRATE', 'ASTEROID']);
    expect(parsed.quests.every((row) => row.state === 'locked' && row.progress === 0)).toBe(true);
    expect(parsed.resetsAt.getTime()).toBeGreaterThan(Date.parse(`${parsed.day}T00:00:00Z`));
    expect(parsed.claimable).toBe(0);
  });

  it('POST /api/daily-quests/claim refuses what is not done, in a code the client has words for', async () => {
    const locked = await app.inject({ method: 'POST', url: '/api/daily-quests/claim', headers: auth, payload: { id: 'PROBES' } });
    expect(locked.statusCode).toBe(400);
    expect(locked.json<{ error: string }>().error).toBe('DAILY_QUEST_LOCKED');
    const unknown = await app.inject({ method: 'POST', url: '/api/daily-quests/claim', headers: auth, payload: { id: 'NOPE' } });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json<{ error: string }>().error).toBe('NO_SUCH_DAILY_QUEST');
  });

  it('POST /api/daily-quests/claim parses, and carries the panel as well as the planet', async () => {
    await f.db.insert(arenaShips).values({ playerId: f.playerIds[0]!, ship: 'akinci', chosenAt: f.clock.now(), fuel: 100, ammo: 100,
      lastSortieAt: f.clock.now() });
    const parsed = dailyQuestClaimSchema.parse(await post('/api/daily-quests/claim', { id: 'RIFT' }));
    expect(parsed.granted.alloy + parsed.granted.crystal).toBeGreaterThan(0);
    expect(parsed.quests.quests.find((row) => row.id === 'RIFT')?.state).toBe('claimed');
    expect(parsed.quests).toEqual(dailyQuestsSchema.parse(await get('/api/daily-quests')));
  });

  it('POST /api/rewards/claim parses, and carries the panel as well as the planet', async () => {
    const parsed = rewardClaimSchema.parse(
      await post('/api/rewards/claim', { id: rewardId('CORE', 3) }),
    );
    expect(parsed.granted.alloy).toBeGreaterThan(0);

    // The claim answers with BOTH surfaces it moved, so neither has to refetch —
    // the same rule every other mutation follows (D53).
    const tier = parsed.rewards.chains
      .find((c) => c.id === 'CORE')
      ?.tiers.find((t) => t.goal === 3);
    expect(tier?.state).toBe('claimed');
    expect(parsed.rewards).toEqual(rewardsSchema.parse(await get('/api/rewards')));
  });

  /**
   * THE ONE STRING THE TWO SIDES BOTH HARD-CODE. D53.
   *
   * A shard event is namespaced on the wire so it can never be mistaken for a
   * notification kind, which the client turns into user-visible text. But the
   * namespace is declared twice — once in `bus.ts`, once in `shardEvents.ts` — and
   * nothing else in the system connects them: change one and every galaxy-wide
   * event silently stops routing, the disc quietly falls back to its sixty-second
   * net, and not one test in either package goes red.
   *
   * This file already imports the client's own parsers for exactly this class of
   * failure. The prefix is the same kind of contract.
   */
  it('namespaces shard events with the same prefix on both sides', () => {
    expect(SHARD_PREFIX).toBe(CLIENT_SHARD_PREFIX);
    // And the client agrees that a real one is one, so the check cannot pass by
    // both sides being equally empty.
    expect(SHARD_PREFIX).not.toBe('');
    expect(isShardEvent(`${SHARD_PREFIX}launch`)).toBe(true);
    expect(isShardEvent('fleet_returned')).toBe(false);
  });

  it('POST /api/intel/watch parses', async () => {
    const [, theirs] = f.planetIds as [string, string];
    const parsed = watchSchema.parse(
      await post('/api/intel/watch', { targetPlanetId: theirs, slot: 0 }),
    );
    expect(parsed).toBeDefined();
  });

  it('POST /api/intel/probe parses', async () => {
    const [, theirs] = f.planetIds as [string, string];
    const parsed = probeSchema.parse(await post('/api/intel/probe', { targetPlanetId: theirs }));
    expect(parsed).toBeDefined();
  });

  /**
   * THE DOOR, WHICH IS THE ONLY PART OF THE API A PLAYER MEETS BEFORE ANYTHING ELSE.
   *
   * Four routes, and a shape that drifted here would not degrade one surface — it
   * would stop anyone signing in at all, on a green build. Walked in order because
   * that is how they are used: register hands back a session and a refresh cookie,
   * login does the same, refresh spends the cookie, logout ends it.
   */
  it('the whole auth walk parses, route by route', async () => {
    const username = `contract${String(Date.now()).slice(-8)}`;
    const password = 'correct-horse-battery';

    const registered = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { communityPolicyVersion: COMMUNITY_POLICY_VERSION, username, password },
    });
    expect(registered.statusCode, registered.body.slice(0, 200)).toBe(200);
    expect(sessionSchema.parse(registered.json()).username).toBe(username.toLowerCase());

    const loggedIn = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username, password },
    });
    expect(loggedIn.statusCode).toBe(200);
    sessionSchema.parse(loggedIn.json());

    // The refresh cookie is the whole mechanism; carrying it is the test.
    const cookie = loggedIn.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
    const refreshed = await app.inject({
      method: 'POST',
      url: '/api/auth/refresh',
      headers: { cookie },
    });
    expect(refreshed.statusCode, refreshed.body.slice(0, 200)).toBe(200);
    sessionSchema.parse(refreshed.json());

    const out = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie } });
    expect(out.statusCode).toBe(200);
    okSchema.parse(out.json());
  });

  /**
   * And the one route between the door and the galaxy. Its answer is what decides
   * which screen opens, so a drift here strands a new commander on the server list.
   */
  it('POST /api/servers/:code/join parses', async () => {
    const username = `joiner${String(Date.now()).slice(-8)}`;
    const registered = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { communityPolicyVersion: COMMUNITY_POLICY_VERSION, username, password: 'correct-horse-battery' },
    });
    const token = sessionSchema.parse(registered.json()).accessToken;

    const [shard] = await f.db.select().from(shards).limit(1);
    expect(shard, 'the fixture opened no galaxy to join').toBeDefined();

    const joined = await app.inject({
      method: 'POST',
      url: `/api/servers/${encodeURIComponent(shard!.code)}/join`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(joined.statusCode, joined.body.slice(0, 200)).toBe(200);
    const parsed = placementSchema.parse(joined.json());
    expect(parsed.shard).toBe(shard!.code);
    expect(parsed.planetId).toBeTruthy();
  });

  /** S3: reading the story twice tells it twice; the dismissal closes it at what was read. */
  it('POST /api/session/return/seen closes the story at what was read', async () => {
    const read = returnSchema.parse(await get('/api/session/return'));
    const again = returnSchema.parse(await get('/api/session/return'));
    expect(again.asOf.getTime()).toBeGreaterThanOrEqual(read.asOf.getTime());
    expect(again.awayMinutes).toBeGreaterThanOrEqual(read.awayMinutes);
    expect(returnSeenSchema.parse(await post('/api/session/return/seen', { asOf: read.asOf.toISOString() })).ok).toBe(true);
  });

  it('POST /api/notifications/seen parses', async () => {
    const parsed = markedSchema.parse(await post('/api/notifications/seen', { ids: [] }));
    expect(parsed.marked).toBe(0);
  });

  /**
   * AND THE PAYLOAD INSIDE THE PAYLOAD. D45.
   *
   * `notificationsSchema` parses `payload` as `unknown`, deliberately — the shape
   * differs per kind. So the contract that actually matters is not between the
   * route and the schema, it is between the WORKER and `lib/notifications.ts`, and
   * nothing checked it. The mining return payload shared not one field with the
   * schema the client parsed, so every drill and every salvage run in the game
   * reported "Your fleet is home." — no ore, no waste — while this file was green,
   * both suites were green, and the route answered 200.
   *
   * The assertion is therefore not "it parsed" but "it did not fall back": every
   * one of these sentences is what `describeNotification` says when it has GIVEN
   * UP on the payload, and each of them is a real bug wearing a polite face.
   */
  const DEGRADED = new Set([
    'Your fleet is home.',
    'Incoming fleet.',
    'You were raided.',
    'Your raid resolved.',
    'A probe is home. Its report is readable.',
  ]);

  /**
   * A RAID THAT TAKES NOTHING STILL HAS TO SAY WHAT IT DID.
   *
   * Reported from the live shard, and the screenshot was six of these in a row:
   *
   *     Raided · −0 taken · 0 units lost
   *     Raided · −0 taken · 0 units lost
   *     ...
   *
   * Both figures are genuinely zero and neither is the point. The vault floor
   * means nobody is ever lootable to zero, so a poor planet yields nothing; an
   * undefended one loses no units because it had none. What HAPPENED is that
   * every one of those raids knocked the works offline for three hours (D3) and
   * stripped the shield — and the payload carried neither, so the sentence could
   * not mention them. A player was told nothing was happening to them while their
   * production sat switched off all evening.
   *
   * The assertion is in two halves on purpose: the worker must SEND the figure,
   * and the sentence must USE it. Checking only the first would pass a payload
   * nothing reads, which is exactly the failure `describeNotification` was given a
   * contract test for in the first place.
   */
  it('tells a defender that a repelled raid took nothing and caused no disruption', async () => {
    const [mine, theirs] = f.planetIds as [string, string];
    const worker = new EventWorker(
      f.db,
      f.clock,
      { pollMs: 1000, batch: 100, staleMinutes: 5 },
      silent,
    );

    await levelWorld(f.db, f.planetIds);
    // D173: an idle Aegis cannot repel an unopposed raid. Give this notification
    // fixture a real defending line so it still exercises the REPELLED branch.
    await giveUnits(f.db, theirs, { BASTION: 100 });
    const launch = await launchAttack(f.db, mine, theirs, { DART: 6 }, f.clock);

    /**
     * Empty stores and ALREADY DOWN — which is the reported case rather than
     * a contrived one: this is the second raid of an evening. The standing
     * disruption is what keeps the works from refilling during the forty minutes
     * the fleet is in the air, so the planet is still empty when it lands. Without
     * it the buffer accrues over the flight and the raid leaves with 194.
     */
    await f.db
      .update(planets)
      .set({
        alloy: 0,
        crystal: 0,
        bufferAlloy: 0,
        bufferCrystal: 0,
        shield: 0,
        disruptedUntil: new Date(launch.arriveAt.getTime() + 60 * 60_000),
      })
      .where(eq(planets.id, theirs));

    f.clock.set(settledAt(launch.arriveAt));
    await worker.tick();

    /*
      THE LATEST ONE. This read the first `raided` row Postgres happened to hand
      back, with no order at all — and this world has been raided before in the
      same fixture, so it was asserting about an EARLIER raid's notification.
      Every figure below belongs to the raid this test just flew.
    */
    const [row] = await f.db
      .select()
      .from(notifications)
      .where(eq(notifications.kind, 'raided'))
      .orderBy(desc(notifications.createdAt))
      .limit(1);
    expect(row, 'the defender was told nothing at all').toBeDefined();

    const payload = row!.payload as {
      grade: 'DECISIVE' | 'PARTIAL' | 'REPELLED';
      lootAlloy: number;
      lootCrystal: number;
      unitsLost: number;
      disruptedMinutes?: number;
    };
    // The premise: this is the raid whose two old figures were both zero.
    expect(payload.lootAlloy + payload.lootCrystal).toBe(0);
    expect(payload.unitsLost).toBe(0);
    // And the thing that did happen, which used not to travel at all.
    /**
     * NOTHING, BECAUSE THIS RAID WAS REPELLED — and that is the assertion worth
     * having here.
     *
     * It used to expect `DISRUPTION.maxPendingMinutes`, on the reading that a
     * second raid of the evening reports the ceiling. Two things were wrong with
     * it. The row was read with no ORDER BY, so it was often asserting about an
     * earlier raid's notification; and the raid this test actually flies comes
     * home REPELLED, which disrupts nothing at all.
     *
     * `applyDisruption` returns the STANDING window untouched when a raid adds
     * nothing, so without a grade check this line reported the hour left over
     * from the raid before — telling a defender who had just BEATEN an attack
     * that it had knocked their works offline. The report was guarded against
     * exactly that; the notification was not, and now is.
     */
    expect(payload.grade, 'this fixture flies a raid the defender beats').toBe('REPELLED');
    expect(payload.disruptedMinutes, 'a repelled raid disrupted nothing, and said so')
      .toBe(0);

    const now = f.clock.now().getTime();
    const view = (over: Record<string, unknown>) =>
      notificationsSchema.shape.notifications.element.parse({
        id: row!.id,
        kind: row!.kind,
        payload: { ...payload, ...over },
        seen: row!.seen,
        at: row!.createdAt,
      });

    // THE FIGURE IS LOAD-BEARING IN THE SENTENCE, not merely present in the row.
    // Asserted by removing it rather than by matching wording, so the copy stays
    // free to change in either language. A NON-ZERO figure is what has to change
    // the sentence: this fixture's own raid was repelled and reports zero, which
    // says the same thing as saying nothing — correctly.
    // The grade moves with it: a REPELLED line never mentions disruption at all,
    // which is right — and is why this pair has to be posed on a raid that landed.
    const landed = { grade: 'DECISIVE' as const };
    const told = describeNotification(
      view({ ...landed, disruptedMinutes: DISRUPTION.maxPendingMinutes }), now,
    );
    const silent_ = describeNotification(view({ ...landed, disruptedMinutes: undefined }), now);
    expect(told).not.toBe(silent_);
    expect(told).not.toBeNull();
  });

  it('every notification a real worker writes says something specific', async () => {
    const [mine, theirs] = f.planetIds as [string, string];
    const worker = new EventWorker(
      f.db,
      f.clock,
      { pollMs: 1000, batch: 100, staleMinutes: 5 },
      silent,
    );

    // A raid, both sides of it, with the defender able to see it coming.
    await giveSatellite(f.db, theirs, 'UPLINK');
    await giveInstrument(f.db, theirs, 'RADAR', 5);
    await grant(f.db, theirs, 60_000, 20_000);
    // Rich means tall, and tall means out of the tier band (D49). This test is
    // about what a notification SAYS, so put the world back in one band.
    await levelWorld(f.db, f.planetIds);
    const departAt = f.clock.now();
    const launch = await launchAttack(f.db, mine, theirs, { DART: 12, COURIER: 2 }, f.clock);
    /*
      HALFWAY THROUGH THE FLIGHT, DERIVED — NOT A FLAT MINUTE OUT.

      `onRadarWarning` refuses to speak once the fleet is over the target
      (`remaining <= 0`: a warning that arrives with the fleet is noise), and the
      event is not due before the crossing it was scheduled for. A fixed
      `arriveAt - 60s` therefore has to sit inside a flight that is longer than a
      minute, and `seedWorld`'s worlds are 150 units apart — 0.900 min at D152's
      speeds, so that instant moved to before the fleet had launched and
      `incoming_fleet` was never written. The midpoint is inside the window at any
      spacing and at any future speed.
    */
    f.clock.set(new Date((departAt.getTime() + launch.arriveAt.getTime()) / 2));
    await worker.tick();
    f.clock.set(settledAt(launch.arriveAt));
    await worker.tick();
    // And the survivors coming home.
    f.clock.advance(120);
    await worker.tick();

    // A probe, out and back, which is what makes its report readable.
    const probe = await launchProbe(f.db, mine, f.planetIds[2]!, f.clock);
    f.clock.set(probe.arriveAt);
    await worker.tick();
    f.clock.advance(120);
    await worker.tick();

    const everyone = [...f.playerIds];
    const rows = await f.db.select().from(notifications);
    // Both sides' news, so the attacker's own outcome is covered as well as the
    // defender's — the whole point of D45.
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows.map((r) => r.playerId)).size).toBeGreaterThan(1);
    expect(everyone).toEqual(expect.arrayContaining([...new Set(rows.map((r) => r.playerId))]));

    const kinds = new Set(rows.map((r) => r.kind));
    for (const expected of ['incoming_fleet', 'raided', 'raid_result', 'fleet_returned', 'probe_report', 'unlock']) {
      expect(kinds, `no ${expected} was written by a real flight`).toContain(expected);
    }

    const now = f.clock.now().getTime();
    for (const row of rows) {
      const view = notificationsSchema.shape.notifications.element.parse({
        id: row.id,
        kind: row.kind,
        payload: row.payload,
        seen: row.seen,
        at: row.createdAt,
      });
      const line = describeNotification(view, now);
      expect(line, `${row.kind} rendered nothing at all`).not.toBeNull();
      expect(DEGRADED, `${row.kind} fell back to a generic sentence: ${String(line)}`).not.toContain(
        line,
      );
    }
  });

  /** The mining side of the same contract, which is where it actually broke. */
  it('a mining return says what it delivered rather than that it exists', async () => {
    const [mine] = f.planetIds as [string];
    const worker = new EventWorker(
      f.db,
      f.clock,
      { pollMs: 1000, batch: 100, staleMinutes: 5 },
      silent,
    );

    const exposed = await exposeMineableAsteroid();
    const field = miningSchema.parse(await get('/api/mining'));
    // THE ROCK THE WORLD WAS PARKED ON, not the first one listed: the sensor ladder
    // reaches far enough (×1.5, 2026-09-18) to list rocks too short-lived to catch.
    const rock = field.asteroids.find((a) => a.oreRemaining > 0
      && a.appearsAt === exposed.appearsAt && a.radius === exposed.radius);
    expect(rock, 'no rock to mine in the contract fixture').toBeDefined();

    const run = await launchMining(f.db, mine, rock!.id, 2, f.clock);
    f.clock.set(run.arriveAt);
    await worker.tick();
    /**
     * ADVANCE TO THE STORED `homeAt`, NEVER BY THE OUTBOUND FLIGHT.
     *
     * This read `run.flightMinutes + 1`, which quietly assumed the trip back takes
     * the same as the trip out. D117 made it three times longer, so the clock
     * stopped short of the return and no notification had been written yet. The
     * row is the authority on when the craft lands — it is what schedules the
     * event — so reading it is both correct and immune to the next change.
     */
    const [turned] = await f.db.select().from(miningRuns).where(eq(miningRuns.id, run.runId));
    f.clock.set(new Date(turned!.homeAt!.getTime() + 1_000));
    await worker.tick();

    const rows = await f.db
      .select()
      .from(notifications)
      .where(eq(notifications.kind, 'fleet_returned'));
    expect(rows).toHaveLength(1);

    const line = describeNotification(
      notificationsSchema.shape.notifications.element.parse({
        id: rows[0]!.id,
        kind: rows[0]!.kind,
        payload: rows[0]!.payload,
        seen: false,
        at: rows[0]!.createdAt,
      }),
      f.clock.now().getTime(),
    );
    expect(line).not.toBe('Your fleet is home.');
    expect(line).toMatch(/Ore home/);
  });
});
