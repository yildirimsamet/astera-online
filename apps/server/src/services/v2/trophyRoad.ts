import { eq } from 'drizzle-orm';
import {
  TROPHY_ROAD_STOPS,
  nextTrophyRank,
  trophyRankFor,
  trophyRoadStop,
  type CapsuleCounts,
  type TrophyExclusiveCosmeticId,
  type TrophyRankId,
} from '@astera/rules/base2d';
import type { Clock } from '../../clock.js';
import type { Db, Queryable } from '../../db/client.js';
import { accounts, v2TrophyRoadClaims } from '../../db/schema.js';
import { publish } from '../../stream/bus.js';
import { grantWonCosmetic } from '../cosmetics.js';
import { GameError } from '../planet.js';
import { lockBases, readBase, saveBase, settleRow } from './base.js';
import { creditSettledGems } from './gems.js';
import { settleMyRaids } from './raids.js';

/**
 * KUPA YOLU / TROPHY ROAD (Phase 1 item 2.2a).
 *
 * Unlocks read `Math.max(trophies, peakTrophies)` so a commander who climbed to 1,000 and later
 * dropped to 940 never loses their unlocked stop. Claims are idempotently guarded by the primary
 * key `(account_id, stop)` under the base row lock; resources overflow storage like every reward,
 * gems land in `v2_gem_ledger` (`TROPHY_ROAD`), capsules land ready in stock, and prestige
 * cosmetics are granted via `grantWonCosmetic` (auto-equipped if the slot is empty).
 */
export interface TrophyRoadStopView {
  trophies: number;
  rank?: Exclude<TrophyRankId, 'UNRANKED'>;
  alloy: number;
  crystal: number;
  deuterium: number;
  gems: number;
  capsules?: Readonly<CapsuleCounts>;
  cosmeticId?: TrophyExclusiveCosmeticId;
  state: 'locked' | 'claimable' | 'claimed';
}

export interface TrophyRoadView {
  trophies: number;
  peakTrophies: number;
  rank: {
    id: TrophyRankId;
    minTrophies: number;
    dailyGems: number;
    adGems: number;
  };
  nextRank: {
    id: TrophyRankId;
    minTrophies: number;
    dailyGems: number;
    adGems: number;
  } | null;
  claimable: number;
  stops: TrophyRoadStopView[];
}

export interface TrophyRoadClaimed {
  granted: {
    stop: number;
    alloy: number;
    crystal: number;
    deuterium: number;
    gems: number;
    capsules?: CapsuleCounts;
    cosmeticId?: TrophyExclusiveCosmeticId;
  };
  road: TrophyRoadView;
}

async function assemble(q: Queryable, accountId: string, trophies: number, peakTrophies: number): Promise<TrophyRoadView> {
  const peak = Math.max(trophies, peakTrophies);
  const takenRows = await q.select({ stop: v2TrophyRoadClaims.stop })
    .from(v2TrophyRoadClaims)
    .where(eq(v2TrophyRoadClaims.accountId, accountId));
  const taken = new Set(takenRows.map((r) => r.stop));

  let claimable = 0;
  const stops: TrophyRoadStopView[] = TROPHY_ROAD_STOPS.map((stop) => {
    const state: TrophyRoadStopView['state'] = taken.has(stop.trophies)
      ? 'claimed'
      : peak >= stop.trophies
        ? 'claimable'
        : 'locked';
    if (state === 'claimable') claimable += 1;
    return {
      trophies: stop.trophies,
      ...(stop.rank ? { rank: stop.rank } : {}),
      alloy: stop.alloy,
      crystal: stop.crystal,
      deuterium: stop.deuterium,
      gems: stop.gems,
      ...(stop.capsules ? { capsules: stop.capsules } : {}),
      ...(stop.cosmeticId ? { cosmeticId: stop.cosmeticId } : {}),
      state,
    };
  });

  const currentRank = trophyRankFor(trophies);
  const next = nextTrophyRank(trophies);
  return {
    trophies,
    peakTrophies: peak,
    rank: { id: currentRank.id, minTrophies: currentRank.minTrophies, dailyGems: currentRank.dailyGems, adGems: currentRank.adGems },
    nextRank: next ? { id: next.id, minTrophies: next.minTrophies, dailyGems: next.dailyGems, adGems: next.adGems } : null,
    claimable,
    stops,
  };
}

