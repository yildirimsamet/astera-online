/**
 * V5 O5 — TARGET CLASS (owner-approved, plan §3). The raider's loot is scaled by how fair the
 * fight was, read from the live Honor table. Physical seasons only (ruleset 22+); the 2D
 * adapter applies it. Moved out of the combat engine at step 2.1b-9 (B20).
 */
import { HONOR_GAIN_FACTOR, honorChallenge, type HonorComparison } from './honor.js';
import { computeLoot, NO_LOOT, type Loot } from './loot.js';
import { pvpBalanceForTier, type PvpBalance } from './pvpBalance.js';
import type { Grade, Resources } from './types.js';

export type TargetClass = 'WEAK' | 'EASY' | 'PEER' | 'STRONG' | 'NPC';

export const TARGET_CLASS_LOOT_MULTIPLIER: Readonly<Record<TargetClass, number>> = {
  WEAK: 0.25,
  EASY: 0.6,
  PEER: 1.0,
  STRONG: 1.25,
  NPC: 1.0,
};

export function targetClassLootMultiplier(cls: TargetClass): number {
  return TARGET_CLASS_LOOT_MULTIPLIER[cls];
}

export interface TargetClassInput extends HonorComparison {
  isNpc?: boolean;
}

/**
 * Derives V5 O5 Target Class directly from Astera's live `honorChallenge` table (single source of truth!).
 * NPC targets are always classless (`'NPC'`, ×1.0).
 */
export function classifyTargetClass(input: TargetClassInput): TargetClass {
  if (input.isNpc) return 'NPC';
  if (input.ownNavy === 0 && input.enemyNavy > 0) return 'STRONG';
  const ch = honorChallenge(input);
  if (ch.kind === 'WEAK' || ch.gainFactor === HONOR_GAIN_FACTOR.NONE) return 'WEAK';
  if (ch.gainFactor === HONOR_GAIN_FACTOR.HALF) return 'EASY';
  if (ch.kind === 'UPPER' || (input.enemyTier >= input.ownTier && input.enemyNavy > input.ownNavy * 1.25)) {
    return 'STRONG';
  }
  return 'PEER';
}

export interface Combat2DLootInput {
  stock: Resources;
  buffer: Resources;
  vaultFloor: Resources;
  grade: Grade;
  cargo: number;
  defenderTier?: number | null;
  targetClass: TargetClass;
  /** Optional explicit balance override (defaults to `pvpBalanceForTier(defenderTier)`). */
  balance?: PvpBalance;
}

/**
 * Computes Astera raid loot scaled by V5 O5 Target Class (`WEAK ×0.25 · EASY ×0.60 · PEER ×1.00 · STRONG ×1.25`).
 * Reuses live `computeLoot` & `pvpBalanceForTier` so vault floors, buffer shares, and cargo caps stay identical!
 */
export function computeCombat2DLoot(input: Combat2DLootInput): Loot {
  if (input.grade === 'REPELLED' || input.cargo <= 0) return NO_LOOT;
  const baseBalance = input.balance ?? pvpBalanceForTier(input.defenderTier);
  const classMult = targetClassLootMultiplier(input.targetClass);
  const scaledBalance: PvpBalance = {
    ...baseBalance,
    lootDecisive: baseBalance.lootDecisive * classMult,
    lootPartial: baseBalance.lootPartial * classMult,
  };
  return computeLoot(input.stock, input.buffer, input.vaultFloor, input.grade, input.cargo, scaledBalance);
}
