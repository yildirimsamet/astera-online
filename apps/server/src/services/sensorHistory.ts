import { and, eq, isNull } from 'drizzle-orm';
import { PUBLIC_SIGHT_REACH, sensorSphere, sightIsPublic, type SensorEpoch } from '@astera/rules';
import type { Queryable } from '../db/client.js';
import { minutesSince } from '../clock.js';
import { planetFaults, planets, seasons, sensorEpochs } from '../db/schema.js';
import { instrumentLevels, levelOf } from './intel.js';
import { publish } from '../stream/bus.js';

/**
 * Close/open a world's post only when season, owner, position or effective reach changed.
 * Callers place this inside the transaction that made the change, so there is no
 * instant where gameplay and discovery history disagree.
 */
export async function refreshSensorEpoch(
  db: Queryable,
  planetId: string,
  now: Date,
): Promise<void> {
  const [world] = await db
    .select({
      seasonId: planets.seasonId,
      playerId: planets.controllerPlayerId,
      x: planets.x,
      y: planets.y,
      z: planets.z,
    })
    .from(planets)
    .where(eq(planets.id, planetId))
    .limit(1);
  if (!world) return;

  const [levels, telescopeFault] = await Promise.all([
    instrumentLevels(db, [planetId]),
    db.select({ id: planetFaults.id }).from(planetFaults).where(and(
      eq(planetFaults.planetId, planetId),
      eq(planetFaults.kind, 'TELESCOPE_FAULT'),
    )).limit(1),
  ]);
  const reach = sensorSphere(
    { x: world.x, y: world.y, z: world.z },
    telescopeFault.length > 0 ? 0 : levelOf(levels, planetId, 'TELESCOPE'),
    0,
  ).identify;
  const [open] = await db
    .select()
    .from(sensorEpochs)
    .where(and(eq(sensorEpochs.planetId, planetId), isNull(sensorEpochs.endsAt)))
    .limit(1);

  const unchanged = open !== undefined
    && world.playerId !== null
    && open.playerId === world.playerId
    && open.seasonId === world.seasonId
    && open.x === world.x
    && open.y === world.y
    && open.z === world.z
    && open.reach === reach;
  if (unchanged) return;

  if (open) {
    if (open.startsAt >= now) {
      // A state may change twice in one transaction/instant. A zero-duration row
      // carries no possible contact and would violate the strict window check.
      await db.delete(sensorEpochs).where(eq(sensorEpochs.id, open.id));
    } else {
      await db.update(sensorEpochs).set({ endsAt: now }).where(eq(sensorEpochs.id, open.id));
    }
  }

  if (world.playerId !== null) await db.insert(sensorEpochs).values({
    seasonId: world.seasonId,
    playerId: world.playerId,
    planetId,
    x: world.x,
    y: world.y,
    z: world.z,
    reach,
    startsAt: now,
  });
  // Publish from the history writer: builds, faults, repairs, captures and
  // relocation must all invalidate the same private facts on every replica.
  // Closing an epoch also changes the previous owner's discovery boundary.
  for (const playerId of new Set([open?.playerId, world.playerId])) {
    if (playerId) await publish(db, playerId, 'private:sensors');
  }
}

/** Convert durable wall-clock rows once at the rules boundary. */
export async function sensorHistoryForPlayer(
  db: Queryable,
  playerId: string,
  seasonId: string,
  seasonStart?: Date,
): Promise<SensorEpoch[]> {
  const [season] = await db.select({ rulesetVersion: seasons.rulesetVersion }).from(seasons).where(eq(seasons.id, seasonId));
  // The telescope is closed in a base galaxy (owner 2026-12-03): everything it ever found is public.
  if (season && sightIsPublic(season.rulesetVersion)) return [{ at: { x: 0, y: 0, z: 0 }, reach: PUBLIC_SIGHT_REACH, startsAt: 0, endsAt: null }];
  const rows = await db
    .select({
      x: sensorEpochs.x,
      y: sensorEpochs.y,
      z: sensorEpochs.z,
      reach: sensorEpochs.reach,
      startsAt: sensorEpochs.startsAt,
      endsAt: sensorEpochs.endsAt,
      seasonStartsAt: seasons.startsAt,
    })
    .from(sensorEpochs)
    .innerJoin(seasons, eq(sensorEpochs.seasonId, seasons.id))
    .where(and(eq(sensorEpochs.playerId, playerId), eq(sensorEpochs.seasonId, seasonId)));
  return rows.map((row) => {
    const startsAt = seasonStart ?? row.seasonStartsAt;
    return {
      at: { x: row.x, y: row.y, z: row.z },
      reach: row.reach,
      startsAt: minutesSince(startsAt, row.startsAt),
      endsAt: row.endsAt === null ? null : minutesSince(startsAt, row.endsAt),
    };
  });
}
