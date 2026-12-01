import { createStackInput, emptyFleetCounts, type CombatSimConfig, type FleetCounts } from '../../src/combat2d/index.js';

/**
 * THE FIXED BATTLES. The golden test pins their outcome; the cross-engine tool
 * (`tools/combat2d-cross-engine.mjs`, v2 plan §4.1) replays them in Node, Chromium,
 * WebKit and Firefox and compares every tick bit for bit.
 */
function fleet(partial: Partial<FleetCounts>): FleetCounts {
  return { ...emptyFleetCounts(), ...partial };
}

export const SCENARIOS: Record<string, () => CombatSimConfig> = {
  epic200v200: () => ({
    stacks: [
      createStackInput('A', 'pA', 'sA', fleet({ SHIELD: 25, SNIPER: 30, ASSASSIN: 25, SWARM: 50, BOMBER: 25, REPAIR: 15, VORTEX: 15, EMP: 15 })),
      createStackInput('B', 'pB', 'sB', fleet({ SHIELD: 22, SNIPER: 32, ASSASSIN: 28, SWARM: 50, BOMBER: 24, REPAIR: 16, VORTEX: 14, EMP: 14 })),
    ],
  }),
  siegeAegisTurrets: () => ({
    stacks: [
      createStackInput('A', 'att', 'att', fleet({ EMP: 3, BOMBER: 5, SNIPER: 4, SHIELD: 2 })),
      createStackInput('B', 'def', 'def', fleet({ SHIELD: 2, SNIPER: 3, THORN: 3, HARPOON: 4, BASTION: 1 })),
    ],
    aegis: { B: { maxShield: 1200 } },
  }),
  stealthAndTaunt: () => ({
    formations: { A: 'WING_PINCER', B: 'BACK_GUARD' },
    stacks: [
      createStackInput('A', 'a', 'a', fleet({ ASSASSIN: 12, SWARM: 30 })),
      createStackInput('B', 'b', 'b', fleet({ SHIELD: 4, SNIPER: 6, REPAIR: 3, THORN: 2 })),
    ],
  }),
  retreatAndWounds: () => ({
    stacks: [
      createStackInput('A', 'a', 'a', fleet({ SHIELD: 6, BOMBER: 8, VORTEX: 3 }), { retreatThreshold: 0.5 }),
      createStackInput('B', 'b', 'b', fleet({ SNIPER: 10, REPAIR: 4, EMP: 2 }), {
        retreatThreshold: 0.25,
        wounds: [{ hull: 'SNIPER', count: 10, damageBp: 4000 }, { hull: 'REPAIR', count: 4, damageBp: 2000 }],
      }),
    ],
  }),
  multiOwnerJoint: () => ({
    stacks: [
      createStackInput('A', 'raider1', 'r1', fleet({ SWARM: 40, ASSASSIN: 4 })),
      createStackInput('A', 'raider2', 'r2', fleet({ SNIPER: 6, EMP: 2 }), { retreatThreshold: 0.5 }),
      createStackInput('B', 'host', 'host', fleet({ SHIELD: 3, BOMBER: 4, BASTION: 1 })),
      createStackInput('B', 'ally', 'ally', fleet({ REPAIR: 3, SNIPER: 3 })),
    ],
    aegis: { B: { maxShield: 600 } },
  }),
  turtleOverheat: () => ({
    stacks: [
      createStackInput('A', 'a', 'a', fleet({ SHIELD: 10, REPAIR: 8 })),
      createStackInput('B', 'b', 'b', fleet({ SHIELD: 10, REPAIR: 8 })),
    ],
  }),
};
