import { COC_BUILDINGS, COC_TROOPS, type CocResource } from './cocData.generated.js';
import { GARRISON_BAY_LEVELS } from './asteraBuildings.js';
import { levelsOf, type BaseBuilding } from './settle.js';
import type { BaseBuildingType } from './grid.js';

export { GARRISON_BAY_LEVELS };

/**
 * THE EIGHT v2 SHIPS (plan §3.5). Housing, unlock KM, training price/time and Lab maximum are the
 * plan's (current CoC trains for free; Astera keeps dead ships a real loss, owner decision K3).
 * Research steps and stat growth are the CoC archetype's (owner 2026-12-02: CoC numbers verbatim).
 * EMP has no CoC counterpart and borrows the Valkyrie's research and growth (assumption).
 */
export const SHIP_TYPES = ['SWARM', 'SNIPER', 'SHIELD', 'BOMBER', 'REPAIR', 'ASSASSIN', 'VORTEX', 'EMP'] as const;
export type ShipType = (typeof SHIP_TYPES)[number];

interface PlanRow { archetype: string; housing: number; unlockKm: number; price: readonly [number, number]; resource: 'CRYSTAL' | 'DEUTERIUM'; seconds: number; maxLevel: number }
const PLAN: Readonly<Record<ShipType, PlanRow>> = {
  SWARM: { archetype: 'Barbarian', housing: 5, unlockKm: 1, price: [200, 600], resource: 'CRYSTAL', seconds: 20, maxLevel: 5 },
  SNIPER: { archetype: 'Archer', housing: 2, unlockKm: 2, price: [180, 520], resource: 'CRYSTAL', seconds: 15, maxLevel: 5 },
  SHIELD: { archetype: 'Giant', housing: 5, unlockKm: 3, price: [900, 2600], resource: 'CRYSTAL', seconds: 35, maxLevel: 5 },
  BOMBER: { archetype: 'Wizard', housing: 4, unlockKm: 4, price: [850, 2400], resource: 'CRYSTAL', seconds: 30, maxLevel: 5 },
  REPAIR: { archetype: 'Healer', housing: 14, unlockKm: 5, price: [5000, 10_000], resource: 'CRYSTAL', seconds: 90, maxLevel: 3 },
  ASSASSIN: { archetype: 'Hog Rider', housing: 5, unlockKm: 6, price: [35, 80], resource: 'DEUTERIUM', seconds: 35, maxLevel: 4 },
  VORTEX: { archetype: 'Valkyrie', housing: 8, unlockKm: 7, price: [65, 140], resource: 'DEUTERIUM', seconds: 50, maxLevel: 3 },
  EMP: { archetype: 'Valkyrie', housing: 8, unlockKm: 8, price: [75, 160], resource: 'DEUTERIUM', seconds: 50, maxLevel: 3 },
};

export interface ShipSpec {
  archetype: string;
  housing: number;
  unlockKm: number;
  /** The Shipyard level that unlocks it: the first one its unlock KM allows. */
  shipyardLevel: number;
  /** Training price per ship at levels 1..maxLevel, straight from the plan's first to last price. */
  trainCost: readonly number[];
  trainResource: 'CRYSTAL' | 'DEUTERIUM';
  trainSeconds: number;
  maxLevel: number;
}

const shipyardLevelAt = (km: number): number => COC_BUILDINGS.SHIPYARD.levels.find((l) => l.km >= km)!.level;

function spec(t: ShipType): ShipSpec {
  const p = PLAN[t];
  const [first, last] = p.price;
  return {
    archetype: p.archetype, housing: p.housing, unlockKm: p.unlockKm, shipyardLevel: shipyardLevelAt(p.unlockKm),
    trainCost: Array.from({ length: p.maxLevel }, (_, i) => Math.round(first + ((last - first) * i) / (p.maxLevel - 1))),
    trainResource: p.resource, trainSeconds: p.seconds, maxLevel: p.maxLevel,
  };
}

export const SHIPS: Readonly<Record<ShipType, ShipSpec>> = {
  SWARM: spec('SWARM'), SNIPER: spec('SNIPER'), SHIELD: spec('SHIELD'), BOMBER: spec('BOMBER'),
  REPAIR: spec('REPAIR'), ASSASSIN: spec('ASSASSIN'), VORTEX: spec('VORTEX'), EMP: spec('EMP'),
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

export function housingOf(fleet: Partial<Record<ShipType, number>>): number {
  return SHIP_TYPES.reduce((n, t) => n + (fleet[t] ?? 0) * SHIPS[t].housing, 0);
}

const housingIn = (buildings: readonly BaseBuilding[], type: BaseBuildingType): number =>
  buildings.reduce((n, b) => n + (b.type === type ? levelsOf(type)[b.level - 1]?.housing ?? 0 : 0), 0);

/** Attack fleet room: every built Fleet Hangar (CoC Army Camp). */
export const armyCapacity = (b: readonly BaseBuilding[]): number => housingIn(b, 'FLEET_HANGAR');
/** Room for ships the clan donates (CoC Clan Castle). */
export const clanHangarCapacity = (b: readonly BaseBuilding[]): number => housingIn(b, 'CLAN_HANGAR');
/** Room for the defender's own garrison fleet. */
export const garrisonCapacity = (b: readonly BaseBuilding[]): number => housingIn(b, 'GARRISON_BAY');
