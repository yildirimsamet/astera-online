import { COC_BUILDINGS, COC_TROOPS, type CocResource } from './cocData.generated.js';
import { levelsOf, type BaseBuilding } from './settle.js';
import type { BaseBuildingType } from './grid.js';

/**
 * THE ELEVEN v2 SHIPS (plan §3.5 + G9). Housing, unlock KM, training price/time and Lab maximum are
 * the plan's (current CoC trains for free; Astera keeps dead ships a real loss, owner decision K3).
 * Research steps and stat growth are the CoC archetype's (owner 2026-12-02: CoC numbers verbatim).
 * EMP borrows Valkyrie; HUNTER borrows Wizard, GUARDIAN borrows Giant, LANCER borrows Hog Rider
 * (Minion/Golem/Bowler are not in `cocData.generated.ts`), with G9-tuned level-1 combat stats.
 */
export const SHIP_TYPES = [
  'SWARM', 'BULWARK', 'SNIPER', 'SHIELD', 'REPAIR', 'SHREDDER',
  'BOMBER', 'HUNTER', 'GUARDIAN', 'ASSASSIN', 'LANCER', 'VORTEX', 'EMP',
] as const;
export type ShipType = (typeof SHIP_TYPES)[number];

/** Armour classes for counter multipliers (G9). */
export type ShipArmourClass = 'LIGHT' | 'HEAVY' | 'SUPPORT';

/** Optional level-1 combat overrides (in CoC units: speed/range/splash ÷ 100 = tiles) for ships without their own CoC row. */
export interface ShipCombatBase {
  readonly hp: number;
  readonly dps: number;
  readonly speed: number;
  readonly range: number;
  readonly attackMs: number;
  readonly splash: number;
  readonly prefersDefense: boolean;
  readonly jumper: boolean;
  readonly flying: boolean;
}

interface PlanRow {
  archetype: string;
  armourClass: ShipArmourClass;
  housing: number;
  unlockKm: number;
  price: readonly [number, number];
  resource: 'CRYSTAL' | 'DEUTERIUM';
  seconds: number;
  maxLevel: number;
  combat?: ShipCombatBase;
}

