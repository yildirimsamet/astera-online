import { describe, expect, it } from 'vitest';
import {
  ALL_HULLS,
  BASE_RULESET_VERSION,
  COMBAT,
  COMBAT2D_RULESET_VERSION,
  HULLS,
  PHYSICAL_HULLS,
  RESEARCH_PROJECT_IDS,
  SWARM_PACK,
  counterMult,
  hangarCapacity,
  hullBuildBatch,
  hullBulk,
  hullFuelMass,
  hullOfferedInRuleset,
  hullRoundTrip,
  researchOfferedInRuleset,
  resourceValue,
  type HullId,
} from '../src/index.js';
import * as combat2d from '../src/combat2d/index.js';
import {
  MOBILE_SHIP_TYPES,
  SHIP_VALUE,
  SHIP_TYPE_ORDER,
} from '../src/combat2d/index.js';

/** Step 2.1 of docs/muharebe-temel-plani-2026-11-27.md §8.4.1 — one test per criterion. */

const RS = COMBAT2D_RULESET_VERSION;
const LEGACY_COMBAT: readonly HullId[] = [
  'DART', 'PIKE', 'RAMPART', 'WARDEN', 'VIPER', 'TALON', 'STRONGHOLD', 'SENTINEL',
  'TEMPEST', 'BALLISTA', 'LEVIATHAN', 'PRAETORIAN', 'NULLIFIER',
  'CATACLYSM', 'CORSAIR', 'CITADEL', 'PALADIN',
];
const LOGISTICS: readonly HullId[] = ['COURIER', 'WAYFARER', 'ATLAS', 'ARGOSY', 'GARBAGE_COLLECTOR', 'PROSPECTOR'];
const GROUND: readonly HullId[] = ['THORN', 'HARPOON', 'BASTION'];
const BASE_EXTRA: readonly HullId[] = ['BULWARK', 'SHREDDER', 'HUNTER', 'GUARDIAN', 'LANCER', 'HOOK', 'MIRROR', 'COLOSSUS'];

/** The plan's ×1 recipes (owner decision 6, 2026-11-27): 100p = 1,000 A+2C+32D. The Swarm row is
 *  the five-drone pack the yard sells; the catalogue prices one drone (owner, 2026-11-28). */
const PLAN_RECIPES = {
  SHIELD: { yard: 1, alloy: 1040, crystal: 320, deuterium: 10, p: 200 },
  SNIPER: { yard: 1, alloy: 520, crystal: 240, deuterium: 0, p: 100 },
  ASSASSIN: { yard: 2, alloy: 460, crystal: 190, deuterium: 5, p: 100 },
  SWARM: { yard: 1, alloy: 840, crystal: 80, deuterium: 0, p: 100 },
  BOMBER: { yard: 2, alloy: 520, crystal: 160, deuterium: 5, p: 100 },
  REPAIR: { yard: 3, alloy: 300, crystal: 270, deuterium: 5, p: 100 },
  VORTEX: { yard: 4, alloy: 220, crystal: 230, deuterium: 10, p: 100 },
  EMP: { yard: 4, alloy: 200, crystal: 240, deuterium: 10, p: 100 },
} as const;

