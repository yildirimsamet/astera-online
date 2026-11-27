import { describe, expect, expectTypeOf, it } from 'vitest';
import type { GroundHullId, PhysicalHullId } from '../src/types.js';
import * as combat2d from '../src/combat2d/index.js';
import { DEFAULT_SHIP_BLUEPRINTS, createStackInput, emptyFleetCounts, type ShipTypeId } from '../src/combat2d/index.js';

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
    expect(Object.keys(stack).sort()).toEqual(['counts', 'formation', 'initialHpFraction', 'ownerId', 'retreatThreshold', 'stackId', 'team'].sort());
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
});