export async function trophyRoadView(db: Db, accountId: string, clock: Clock): Promise<TrophyRoadView> {
  await settleMyRaids(db, accountId, clock);
  const row = await readBase(db, accountId);
  if (!row) return assemble(db, accountId, 0, 0);
  return assemble(db, accountId, row.trophies, row.peakTrophies);
}

export async function claimTrophyRoadStop(db: Db, accountId: string, stopTrophies: number, clock: Clock): Promise<TrophyRoadClaimed> {
  const stop = trophyRoadStop(stopTrophies);
  if (!stop) throw new GameError('NO_SUCH_TROPHY_STOP', 'No such Trophy Road milestone', 404);
  await settleMyRaids(db, accountId, clock);
  return db.transaction(async (tx) => {
    // Keep the server-wide lock order (`accounts` before `planets` -> `v2_bases`) when a cosmetic grant may update account equipment.
    if (stop.cosmeticId) {
      await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, accountId)).for('update');
    }
    const [row] = await lockBases(tx, [accountId]);
    if (!row) throw new GameError('NO_PLANET', 'Join a galaxy first', 404);
    if (row.underAttackRaidId !== null) throw new GameError('UNDER_ATTACK', 'Your base is under attack', 409);

    const now = clock.now();
    const peak = Math.max(row.trophies, row.peakTrophies);
    if (peak < stop.trophies) {
      throw new GameError('TROPHY_STOP_LOCKED', 'Reach the required peak trophies first', 400, { need: stop.trophies, have: peak });
    }

    const rewardRecord = {
      alloy: stop.alloy,
      crystal: stop.crystal,
      deuterium: stop.deuterium,
      gems: stop.gems,
      ...(stop.capsules ? { capsules: { ...stop.capsules } } : {}),
      ...(stop.cosmeticId ? { cosmeticId: stop.cosmeticId } : {}),
    };

    const written = await tx.insert(v2TrophyRoadClaims)
      .values({ accountId, stop: stop.trophies, claimedAt: now, reward: rewardRecord })
      .onConflictDoNothing()
      .returning({ stop: v2TrophyRoadClaims.stop });
    if (written.length === 0) throw new GameError('TROPHY_STOP_TAKEN', 'You have already claimed that milestone', 409);

    const settled = await settleRow(tx, row, now);
    const { ALLOY, CRYSTAL, DEUTERIUM } = settled.econ.resources;
    const resources = {
      ALLOY: ALLOY + stop.alloy,
      CRYSTAL: CRYSTAL + stop.crystal,
      DEUTERIUM: DEUTERIUM + stop.deuterium,
    };
    const nextCapsules: CapsuleCounts = { ...settled.capsules };
    if (stop.capsules) {
      for (const [cap, count] of Object.entries(stop.capsules)) {
        if (count && count > 0) {
          const key = cap as keyof CapsuleCounts;
          nextCapsules[key] = (nextCapsules[key] ?? 0) + count;
        }
      }
    }

    const nextDoc = {
      ...settled,
      econ: { ...settled.econ, resources },
      ...(stop.capsules ? { capsules: nextCapsules } : {}),
    };

    if (stop.gems > 0) {
      await creditSettledGems(tx, row, nextDoc, stop.gems, 'TROPHY_ROAD', `trophy:${accountId}:${String(stop.trophies)}`, now);
    } else {
      await saveBase(tx, row, nextDoc, now);
      await publish(tx, row.home.playerId, 'build_complete');
    }

    if (stop.cosmeticId) {
      await grantWonCosmetic(tx, {
        accountId,
        seasonId: row.home.seasonId,
        cosmeticId: stop.cosmeticId,
        source: 'TROPHY_ROAD',
        orderRef: `trophy:${accountId}:${String(stop.trophies)}`,
      }, now);
    }

    return {
      granted: {
        stop: stop.trophies,
        alloy: stop.alloy,
        crystal: stop.crystal,
        deuterium: stop.deuterium,
        gems: stop.gems,
        ...(stop.capsules ? { capsules: { ...stop.capsules } } : {}),
        ...(stop.cosmeticId ? { cosmeticId: stop.cosmeticId } : {}),
      },
      road: await assemble(tx, accountId, row.trophies, peak),
    };
  });
}
