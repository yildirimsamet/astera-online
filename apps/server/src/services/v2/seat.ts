import { and, desc, eq, gt, gte, sql } from 'drizzle-orm';
import { BUILDING_IDS, BASE_RULESET_VERSION, MULTI_WORLD, SERVERS, pickSpawnSlot } from '@astera/rules';
import { starterBase } from '@astera/rules/base2d';
import type { Tx } from '../../db/client.js';
import { accounts, buildings, planets, players, seasonCycles, seasons, shards } from '../../db/schema.js';
import { publishShard } from '../../stream/bus.js';
import { floorHour, scheduleAsteroidHour } from '../asteroidSpawn.js';
import { recomputeWealth } from '../planet.js';
import { planetNameFor } from '../player.js';
import { galaxyOf } from '../season.js';
import { refreshSensorEpoch } from '../sensorHistory.js';
import { shardCodeFor, shardNameFor } from '../servers.js';
import { ensureV2Neutrals } from './neutral.js';
import { startPiratesIfOpen } from './pirates.js';

/**
 * A SEAT IN THE ROUND GALAXY FOR A BASE (owner 2026-12-03: "eski galaksiye bağla"). The old galaxy as it was —
 * a sphere of capitals on its outer shell — in a season that does not end: what stands on a base is kept for
 * good. Galaxies fill in order and the next one opens when the last is full.
 */
const FOREVER_YEARS = 100;

/** The seed of a galaxy is its own, so no two are the same sky. */
const seedOf = (ordinal: number): number => 7919 * ordinal + 104_729;

async function ensurePerpetualCycle(tx: Tx, now: Date): Promise<typeof seasonCycles.$inferSelect> {
  // Never reuse an expired v1 21-day cycle on a v1->v2 cutover DB; look for a perpetual cycle (endsAt > now + 10y).
  const minEndsAt = new Date(Date.UTC(now.getUTCFullYear() + 10, 0, 1));
  const existing = await tx.select().from(seasonCycles)
    .where(gt(seasonCycles.endsAt, minEndsAt))
    .orderBy(desc(seasonCycles.ordinal))
    .limit(1);
  if (existing[0]) return existing[0];
  const [highest] = await tx.select({ max: sql<number>`coalesce(max(${seasonCycles.ordinal}), 0)::int` }).from(seasonCycles);
  const [created] = await tx.insert(seasonCycles).values({
    ordinal: (highest?.max ?? 0) + 1,
    startsAt: now,
    endsAt: new Date(Date.UTC(now.getUTCFullYear() + FOREVER_YEARS, 0, 1)),
  }).returning();
  if (!created) throw new Error('v2 cycle insert returned nothing');
  return created;
}

async function openGalaxy(tx: Tx, ordinal: number, now: Date, reuseCode?: string): Promise<{ season: typeof seasons.$inferSelect; shard: typeof shards.$inferSelect }> {
  const cycle = await ensurePerpetualCycle(tx, now);
  const code = reuseCode ?? shardCodeFor(ordinal);
  const [existingShard] = reuseCode
    ? await tx.select().from(shards).where(eq(shards.code, reuseCode)).limit(1)
    : [];
  const shard = existingShard ?? (await tx.insert(shards).values({
    code, name: shardNameFor(ordinal), ordinal, playerCap: SERVERS.capacity,
  }).returning())[0];
  if (!shard) throw new Error('galaxy insert returned nothing');
  const [season] = await tx.insert(seasons).values({
    shardId: shard.id, cycleId: cycle.id, seed: seedOf(shard.ordinal), status: 'live', startsAt: now, endsAt: cycle.endsAt, tempoStartsAt: now, rulesetVersion: BASE_RULESET_VERSION, asteroidDynamicFrom: now, radiationBombStartsAt: now,
  }).returning();
  if (!season) throw new Error('season insert returned nothing');
  await scheduleAsteroidHour(tx, { seasonId: season.id, hourStartsAt: floorHour(now), resolveAt: now });
  await ensureV2Neutrals(tx, season, now);
  await startPiratesIfOpen(tx, season.id, now);
  return { season, shard };
}

