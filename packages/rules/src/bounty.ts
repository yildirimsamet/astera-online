/**
 * V5 O6 — THE BULLY BOUNTY (owner-approved, plan §3). Moved out of the combat engine at step
 * 2.1b-9 (B20); it is an economy rule next to the live loot chain, and never prints resources.
 */
import type { TargetClass } from './targetClass.js';
import type { Grade, Resources } from './types.js';
import { resourceValue as worth } from './valuation.js';

/** A pile's worth, A+2C+32D rounded to a whole unit, as the bounty ledger stores it. */
const resourceValue = (alloy: number, crystal: number, deuterium: number): number =>
  Math.round(worth({ alloy, crystal, deuterium }));

export const BOUNTY_CONSTANTS = {
  /** V5 O6: 15% of harm (loot + permanent defender loss) accrues on WEAK/EASY victories. */
  accrualRate: 0.15,
  /** Minimum mobile fleet loss fraction (15%) to claim bounty without forcing retreat. */
  minDamageRatioForClaim: 0.15,
  /** Linear payout share bounds (12% minimum -> 50% cap at >=80% mobile destruction). */
  minPayoutShare: 0.12,
  maxPayoutShare: 0.5,
  maxShareDamageRatio: 0.8,
} as const;

export interface BountyAccrualInput {
  targetClass: TargetClass;
  grade: Grade;
  /** Permanent destroyed defender mobile value (`A + 2C + 32D`), net of free turret salvage. */
  defenderPermanentLostValue: number;
  loot: Resources;
  wreck: Resources;
  /** Honor-related commanders never accrue bounty against each other. */
  related: boolean;
}

export interface BountyAccrualResult {
  bountyAddedValue: number;
  lootDeductedValue: number;
  wreckDeductedValue: number;
  lootDeducted: Resources;
  wreckDeducted: Resources;
  netLoot: Resources;
  netWreck: Resources;
}

const ZERO_RES: Resources = { alloy: 0, crystal: 0, deuterium: 0 };

/**
 * Deducts up to `targetValue` (`A + 2C + 32D`) strictly from `pile` without ever printing resources (PE-09!).
 */
function deductPileByValue(pile: Resources, targetValue: number): { deducted: Resources; net: Resources; deductedValue: number } {
  const totalVal = resourceValue(pile.alloy, pile.crystal, pile.deuterium);
  const clampedTarget = Math.max(0, Math.min(totalVal, Math.floor(targetValue)));
  if (clampedTarget <= 0 || totalVal <= 0) {
    return { deducted: { ...ZERO_RES }, net: { ...pile }, deductedValue: 0 };
  }
  if (clampedTarget >= totalVal) {
    return { deducted: { ...pile }, net: { ...ZERO_RES }, deductedValue: totalVal };
  }

  const frac = clampedTarget / totalVal;
  let dA = Math.min(pile.alloy, Math.floor(pile.alloy * frac));
  let dC = Math.min(pile.crystal, Math.floor(pile.crystal * frac));
  let dD = Math.min(pile.deuterium, Math.floor(pile.deuterium * frac));

  // Top up integer floor remainder strictly from remaining stock (zero printing!)
  const curVal = resourceValue(dA, dC, dD);
  let rem = clampedTarget - curVal;
  if (rem >= 32 && dD < pile.deuterium) {
    const addD = Math.min(pile.deuterium - dD, Math.floor(rem / 32));
    dD += addD;
    rem -= addD * 32;
  }
  if (rem >= 2 && dC < pile.crystal) {
    const addC = Math.min(pile.crystal - dC, Math.floor(rem / 2));
    dC += addC;
    rem -= addC * 2;
  }
  if (rem >= 1 && dA < pile.alloy) {
    const addA = Math.min(pile.alloy - dA, rem);
    dA += addA;
  }

  const deducted: Resources = { alloy: dA, crystal: dC, deuterium: dD };
  const net: Resources = {
    alloy: pile.alloy - dA,
    crystal: pile.crystal - dC,
    deuterium: pile.deuterium - dD,
  };
  return { deducted, net, deductedValue: resourceValue(dA, dC, dD) };
}

/**
 * V5 O6 Bully Bounty Accrual:
 * - Only on WEAK or EASY victories (DECISIVE / PARTIAL), non-NPC, non-related.
 * - Deducts 15% of loot from attacker's loot, and up to 15% of defender casualty value from battle wreck.
 * - Strictly conserves total resources (PE-09): if wreck is insufficient, the unbacked portion is NOT printed.
 */