const PLAN: Readonly<Record<ShipType, PlanRow>> = {
  SWARM: { archetype: 'Barbarian', armourClass: 'LIGHT', housing: 5, unlockKm: 1, price: [200, 600], resource: 'CRYSTAL', seconds: 20, maxLevel: 5 },
  BULWARK: {
    archetype: 'Giant', armourClass: 'HEAVY', housing: 6, unlockKm: 1, price: [450, 1400], resource: 'CRYSTAL', seconds: 28, maxLevel: 5,
    combat: { hp: 480, dps: 16, speed: 150, range: 100, attackMs: 1800, splash: 80, prefersDefense: true, jumper: false, flying: false },
  },
  SNIPER: { archetype: 'Archer', armourClass: 'LIGHT', housing: 4, unlockKm: 2, price: [360, 1040], resource: 'CRYSTAL', seconds: 22, maxLevel: 5 },
  SHIELD: { archetype: 'Giant', armourClass: 'HEAVY', housing: 6, unlockKm: 2, price: [750, 2200], resource: 'CRYSTAL', seconds: 32, maxLevel: 5 },
  REPAIR: {
    archetype: 'Archer', armourClass: 'SUPPORT', housing: 6, unlockKm: 2, price: [700, 2100], resource: 'CRYSTAL', seconds: 35, maxLevel: 5,
    // Keeps Siege Healer Lv 1 healing verbatim until Faz 5 while Archer archetype lets KM 3 Lab Lv 1 research REPAIR.
    combat: { hp: 500, dps: -36, speed: 200, range: 450, attackMs: 700, splash: 150, prefersDefense: false, jumper: false, flying: true },
  },
  SHREDDER: {
    archetype: 'Archer', armourClass: 'SUPPORT', housing: 6, unlockKm: 3, price: [850, 2400], resource: 'CRYSTAL', seconds: 36, maxLevel: 5,
    combat: { hp: 140, dps: 18, speed: 220, range: 350, attackMs: 1600, splash: 120, prefersDefense: false, jumper: false, flying: false },
  },
  BOMBER: { archetype: 'Wizard', armourClass: 'LIGHT', housing: 4, unlockKm: 4, price: [850, 2400], resource: 'CRYSTAL', seconds: 30, maxLevel: 5 },
  HUNTER: {
    archetype: 'Wizard', armourClass: 'LIGHT', housing: 4, unlockKm: 4, price: [1100, 2600], resource: 'CRYSTAL', seconds: 30, maxLevel: 5,
    combat: { hp: 120, dps: 24, speed: 340, range: 100, attackMs: 800, splash: 0, prefersDefense: false, jumper: false, flying: true },
  },
  GUARDIAN: {
    archetype: 'Giant', armourClass: 'HEAVY', housing: 6, unlockKm: 5, price: [2400, 4800], resource: 'CRYSTAL', seconds: 45, maxLevel: 4,
    combat: { hp: 680, dps: 12, speed: 300, range: 250, attackMs: 1500, splash: 0, prefersDefense: false, jumper: false, flying: false },
  },
  ASSASSIN: { archetype: 'Hog Rider', armourClass: 'LIGHT', housing: 5, unlockKm: 6, price: [35, 80], resource: 'DEUTERIUM', seconds: 35, maxLevel: 4 },
  LANCER: {
    archetype: 'Hog Rider', armourClass: 'LIGHT', housing: 6, unlockKm: 6, price: [90, 165], resource: 'DEUTERIUM', seconds: 45, maxLevel: 4,
    combat: { hp: 175, dps: 78, speed: 160, range: 500, attackMs: 2200, splash: 0, prefersDefense: false, jumper: false, flying: false },
  },
  VORTEX: { archetype: 'Valkyrie', armourClass: 'HEAVY', housing: 8, unlockKm: 7, price: [65, 140], resource: 'DEUTERIUM', seconds: 50, maxLevel: 3 },
  EMP: { archetype: 'Valkyrie', armourClass: 'HEAVY', housing: 8, unlockKm: 8, price: [75, 160], resource: 'DEUTERIUM', seconds: 50, maxLevel: 3 },
};

export interface ShipSpec {
  archetype: string;
  armourClass: ShipArmourClass;
  housing: number;
  unlockKm: number;
  /** The Shipyard level that unlocks it: the first one its unlock KM allows. */
  shipyardLevel: number;
  /** Training price per ship at levels 1..maxLevel, straight from the plan's first to last price. */
  trainCost: readonly number[];
  trainResource: 'CRYSTAL' | 'DEUTERIUM';
  /** Deuterium per ship on top of a crystal price: half the ship's size from KM 4 on (owner 2026-12-09), else 0. */
  trainDeuterium: number;
  trainSeconds: number;
  maxLevel: number;
  /** Present for G9 ships whose level-1 combat stats differ from their borrowed CoC archetype. */
  combat?: ShipCombatBase;
}

/** Owner 2026-12-09: training takes half as long again as the plan's seconds. */
const TRAIN_TIME_FACTOR = 1.5;
/** Owner 2026-12-09: crystal ships opening at this KM or later also pay deuterium. */
const DEUTERIUM_FROM_KM = 4;

const shipyardLevelAt = (km: number): number => COC_BUILDINGS.SHIPYARD.levels.find((l) => l.km >= km)!.level;

function spec(t: ShipType): ShipSpec {
  const p = PLAN[t];
  const [first, last] = p.price;
  return {
    archetype: p.archetype, armourClass: p.armourClass, housing: p.housing, unlockKm: p.unlockKm, shipyardLevel: shipyardLevelAt(p.unlockKm),
    trainCost: Array.from({ length: p.maxLevel }, (_, i) => Math.round(first + ((last - first) * i) / (p.maxLevel - 1))),
    trainResource: p.resource,
    trainDeuterium: p.resource === 'CRYSTAL' && p.unlockKm >= DEUTERIUM_FROM_KM ? Math.ceil(p.housing / 2) : 0,
    trainSeconds: Math.round(p.seconds * TRAIN_TIME_FACTOR), maxLevel: p.maxLevel,
    ...(p.combat ? { combat: p.combat } : {}),
  };
}

