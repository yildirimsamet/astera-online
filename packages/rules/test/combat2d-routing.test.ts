import { describe, expect, it } from 'vitest';
import {
  COMBAT2D_RULESET_VERSION,
  DEFENCE_POSTURES,
  escapeAllowed,
  mulberry32,
  resolveBattle,
  type CombatSide,
} from '../src/index.js';

/** STEP 2.3a (plan §8.10): the legacy solver and the escape rule stay out of a physical season. */
const tech: CombatSide = { tech: {} };

describe('ruleset 22 routing guards', () => {
  it('the legacy solver refuses a physical warship on either side, by name', () => {
    const run = (attack: 'SNIPER' | 'DART', defend: 'SNIPER' | 'DART') => () => resolveBattle(
      [{ contributionId: 'w', playerId: 'a', fleet: { [attack]: 2 }, tech }],
      [{ stackId: 'host', playerId: 'd', fleet: { [defend]: 2 }, tech }],
      0, mulberry32(1), 'HP_PLANET', true,
    );
    expect(run('SNIPER', 'DART')).toThrow(/SNIPER.*physical/);
    expect(run('DART', 'SNIPER')).toThrow(/SNIPER.*physical/);
    expect(run('DART', 'DART')).not.toThrow();
  });

  it('no line lifts off in a physical season, whatever its posture (escape is Sürüm 2)', () => {
    for (const posture of DEFENCE_POSTURES) {
      expect(escapeAllowed(COMBAT2D_RULESET_VERSION, posture), posture).toBe(false);
    }
    expect(DEFENCE_POSTURES.some((posture) => escapeAllowed(COMBAT2D_RULESET_VERSION - 1, posture))).toBe(true);
  });

});
