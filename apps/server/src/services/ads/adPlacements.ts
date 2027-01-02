import { eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  AD_QUEUE_SPEEDUP_FALLBACK_GEMS,
  AD_QUEUE_SPEEDUP_MIN_REMAINING_MS,
  AD_QUEUE_SPEEDUP_MS,
  AD_SHOP_GEMS_REWARD,
  type AdPlacementId,
} from '@astera/rules';
import { collectorHour, queueRemainingMs, reduceQueueTime, type BaseDoc, type QueueSpeedupTarget } from '@astera/rules/base2d';
import type { Tx } from '../../db/client.js';
import { v2Bases } from '../../db/schema.js';
import { publish } from '../../stream/bus.js';
import { docOf, lockBases, saveBase, settleRow, type BaseRow } from '../v2/base.js';
import { creditAccountGems, creditSettledGems } from '../v2/gems.js';
import { victoryChestAdClaimInTx, victoryChestAdPrecondition } from '../v2/victoryChest.js';
import { readHome } from '../v2/world.js';
import { comebackQuote, pays, readDoc } from './comeback.js';

/**
 * WHAT EACH WATCH-TO-EARN PLACEMENT DOES, ONE HANDLER PER PLACEMENT.
 *
 * The caps live in `@astera/rules` (`AD_PLACEMENTS`); this is the game side. A new
 * placement is a rules entry, a handler here and an offer on screen — nothing in
 * the ticket, verification or ledger code changes.
 */

/** Who watched, and the seat the reward aims at (null for an account without one). */
export interface AdSeat {
  accountId: string;
  playerId: string | null;
  /** Populated during `grant` so reward ledger lines can reference the exact `ad_watches.id`. */
  watchId?: string;
}

export type AdGrantResult =
  /** The reward landed; `outcome` is what the player got, as the client shows it. */
  | { kind: 'granted'; outcome: Record<string, unknown> }
  /** The reward can never land; `reason` is what the player is told. */
  | { kind: 'void'; reason: string }
  /** Not now (vacation, maintenance); the worker tries again later. */
  | { kind: 'retry'; reason: string };

export interface AdPlacementHandler {
  /** The placement's target, parsed from the ticket request. */
  context: z.ZodType<Record<string, unknown>>;
  /** A refusal code when the reward could not apply, checked BEFORE an ad is shown. */
  precondition: (tx: Tx, seat: AdSeat, context: Record<string, unknown>, now: Date) => Promise<string | null>;
  /**
   * Must be total. A target that vanished while the ad played answers `void` or a
   * stated substitute; it never throws a watched ad away silently.
   */
  grant: (tx: Tx, seat: AdSeat, context: Record<string, unknown>, now: Date) => Promise<AdGrantResult>;
}

/** Dev and stage only: proves the whole path and moves nothing in the world. */
const testSignal: AdPlacementHandler = {
  context: z.object({}).strict(),
  precondition: () => Promise.resolve(null),
  grant: () => Promise.resolve({ kind: 'granted', outcome: { kind: 'test' } }),
};

/** Owner 2026-12-18, 2026-12-23: Store rewarded offer — +3 gems per ad, up to 3/day. */
const v2ShopGems: AdPlacementHandler = {
  context: z.object({}).strict(),
  precondition: () => Promise.resolve(null),
  grant: async (tx, seat, _context, now) => {
    const ref = seat.watchId ?? `ad:${seat.accountId}:${String(now.getTime())}`;
    await creditAccountGems(tx, seat.accountId, AD_SHOP_GEMS_REWARD, 'AD_REWARD', ref, now);
    return { kind: 'granted', outcome: { kind: 'gems', gems: AD_SHOP_GEMS_REWARD } };
  },
};

const queueSpeedupContext = z.discriminatedUnion('targetKind', [
  z.object({ targetKind: z.literal('building'), buildingId: z.string().min(1).max(64) }).strict(),
  z.object({ targetKind: z.literal('research') }).strict(),
  z.object({ targetKind: z.literal('module') }).strict(),
]);