describe('combat2d catalog (step 2.1)', () => {
  it('K1: the eight physical warships are in the catalog at the plan price', () => {
    expect([...PHYSICAL_HULLS].sort()).toEqual([...MOBILE_SHIP_TYPES].sort());
    for (const id of PHYSICAL_HULLS) {
      const recipe = PLAN_RECIPES[id];
      const hull = HULLS[id];
      expect(ALL_HULLS).toContain(id);
      expect(hull.family).toBe('PHYSICAL');
      expect(hull.cls).toBe('PHYSICAL');
      expect(hull.ground).toBe(false);
      const pack = hullBuildBatch(id);
      expect({ alloy: hull.alloy * pack, crystal: hull.crystal * pack, deuterium: hull.deuterium * pack })
        .toEqual({ alloy: recipe.alloy, crystal: recipe.crystal, deuterium: recipe.deuterium });
      expect(resourceValue(hull) * pack).toBe(recipe.p * 10);
      expect(hull.requiredResearch).toEqual([]);
      expect(hull.minShipyard).toBe(recipe.yard);
    }
  });

  it('K2: combat2d reads every price from the catalog, and the ground guns keep their live price', () => {
    for (const id of SHIP_TYPE_ORDER) {
      const hull = HULLS[id];
      expect(SHIP_VALUE[id]).toBe(resourceValue(hull));
    }
    // The live seasons already pay these; the new engine must not reprice them.
    expect(resourceValue(HULLS.THORN)).toBe(900);
    expect(resourceValue(HULLS.HARPOON)).toBe(1800);
    expect(resourceValue(HULLS.BASTION)).toBe(3600);
  });

  it('K3: cargo and fuel follow the four live round trips (speed is the base season’s own, base-flight.test.ts)', () => {
    const trips: Record<(typeof MOBILE_SHIP_TYPES)[number], number> = {
      ASSASSIN: 15, SWARM: 15, REPAIR: 18, SNIPER: 20, BOMBER: 20, EMP: 20, VORTEX: 20, SHIELD: 25,
    };
    for (const id of PHYSICAL_HULLS) expect(hullRoundTrip(id)).toBe(trips[id]);
    // Fast ships carry less and drink more per value, like every live warship.
    expect(HULLS.ASSASSIN.cargo).toBeLessThan(HULLS.SNIPER.cargo);
    expect(HULLS.SNIPER.cargo).toBeLessThan(HULLS.SHIELD.cargo);
    for (const id of PHYSICAL_HULLS) expect(HULLS[id].cargo).toBeGreaterThan(0);
  });

  it('K4: one Hangar rule — every body, a drone too, takes one berth; about 200 fit a Hangar 10', () => {
    const fit = (id: HullId) => Math.floor(hangarCapacity(10) / hullBulk(id));
    for (const id of PHYSICAL_HULLS) expect(hullBulk(id)).toBe(hullBulk('SNIPER'));
    expect(fit('SNIPER')).toBeGreaterThanOrEqual(190);
    expect(fit('SNIPER')).toBeLessThanOrEqual(210);
    // A pack of five drones (same value, same trip as an Assassin) burns and carries what one Assassin does.
    const packFuel = hullFuelMass('SWARM') * SWARM_PACK;
    expect(packFuel).toBeGreaterThanOrEqual(hullFuelMass('ASSASSIN'));
    expect(packFuel).toBeLessThanOrEqual(hullFuelMass('ASSASSIN') + SWARM_PACK - 1);
    expect(Math.abs(HULLS.SWARM.cargo * SWARM_PACK - HULLS.ASSASSIN.cargo)).toBeLessThanOrEqual(SWARM_PACK);
  });

  it('K4b: the yard sells the Swarm in packs of five and every other hull one by one', () => {
    expect(SWARM_PACK).toBe(5);
    for (const id of ALL_HULLS) expect(hullBuildBatch(id)).toBe(id === 'SWARM' ? SWARM_PACK : 1);
  });

  it('K5: a season offers either the physical line or the legacy line, never both', () => {
    for (const id of PHYSICAL_HULLS) {
      expect(hullOfferedInRuleset(id, RS)).toBe(true);
      expect(hullOfferedInRuleset(id, RS - 1)).toBe(false);
      expect(hullOfferedInRuleset(id, 1)).toBe(false);
    }
    for (const id of LEGACY_COMBAT) {
      expect(hullOfferedInRuleset(id, RS)).toBe(false);
      expect(hullOfferedInRuleset(id, RS - 1)).toBe(true);
    }
    for (const id of [...LOGISTICS, ...GROUND]) {
      expect(hullOfferedInRuleset(id, RS)).toBe(true);
      expect(hullOfferedInRuleset(id, RS - 1)).toBe(true);
    }
    for (const id of BASE_EXTRA) {
      expect(hullOfferedInRuleset(id, BASE_RULESET_VERSION)).toBe(true);
      expect(hullOfferedInRuleset(id, RS)).toBe(false);
      expect(hullOfferedInRuleset(id, RS - 1)).toBe(false);
    }
    // Every catalog id is classified by one of the lists above.
    expect(new Set([...PHYSICAL_HULLS, ...BASE_EXTRA, ...LEGACY_COMBAT, ...LOGISTICS, ...GROUND])).toEqual(new Set(ALL_HULLS));
  });

  it('K6: the physical season does not sell combat research that would buy nothing', () => {
    const closed = ['STARSHIP_ENGINEERING', 'SHIP_POWER', 'SHIP_ARMOR', 'SHIP_SHIELDS', 'EMPLACEMENT_DOCTRINE'];
    for (const id of RESEARCH_PROJECT_IDS) {
      expect(researchOfferedInRuleset(id, RS)).toBe(!closed.includes(id));
      expect(researchOfferedInRuleset(id, RS - 1)).toBe(true);
    }
  });

  it('K8: the engine carries no second capacity rule, only the entity count the CPU cap needs', () => {
    expect('hangarEntityCapacity' in combat2d).toBe(false);
    expect('validateFleetCapacity' in combat2d).toBe(false);
    expect(combat2d.unitEntityWeight('SWARM')).toBe(1);
    expect(combat2d.unitEntityWeight('THORN')).toBe(0);
  });

  it('K9: no counter cycle touches a physical ship; unarmed support stays everyone\'s prey', () => {
    for (const cls of ['SKIRMISHER', 'LANCE', 'BULWARK', 'PHYSICAL'] as const) {
      expect(counterMult('PHYSICAL', cls)).toBe(1);
      expect(counterMult(cls, 'PHYSICAL')).toBe(1);
    }
    // The legacy table's support rule holds for every armed class, the physical one included.
    expect(counterMult('PHYSICAL', 'SUPPORT')).toBe(COMBAT.strongMult);
    expect(counterMult('SUPPORT', 'PHYSICAL')).toBe(0);
  });
});
