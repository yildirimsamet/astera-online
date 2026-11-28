import { describe, expect, it } from 'vitest';
import { resolvePhysicalBattle, type DefenderStack, type Fleet, type JointAttackerStack } from '@astera/rules';
import { BATTLE_REPLAY_LIMITS, buildPhysicalReplay, prepareBattleReplay } from '../src/services/battleReplay.js';

/** STEP 2.3c (plan §8.10): a physical season stores its v2 replay under the same private aliases as v1. */
const a = (fleet: Fleet, id = 'secret-wave'): JointAttackerStack => ({ contributionId: id, playerId: 'secret-attacker', fleet, tech: { tech: {} } });
const d = (fleet: Fleet, id = 'secret-host', playerId = 'secret-defender'): DefenderStack => ({ stackId: id, playerId, fleet, tech: { tech: {} } });
const meta = { environment: 'PLANET' as const, aegisCapacity: 300, defenceOffline: false, escape: null, control: null };

describe('physical battle replay (v2)', () => {
  it('a physical capture records no legacy recording but keeps the access policy and aliases', () => {
    const capture = prepareBattleReplay([a({ SNIPER: 4 })], [d({ SNIPER: 2 })], { physical: true });
    expect(capture.recording).toBeUndefined();
    expect(capture.reason).toBeNull();
    expect(capture.attackerVisible).toBe(true);
    const big = prepareBattleReplay([a({ SWARM: BATTLE_REPLAY_LIMITS.ships + 5 })], [d({ SNIPER: 2 })], { physical: true });
    expect(big.reason).toBe('TOO_LARGE');
  });

  it('replaces every player and stack id in the roster with its alias', () => {
    const attackers = [a({ SNIPER: 4 }, 'secret-wave-1'), a({ BOMBER: 2 }, 'secret-wave-2')];
    const defenders = [d({ SNIPER: 3, THORN: 1 }), d({ ASSASSIN: 2 }, 'secret-station', 'secret-ally')];
    const capture = prepareBattleReplay(attackers, defenders, { physical: true });
    const { result, replay } = resolvePhysicalBattle(attackers, defenders, 300, { record: true });
    const payload = buildPhysicalReplay(capture, replay!, result, meta);
    expect(JSON.stringify(payload)).not.toContain('secret-');
    expect(payload.replay.roster.length).toBe(replay!.roster.length);
    for (const ship of payload.replay.roster) {
      expect(payload.owners.some((o) => o.stackId === ship.stackId && o.playerId === ship.ownerId
        && o.side === (ship.team === 'A' ? 'ATTACK' : 'DEFENCE'))).toBe(true);
    }
    expect(new Set(payload.replay.roster.filter((s) => s.team === 'A').map((s) => s.stackId))).toEqual(new Set(['ATTACK:S1', 'ATTACK:S2']));
    expect(payload.result).toEqual({ grade: result.grade, defenceSalvage: result.defenceSalvage });
    expect(payload).toMatchObject({ environment: 'PLANET', aegisCapacity: 300, defenceOffline: false, control: null });
    expect(payload.replay.keyframes).toEqual(replay!.keyframes);
  });

  it('refuses a roster stack it has no alias for', () => {
    const capture = prepareBattleReplay([a({ SNIPER: 2 })], [d({ SNIPER: 2 })], { physical: true });
    const other = resolvePhysicalBattle([a({ SNIPER: 2 }, 'secret-stranger')], [d({ SNIPER: 2 })], 0, { record: true });
    expect(() => buildPhysicalReplay(capture, other.replay!, other.result, meta)).toThrow(/unknown owner/);
  });
});
