import { createHmac } from 'node:crypto';
import { and, eq, gte, isNotNull, lt, sql } from 'drizzle-orm';
import { utcDay } from '@astera/rules';
import {
  VICTORY_CHEST,
  VICTORY_CHEST_ODDS,
  commandCenterLevel,
  grantCommanderXp,
  rollVictoryChest,
  settleDoc,
  trophyRankFor,
  victoryChestAdGems,
  victoryChestBaseReward,
  type BaseDoc,
  type CapsuleCounts,
  type TrophyRankId,
} from '@astera/rules/base2d';
import type { Clock } from '../../clock.js';
import type { Db, Queryable, Tx } from '../../db/client.js';
import { v2Bases, v2Raids, v2VictoryChestClaims, type V2VictoryChestRewardRecord } from '../../db/schema.js';
import { publish } from '../../stream/bus.js';
import { GameError } from '../planet.js';
import { docOf, lockBases, readBase, saveBase, settleRow } from './base.js';
import { creditSettledGems } from './gems.js';
import { settleMyRaids } from './raids.js';

/**
 * DAILY PVP VICTORY CHEST (Günlük PvP Zafer Sandığı, Phase 1 item 2.2b).
 *
 * Counts today's (UTC) real-player battle stars from `v2_raids` directly (no driftable counters):
 *   - Attacker real-player raids (`defenderAccountId IS NOT NULL`, `RESOLVED`, not `quit`): sum `stars`
 *   - Successful home defenses (`defenderAccountId = me`, `RESOLVED`, not `quit`, `stars = 0`): +1★ each
 * Neutral bases and pirate fleets never count.
 */
export interface VictoryChestView {
  day: string;
  resetsAt: string;
  stars: number;
  goal: number;
  state: 'locked' | 'claimable' | 'claimed';
  rank: TrophyRankId;
  preview: {
    alloy: number;
    crystal: number;
    deuterium: number;
    gems: number;
    adGems: number;
  };
  pity: number;
  pityMax: number;
  odds: readonly { kind: string; percent: number }[];
  claimed: V2VictoryChestRewardRecord | null;
  adClaimed: boolean;
}

export interface VictoryChestClaimed {
  granted: V2VictoryChestRewardRecord;
  chest: VictoryChestView;
}

/** Count today's real-player PvP stars (offense stars + 1★ per 0★ successful defense). */
export async function pvpStarsToday(q: Queryable, accountId: string, from: Date, to: Date): Promise<number> {
  const [atkRow] = await q.select({
    stars: sql<number>`coalesce(sum(coalesce((${v2Raids.result}->>'stars')::int, 0)), 0)::int`,
  }).from(v2Raids).where(and(
    eq(v2Raids.attackerAccountId, accountId),
    isNotNull(v2Raids.defenderAccountId),
    eq(v2Raids.status, 'RESOLVED'),
    gte(v2Raids.resolvedAt, from),
    lt(v2Raids.resolvedAt, to),
    sql`(${v2Raids.result}->>'quit')::boolean is not true`,
  ));

  const [defRow] = await q.select({
    wins: sql<number>`count(*)::int`,
  }).from(v2Raids).where(and(
    eq(v2Raids.defenderAccountId, accountId),
    eq(v2Raids.status, 'RESOLVED'),
    gte(v2Raids.resolvedAt, from),
    lt(v2Raids.resolvedAt, to),
    sql`(${v2Raids.result}->>'quit')::boolean is not true`,
    sql`coalesce((${v2Raids.result}->>'stars')::int, 0) = 0`,
  ));

  return (atkRow?.stars ?? 0) + (defRow?.wins ?? 0);
}

async function assemble(
  q: Queryable,
  accountId: string,
  doc: BaseDoc | null,
  trophies: number,
  pity: number,
  now: Date,
): Promise<VictoryChestView> {
  const today = utcDay(now.getTime());
  const [start, end] = [new Date(today.startMs), new Date(today.endMs)];
  const [starsRaw, claimRows] = await Promise.all([
    doc ? pvpStarsToday(q, accountId, start, end) : Promise.resolve(0),
    q.select().from(v2VictoryChestClaims)
      .where(and(eq(v2VictoryChestClaims.accountId, accountId), eq(v2VictoryChestClaims.day, today.key)))
      .limit(1),
  ]);
  const claim = claimRows[0] ?? null;
  const stars = Math.min(VICTORY_CHEST.starsGoal, starsRaw);
  const state: VictoryChestView['state'] = claim ? 'claimed' : stars >= VICTORY_CHEST.starsGoal ? 'claimable' : 'locked';
  const basePreview = doc
    ? victoryChestBaseReward(doc, trophies)
    : { alloy: 0, crystal: 0, deuterium: 0, gems: trophyRankFor(trophies).dailyGems };

  return {
    day: today.key,
    resetsAt: end.toISOString(),
    stars,
    goal: VICTORY_CHEST.starsGoal,
    state,
    rank: trophyRankFor(trophies).id,
    preview: { ...basePreview, adGems: victoryChestAdGems(trophies) },
    pity,
    pityMax: VICTORY_CHEST.jackpotPity,
    odds: VICTORY_CHEST_ODDS,
    claimed: claim?.reward ?? null,
    adClaimed: claim?.adClaimedAt != null,
  };
}

export async function victoryChestView(db: Db, accountId: string, clock: Clock): Promise<VictoryChestView> {
  await settleMyRaids(db, accountId, clock);
  const row = await readBase(db, accountId);
  const now = clock.now();
  if (!row) return assemble(db, accountId, null, 0, 0, now);
  return assemble(db, accountId, settleDoc(docOf(row), now.getTime()), row.trophies, row.victoryChestPity, now);
}

