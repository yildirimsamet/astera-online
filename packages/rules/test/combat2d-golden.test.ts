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
    stacks: [
      createStackInput('A', 'a', 'a', fleet({ ASSASSIN: 12, SWARM: 30 }), { formation: 'WING_PINCER' }),
      createStackInput('B', 'b', 'b', fleet({ SHIELD: 4, SNIPER: 6, REPAIR: 3, THORN: 2 }), { formation: 'BACK_GUARD' }),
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

const GOLDEN_SIM: Record<string, { hash: string; tick: number }> = {
  epic200v200: { hash: '1703f235', tick: 561 },
  multiOwnerJoint: { hash: '12a6cd40', tick: 335 },
  retreatAndWounds: { hash: '49c81049', tick: 214 },
  siegeAegisTurrets: { hash: '2f33285c', tick: 532 },
  stealthAndTaunt: { hash: '099be773', tick: 228 },
  turtleOverheat: { hash: 'c9580d47', tick: 1997 },
};
/** Re-recorded at step 2.1 (ground guns took their live catalog price, so the summary moved) and
 *  at step 2.1b-1 (the roster no longer carries a ship `level`). Every battle hash above held. */
const GOLDEN_REPLAY: Record<string, string> = {
  epic200v200: '07b63772',
  multiOwnerJoint: 'db980c59',
  retreatAndWounds: '99dc20aa',
  siegeAegisTurrets: 'a7674cc1',
  stealthAndTaunt: 'f3658ffc',
  turtleOverheat: '6491061e',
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
