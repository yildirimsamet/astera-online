import { and, eq, gt, gte, inArray, isNull, lt, ne, sql } from 'drizzle-orm';
import type { ClanDeed } from '@astera/rules/base2d';
import type { Queryable } from '../../db/client.js';
import { clanMemberships, miningRuns, missions, v2Raids } from '../../db/schema.js';
import { publishPrivate } from '../../stream/bus.js';

/**
 * WHAT COMMANDERS DID, for the day's jobs (`daily.ts`) and the clan's week (`clanWeek.ts`) alike: the same rows and the same
 * conditions, so the two never tell a different story. Counted from what the game keeps anyway.
 *
 *   RAID   a `v2_raids` row of this attacker that was fought to its end (`RESOLVED`), at `resolved_at`: lost, automatic and
 *          avenging ones and those on a pirate fleet too; an early quit is none, and a fleet turned home unfought is `TURNED`
 *   MINE   a `mining_runs` row that reached its asteroid and dug something, at `arrive_at`: a run whose rock was gone turns
 *          home with no recall on it, and only its empty hold tells
 *   PROBE  a `missions` row of kind probe, at its departure, the game's own cancellations excluded
 */
export async function deedsOf(q: Queryable, who: readonly { accountId: string; playerId: string }[], from: Date, to: Date): Promise<ClanDeed[]> {
  if (who.length === 0) return [];
  const playerIds = who.map((one) => one.playerId), playerOf = new Map(who.map((one) => [one.accountId, one.playerId]));
  const raids = await q.select({
    accountId: v2Raids.attackerAccountId,
    defenderAccountId: v2Raids.defenderAccountId,
    stars: sql<number>`coalesce((${v2Raids.result}->>'stars')::int, 0)`,
    at: v2Raids.resolvedAt,
  }).from(v2Raids).where(and(
    inArray(v2Raids.attackerAccountId, [...playerOf.keys()]), eq(v2Raids.status, 'RESOLVED'),
    gte(v2Raids.resolvedAt, from), lt(v2Raids.resolvedAt, to),
    sql`(${v2Raids.result}->>'quit')::boolean is not true`,
  ));
  const flights = await q.select({ playerId: miningRuns.ownerPlayerId, at: miningRuns.arriveAt }).from(miningRuns).where(and(
    inArray(miningRuns.ownerPlayerId, playerIds), eq(miningRuns.targetKind, 'asteroid'),
    ne(miningRuns.status, 'outbound'), isNull(miningRuns.recalledAt),
    gte(miningRuns.arriveAt, from), lt(miningRuns.arriveAt, to),
    gt(sql`${miningRuns.minedAlloy} + ${miningRuns.minedCrystal} + ${miningRuns.minedDeuterium}`, 0),
  ));
  const probes = await q.select({ playerId: missions.ownerPlayerId, at: missions.departAt }).from(missions).where(and(
    inArray(missions.ownerPlayerId, playerIds), eq(missions.kind, 'probe'), isNull(missions.parentMissionId),
    ne(missions.status, 'cancelled'),
    gte(missions.departAt, from), lt(missions.departAt, to),
  ));
  const told = (kind: ClanDeed['kind'], rows: readonly { playerId: string | null | undefined; at: Date | null }[]): ClanDeed[] =>
    rows.flatMap(({ playerId, at }) => (playerId == null || at === null ? [] : [{ playerId, kind, at: at.getTime() }]));
  const raidDeeds: ClanDeed[] = raids.flatMap(({ accountId, defenderAccountId, stars, at }) => {
    const playerId = playerOf.get(accountId);
    if (playerId == null || at === null) return [];
    const kind: ClanDeed['kind'] = defenderAccountId !== null && Number(stars) >= 1 ? 'PVP_WIN' : 'RAID';
    return [{ playerId, kind, at: at.getTime() }];
  });
  return [...raidDeeds, ...told('MINE', flights), ...told('PROBE', probes)];
}

/** A commander did something that counts: their clan's screens read again. The clan help's word carries it, which a phone one release behind knows. */
export async function tellClanOfDeed(q: Queryable, playerId: string): Promise<void> {
  const crew = await q.select({ playerId: clanMemberships.playerId }).from(clanMemberships).where(and(isNull(clanMemberships.leftAt),
    inArray(clanMemberships.clanId, q.select({ id: clanMemberships.clanId }).from(clanMemberships).where(and(eq(clanMemberships.playerId, playerId), isNull(clanMemberships.leftAt))))));
  for (const mate of crew) await publishPrivate(q, mate.playerId, 'help');
}
