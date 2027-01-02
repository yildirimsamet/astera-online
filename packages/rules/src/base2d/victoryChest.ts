import { seededFrom } from '../rng.js';
import { cargoHold } from './asteraBuildings.js';
import { CAPSULES, VISIBLE_LAB_CAPSULES, type CapsuleCounts, type CapsuleType } from './capsules.js';
import { maxCommanderLevel, xpForNextCommanderLevel } from './commander.js';
import { standingLevels } from './daily.js';
import type { BaseDoc } from './doc.js';
import { commandCenterLevel } from './settle.js';
import { trophyRankFor } from './trophyRoad.js';

/**
 * DAILY PVP VICTORY CHEST (Günlük PvP Zafer Sandığı, owner 2027-01-02 — Phase 1 item 2.2b).
 *
 * Earn 3 stars in real-player battles (raids + revenge + +1★ per 0★ successful home defense) in a UTC day.
 * Neutral bases and pirate fleets never count. No streak and no penalty for missing a day.
 *
 * Guaranteed slot: 25% of Launch Pad rocket capacity (+Deuterium at KM 7+) + Trophy-rank daily gems.
 * Surprise bonus slot: transparent 100% odds table with zero trash and 25-chest Jackpot pity protection.
 * Optional ad bonus (`v2.victory_chest`, max 1/day): extra rank-scaled gems.
 */
export const VICTORY_CHEST = {
  starsGoal: 3,
  rocketSharePercent: 25,
  deuteriumMinKm: 7,
  extraResourcePercent: 50,
  capsuleFallbackGems: 3,
  commanderXpBonus: 100,
  jackpotPity: 25,
} as const;

export const VICTORY_CHEST_SURPRISE_KINDS = [
  'EXTRA_RESOURCES',
  'CAPSULES',
  'GEM_POUCH',
  'COMMANDER_XP',
  'JACKPOT',
] as const;

export type VictoryChestSurpriseKind = (typeof VICTORY_CHEST_SURPRISE_KINDS)[number];

export interface VictoryChestOddsRow {
  readonly kind: VictoryChestSurpriseKind;
  readonly percent: number;
}

export const VICTORY_CHEST_ODDS: readonly VictoryChestOddsRow[] = [
  { kind: 'EXTRA_RESOURCES', percent: 45 },
  { kind: 'CAPSULES', percent: 25 },
  { kind: 'GEM_POUCH', percent: 18 },
  { kind: 'COMMANDER_XP', percent: 9 },
  { kind: 'JACKPOT', percent: 3 },
];

export interface VictoryChestPurse {
  alloy: number;
  crystal: number;
  deuterium: number;
  gems: number;
}

export type VictoryChestSurprise =
  | { kind: 'EXTRA_RESOURCES'; alloy: number; crystal: number; deuterium: number; gems: number }
  | { kind: 'CAPSULES'; capsules: Partial<Record<CapsuleType, number>> }
  | { kind: 'GEM_POUCH'; gems: number }
  | { kind: 'COMMANDER_XP'; commanderXp: number }
  | { kind: 'JACKPOT'; alloy: number; crystal: number; deuterium: number; gems: number };

export interface VictoryChestRoll {
  base: VictoryChestPurse;
  surprise: VictoryChestSurprise;
  total: VictoryChestPurse & {
    capsules?: Partial<Record<CapsuleType, number>>;
    commanderXp?: number;
  };
  nextPity: number;
}

export const victoryChestGuaranteedGems = (trophies: number): number => trophyRankFor(trophies).dailyGems;
export const victoryChestAdGems = (trophies: number): number => trophyRankFor(trophies).adGems;

export function victoryChestBaseReward(doc: Pick<BaseDoc, 'econ'>, trophies: number): VictoryChestPurse {
  const pad = Math.max(...standingLevels(doc.econ, 'LAUNCH_PAD'));
  const hold = cargoHold(pad);
  const km = commandCenterLevel(doc.econ);
  const share = (n: number): number => Math.floor((n * VICTORY_CHEST.rocketSharePercent) / 100);
  return {
    alloy: share(hold.ALLOY),
    crystal: share(hold.CRYSTAL),
    deuterium: km >= VICTORY_CHEST.deuteriumMinKm ? share(hold.DEUTERIUM) : 0,
    gems: victoryChestGuaranteedGems(trophies),
  };
}

function unlockedVisibleCapsules(doc: Pick<BaseDoc, 'econ'>): CapsuleType[] {
  const labLevel = Math.max(0, ...doc.econ.buildings.filter((b) => b.type === 'CAPSULE_LAB' && b.level >= 1).map((b) => b.level));
  if (labLevel <= 0) return [];
  return VISIBLE_LAB_CAPSULES.filter((c) => CAPSULES[c].labLevel <= labLevel);
}

