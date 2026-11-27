import { describe, expect, expectTypeOf, it } from 'vitest';
import type { GroundHullId, PhysicalHullId } from '../src/types.js';
import * as combat2d from '../src/combat2d/index.js';
import {
  DEFAULT_SHIP_BLUEPRINTS,
  createStackInput,
  emptyFleetCounts,
  extractCombat2DDamageLots,
  type FleetCounts,
  type ShipTypeId,
} from '../src/combat2d/index.js';
import type { HpDamageLot } from '../src/radiationHp.js';

/**
 * STEP 2.1b — THE ENGINE'S BOUNDARY (docs/muharebe-temel-plani-2026-11-27.md §8.7–8.8).
 * The engine simulates physics and nothing else; Sürüm 2 features are not carried as dead code.
 */
describe('combat2d boundary (step 2.1b)', () => {
  it('2.1b-1: carries no Sürüm 2 ship levels, no custom formation and no unused seed', () => {
    for (const gone of ['defaultShipLevels', 'resolveBlueprintForLevel', 'resolveStackBlueprints', 'SHIP_MILESTONES']) {
      expect(gone in combat2d, gone).toBe(false);
    }
    const stack = createStackInput('A', 'p', 's', emptyFleetCounts(), { formation: 'WING_PINCER' });
    expect(Object.keys(stack).sort()).toEqual(['counts', 'formation', 'ownerId', 'retreatThreshold', 'stackId', 'team', 'wounds'].sort());
    const sim = combat2d.createCombatSim({ stacks: [stack] });
    expect('seed' in sim).toBe(false);
  });

  it('2.1b-1: a blueprint is physics only — names, letters and prices live in the catalogue and i18n', () => {
    for (const bp of Object.values(DEFAULT_SHIP_BLUEPRINTS)) {
      expect('name' in bp, bp.id).toBe(false);
      expect('code' in bp, bp.id).toBe(false);
      expect('cost' in bp, bp.id).toBe(false);
    }
  });

  it('2.1b-3: the engine names ships with the catalogue ids, not a second list', () => {
    expectTypeOf<ShipTypeId>().toEqualTypeOf<PhysicalHullId | GroundHullId>();
  });

  it('2.1b-4: a Swarm drone is one ship — the engine spawns exactly the drones it is given', () => {
    for (const bp of Object.values(DEFAULT_SHIP_BLUEPRINTS)) expect('spawnCount' in bp, bp.id).toBe(false);
    const sim = combat2d.createCombatSim({
      stacks: [createStackInput('A', 'p', 's', { ...emptyFleetCounts(), SWARM: 7, SNIPER: 2 })],
    });
    expect(sim.ships.filter((s) => s.type === 'SWARM')).toHaveLength(7);
    expect(sim.ships).toHaveLength(9);
  });

  describe('2.1b-5: wounds enter ship by ship, as the live HpDamageLots', () => {
    const fleet = (partial: Partial<FleetCounts>): FleetCounts => ({ ...emptyFleetCounts(), ...partial });
    const spawn = (counts: FleetCounts, wounds: readonly HpDamageLot[]) =>
      combat2d.createCombatSim({ stacks: [createStackInput('A', 'p', 's', counts, { wounds })] });
    const hpFractions = (sim: ReturnType<typeof spawn>, type: ShipTypeId) =>
      sim.ships.filter((x) => x.type === type).map((x) => x.hp / x.maxHp).sort((a, b) => a - b);

    it('five ships at 10% and five whole stay exactly that — never ten at 55%', () => {
      const sim = spawn(fleet({ SNIPER: 10 }), [{ hull: 'SNIPER', count: 5, damageBp: 9000 }]);
      const hp = hpFractions(sim, 'SNIPER');
      expect(hp.slice(0, 5).every((f) => Math.abs(f - 0.1) < 1e-12)).toBe(true);
      expect(hp.slice(5)).toEqual([1, 1, 1, 1, 1]);
    });

    it('keeps the sub-basis-point remainder the live HP settlement carries', () => {
      const sim = spawn(fleet({ SHIELD: 1 }), [{ hull: 'SHIELD', count: 1, damageBp: 2500, remainderBp: 0.5 }]);
      expect(hpFractions(sim, 'SHIELD')[0]).toBeCloseTo(1 - 2500.5 / 10_000, 12);
    });

    it('refuses wounds the caller should have filtered: a ship that cannot fight, more wounds than ships, a hull not in the battle', () => {
      expect(() => spawn(fleet({ SNIPER: 2 }), [{ hull: 'SNIPER', count: 1, damageBp: 9500 }])).toThrow(RangeError);
      expect(() => spawn(fleet({ SNIPER: 2 }), [{ hull: 'SNIPER', count: 3, damageBp: 100 }])).toThrow(RangeError);
      expect(() => spawn(fleet({ SNIPER: 2 }), [{ hull: 'DART', count: 1, damageBp: 100 }])).toThrow(RangeError);
    });

    it('a battle that never fires hands back exactly the wounds it was given', () => {
      const wounds: HpDamageLot[] = [
        { hull: 'SHIELD', count: 2, damageBp: 4000, remainderBp: 0 },
        { hull: 'SWARM', count: 3, damageBp: 1234, remainderBp: 0.25 },
      ];
      const sim = spawn(fleet({ SHIELD: 3, SWARM: 5 }), wounds);
      const out = extractCombat2DDamageLots(sim, 's');
      expect(out.survivingCounts).toMatchObject({ SHIELD: 3, SWARM: 5 });
      const sortLots = (l: readonly HpDamageLot[]) => [...l].sort((a, b) => a.hull.localeCompare(b.hull));
      expect(sortLots(out.lots).map((l) => ({ ...l, remainderBp: +(l.remainderBp ?? 0).toFixed(9) }))).toEqual(sortLots(wounds));
    });

    it('carries no second partition of the live combat rule', () => {
      expect('partitionEligibleCombat2DFleet' in combat2d).toBe(false);
    });
  });
});
