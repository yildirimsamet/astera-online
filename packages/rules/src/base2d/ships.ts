import { SHIPYARD_LEVELS } from './asteraBuildings.js';
import { COC_TROOPS, type CocResource } from './cocData.generated.js';
import { levelsOf, type BaseBuilding } from './settle.js';
import type { BaseBuildingType } from './grid.js';
import { FIELD_ROLE, levelMult } from '../siege2d/roles.js';

/**
 * THE ELEVEN v2 SHIPS (plan §3.5 + G9). Housing, unlock KM, training price/time and Lab maximum are
 * the plan's (current CoC trains for free; Astera keeps dead ships a real loss, owner decision K3).
 * Research prices, times and lab gates are the CoC archetype's (owner 2026-12-02); EMP borrows Valkyrie, HUNTER
 * Wizard, GUARDIAN Giant, LANCER Hog Rider. Battle figures are not: one stat line per ship in both battles
 * (siege2d/roles.ts, Faz 5, owner 2026-12-16).
 */
export const SHIP_TYPES = [
  'SWARM', 'BULWARK', 'SNIPER', 'SHIELD', 'REPAIR', 'SHREDDER',
  'BOMBER', 'HUNTER', 'GUARDIAN', 'ASSASSIN', 'LANCER', 'VORTEX', 'HOOK', 'EMP', 'MIRROR', 'COLOSSUS',
] as const;
export type ShipType = (typeof SHIP_TYPES)[number];

/** Armour classes for counter multipliers (G9). */
export type ShipArmourClass = 'LIGHT' | 'HEAVY' | 'SUPPORT';

interface PlanRow {
  archetype: string;
  armourClass: ShipArmourClass;
  housing: number;
  unlockKm: number;
  price: readonly [number, number];
  resource: 'CRYSTAL' | 'DEUTERIUM';
  seconds: number;
  maxLevel: number;
}

/** `housing` is one less than the plan's for every ship (owner 2026-12-22). */
const PLAN: Readonly<Record<ShipType, PlanRow>> = {
  SWARM: { archetype: 'Barbarian', armourClass: 'LIGHT', housing: 4, unlockKm: 1, price: [200, 600], resource: 'CRYSTAL', seconds: 20, maxLevel: 5 },
  BULWARK: {
    archetype: 'Giant', armourClass: 'HEAVY', housing: 5, unlockKm: 1, price: [450, 1400], resource: 'CRYSTAL', seconds: 28, maxLevel: 5,
  },
  SNIPER: { archetype: 'Archer', armourClass: 'LIGHT', housing: 3, unlockKm: 2, price: [360, 1040], resource: 'CRYSTAL', seconds: 22, maxLevel: 5 },
  SHIELD: { archetype: 'Giant', armourClass: 'HEAVY', housing: 5, unlockKm: 2, price: [750, 2200], resource: 'CRYSTAL', seconds: 32, maxLevel: 5 },
  REPAIR: {
    archetype: 'Archer', armourClass: 'SUPPORT', housing: 5, unlockKm: 2, price: [700, 2100], resource: 'CRYSTAL', seconds: 35, maxLevel: 5,
  },
  SHREDDER: {
    archetype: 'Archer', armourClass: 'SUPPORT', housing: 5, unlockKm: 3, price: [850, 2400], resource: 'CRYSTAL', seconds: 36, maxLevel: 5,
  },
  BOMBER: { archetype: 'Wizard', armourClass: 'LIGHT', housing: 3, unlockKm: 4, price: [850, 2400], resource: 'CRYSTAL', seconds: 30, maxLevel: 5 },
  HUNTER: {
    archetype: 'Wizard', armourClass: 'LIGHT', housing: 3, unlockKm: 4, price: [1100, 2600], resource: 'CRYSTAL', seconds: 30, maxLevel: 5,
  },
  GUARDIAN: {
    archetype: 'Giant', armourClass: 'HEAVY', housing: 5, unlockKm: 5, price: [2400, 4800], resource: 'CRYSTAL', seconds: 45, maxLevel: 4,
  },
  ASSASSIN: { archetype: 'Hog Rider', armourClass: 'LIGHT', housing: 4, unlockKm: 6, price: [35, 80], resource: 'DEUTERIUM', seconds: 35, maxLevel: 4 },
  LANCER: {
    archetype: 'Hog Rider', armourClass: 'LIGHT', housing: 5, unlockKm: 6, price: [90, 165], resource: 'DEUTERIUM', seconds: 45, maxLevel: 4,
  },
  VORTEX: { archetype: 'Valkyrie', armourClass: 'HEAVY', housing: 7, unlockKm: 7, price: [65, 140], resource: 'DEUTERIUM', seconds: 50, maxLevel: 3 },
  EMP: { archetype: 'Valkyrie', armourClass: 'HEAVY', housing: 5, unlockKm: 8, price: [75, 160], resource: 'DEUTERIUM', seconds: 50, maxLevel: 3 },
  // The mid and end game ships (docs/orta-son-oyun-savas-plani-2026-12-24.md §4).
  HOOK: { archetype: 'Valkyrie', armourClass: 'HEAVY', housing: 5, unlockKm: 7, price: [70, 150], resource: 'DEUTERIUM', seconds: 50, maxLevel: 3 },
  MIRROR: { archetype: 'Valkyrie', armourClass: 'HEAVY', housing: 6, unlockKm: 9, price: [85, 175], resource: 'DEUTERIUM', seconds: 55, maxLevel: 3 },
  COLOSSUS: { archetype: 'Valkyrie', armourClass: 'HEAVY', housing: 10, unlockKm: 10, price: [160, 320], resource: 'DEUTERIUM', seconds: 90, maxLevel: 3 },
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
}

