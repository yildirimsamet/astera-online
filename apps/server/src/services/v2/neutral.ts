import { and, eq, sql } from 'drizzle-orm';
import { MULTI_WORLD, generateGalaxy, neutralOpeningOrder, selectNeutralSlots, type NeutralTier } from '@astera/rules';
import { v2NeutralDemand } from '@astera/rules/base2d';
import type { Tx } from '../../db/client.js';
import { neutralPlanetState, planets, players } from '../../db/schema.js';

/**
 * Dynamic v2 neutral bases (owner 2026-12-20).
 *
 * Opens a fresh v2 galaxy with 26 neutral bases (15 T1 / 8 T2 / 3 T3) and expands
 * automatically with player count up to 130 (76 / 38 / 16) using the galaxy's deterministic
 * spherical neutral slots. Unlike v1, v2 neutrals read their base layout, garrison and loot
 * deterministically from `templateBase(neutralKm(tier), neutralSeed(planetId))`, so no v1
 * buildings, units or `neutral_reinforce` events are written.
 */
export async function ensureV2Neutrals(
  tx: Tx,
  season: { id: string; seed: number },
  now: Date,
): Promise<Record<NeutralTier, number>> {
  const opened: Record<NeutralTier, number> = { 1: 0, 2: 0, 3: 0 };
  const [pop] = await tx.select({ n: sql<number>`count(*)::int` })
    .from(players)
    .where(eq(players.seasonId, season.id));
  const demand = v2NeutralDemand(pop?.n ?? 0);

  const existingNeutrals = await tx
    .select({ tier: neutralPlanetState.tier })
    .from(planets)
    .innerJoin(neutralPlanetState, eq(neutralPlanetState.planetId, planets.id))
    .where(and(eq(planets.seasonId, season.id), eq(planets.kind, 'NEUTRAL')));

  const current: Record<NeutralTier, number> = { 1: 0, 2: 0, 3: 0 };
  for (const row of existingNeutrals) {
    if (row.tier === 1 || row.tier === 2 || row.tier === 3) current[row.tier] += 1;
  }

  const missing: Record<NeutralTier, number> = {
    1: Math.max(0, demand[1] - current[1]),
    2: Math.max(0, demand[2] - current[2]),
    3: Math.max(0, demand[3] - current[3]),
  };
  if (missing[1] + missing[2] + missing[3] === 0) return opened;

  const occupied = new Set(
    (await tx.select({ slot: planets.slotIndex }).from(planets).where(eq(planets.seasonId, season.id)))
      .map((r) => r.slot),
  );
  const selected = selectNeutralSlots(season.seed, generateGalaxy(season.seed, MULTI_WORLD.neutralSlotPool).slots);
  const ordered = neutralOpeningOrder(season.seed, selected);

  for (const tier of [1, 2, 3] as const) {
    let need = missing[tier];
    if (need <= 0) continue;
    const tierSlots = ordered.filter((entry) => entry.tier === tier);
    for (const [ordinal, entry] of tierSlots.entries()) {
      if (need <= 0) break;
      if (occupied.has(entry.slot.index)) continue;
      const [world] = await tx.insert(planets).values({
        controllerPlayerId: null,
        seasonId: season.id,
        kind: 'NEUTRAL',
        name: `Neutral T${String(tier)}-${String(ordinal + 1).padStart(2, '0')}`,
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