type QueueSpeedupContext = z.infer<typeof queueSpeedupContext>;

const toSpeedupTarget = (ctx: QueueSpeedupContext): QueueSpeedupTarget =>
  ctx.targetKind === 'building'
    ? { kind: 'building', buildingId: ctx.buildingId }
    : { kind: ctx.targetKind };

/**
 * Owner 2026-12-18: Active queue speedup — -30 min off a running building, research or module job,
 * up to 5/day. If the job finished while the ad played, pays 3 gems fallback so a watched ad is never lost.
 */
const v2QueueSpeedup: AdPlacementHandler = {
  context: queueSpeedupContext,
  precondition: async (tx, seat, rawContext, now) => {
    const ctx = queueSpeedupContext.parse(rawContext);
    const [row] = await tx.select().from(v2Bases).where(eq(v2Bases.accountId, seat.accountId)).limit(1);
    if (!row) return 'AD_TARGET_NOT_ACTIVE';
    const doc = docOf({ ...row, home: await readHome(tx, row.planetId) });
    const remaining = queueRemainingMs(doc, toSpeedupTarget(ctx), now.getTime());
    if (remaining <= 0) return 'AD_TARGET_NOT_ACTIVE';
    if (remaining <= AD_QUEUE_SPEEDUP_MIN_REMAINING_MS) return 'AD_TARGET_ALMOST_DONE';
    return null;
  },
  grant: async (tx, seat, rawContext, now) => {
    const ctx = queueSpeedupContext.parse(rawContext);
    const ref = seat.watchId ?? `ad:${seat.accountId}:${String(now.getTime())}`;
    const [row] = await lockBases(tx, [seat.accountId]);
    if (!row) {
      await creditAccountGems(tx, seat.accountId, AD_QUEUE_SPEEDUP_FALLBACK_GEMS, 'AD_REWARD_FALLBACK', ref, now);
      return { kind: 'granted', outcome: { kind: 'gems_fallback', gems: AD_QUEUE_SPEEDUP_FALLBACK_GEMS } };
    }
    if (row.underAttackRaidId) return { kind: 'retry', reason: 'UNDER_ATTACK' };
    const settled = await settleRow(tx, row, now);
    const reduced = reduceQueueTime(settled, toSpeedupTarget(ctx), AD_QUEUE_SPEEDUP_MS, now.getTime());
    if (!reduced.ok) return gemStandIn(tx, seat, now, { row, settled });
    await saveBase(tx, row, reduced.doc, now);
    await publish(tx, row.home.playerId, 'build_complete');
    return {
      kind: 'granted',
      outcome: {
        kind: 'speedup',
        targetKind: ctx.targetKind,
        seconds: Math.round(reduced.reducedMs / 1000),
        finished: reduced.finished,
      },
    };
  },
};

/** A watched ad whose reward can no longer land is paid in gems, never thrown away (the queue speedup's stand-in). */
async function gemStandIn(tx: Tx, seat: AdSeat, now: Date, base?: { row: BaseRow; settled: BaseDoc }): Promise<AdGrantResult> {
  const ref = seat.watchId ?? `ad:${seat.accountId}:${String(now.getTime())}`;
  // A base this grant already settled is credited as settled, so its debris gems are booked once (review 2026-12-19).
  if (base) await creditSettledGems(tx, base.row, base.settled, AD_QUEUE_SPEEDUP_FALLBACK_GEMS, 'AD_REWARD_FALLBACK', ref, now);
  else await creditAccountGems(tx, seat.accountId, AD_QUEUE_SPEEDUP_FALLBACK_GEMS, 'AD_REWARD_FALLBACK', ref, now);
  return { kind: 'granted', outcome: { kind: 'gems_fallback', gems: AD_QUEUE_SPEEDUP_FALLBACK_GEMS } };
}

