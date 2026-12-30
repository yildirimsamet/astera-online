import { and, asc, eq, gte, sql } from 'drizzle-orm';
import { BASE_RULESET_VERSION, MULTI_WORLD, generateGalaxy, neutralOpeningOrder, reservedShellOrder, selectNeutralSlots } from '@astera/rules';
import { v2NeutralDemand, type BaseNeutralTier } from '@astera/rules/base2d';
import type { Clock } from '../../clock.js';
import type { Db, Queryable, Tx } from '../../db/client.js';
import { neutralPlanetState, planets, players, seasons } from '../../db/schema.js';
import { publishShard } from '../../stream/bus.js';

type Counts = Record<BaseNeutralTier, number>;
const TIERS = [0, 1, 2, 3] as const satisfies readonly BaseNeutralTier[];
/** KM 1 bases are named "Neutral T1-101" and up: past T1's own 76 (`neutralNumber`). */
const SMALLEST_NAMED_FROM = 100;

/**
 * What the galaxy's population asks for and does not stand yet. Releases are rolled, and an API from before the KM 1 bases
 * cannot serve a galaxy that has one: only the operator (`openFirstSmallest`) puts the first of them into a running galaxy.
 */
async function missingNeutrals(q: Queryable, seasonId: string, openFirstSmallest: boolean): Promise<Counts> {
  const [pop] = await q.select({ n: sql<number>`count(*)::int` })
    .from(players)
    .where(eq(players.seasonId, seasonId));
  const demand = v2NeutralDemand(pop?.n ?? 0);
  const standing = await q
    .select({ tier: neutralPlanetState.tier })
    .from(planets)
    .innerJoin(neutralPlanetState, eq(neutralPlanetState.planetId, planets.id))
    .where(and(eq(planets.seasonId, seasonId), eq(planets.kind, 'NEUTRAL')));
  const missing = (tier: BaseNeutralTier): number => Math.max(0, demand[tier] - standing.filter((row) => row.tier === tier).length);
  const smallestClosed = standing.length > 0 && !standing.some((row) => row.tier === 0) && !openFirstSmallest;
  return { 0: smallestClosed ? 0 : missing(0), 1: missing(1), 2: missing(2), 3: missing(3) };
}

/**
 * Dynamic v2 neutral bases (owner 2026-12-20).
 *
 * Opens a fresh v2 galaxy with 41 neutral bases (15 KM 1 / 15 T1 / 8 T2 / 3 T3) and expands
 * automatically with player count up to 170 (40 / 76 / 38 / 16) using the galaxy's deterministic
 * spherical neutral slots. The KM 1 bases (owner 2026-12-26) stand on the addresses v1 kept for its
 * own commanders, which no base server fills. Unlike v1, v2 neutrals read their base layout, garrison and loot
 * deterministically from `templateBase(neutralKm(tier), neutralSeed(planetId))`, so no v1
 * buildings, units or `neutral_reinforce` events are written.
 */
export async function ensureV2Neutrals(
  tx: Tx,
  season: { id: string; seed: number },
  now: Date,
  openFirstSmallest = false,
): Promise<Counts> {
  const opened: Counts = { 0: 0, 1: 0, 2: 0, 3: 0 };
  const missing = await missingNeutrals(tx, season.id, openFirstSmallest);
  if (TIERS.every((tier) => missing[tier] === 0)) return opened;

  const occupied = new Set(
    (await tx.select({ slot: planets.slotIndex }).from(planets).where(eq(planets.seasonId, season.id)))
      .map((r) => r.slot),
  );
  const { slots } = generateGalaxy(season.seed, MULTI_WORLD.neutralSlotPool);
  const ordered = neutralOpeningOrder(season.seed, selectNeutralSlots(season.seed, slots));

  for (const tier of TIERS) {
    let need = missing[tier];
    if (need <= 0) continue;
    const tierSlots = tier === 0 ? reservedShellOrder(season.seed, slots) : ordered.filter((entry) => entry.tier === tier);
    for (const [ordinal, entry] of tierSlots.entries()) {
      if (need <= 0) break;
      if (occupied.has(entry.slot.index)) continue;
      const [world] = await tx.insert(planets).values({
        controllerPlayerId: null,
        seasonId: season.id,
        kind: 'NEUTRAL',
        name: tier === 0
          ? `Neutral T1-${String(SMALLEST_NAMED_FROM + ordinal + 1)}`
          : `Neutral T${String(tier)}-${String(ordinal + 1).padStart(2, '0')}`,
        slotIndex: entry.slot.index,
        x: entry.slot.x,
        y: entry.slot.y,
        z: entry.slot.z,
        lastTickAt: now,
      }).returning({ id: planets.id });
      if (!world) throw new Error('v2 neutral planet insert returned nothing');
      await tx.insert(neutralPlanetState).values({
        planetId: world.id,
        tier,
        profileSeed: entry.profileSeed,
        economyAnchorAt: now,
      });
      occupied.add(entry.slot.index);
      opened[tier] += 1;
      need -= 1;
    }
  }
  return opened;
}

/**
 * Open what is missing in every live base galaxy now, the first KM 1 bases of a running galaxy included (`season
 * open-neutrals`, once every API runs this release). Safe to run again: a galaxy with nothing missing is left as it is.
 * Without `apply` it only says what it would open.
 */
export async function openV2Neutrals(db: Db, clock: Clock, apply: boolean): Promise<{ seasonId: string; opened: Counts }[]> {
  const live = await db.select({ id: seasons.id, seed: seasons.seed }).from(seasons)
    .where(and(eq(seasons.status, 'live'), gte(seasons.rulesetVersion, BASE_RULESET_VERSION))).orderBy(asc(seasons.startsAt), asc(seasons.id));
  const out: { seasonId: string; opened: Counts }[] = [];
  for (const season of live) {
    const opened = !apply ? await missingNeutrals(db, season.id, true) : await db.transaction(async (tx) => {
      // Seating opens bases too: one at a time, or both would open the same ones.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('v2_seat'))`);
      const added = await ensureV2Neutrals(tx, season, clock.now(), true);
      if (TIERS.some((tier) => added[tier] > 0)) await publishShard(tx, season.id, 'world');
      return added;
    });
    out.push({ seasonId: season.id, opened });
  }
  return out;
}