/**
 * How wide each ship is drawn and how much room it takes in a battle, in tiles (owner 2026-12-07: sizes close to one
 * another, a little bigger or smaller; owner 2026-12-06: a ship must not be
 * bigger than its reach; buildings are 3 tiles). A Swarm's figure is one drone.
 */
export const SHIP_SIZE: Readonly<Record<ShipType, number>> = {
  SWARM: 1.45, HUNTER: 1.8, SNIPER: 1.85, ASSASSIN: 1.85, LANCER: 1.95, SHREDDER: 1.95, BOMBER: 2, REPAIR: 2, VORTEX: 2.05, EMP: 2.05, GUARDIAN: 2.15, BULWARK: 2.25, SHIELD: 2.3,
};

export const SHIPS: Readonly<Record<ShipType, ShipSpec>> = {
  SWARM: spec('SWARM'), BULWARK: spec('BULWARK'), SNIPER: spec('SNIPER'), SHIELD: spec('SHIELD'), REPAIR: spec('REPAIR'), SHREDDER: spec('SHREDDER'),
  BOMBER: spec('BOMBER'), HUNTER: spec('HUNTER'), GUARDIAN: spec('GUARDIAN'), ASSASSIN: spec('ASSASSIN'), LANCER: spec('LANCER'), VORTEX: spec('VORTEX'), EMP: spec('EMP'),
};

const rows = (t: ShipType) => COC_TROOPS[PLAN[t].archetype]!;

/** Research from `level` to the next: the archetype's price and the lab level the next level needs; null at max. */
export function researchStep(t: ShipType, level: number): { toLevel: number; cost: number; resource: CocResource; seconds: number; lab: number } | null {
  if (level < 1 || level >= SHIPS[t].maxLevel) return null;
  const from = rows(t)[level - 1]!;
  return { toLevel: level + 1, cost: from.researchCost, resource: from.researchResource, seconds: from.researchSeconds, lab: rows(t)[level]!.lab };
}

/** Hit points and damage (healing for REPAIR) at `level`, relative to level 1, as the archetype grows. */
export function shipStatMultipliers(t: ShipType, level: number): { hp: number; damage: number } {
  const base = rows(t)[0]!;
  const at = rows(t)[Math.min(Math.max(level, 1), SHIPS[t].maxLevel) - 1]!;
  return { hp: at.hp / base.hp, damage: at.dps / base.dps };
}

/** One body's hit points and DPS at `level` (archetype verbatim for original ships, level-1 base × growth for G9 ships). */
export function shipLevelStats(t: ShipType, level: number): { hp: number; dps: number } {
  const custom = SHIPS[t].combat;
  if (!custom) {
    const row = rows(t)[Math.min(Math.max(level, 1), SHIPS[t].maxLevel) - 1]!;
    return { hp: row.hp, dps: row.dps };
  }
  const mult = shipStatMultipliers(t, level);
  return { hp: Math.round(custom.hp * mult.hp), dps: Math.round(custom.dps * mult.damage) };
}

export function housingOf(fleet: Partial<Record<ShipType, number>>): number {
  return SHIP_TYPES.reduce((n, t) => n + (fleet[t] ?? 0) * SHIPS[t].housing, 0);
}

const housingIn = (buildings: readonly BaseBuilding[], type: BaseBuildingType): number =>
  buildings.reduce((n, b) => n + (b.type === type ? levelsOf(type)[b.level - 1]?.housing ?? 0 : 0), 0);

/** Attack fleet room: every built Fleet Hangar (CoC Army Camp). */
export const armyCapacity = (b: readonly BaseBuilding[]): number => housingIn(b, 'FLEET_HANGAR');
/** Room for ships the clan donates (CoC Clan Castle). */
export const clanHangarCapacity = (b: readonly BaseBuilding[]): number => housingIn(b, 'CLAN_HANGAR');