export function computeBountyAccrual(input: BountyAccrualInput): BountyAccrualResult {
  const qualifies =
    !input.related &&
    (input.targetClass === 'WEAK' || input.targetClass === 'EASY') &&
    (input.grade === 'DECISIVE' || input.grade === 'PARTIAL');

  if (!qualifies) {
    return {
      bountyAddedValue: 0,
      lootDeductedValue: 0,
      wreckDeductedValue: 0,
      lootDeducted: { ...ZERO_RES },
      wreckDeducted: { ...ZERO_RES },
      netLoot: { ...input.loot },
      netWreck: { ...input.wreck },
    };
  }

  const lootVal = resourceValue(input.loot.alloy, input.loot.crystal, input.loot.deuterium);
  const targetLootCut = Math.floor(lootVal * BOUNTY_CONSTANTS.accrualRate);
  const targetWreckCut = Math.floor(Math.max(0, input.defenderPermanentLostValue) * BOUNTY_CONSTANTS.accrualRate);

  const lootRes = deductPileByValue(input.loot, targetLootCut);
  const wreckRes = deductPileByValue(input.wreck, targetWreckCut);

  return {
    bountyAddedValue: lootRes.deductedValue + wreckRes.deductedValue,
    lootDeductedValue: lootRes.deductedValue,
    wreckDeductedValue: wreckRes.deductedValue,
    lootDeducted: lootRes.deducted,
    wreckDeducted: wreckRes.deducted,
    netLoot: lootRes.net,
    netWreck: wreckRes.net,
  };
}

export interface BountyContributor {
  playerId: string;
  damageDealt: number;
}

export interface BountyPayoutInput {
  targetClass: TargetClass;
  poolValue: number;
  holderInitialMobileValue: number;
  holderLostMobileValue: number;
  holderRetreated: boolean;
  related: boolean;
  contributors: readonly BountyContributor[];
}

export interface BountyPayoutResult {
  totalPaidValue: number;
  remainingPoolValue: number;
  payoutShare: number;
  shares: Record<string, number>;
}

/**
 * V5 O6 Bounty Payout (C22):
 * - Requires PEER or STRONG target class, non-related, active pool > 0.
 * - Requires forcing the Bounty holder to retreat OR destroying >= 15% of their mobile fleet value.
 * - Linearly awards 12%..50% of the pool, split proportionally across joint-attack contributors.
 */
export function computeBountyPayout(input: BountyPayoutInput): BountyPayoutResult {
  const pool = Math.max(0, Math.floor(input.poolValue));
  if (
    pool <= 0 ||
    input.related ||
    (input.targetClass !== 'PEER' && input.targetClass !== 'STRONG') ||
    input.contributors.length === 0
  ) {
    return { totalPaidValue: 0, remainingPoolValue: pool, payoutShare: 0, shares: {} };
  }

  const damageRatio =
    input.holderInitialMobileValue > 0
      ? Math.max(0, Math.min(1, input.holderLostMobileValue / input.holderInitialMobileValue))
      : 0;

  if (!input.holderRetreated && damageRatio < BOUNTY_CONSTANTS.minDamageRatioForClaim) {
    return { totalPaidValue: 0, remainingPoolValue: pool, payoutShare: 0, shares: {} };
  }

  const t = Math.max(
    0,
    Math.min(
      1,
      (damageRatio - BOUNTY_CONSTANTS.minDamageRatioForClaim) /
        (BOUNTY_CONSTANTS.maxShareDamageRatio - BOUNTY_CONSTANTS.minDamageRatioForClaim),
    ),
  );
  const payoutShare =
    BOUNTY_CONSTANTS.minPayoutShare + t * (BOUNTY_CONSTANTS.maxPayoutShare - BOUNTY_CONSTANTS.minPayoutShare);
  const rawTotal = Math.floor(pool * payoutShare);

  let totalDmg = 0;
  for (const c of input.contributors) {
    if (c.damageDealt > 0) totalDmg += c.damageDealt;
  }
  if (totalDmg <= 0 || rawTotal <= 0) {
    return { totalPaidValue: 0, remainingPoolValue: pool, payoutShare: 0, shares: {} };
  }

  const shares: Record<string, number> = {};
  let paidSum = 0;
  for (const c of input.contributors) {
    if (c.damageDealt <= 0) continue;
    const part = Math.floor((rawTotal * c.damageDealt) / totalDmg);
    shares[c.playerId] = (shares[c.playerId] ?? 0) + part;
    paidSum += part;
  }

  return {
    totalPaidValue: paidSum,
    remainingPoolValue: pool - paidSum,
    payoutShare: +payoutShare.toFixed(4),
    shares,
  };
}
