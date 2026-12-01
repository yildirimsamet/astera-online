import { describe, expect, it } from 'vitest';
import {
  GARRISON_BAY_LEVELS, SHIPS, SHIP_TYPES, armyCapacity, clanHangarCapacity, garrisonCapacity, housingOf, researchStep, shipStatMultipliers,
} from '../src/base2d/ships.js';
import type { BaseBuilding } from '../src/base2d/settle.js';
import { limitAt } from '../src/base2d/grid.js';

/**
 * v2 STEP 1.8 (plan §3.3, §3.5). The eight ships are Astera's: housing, unlock KM, training
 * cost/time and Lab maximum come from the plan (current CoC trains for free, and the owner keeps
 * dead ships a real loss). Research cost/time, the lab level a step needs and the stat growth
 * come from each ship's CoC archetype. Hangars hold what CoC's Army Camp / Clan Castle hold;
 * the Garrison Bay is the plan's.
 */
describe('base2d ships and hangars', () => {
  it('has the plan’s eight ships with plan housing and one new ship per KM', () => {
    expect(SHIP_TYPES).toEqual(['SWARM', 'SNIPER', 'SHIELD', 'BOMBER', 'REPAIR', 'ASSASSIN', 'VORTEX', 'EMP']);
    expect(SHIP_TYPES.map((t) => SHIPS[t].housing)).toEqual([5, 2, 5, 4, 14, 5, 8, 8]);
    expect(SHIP_TYPES.map((t) => SHIPS[t].unlockKm)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(SHIP_TYPES.map((t) => SHIPS[t].maxLevel)).toEqual([5, 5, 5, 5, 3, 4, 3, 3]);
  });

  it('a ship needs the first Shipyard level that its unlock KM allows', () => {
    expect(SHIP_TYPES.map((t) => SHIPS[t].shipyardLevel)).toEqual([1, 2, 5, 6, 7, 8, 9, 10]);
  });

  it('training costs run from the plan’s level-1 to max-level price, in crystal then deuterium', () => {
    expect(SHIPS.SWARM.trainCost).toEqual([200, 300, 400, 500, 600]);
    expect(SHIPS.REPAIR.trainCost).toEqual([5000, 7500, 10000]);
    expect(SHIPS.ASSASSIN.trainCost).toEqual([35, 50, 65, 80]);
    expect(SHIP_TYPES.map((t) => SHIPS[t].trainResource)).toEqual(['CRYSTAL', 'CRYSTAL', 'CRYSTAL', 'CRYSTAL', 'CRYSTAL', 'DEUTERIUM', 'DEUTERIUM', 'DEUTERIUM']);
    expect(SHIP_TYPES.map((t) => SHIPS[t].trainSeconds)).toEqual([20, 15, 35, 30, 90, 35, 50, 50]);
  });

  it('research to the next level costs what the CoC archetype costs and needs its lab level', () => {
    expect(researchStep('SWARM', 1)).toEqual({ toLevel: 2, cost: 10_000, resource: 'CRYSTAL', seconds: 1800, lab: 1 });
    expect(researchStep('REPAIR', 2)).toEqual({ toLevel: 3, cost: 900_000, resource: 'CRYSTAL', seconds: 86_400, lab: 6 });
    expect(researchStep('ASSASSIN', 1)).toMatchObject({ cost: 2000, resource: 'DEUTERIUM', lab: 5 });
    expect(researchStep('SWARM', 5)).toBeNull();
    expect(researchStep('REPAIR', 3)).toBeNull();
  });

  it('every research step is reachable inside KM 1–10 (lab ≤ 8)', () => {
    for (const t of SHIP_TYPES) for (let l = 1; l < SHIPS[t].maxLevel; l++) expect(researchStep(t, l)!.lab, `${t} ${String(l)}`).toBeLessThanOrEqual(8);
  });

  it('a level multiplies hit points and damage as the archetype grows; level 1 is ×1', () => {
    expect(shipStatMultipliers('SHIELD', 1)).toEqual({ hp: 1, damage: 1 });
    expect(shipStatMultipliers('SHIELD', 2)).toEqual({ hp: 500 / 400, damage: 15 / 12 });
    expect(shipStatMultipliers('REPAIR', 3)).toEqual({ hp: 900 / 500, damage: 60 / 36 });   // healing grows the same way
  });

  it('adds up housing, and what the hangars hold', () => {
    expect(housingOf({ SWARM: 2, REPAIR: 1 })).toBe(24);
    expect(housingOf({})).toBe(0);
    const b: BaseBuilding[] = [
      { id: 'a1', type: 'FLEET_HANGAR', level: 1 }, { id: 'a2', type: 'FLEET_HANGAR', level: 3 }, { id: 'a3', type: 'FLEET_HANGAR', level: 0 },
      { id: 'cc', type: 'CLAN_HANGAR', level: 2 }, { id: 'g', type: 'GARRISON_BAY', level: 3 },
    ];
    expect(armyCapacity(b)).toBe(55);
    expect(clanHangarCapacity(b)).toBe(15);
    expect(garrisonCapacity(b)).toBe(15);
  });

  it('the Garrison Bay follows plan §3.3: 7 levels, KM 2–8, 5..35 housing, one per base from KM 2', () => {
    expect(GARRISON_BAY_LEVELS.map((l) => [l.km, l.housing, l.cost, l.seconds])).toEqual([
      [2, 5, 500, 60], [3, 10, 8000, 3600], [4, 15, 45_000, 14_400], [5, 20, 150_000, 28_800],
      [6, 25, 450_000, 57_600], [7, 30, 900_000, 86_400], [8, 35, 1_500_000, 129_600],
    ]);
    expect([limitAt('GARRISON_BAY', 1), limitAt('GARRISON_BAY', 2), limitAt('GARRISON_BAY', 8)]).toEqual([0, 1, 1]);
  });
});
