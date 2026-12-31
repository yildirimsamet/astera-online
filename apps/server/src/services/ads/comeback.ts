import { and, eq, gte, ne, or } from 'drizzle-orm';
import { AD_COMEBACK_WINDOW_MS } from '@astera/rules';
import { comebackBonus, extraLoot, settleDoc, storageCapacity, type BaseDoc, type StoredResource } from '@astera/rules/base2d';
import type { Tx } from '../../db/client.js';
import { adWatches, v2Bases, v2Raids } from '../../db/schema.js';
import { docOf } from '../v2/base.js';
import { readHome } from '../v2/world.js';

type Amounts = Record<StoredResource, number>;
const RESOURCES = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const;
const none = (): Amounts => ({ ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 });
const add = (into: Amounts, from: unknown): void => {
  if (typeof from !== 'object' || from === null) return;
  for (const r of RESOURCES) {
    const n = (from as Partial<Record<StoredResource, unknown>>)[r];
    if (typeof n === 'number' && Number.isFinite(n) && n > 0) into[r] += n;
  }
};

export interface ComebackQuote {
  /** What a watched ad would pay for this raid now (all zero when it pays nothing). */
  bonus: Amounts;
  /** The last day's loss still to be made up: stolen − won − bonuses paid (never below zero). */
  netLoss: Amounts;
  /** Some of it is the comeback bonus: more than any raid's extra loot would be. */
  comeback: boolean;
}

export async function readDoc(tx: Tx, accountId: string): Promise<BaseDoc | null> {
  const [row] = await tx.select().from(v2Bases).where(eq(v2Bases.accountId, accountId)).limit(1);
  return row ? docOf({ ...row, home: await readHome(tx, row.planetId) }) : null;
}

/**
 * THE EXTRA LOOT OF ONE RAID (owner 2026-12-19, 2026-12-31). Only the attacker's own raid of the last day that brought
 * loot and has not earned a bonus yet; read from the raid rows and the granted watches, nothing stored beside them.
 * It promises what the stores can take beside the loot still flying home, so the ad never costs what it pays.
 * `exceptWatchId`: the watch being granted right now, so it does not count against itself.
 */
export async function comebackQuote(tx: Tx, accountId: string, raidId: string, now: Date, exceptWatchId?: string): Promise<ComebackQuote> {
  const since = new Date(now.getTime() - AD_COMEBACK_WINDOW_MS);
  const nothing = { bonus: none(), netLoss: none(), comeback: false };
  if (!/^[0-9a-f-]{36}$/i.test(raidId)) return nothing;
  const [target] = await tx.select().from(v2Raids).where(eq(v2Raids.id, raidId)).limit(1);
  if (target?.attackerAccountId !== accountId || target.status !== 'RESOLVED' || !target.resolvedAt
    || target.resolvedAt < since || !target.result?.loot) return nothing;
  const base = await readDoc(tx, accountId);
  if (!base) return nothing;

  const recent = await tx.select({ attacker: v2Raids.attackerAccountId, result: v2Raids.result }).from(v2Raids).where(and(
    eq(v2Raids.status, 'RESOLVED'), gte(v2Raids.resolvedAt, since),
    or(eq(v2Raids.attackerAccountId, accountId), eq(v2Raids.defenderAccountId, accountId)),
  ));
  const stolen = none();
  const won = none();
  for (const r of recent) add(r.attacker === accountId ? won : stolen, r.result?.loot);

  const watches = await tx.select({ id: adWatches.id, status: adWatches.status, grantedAt: adWatches.grantedAt, context: adWatches.context, outcome: adWatches.outcome })
    .from(adWatches).where(and(
      eq(adWatches.accountId, accountId), eq(adWatches.placement, 'v2.comeback_bonus'),
      or(eq(adWatches.status, 'GRANTED'), eq(adWatches.status, 'VERIFIED')),
      gte(adWatches.issuedAt, new Date(since.getTime() - AD_COMEBACK_WINDOW_MS)),
      ...(exceptWatchId ? [ne(adWatches.id, exceptWatchId)] : []),
    ));
  if (watches.some((w) => w.context.raidId === raidId)) return nothing;
  const paid = none();
  for (const w of watches) if (w.status === 'GRANTED' && w.grantedAt && w.grantedAt >= since) add(paid, w.outcome?.bonus);

  const netLoss = none();
  for (const r of RESOURCES) netLoss[r] = Math.max(0, stolen[r] - won[r] - paid[r]);
  const loot = none();
  add(loot, target.result.loot);
  const { econ } = settleDoc(base, now.getTime());
  const cap = storageCapacity(econ);
  const flying = target.result.homeAt !== undefined && Date.parse(target.result.homeAt) > now.getTime();
  const room = none();
  for (const r of RESOURCES) room[r] = cap[r] - econ.resources[r] - (flying ? loot[r] : 0);
  const comeback = comebackBonus({ loot, stolen, won, paid });
  const plain = extraLoot({ loot, comeback: none(), room });
  const bonus = extraLoot({ loot, comeback, room });
  return { bonus, netLoss, comeback: RESOURCES.some((r) => bonus[r] > plain[r]) };
}

export const pays = (amounts: Amounts): boolean => RESOURCES.some((r) => amounts[r] > 0);