/** Owner 2026-12-19: every working collector's hour of output lands in storage now, up to 2/day. */
const v2CollectorBoost: AdPlacementHandler = {
  context: z.object({}).strict(),
  precondition: async (tx, seat, _context, now) => {
    const doc = await readDoc(tx, seat.accountId);
    if (!doc) return 'AD_TARGET_NOT_ACTIVE';
    return pays(collectorHour(doc, now.getTime()).gained) ? null : 'AD_STORAGE_FULL';
  },
  grant: async (tx, seat, _context, now) => {
    const [row] = await lockBases(tx, [seat.accountId]);
    if (!row) return gemStandIn(tx, seat, now);
    if (row.underAttackRaidId) return { kind: 'retry', reason: 'UNDER_ATTACK' };
    const settled = await settleRow(tx, row, now);
    const { doc, gained } = collectorHour(settled, now.getTime());
    if (!pays(gained)) return gemStandIn(tx, seat, now, { row, settled });
    await saveBase(tx, row, doc, now);
    await publish(tx, row.home.playerId, 'build_complete');
    return { kind: 'granted', outcome: { kind: 'collector', gained } };
  },
};

const comebackContext = z.object({ raidId: z.string().uuid() }).strict();

/**
 * Owner 2026-12-31: a raid that brought loot pays 15 % more of it from the system, into storage as far as it has room;
 * a commander robbed of more than they won in the last 24 h keeps the larger comeback bonus (owner 2026-12-19).
 */
const v2ComebackBonus: AdPlacementHandler = {
  context: comebackContext,
  precondition: async (tx, seat, rawContext, now) => {
    const { raidId } = comebackContext.parse(rawContext);
    return pays((await comebackQuote(tx, seat.accountId, raidId, now)).bonus) ? null : 'AD_NO_COMEBACK';
  },
  grant: async (tx, seat, rawContext, now) => {
    const { raidId } = comebackContext.parse(rawContext);
    const [row] = await lockBases(tx, [seat.accountId]);
    if (!row) return gemStandIn(tx, seat, now);
    if (row.underAttackRaidId) return { kind: 'retry', reason: 'UNDER_ATTACK' };
    const { bonus } = await comebackQuote(tx, seat.accountId, raidId, now, seat.watchId);
    const settled = await settleRow(tx, row, now);
    if (!pays(bonus)) return gemStandIn(tx, seat, now, { row, settled });
    const resources = { ...settled.econ.resources };
    for (const r of ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const) resources[r] += bonus[r];
    await saveBase(tx, row, { ...settled, econ: { ...settled.econ, resources } }, now);
    await publish(tx, row.home.playerId, 'build_complete');
    return { kind: 'granted', outcome: { kind: 'comeback', raidId, bonus } };
  },
};

/** Daily PvP Victory Chest optional ad bonus (2.2b, max 1/UTC day): extra rank-scaled gems after opening today's chest. */
const v2VictoryChestAd: AdPlacementHandler = {
  context: z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).strict(),
  precondition: async (tx, seat, context, now) => victoryChestAdPrecondition(tx, seat.accountId, now, context.day as string | undefined),
  grant: async (tx, seat, context, now) => {
    const ref = seat.watchId ?? `ad:${seat.accountId}:${String(now.getTime())}`;
    const [row] = await lockBases(tx, [seat.accountId]);
    if (!row) return gemStandIn(tx, seat, now);
    if (row.underAttackRaidId) return { kind: 'retry', reason: 'UNDER_ATTACK' };
    const gems = await victoryChestAdClaimInTx(tx, seat.accountId, row.trophies, now, context.day as string | undefined);
    if (gems === null) return { kind: 'void', reason: 'AD_ALREADY_CLAIMED' };
    const settled = await settleRow(tx, row, now);
    await creditSettledGems(tx, row, settled, gems, 'AD_REWARD', ref, now);
    return { kind: 'granted', outcome: { kind: 'gems', gems } };
  },
};

export const AD_HANDLERS: Record<AdPlacementId, AdPlacementHandler> = {
  'test.signal': testSignal,
  'v2.shop_gems': v2ShopGems,
  'v2.queue_speedup': v2QueueSpeedup,
  'v2.collector_boost': v2CollectorBoost,
  'v2.comeback_bonus': v2ComebackBonus,
  'v2.victory_chest': v2VictoryChestAd,
};