/**
 * Deterministic seeded roll for a claimed Daily PvP Victory Chest.
 * Guarantees zero trash: if a rolled category does not apply to the base yet (no Lab / no Commander),
 * it cleanly upgrades into an equivalent resource+gem or gem pouch bonus.
 */
export function rollVictoryChest(
  seed: string,
  doc: Pick<BaseDoc, 'econ' | 'commander'>,
  trophies: number,
  pity: number,
): VictoryChestRoll {
  const base = victoryChestBaseReward(doc, trophies);
  const rng = seededFrom('v2-victory-chest', seed);

  const extraRes = (mult: number) => ({
    alloy: Math.floor(base.alloy * mult),
    crystal: Math.floor(base.crystal * mult),
    deuterium: Math.floor(base.deuterium * mult),
  });

  const makeJackpot = (): VictoryChestRoll => {
    const bonusRes = extraRes(2);
    const bonusGems = base.gems * 2;
    return {
      base,
      surprise: { kind: 'JACKPOT', ...bonusRes, gems: bonusGems },
      total: {
        alloy: base.alloy + bonusRes.alloy,
        crystal: base.crystal + bonusRes.crystal,
        deuterium: base.deuterium + bonusRes.deuterium,
        gems: base.gems + bonusGems,
      },
      nextPity: 0,
    };
  };

  // Pity protection: the 25th chest without a jackpot is always a Jackpot.
  if (pity + 1 >= VICTORY_CHEST.jackpotPity) return makeJackpot();

  let roll = rng() * 100;
  let picked: VictoryChestSurpriseKind = 'EXTRA_RESOURCES';
  for (const row of VICTORY_CHEST_ODDS) {
    roll -= row.percent;
    if (roll < 0) { picked = row.kind; break; }
  }

  if (picked === 'JACKPOT') return makeJackpot();

  const nextPity = pity + 1;

  if (picked === 'CAPSULES') {
    const pool = unlockedVisibleCapsules(doc);
    if (pool.length === 0) {
      const bonus = extraRes(VICTORY_CHEST.extraResourcePercent / 100);
      return {
        base,
        surprise: { kind: 'EXTRA_RESOURCES', ...bonus, gems: VICTORY_CHEST.capsuleFallbackGems },
        total: {
          alloy: base.alloy + bonus.alloy,
          crystal: base.crystal + bonus.crystal,
          deuterium: base.deuterium + bonus.deuterium,
          gems: base.gems + VICTORY_CHEST.capsuleFallbackGems,
        },
        nextPity,
      };
    }
    const labLevel = Math.max(0, ...doc.econ.buildings.filter((b) => b.type === 'CAPSULE_LAB' && b.level >= 1).map((b) => b.level));
    const count = labLevel >= 3 ? 2 : 1;
    const capsules: CapsuleCounts = {};
    for (let i = 0; i < count; i++) {
      const chosen = pool[Math.floor(rng() * pool.length)] ?? pool[0]!;
      capsules[chosen] = (capsules[chosen] ?? 0) + 1;
    }
    return {
      base,
      surprise: { kind: 'CAPSULES', capsules },
      total: { ...base, capsules },
      nextPity,
    };
  }

  if (picked === 'COMMANDER_XP') {
    const km = commandCenterLevel(doc.econ);
    const canGainXp = doc.commander !== undefined
      && doc.commander.level < maxCommanderLevel(km)
      && doc.commander.xp < xpForNextCommanderLevel(doc.commander.level);
    if (!canGainXp) {
      return {
        base,
        surprise: { kind: 'GEM_POUCH', gems: base.gems },
        total: { ...base, gems: base.gems * 2 },
        nextPity,
      };
    }
    return {
      base,
      surprise: { kind: 'COMMANDER_XP', commanderXp: VICTORY_CHEST.commanderXpBonus },
      total: { ...base, commanderXp: VICTORY_CHEST.commanderXpBonus },
      nextPity,
    };
  }

  if (picked === 'GEM_POUCH') {
    return {
      base,
      surprise: { kind: 'GEM_POUCH', gems: base.gems },
      total: { ...base, gems: base.gems * 2 },
      nextPity,
    };
  }

  const bonus = extraRes(VICTORY_CHEST.extraResourcePercent / 100);
  return {
    base,
    surprise: { kind: 'EXTRA_RESOURCES', ...bonus, gems: 0 },
    total: {
      alloy: base.alloy + bonus.alloy,
      crystal: base.crystal + bonus.crystal,
      deuterium: base.deuterium + bonus.deuterium,
      gems: base.gems,
    },
    nextPity,
  };
}
