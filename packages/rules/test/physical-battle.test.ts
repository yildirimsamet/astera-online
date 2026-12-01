import { describe, expect, it } from 'vitest';
import {
  COMBAT,
  fleetValue,
  resolvePhysicalBattle,
  type CombatSide,
  type DefenderStack,
  type Fleet,
  type HullId,
  type JointAttackerStack,
} from '../src/index.js';

/**
 * STEP 2.2 — THE ADAPTER (docs/muharebe-temel-plani-2026-11-27.md §8.9). A ruleset-22 battle
 * takes the live inputs and hands back the live `BattleResult`, so the server settles it with
 * the code it already has.
 */
const tech: CombatSide = { tech: {}, shipShields: false };
const attack = (id: string, fleet: Fleet, extra: Partial<JointAttackerStack> = {}): JointAttackerStack =>
  ({ contributionId: id, playerId: `p-${id}`, fleet, tech, ...extra });
const defend = (id: string, fleet: Fleet, extra: Partial<DefenderStack> = {}): DefenderStack =>
  ({ stackId: id, playerId: `p-${id}`, fleet, tech, ...extra });
const count = (f: Fleet): number => Object.values(f).reduce<number>((n, v) => n + v, 0);
const hulls = (...fleets: Fleet[]): HullId[] => [...new Set(fleets.flatMap((f) => Object.keys(f) as HullId[]))];

