import { describe, expect, it } from 'vitest';
import {
  SHIPS, SHIP_TYPES, armyCapacity, clanHangarCapacity, housingOf, researchStep, shipLevelStats,
} from '../src/base2d/ships.js';
import type { BaseBuilding } from '../src/base2d/settle.js';

/**
 * v2 STEP 1.8 (plan §3.3, §3.5). The eight ships are Astera's: housing, unlock KM, training
 * cost/time and Lab maximum come from the plan (current CoC trains for free, and the owner keeps
 * dead ships a real loss). Research cost/time, the lab level a step needs and the stat growth
 * come from each ship's CoC archetype. Hangars hold what CoC's Army Camp / Clan Castle hold.
 */
describe('base2d ships and hangars', () => {
  it('has the sixteen ships with housing, unlock KM, armour class and max level', () => {
    expect(SHIP_TYPES).toEqual([
      'SWARM', 'BULWARK', 'SNIPER', 'SHIELD', 'REPAIR', 'SHREDDER',
      'BOMBER', 'HUNTER', 'GUARDIAN', 'ASSASSIN', 'LANCER', 'VORTEX', 'HOOK', 'EMP', 'MIRROR', 'COLOSSUS',
    ]);
    expect(SHIP_TYPES.map((t) => SHIPS[t].housing)).toEqual([4, 5, 3, 5, 5, 5, 3, 3, 5, 4, 5, 7, 5, 5, 6, 10]);   // one room less each (owner 2026-12-22); EMP 7 → 5 (2026-12-24)
    expect(SHIP_TYPES.map((t) => SHIPS[t].unlockKm)).toEqual([1, 1, 2, 2, 2, 3, 4, 4, 5, 6, 6, 7, 7, 8, 9, 10]);
    expect(SHIP_TYPES.map((t) => SHIPS[t].maxLevel)).toEqual([5, 5, 5, 5, 5, 5, 5, 5, 4, 4, 4, 3, 3, 3, 3, 3]);
    expect(SHIP_TYPES.map((t) => SHIPS[t].armourClass)).toEqual([
      'LIGHT', 'HEAVY', 'LIGHT', 'HEAVY', 'SUPPORT', 'SUPPORT',
      'LIGHT', 'LIGHT', 'HEAVY', 'LIGHT', 'LIGHT', 'HEAVY', 'HEAVY', 'HEAVY', 'HEAVY', 'HEAVY',
    ]);
  });

  it('a ship needs the first Shipyard level that its unlock KM allows', () => {
    expect(SHIP_TYPES.map((t) => SHIPS[t].shipyardLevel)).toEqual([1, 1, 2, 2, 2, 3, 4, 4, 5, 6, 6, 7, 7, 8, 9, 10]);
  });

  it('training costs run from the plan’s level-1 to max-level price, in crystal then deuterium', () => {
    expect(SHIPS.SWARM.trainCost).toEqual([200, 300, 400, 500, 600]);
    expect(SHIPS.HUNTER.trainCost[0]).toBeGreaterThanOrEqual(660);
    expect(SHIPS.HUNTER.trainCost[0]).toBeLessThanOrEqual(1540);
    expect(SHIPS.GUARDIAN.trainCost[0]).toBeGreaterThanOrEqual(1440);
    expect(SHIPS.GUARDIAN.trainCost[0]).toBeLessThanOrEqual(3360);
    expect(SHIPS.LANCER.trainCost[0]).toBeGreaterThanOrEqual(54);
    expect(SHIPS.LANCER.trainCost[0]).toBeLessThanOrEqual(126);
    expect(SHIPS.REPAIR.trainCost).toEqual([700, 1050, 1400, 1750, 2100]);
    expect(SHIPS.ASSASSIN.trainCost).toEqual([35, 50, 65, 80]);
    expect(SHIP_TYPES.map((t) => SHIPS[t].trainResource)).toEqual([
      'CRYSTAL', 'CRYSTAL', 'CRYSTAL', 'CRYSTAL', 'CRYSTAL', 'CRYSTAL',
      'CRYSTAL', 'CRYSTAL', 'CRYSTAL', 'DEUTERIUM', 'DEUTERIUM', 'DEUTERIUM', 'DEUTERIUM', 'DEUTERIUM', 'DEUTERIUM', 'DEUTERIUM',
    ]);
    expect(SHIP_TYPES.map((t) => SHIPS[t].trainSeconds)).toEqual([60, 84, 66, 96, 105, 108, 90, 90, 135, 105, 135, 150, 150, 150, 165, 270]);   // plan × 3 (owner 2026-12-22: twice 2026-12-09's)
  });

  it('research to the next level costs what the CoC archetype costs and needs its lab level', () => {
    expect(researchStep('SWARM', 1)).toEqual({ toLevel: 2, cost: 10_000, resource: 'CRYSTAL', deuterium: 100, seconds: 1800, lab: 1 });
    expect(researchStep('REPAIR', 1)).toMatchObject({ toLevel: 2, lab: 1 });
    expect(researchStep('ASSASSIN', 1)).toMatchObject({ cost: 2000, resource: 'DEUTERIUM', deuterium: 0, lab: 5 });
    expect(researchStep('SWARM', 5)).toBeNull();
    expect(researchStep('REPAIR', 5)).toBeNull();
  });

  it('a crystal research step also asks one hundredth of its crystal in deuterium (owner 2026-12-18)', () => {
    for (const t of SHIP_TYPES) {
      for (let l = 1; l < SHIPS[t].maxLevel; l++) {
        const step = researchStep(t, l)!;
        expect(step.deuterium, `${t} ${String(l)}`).toBe(step.resource === 'CRYSTAL' ? Math.ceil(step.cost / 100) : 0);
      }
    }
  });

  it('every research step is reachable inside KM 1–10 (lab ≤ 8)', () => {
    for (const t of SHIP_TYPES) for (let l = 1; l < SHIPS[t].maxLevel; l++) expect(researchStep(t, l)!.lab, `${t} ${String(l)}`).toBeLessThanOrEqual(8);
  });

  it('a level adds the one step to hit points and damage (Faz 5: the field growth, not the archetype)', () => {
    expect(shipLevelStats('SHIELD', 2).hp / shipLevelStats('SHIELD', 1).hp).toBeCloseTo(1.08, 9);
    expect(shipLevelStats('SHIELD', 2).dps / shipLevelStats('SHIELD', 1).dps).toBeCloseTo(1.08, 9);
    expect(shipLevelStats('REPAIR', 3).hp / shipLevelStats('REPAIR', 1).hp).toBeCloseTo(1.16, 9);
    expect(shipLevelStats('REPAIR', 3).dps).toBeLessThan(0);
  });

  it('adds up housing, and what the hangars hold', () => {
    expect(housingOf({ SWARM: 2, REPAIR: 1 })).toBe(13);
    expect(housingOf({})).toBe(0);
    const b: BaseBuilding[] = [
      { id: 'a1', type: 'FLEET_HANGAR', level: 1 }, { id: 'a2', type: 'FLEET_HANGAR', level: 3 }, { id: 'a3', type: 'FLEET_HANGAR', level: 0 },
      { id: 'cc', type: 'CLAN_HANGAR', level: 2 },
    ];
    expect(armyCapacity(b)).toBe(75); // 30 + 45 (A1)
    expect(clanHangarCapacity(b)).toBe(15);
  });
});
