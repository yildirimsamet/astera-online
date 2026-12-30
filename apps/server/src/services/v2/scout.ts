import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { visitDoc, type LayoutItem, type ProbeReport } from '@astera/rules/base2d';
import type { Clock } from '../../clock.js';
import type { Db } from '../../db/client.js';
import { players, probeReports, v2Bases, v2ProbeLayouts } from '../../db/schema.js';
import { GameError } from '../planet.js';
import { baseView, readBase, type BaseView } from './base.js';
import { clanMates } from './raidRules.js';

/** A base as this commander last saw it: when, at which Command Center level, and where everything stood; `commander`, the Commander Ship on its pad; `raid` when a raid of theirs saw it, not a probe. */
export interface ScoutView { planetId: string; at: Date; km: number; raid?: true; layout: LayoutItem[]; commander?: ProbeReport['commander'] }

/**
 * THE SCOUT VIEW (owner 2026-12-16, CoC's scouting): the base at `planetId` as the newest probe this commander has
 * had home saw it, or as the probe of `missionId` saw it; a raid of theirs saw it too (owner 2026-12-26). Only the
 * commander's own delivered reports open one; a probe still out, another's probe, or none at all is `NO_SCOUT`. The fleet is not part of it: the report reads it.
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
  const base = found.silhouette?.base;
  return { planetId, at: found.at, km: base?.km ?? 1, ...(base?.raid ? { raid: true } : {}), layout: found.layout, ...(base?.commander ? { commander: base.commander } : {}) };
}

/**
 * A CLAN MATE'S BASE, NO PROBE NEEDED (owner 2026-12-26): the base at `planetId` as it stands now, only read, never locked,
 * for a commander of the same clan (`visitDoc` says what of it is theirs to see). Anyone else gets `NOT_CLANMATE`.
 */
export async function visitClanBase(db: Db, accountId: string, planetId: string, clock: Clock): Promise<BaseView> {
  const [me] = await db.select({ planetId: v2Bases.planetId }).from(v2Bases).where(eq(v2Bases.accountId, accountId));
  const [mate] = await db.select({ accountId: v2Bases.accountId }).from(v2Bases).where(eq(v2Bases.planetId, planetId));
  const base = me && mate && await clanMates(db, me.planetId, planetId) ? await readBase(db, mate.accountId) : null;
  if (!base) throw new GameError('NOT_CLANMATE', 'That commander is not in your clan', 409);
  const view = baseView(base, clock.now().getTime());
  return { ...view, doc: visitDoc(view.doc) };
}