/** Training takes three times the plan's seconds: ×1.5 (owner 2026-12-09), then twice that (owner 2026-12-22). */
const TRAIN_TIME_FACTOR = 3;
/** Owner 2026-12-09: crystal ships opening at this KM or later also pay deuterium. */
const DEUTERIUM_FROM_KM = 4;

const shipyardLevelAt = (km: number): number => SHIPYARD_LEVELS.find((l) => l.km >= km)!.level;

function spec(t: ShipType): ShipSpec {
  const p = PLAN[t];
  const [first, last] = p.price;
  return {
    archetype: p.archetype, armourClass: p.armourClass, housing: p.housing, unlockKm: p.unlockKm, shipyardLevel: shipyardLevelAt(p.unlockKm),
    trainCost: Array.from({ length: p.maxLevel }, (_, i) => Math.round(first + ((last - first) * i) / (p.maxLevel - 1))),
    trainResource: p.resource,
    trainDeuterium: p.resource === 'CRYSTAL' && p.unlockKm >= DEUTERIUM_FROM_KM ? Math.ceil(p.housing / 2) : 0,
    trainSeconds: Math.round(p.seconds * TRAIN_TIME_FACTOR), maxLevel: p.maxLevel,
  };
}

/**
 * How wide each ship is drawn and how much room it takes in a battle, in tiles (owner 2026-12-07: sizes close to one
 * another, a little bigger or smaller; owner 2026-12-06: a ship must not be
 * bigger than its reach; buildings are 3 tiles). A Swarm's figure is one drone.
 */
export const SHIP_SIZE: Readonly<Record<ShipType, number>> = {
  SWARM: 1.45, HUNTER: 1.8, SNIPER: 1.85, ASSASSIN: 1.85, LANCER: 1.95, SHREDDER: 1.95, BOMBER: 2, REPAIR: 2, VORTEX: 2.05, EMP: 2.05, GUARDIAN: 2.15, BULWARK: 2.25, SHIELD: 2.3,
  HOOK: 2.1, MIRROR: 2.2, COLOSSUS: 2.28,
};

export const SHIPS: Readonly<Record<ShipType, ShipSpec>> = {
  SWARM: spec('SWARM'), BULWARK: spec('BULWARK'), SNIPER: spec('SNIPER'), SHIELD: spec('SHIELD'), REPAIR: spec('REPAIR'), SHREDDER: spec('SHREDDER'),
  BOMBER: spec('BOMBER'), HUNTER: spec('HUNTER'), GUARDIAN: spec('GUARDIAN'), ASSASSIN: spec('ASSASSIN'), LANCER: spec('LANCER'), VORTEX: spec('VORTEX'), EMP: spec('EMP'),
  HOOK: spec('HOOK'), MIRROR: spec('MIRROR'), COLOSSUS: spec('COLOSSUS'),
};

const rows = (t: ShipType) => COC_TROOPS[PLAN[t].archetype]!;

/** Research from `level` to the next: the archetype's price and the lab level the next level needs; null at max. */
/** A crystal research step's deuterium: one hundredth of its crystal (owner 2026-12-18). */
const RESEARCH_DEUTERIUM_SHARE = 1 / 100;

export function researchStep(t: ShipType, level: number): { toLevel: number; cost: number; resource: CocResource; deuterium: number; seconds: number; lab: number } | null {
  if (level < 1 || level >= SHIPS[t].maxLevel) return null;
  const from = rows(t)[level - 1]!;
  const deuterium = from.researchResource === 'CRYSTAL' ? Math.ceil(from.researchCost * RESEARCH_DEUTERIUM_SHARE) : 0;
  return { toLevel: level + 1, cost: from.researchCost, resource: from.researchResource, deuterium, seconds: from.researchSeconds, lab: rows(t)[level]!.lab };
}

/** One body's hit points and damage per second (healing, negative, for REPAIR) at `level`: the field's line, both battles. */
export function shipLevelStats(t: ShipType, level: number): { hp: number; dps: number } {
  const r = FIELD_ROLE[t], m = levelMult(level);
  return { hp: r.hp * m, dps: (r.blow * m) / r.every };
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