describe('resolvePhysicalBattle', () => {
  it('returns the live contract: every stack conserves its ships and the totals add up', () => {
    const { result } = resolvePhysicalBattle(
      [attack('w1', { SNIPER: 6, EMP: 2, COURIER: 1 }), attack('w2', { ASSASSIN: 4, SWARM: 10 })],
      [defend('host', { SHIELD: 2, SNIPER: 3, THORN: 2, BASTION: 1 }), defend('ally', { REPAIR: 2, SNIPER: 2 })],
      400,
    );
    for (const o of [...result.contributions, ...result.defenders]) {
      for (const h of hulls(o.sent, o.survivors, o.losses)) {
        expect((o.survivors[h] ?? 0) + (o.losses[h] ?? 0), h).toBe(o.sent[h] ?? 0);
        expect(o.retreated?.[h] ?? 0).toBeLessThanOrEqual(o.survivors[h] ?? 0);
      }
    }
    expect(result.contributions.map((o) => o.contributionId)).toEqual(['w1', 'w2']);
    expect(result.defenders.map((o) => o.stackId)).toEqual(['host', 'ally']);
    expect(result.contributions[0]!.sent).toEqual({ SNIPER: 6, EMP: 2, COURIER: 1 });
    expect(count(result.attackerLosses)).toBe(result.contributions.reduce((n, o) => n + count(o.losses), 0));
    expect(result.attackerLossValue).toBe(fleetValue(result.attackerLosses));
    expect(result.attackerLossValue).toBe(result.contributions.reduce((n, o) => n + o.lossValue, 0));
    expect(result.defenderLossValue).toBe(Math.max(0, fleetValue(result.defenderLosses) - fleetValue(result.defenceSalvage)));
    expect(result.defenderLossValue).toBe(result.defenders.reduce((n, o) => n + o.lossValue, 0));
    for (const [h, n] of Object.entries(result.defenceSalvage)) {
      expect(n).toBe(Math.floor((result.defenderLosses[h as HullId] ?? 0) * COMBAT.defenceSalvage));
    }
    expect(result.shieldLeft).toBeGreaterThanOrEqual(0);
    expect(result.shieldProtectedArmed ?? 0).toBeLessThanOrEqual(400);
    expect(result.rounds).toEqual([]);
  });

  it('refuses a ship the season does not field, and ground guns on the attack', () => {
    expect(() => resolvePhysicalBattle([attack('w', { DART: 1 })], [defend('host', { SNIPER: 1 })], 0)).toThrow(RangeError);
    expect(() => resolvePhysicalBattle([attack('w', { THORN: 1 })], [defend('host', { SNIPER: 1 })], 0)).toThrow(RangeError);
  });

  it('cargo flies behind the line: safe while its side stands, lost with the last armed ship', () => {
    const won = resolvePhysicalBattle([attack('w', { SNIPER: 12, COURIER: 2 })], [defend('host', { SNIPER: 1 })], 0).result;
    expect(won.contributions[0]!.survivors.COURIER).toBe(2);
    const lost = resolvePhysicalBattle([attack('w', { SNIPER: 1, COURIER: 2 })], [defend('host', { SHIELD: 4, SNIPER: 8 })], 0).result;
    expect(lost.contributions[0]!.losses).toMatchObject({ SNIPER: 1, COURIER: 2 });
  });

  it('a dome alone does not hold: past 60 s it overheats (E9), so an unarmed world falls with its cargo', () => {
    const { result } = resolvePhysicalBattle([attack('w', { SWARM: 5 })], [defend('host', { COURIER: 3 })], 5_000);
    expect(result.shieldLeft).toBe(0);
    expect(result.grade).toBe('DECISIVE');
    expect(result.defenders[0]!.losses).toEqual({ COURIER: 3 });
  });

  it('cargo of a world whose guns beat the attack survives', () => {
    const { result } = resolvePhysicalBattle([attack('w', { SWARM: 5 })], [defend('host', { THORN: 3, BASTION: 1, COURIER: 3 })], 0);
    expect(result.contributions[0]!.survivors).toEqual({});
    expect(result.defenders[0]!.survivors.COURIER).toBe(3);
    expect(result.grade).toBe('REPELLED');
  });

  it('keeps a defender too wounded to fight at home, and an attacker too wounded to fight behind the line', () => {
    const { result } = resolvePhysicalBattle(
      [attack('w', { SNIPER: 10 }, { damage: [{ hull: 'SNIPER', count: 1, damageBp: 9_600 }] })],
      [defend('host', { SNIPER: 3 }, { damage: [{ hull: 'SNIPER', count: 1, damageBp: 9_700 }] })],
      0,
    );
    expect(result.defenders[0]!.sent).toEqual({ SNIPER: 2 });
    const w = result.contributions[0]!;
    expect(w.sent).toEqual({ SNIPER: 10 });
    // The side won, so the passive Sniper came home with exactly the wound it brought.
    expect(w.survivorDamage).toContainEqual({ hull: 'SNIPER', count: 1, damageBp: 9_600, remainderBp: 0 });
  });

  it('grades with the live rule: an empty, unshielded world is a walkover; a retreated defender has left the line', () => {
    const walk = resolvePhysicalBattle([attack('w', { SNIPER: 2 })], [defend('host', {})], 0).result;
    expect(walk.grade).toBe('DECISIVE');
    // The host fled with four Snipers: they live on, but they have left the line (V5 O1).
    const fled = resolvePhysicalBattle([attack('w', { SNIPER: 20, EMP: 4 })], [defend('host', { SNIPER: 6 })], 0,
      { retreatThresholds: { host: 0.25 } }).result;
    expect(fled.defenders[0]!.retreated).toEqual({ SNIPER: 4 });
    expect(fled.defenderSurvivors).toEqual({ SNIPER: 4 });
    expect(fled.grade).toBe('DECISIVE');
    expect(fled.lossRatio).toBe(1);
  });

  it('an attack with no ship fit to fight is repelled, even against nothing (0 v 0)', () => {
    const none = resolvePhysicalBattle([attack('w', {})], [defend('host', {})], 0).result;
    expect(none.grade).toBe('REPELLED');
    const unfit = resolvePhysicalBattle([attack('w', { SNIPER: 1, COURIER: 1 }, { damage: [{ hull: 'SNIPER', count: 1, damageBp: 9_800 }] })],
      [defend('host', {})], 0).result;
    expect(unfit.grade).toBe('REPELLED');
    expect(unfit.attackerSurvivors).toEqual({ SNIPER: 1, COURIER: 1 });
  });

  it('credits each wave with the hull damage it landed', () => {
    const { result } = resolvePhysicalBattle(
      [attack('w1', { SNIPER: 6 }), attack('w2', { BOMBER: 4 })],
      [defend('host', { SNIPER: 6 })],
      0,
    );
    expect(result.contributions.every((o) => o.hullDamage >= 0)).toBe(true);
    expect(result.contributions.reduce((n, o) => n + o.hullDamage, 0)).toBeGreaterThan(0);
  });

  it('wounds round-trip: what a battle hands back is what the next battle takes in', () => {
    const first = resolvePhysicalBattle([attack('w', { SNIPER: 10, ASSASSIN: 6, COURIER: 1 })], [defend('host', { SNIPER: 5, THORN: 2 })], 0).result;
    const w = first.contributions[0]!;
    expect(w.survivorDamage.length).toBeGreaterThan(0);
    for (const lot of w.survivorDamage) expect(lot.count).toBeLessThanOrEqual(w.survivors[lot.hull] ?? 0);
    const again = resolvePhysicalBattle([attack('w', w.survivors, { damage: w.survivorDamage })], [defend('host', { SNIPER: 1 })], 0).result;
    expect(again.contributions[0]!.sent).toEqual(w.survivors);
  });

  it('records the replay of the same run when asked', () => {
    const plain = resolvePhysicalBattle([attack('w', { SNIPER: 4 })], [defend('host', { SNIPER: 3 })], 0);
    const recorded = resolvePhysicalBattle([attack('w', { SNIPER: 4 })], [defend('host', { SNIPER: 3 })], 0, { record: true });
    expect(plain.replay).toBeUndefined();
    expect(recorded.replay?.roster.length).toBe(7);
    expect(recorded.result).toEqual(plain.result);
  });
});
