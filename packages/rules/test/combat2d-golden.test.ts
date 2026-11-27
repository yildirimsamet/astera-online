import { describe, expect, it } from 'vitest';
import {
  createCombatSim,
  createStackInput,
  emptyFleetCounts,
  hashSimState,
  recordCombatReplay,
  runCombatSim,
  type CombatSimConfig,
  type FleetCounts,
} from '../src/combat2d/index.js';

/**
 * GOLDEN OUTCOMES. These hashes pin the exact result of fixed battles so a refactor
 * (lint, module split, performance work) can prove it changed no behaviour. A
 * deliberate balance or rule change WILL move them: re-record them in the same
 * commit and say so in its message.
 */
function fleet(partial: Partial<FleetCounts>): FleetCounts {
  return { ...emptyFleetCounts(), ...partial };
}

const SCENARIOS: Record<string, () => CombatSimConfig> = {
  epic200v200: () => ({
    stacks: [
      createStackInput('A', 'pA', 'sA', fleet({ SHIELD: 25, SNIPER: 30, ASSASSIN: 25, SWARM: 10, BOMBER: 25, REPAIR: 15, VORTEX: 15, EMP: 15 })),
      createStackInput('B', 'pB', 'sB', fleet({ SHIELD: 22, SNIPER: 32, ASSASSIN: 28, SWARM: 10, BOMBER: 24, REPAIR: 16, VORTEX: 14, EMP: 14 })),
    ],
    seed: 1337,
  }),
  siegeAegisTurrets: () => ({
    stacks: [
      createStackInput('A', 'att', 'att', fleet({ EMP: 3, BOMBER: 5, SNIPER: 4, SHIELD: 2 })),
      createStackInput('B', 'def', 'def', fleet({ SHIELD: 2, SNIPER: 3, THORN: 3, HARPOON: 4, BASTION: 1 })),
    ],
    seed: 42,
    aegis: { B: { maxShield: 1200 } },
  }),
  stealthAndTaunt: () => ({
    stacks: [
      createStackInput('A', 'a', 'a', fleet({ ASSASSIN: 12, SWARM: 6 }), { formation: 'WING_PINCER' }),
      createStackInput('B', 'b', 'b', fleet({ SHIELD: 4, SNIPER: 6, REPAIR: 3, THORN: 2 }), { formation: 'BACK_GUARD' }),
    ],
    seed: 7,
  }),
  retreatAndWounds: () => ({
    stacks: [
      createStackInput('A', 'a', 'a', fleet({ SHIELD: 6, BOMBER: 8, VORTEX: 3 }), { retreatThreshold: 0.5 }),
      createStackInput('B', 'b', 'b', fleet({ SNIPER: 10, REPAIR: 4, EMP: 2 }), {
        retreatThreshold: 0.25,
        initialHpFraction: { SNIPER: 0.6, REPAIR: 0.8 },
      }),
    ],
    seed: 99,
  }),
  multiOwnerJoint: () => ({
    stacks: [
      createStackInput('A', 'raider1', 'r1', fleet({ SWARM: 8, ASSASSIN: 4 })),
      createStackInput('A', 'raider2', 'r2', fleet({ SNIPER: 6, EMP: 2 }), { retreatThreshold: 0.5 }),
      createStackInput('B', 'host', 'host', fleet({ SHIELD: 3, BOMBER: 4, BASTION: 1 })),
      createStackInput('B', 'ally', 'ally', fleet({ REPAIR: 3, SNIPER: 3 })),
    ],
    seed: 2024,
    aegis: { B: { maxShield: 600 } },
  }),
  turtleOverheat: () => ({
    stacks: [
      createStackInput('A', 'a', 'a', fleet({ SHIELD: 10, REPAIR: 8 })),
      createStackInput('B', 'b', 'b', fleet({ SHIELD: 10, REPAIR: 8 })),
    ],
    seed: 5,
  }),
};

const GOLDEN_SIM: Record<string, { hash: string; tick: number }> = {
  epic200v200: { hash: '1703f235', tick: 561 },
  multiOwnerJoint: { hash: '12a6cd40', tick: 335 },
  retreatAndWounds: { hash: '49c81049', tick: 214 },
  siegeAegisTurrets: { hash: '2f33285c', tick: 532 },
  stealthAndTaunt: { hash: '099be773', tick: 228 },
  turtleOverheat: { hash: 'c9580d47', tick: 1997 },
};
/** Re-recorded at step 2.1: the ground guns took their live catalog price, so the three
 *  scenarios with guns carry different values in the summary; every battle hash above held. */
const GOLDEN_REPLAY: Record<string, string> = {
  epic200v200: 'fcf2b3b6',
  multiOwnerJoint: '0005cfb3',
  retreatAndWounds: 'a5025c13',
  siegeAegisTurrets: '2819d450',
  stealthAndTaunt: 'ddeb3499',
  turtleOverheat: '5e0cc29c',
};

/** FNV-1a over the replay's JSON: keyframes, events, roster and summary together. */
function hashText(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

describe('combat2d golden outcomes', () => {
  it('every fixed battle ends exactly as recorded', () => {
    const got: Record<string, { hash: string; tick: number }> = {};
    for (const [name, build] of Object.entries(SCENARIOS)) {
      const state = runCombatSim(createCombatSim(build()));
      got[name] = { hash: hashSimState(state), tick: state.tick };
    }
    expect(got).toEqual(GOLDEN_SIM);
  });

  it('every fixed battle records the same replay bytes', () => {
    const got: Record<string, string> = {};
    for (const [name, build] of Object.entries(SCENARIOS)) {
      got[name] = hashText(JSON.stringify(recordCombatReplay(build())));
    }
    expect(got).toEqual(GOLDEN_REPLAY);
  });
});
