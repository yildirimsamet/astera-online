import { describe, expect, it } from 'vitest';
import { createCombatSim, hashSimState, runCombatSim, simulateBattle } from '../src/combat2d/index.js';
import { SCENARIOS } from './fixtures/combat2dScenarios.js';

/**
 * GOLDEN OUTCOMES. These hashes pin the exact result of fixed battles so a refactor
 * (lint, module split, performance work) can prove it changed no behaviour. A
 * deliberate balance or rule change WILL move them: re-record them in the same
 * commit and say so in its message.
 */
/** Re-recorded at step 2.1b-6 for two battles only: multiOwnerJoint (a side now spawns as one
 *  fleet, B10) and stealthAndTaunt (one spawn order for every formation, B11). The four
 *  single-stack STANDARD battles held, so the STANDARD layout moved to data unchanged.
 *  Re-recorded at step 2.1b-10 for the two battles with a retreat (multiOwnerJoint,
 *  retreatAndWounds): the three hidden retreat rules are gone. */
const GOLDEN_SIM: Record<string, { hash: string; tick: number }> = {
  epic200v200: { hash: '1703f235', tick: 561 },
  multiOwnerJoint: { hash: '0c0209f9', tick: 314 },
  retreatAndWounds: { hash: 'ae701501', tick: 179 },
  siegeAegisTurrets: { hash: '2f33285c', tick: 532 },
  stealthAndTaunt: { hash: '26193129', tick: 228 },
  turtleOverheat: { hash: 'c9580d47', tick: 1997 },
};
/** Re-recorded at step 2.1 (ground guns took their live catalog price, so the summary moved),
 *  at step 2.1b-1 (the roster no longer carries a ship `level`) and at step 2.1b-6 (the same
 *  two battles as above). At step 2.1b-8 the replay dropped its copy of the summary for
 *  `durationSec`; rebuilt in the old shape it hashed to the old value, so frames and events held.
 *  At step 2.1b-10 the same two battles as above. */
const GOLDEN_REPLAY: Record<string, string> = {
  epic200v200: '5b9fc3cd',
  multiOwnerJoint: '2483e48f',
  retreatAndWounds: '1aeac0d2',
  siegeAegisTurrets: '478c7db0',
  stealthAndTaunt: 'ee938b62',
  turtleOverheat: '7bff0c3e',
};

/** FNV-1a over the replay's JSON: keyframes, events, roster and duration together. */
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
      got[name] = hashText(JSON.stringify(simulateBattle(build(), { record: true }).replay));
    }
    expect(got).toEqual(GOLDEN_REPLAY);
  });
});
