import { and, desc, eq, isNotNull } from 'drizzle-orm';
import type { LayoutItem } from '@astera/rules/base2d';
import type { Db } from '../../db/client.js';
import { players, probeReports, v2ProbeLayouts } from '../../db/schema.js';
import { GameError } from '../planet.js';

/** A base as one of this commander's probes saw it: when, at which Command Center level, and where everything stood. */
export interface ScoutView { planetId: string; at: Date; km: number; layout: LayoutItem[] }

/**
 * THE SCOUT VIEW (owner 2026-12-16, CoC's scouting): the base at `planetId` as the newest probe this commander has
 * had home saw it, or as the probe of `missionId` saw it. Only the commander's own delivered reports open one; a
 * probe still out, another's probe, or none at all is `NO_SCOUT`. The fleet is not part of it: the report reads it.
 */
export async function readScout(db: Db, accountId: string, planetId: string, missionId?: string): Promise<ScoutView> {
  const [found] = await db
    .select({ at: probeReports.createdAt, silhouette: probeReports.silhouette, layout: v2ProbeLayouts.layout })
    .from(probeReports)
    .innerJoin(v2ProbeLayouts, eq(v2ProbeLayouts.reportId, probeReports.id))
    .innerJoin(players, eq(players.id, probeReports.observerPlayerId))
    .where(and(
      eq(players.accountId, accountId),
      eq(probeReports.targetPlanetId, planetId),
      isNotNull(probeReports.deliveredAt),
      ...(missionId === undefined ? [] : [eq(probeReports.missionId, missionId)]),
    ))
    .orderBy(desc(probeReports.createdAt))
    .limit(1);
  if (!found) throw new GameError('NO_SCOUT', 'No probe of yours has seen this base', 404);
  return { planetId, at: found.at, km: found.silhouette?.base?.km ?? 1, layout: found.layout };
}