/** Open the initial v2 galaxy (reusing EU-1 after a cutover wipe, with a perpetual 100-year cycle and 41 dynamic neutrals). */
export async function openFirstV2Galaxy(tx: Tx, now: Date): Promise<{ cycleId: string; created: string[]; existing: string[] }> {
  const live = await tx.select({ code: shards.code, cycleId: seasons.cycleId })
    .from(seasons).innerJoin(shards, eq(shards.id, seasons.shardId))
    .where(and(eq(seasons.status, 'live'), eq(shards.role, 'MAIN'), gte(seasons.rulesetVersion, BASE_RULESET_VERSION)))
    .orderBy(shards.ordinal);
  if (live[0]) {
    return { cycleId: live[0].cycleId, created: [], existing: live.map((r) => r.code) };
  }
  const { season, shard } = await openGalaxy(tx, 1, now, 'EU-1');
  return { cycleId: season.cycleId, created: [shard.code], existing: [] };
}

/** The first v2 galaxy with a free seat; a new one when there is none. */
async function galaxyWithRoom(tx: Tx, now: Date): Promise<{ season: typeof seasons.$inferSelect; shard: typeof shards.$inferSelect }> {
  const open = await tx.select({ season: seasons, shard: shards, seated: sql<number>`(select count(*)::int from ${players} where ${players.seasonId} = ${seasons.id})` })
    .from(seasons).innerJoin(shards, eq(shards.id, seasons.shardId))
    .where(and(eq(seasons.status, 'live'), eq(shards.role, 'MAIN'), gte(seasons.rulesetVersion, BASE_RULESET_VERSION)))
    .orderBy(shards.ordinal);
  const free = open.find((g) => g.seated < g.shard.playerCap);
  if (free) return free;
  const [highest] = await tx.select({ max: sql<number>`coalesce(max(${shards.ordinal}), 0)::int` }).from(shards);
  return openGalaxy(tx, (highest?.max ?? 0) + 1, now);
}

/** Seat a commander: their capital, with what a new base starts with. One seating at a time. */
export async function seatCommander(tx: Tx, accountId: string, now: Date): Promise<string> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('v2_seat'))`);
  const { season, shard } = await galaxyWithRoom(tx, now);
  const taken = new Set((await tx.select({ slot: planets.slotIndex }).from(planets).where(eq(planets.seasonId, season.id))).map((r) => r.slot));
  const slot = pickSpawnSlot(galaxyOf(season.id, season.seed, MULTI_WORLD.capitalSlots).slots, taken);
  if (!slot) throw new Error(`galaxy ${shard.code} has no free address`);
  const [account] = await tx.select({ name: accounts.displayName }).from(accounts).where(eq(accounts.id, accountId));
  const [player] = await tx.insert(players).values({
    accountId, seasonId: season.id, homeShardId: shard.id, mainEnteredAt: now, name: account?.name ?? 'Commander', joinedAt: now, lastSeenAt: now, lastActiveAt: now,
  }).returning();
  if (!player) throw new Error('player insert returned nothing');
  const { resources } = starterBase(now.getTime()).econ;
  const [planet] = await tx.insert(planets).values({
    controllerPlayerId: player.id, kind: 'CAPITAL', seasonId: season.id, name: planetNameFor(slot.index), slotIndex: slot.index, x: slot.x, y: slot.y, z: slot.z,
    alloy: resources.ALLOY, crystal: resources.CRYSTAL, deuterium: resources.DEUTERIUM, statsOwnerPlayerId: player.id, lastTickAt: now,
  }).returning();
  if (!planet) throw new Error('planet insert returned nothing');
  // The base makes everything; the world's own works stand at zero, and its Core is the Command Center.
  await tx.insert(buildings).values(BUILDING_IDS.map((type) => ({ planetId: planet.id, type, level: type === 'CORE' ? 1 : 0 })));
  await recomputeWealth(tx, planet.id, now);
  await refreshSensorEpoch(tx, planet.id, now);
  await ensureV2Neutrals(tx, season, now);
  await publishShard(tx, season.id, 'world');
  return planet.id;
}