export async function claimVictoryChest(
  db: Db,
  secret: string,
  accountId: string,
  clock: Clock,
): Promise<VictoryChestClaimed> {
  await settleMyRaids(db, accountId, clock);
  return db.transaction(async (tx) => {
    const [row] = await lockBases(tx, [accountId]);
    if (!row) throw new GameError('NO_PLANET', 'Join a galaxy first', 404);
    if (row.underAttackRaidId !== null) throw new GameError('UNDER_ATTACK', 'Your base is under attack', 409);

    const now = clock.now();
    const today = utcDay(now.getTime());
    const [start, end] = [new Date(today.startMs), new Date(today.endMs)];
    const stars = await pvpStarsToday(tx, accountId, start, end);
    if (stars < VICTORY_CHEST.starsGoal) {
      throw new GameError('VICTORY_CHEST_LOCKED', 'Earn 3 PvP stars today first', 400, { goal: VICTORY_CHEST.starsGoal, stars });
    }

    const settled = await settleRow(tx, row, now);
    // Secret HMAC seed prevents clients from predicting or gaming the surprise roll.
    const seed = createHmac('sha256', secret).update(`v2-victory-chest:${accountId}:${today.key}`).digest('hex');
    const rolled = rollVictoryChest(seed, settled, row.trophies, row.victoryChestPity);
    const adGems = victoryChestAdGems(row.trophies);

    const rewardRecord: V2VictoryChestRewardRecord = {
      base: rolled.base,
      surprise: rolled.surprise,
      total: rolled.total,
      adGems,
    };

    const written = await tx.insert(v2VictoryChestClaims)
      .values({ accountId, day: today.key, claimedAt: now, reward: rewardRecord })
      .onConflictDoNothing()
      .returning({ day: v2VictoryChestClaims.day });
    if (written.length === 0) throw new GameError('VICTORY_CHEST_TAKEN', 'You already opened today’s Victory Chest', 409);

    const { ALLOY, CRYSTAL, DEUTERIUM } = settled.econ.resources;
    const resources = {
      ALLOY: ALLOY + rolled.total.alloy,
      CRYSTAL: CRYSTAL + rolled.total.crystal,
      DEUTERIUM: DEUTERIUM + rolled.total.deuterium,
    };

    const nextCapsules: CapsuleCounts = { ...settled.capsules };
    if (rolled.total.capsules) {
      for (const [cap, count] of Object.entries(rolled.total.capsules)) {
        if (count && count > 0) {
          const key = cap as keyof CapsuleCounts;
          nextCapsules[key] = (nextCapsules[key] ?? 0) + count;
        }
      }
    }

    const nextCommander = settled.commander && rolled.total.commanderXp
      ? grantCommanderXp(settled.commander, commandCenterLevel(settled.econ), rolled.total.commanderXp)
      : settled.commander;

    const nextDoc: BaseDoc = {
      ...settled,
      econ: { ...settled.econ, resources },
      ...(rolled.total.capsules ? { capsules: nextCapsules } : {}),
      ...(nextCommander ? { commander: nextCommander } : {}),
    };

    if (rolled.total.gems > 0) {
      await creditSettledGems(tx, row, nextDoc, rolled.total.gems, 'VICTORY_CHEST', `vchest:${accountId}:${today.key}`, now);
    } else {
      await saveBase(tx, row, nextDoc, now);
      await publish(tx, row.home.playerId, 'build_complete');
    }

    await tx.update(v2Bases)
      .set({ victoryChestPity: rolled.nextPity })
      .where(eq(v2Bases.accountId, accountId));

    return {
      granted: rewardRecord,
      chest: await assemble(tx, accountId, nextDoc, row.trophies, rolled.nextPity, now),
    };
  });
}

/** Check whether today's Victory Chest ad bonus can be watched right now. */
export async function victoryChestAdPrecondition(tx: Tx, accountId: string, now: Date, day?: string): Promise<string | null> {
  const today = utcDay(now.getTime()).key;
  if (day && day !== today) return 'VICTORY_CHEST_LOCKED';
  const [claim] = await tx.select({ adClaimedAt: v2VictoryChestClaims.adClaimedAt })
    .from(v2VictoryChestClaims)
    .where(and(eq(v2VictoryChestClaims.accountId, accountId), eq(v2VictoryChestClaims.day, today)))
    .limit(1);
  if (!claim) return 'VICTORY_CHEST_LOCKED';
  if (claim.adClaimedAt !== null) return 'AD_ALREADY_CLAIMED';
  return null;
}

/**
 * Mark the bound Victory Chest day's ad bonus claimed and return the gems to pay, or `null` if that day was
 * already claimed (never double-pays even across concurrent tickets or UTC midnight rollovers).
 */
export async function victoryChestAdClaimInTx(
  tx: Tx,
  accountId: string,
  trophies: number,
  now: Date,
  day?: string,
): Promise<number | null> {
  const targetDay = day ?? utcDay(now.getTime()).key;
  const [claim] = await tx.select()
    .from(v2VictoryChestClaims)
    .where(and(eq(v2VictoryChestClaims.accountId, accountId), eq(v2VictoryChestClaims.day, targetDay)))
    .for('update');
  if (claim) {
    if (claim.adClaimedAt !== null) return null;
    await tx.update(v2VictoryChestClaims)
      .set({ adClaimedAt: now })
      .where(and(eq(v2VictoryChestClaims.accountId, accountId), eq(v2VictoryChestClaims.day, targetDay)));
    return claim.reward.adGems;
  }
  // If a day-bound ticket has no claim row, refuse; if a legacy unbound ticket crossed midnight mid-watch, pay current rank.
  return day ? null : victoryChestAdGems(trophies);
}
