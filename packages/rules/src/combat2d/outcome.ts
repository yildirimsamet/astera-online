import { honorChallenge, type HonorComparison } from '../honor.js';
import { computeLoot, NO_LOOT, type Loot } from '../loot.js';
import { pvpBalanceForTier, type PvpBalance } from '../pvpBalance.js';
import type { Grade, Resources } from '../types.js';
import { SHIP_ECONOMY, resourceValue } from './constants.js';
import { shipBp } from './targeting.js';
import type { CombatSimState, CombatSimSummary } from './types.js';

export type TargetClass = 'WEAK' | 'EASY' | 'PEER' | 'STRONG' | 'NPC';

export const TARGET_CLASS_LOOT_MULTIPLIER: Readonly<Record<TargetClass, number>> = {
  WEAK: 0.25,
  EASY: 0.6,
  PEER: 1.0,
  STRONG: 1.25,
  NPC: 1.0,
};

export const COMBAT2D_GRADE_RULES = {
  partialLineLossThreshold: 0.42,
  decisiveLoyaltyLoss: 30,
  partialLoyaltyLoss: 15,
} as const;

export interface Combat2DGradeResult {
  grade: Grade;
  /** Fraction of defender's standing line cleared (destroyed + retreated). */
  lineClearedRatio: number;
  /** Colony loyalty delta magnitude (30 / 15 / 0). */
  loyaltyLoss: 0 | 15 | 30;
  /** True only when grade is DECISIVE/PARTIAL AND attacker still has standing combat ships on field (C7). */
  canLoot: boolean;
}

/**
 * Resolves Astera battle Grade (`DECISIVE | PARTIAL | REPELLED`) from a 2D physical combat result:
 * - Defender's retreated ships count as cleared from the defending line (V5 O1 / §4.8).
 * - While defending `aegisRemaining > 0`, `DECISIVE` is never awarded (C13).
 * - An attacker whose standing fleet was wiped or retreated cannot take loot (`canLoot = false`, C7).
 */
export function resolveCombat2DGrade(
  state: CombatSimState,
  summary: CombatSimSummary,
): Combat2DGradeResult {
  let atkStandingUnits = 0;
  let defStandingUnits = 0;
  let defStandingValue = 0;

  for (const s of state.ships) {
    if (!s.alive) continue;
    if (s.team === 'A') {
      atkStandingUnits += 1;
    } else {
      defStandingUnits += 1;
      const bp = shipBp(state, s);
      const eco = SHIP_ECONOMY[s.type];
      defStandingValue += resourceValue(eco.alloy, eco.crystal, eco.deuterium) / Math.max(1, bp.spawnCount);
    }
  }

  const atkInitialUnits = summary.teams.A.unitsInitial;
  const defInitialValue = summary.teams.B.valueInitial;
  const aegisUp = summary.teams.B.aegisRemaining > 0;
  const aegisInitial = summary.teams.B.aegisMaxShield;

  if (atkInitialUnits === 0) {
    return {
      grade: 'REPELLED',
      lineClearedRatio: 0,
      loyaltyLoss: 0,
      canLoot: false,
    };
  }

  let lineClearedRatio = 1;
  if (defInitialValue > 0) {
    lineClearedRatio = Math.max(0, Math.min(1, 1 - defStandingValue / defInitialValue));
  } else if (aegisInitial > 0) {
    lineClearedRatio = Math.max(0, Math.min(1, 1 - summary.teams.B.aegisRemaining / aegisInitial));
  }

  let grade: Grade;
  if (atkStandingUnits > 0 && defStandingUnits === 0 && !aegisUp) {
    grade = 'DECISIVE';
  } else if ((defInitialValue > 0 || aegisInitial > 0) && lineClearedRatio >= COMBAT2D_GRADE_RULES.partialLineLossThreshold) {
    grade = 'PARTIAL';
  } else {
    grade = 'REPELLED';
  }

  const loyaltyLoss: 0 | 15 | 30 =
    grade === 'DECISIVE'
      ? COMBAT2D_GRADE_RULES.decisiveLoyaltyLoss
      : grade === 'PARTIAL'
        ? COMBAT2D_GRADE_RULES.partialLoyaltyLoss
        : 0;

  const canLoot = grade !== 'REPELLED' && atkStandingUnits > 0;

  return {
    grade,
    lineClearedRatio: +lineClearedRatio.toFixed(4),
    loyaltyLoss,
    canLoot,
  };
}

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
  if (ch.kind === 'WEAK' || ch.gainFactor === 0) return 'WEAK';
  if (ch.gainFactor === 500_000) return 'EASY';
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
