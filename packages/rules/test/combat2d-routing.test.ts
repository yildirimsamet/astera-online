import { describe, expect, it } from 'vitest';
import {
  COMBAT2D_RULESET_VERSION,
  DEFENCE_POSTURES,
  escapeAllowed,
  mulberry32,
  createBattleRecording,
  resolveBattle,
  resolvePhysicalBattle,
  resolveRaid,
  type CombatSide,
  type RaidInput,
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

  describe('resolveRaid in a physical season (2.3b)', () => {
    const raid = (extra: Partial<RaidInput> = {}): RaidInput => ({
      stacks: [{ contributionId: 'm1', playerId: 'a', fleet: { SNIPER: 6, COURIER: 1 }, tech }],
      line: { SNIPER: 3, THORN: 2 },
      homeDamage: [{ hull: 'SNIPER', count: 1, damageBp: 9_700 }],
      maintenance: true, shield: 300, rng: () => mulberry32(7), defender: tech, deuterium: 0,
      escape: false, minimumCombatShips: 0, hostPlayerId: 'd',
      support: [{ stackId: 'wave', playerId: 's', fleet: { ASSASSIN: 2 }, tech }],
      physical: {}, ...extra,
    });

    it('fights the 2D engine: the same result as resolvePhysicalBattle on the same line', () => {
      const out = resolveRaid(raid());
      const direct = resolvePhysicalBattle(raid().stacks,
        [{ stackId: 'host', playerId: 'd', fleet: { SNIPER: 2, THORN: 2 }, tech, damage: [] },
          { stackId: 'wave', playerId: 's', fleet: { ASSASSIN: 2 }, tech }], 300).result;
      expect(out.escape).toBeNull();
      expect(out.result).toEqual(direct);
      expect(out.replayV2).toBeUndefined();
    });

    it('hands back the v2 replay when asked, and refuses the legacy recording and escape', () => {
      expect(resolveRaid(raid({ physical: { record: true } })).replayV2?.roster.length).toBeGreaterThan(0);
      expect(() => resolveRaid(raid({ escape: true }))).toThrow(RangeError);
      expect(() => resolveRaid(raid({ recording: createBattleRecording() }))).toThrow(RangeError);
    });
  });
});
