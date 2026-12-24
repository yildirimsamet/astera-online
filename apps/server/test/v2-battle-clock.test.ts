import { describe, expect, it } from 'vitest';
import { battleResult, challengeWindow, formationPlaces, runBattle, sampleKm5Base, sampleKm5Garrisons, sampleShips, type BattleCommand } from '@astera/rules/siege2d';
import { CALL_OFF_MS, SILENCE_MS, TTL_MS, addCommands, battleOver, elapsed, endCommands, fightAgain, finalWeek, heard } from '../src/services/v2/battleClock.js';
import { GameError } from '../src/services/planet.js';

/** What a raid and a mock battle share: the battle's clock, what the server takes from a client by it, and the second fight. No database. */
const T0 = Date.UTC(2026, 11, 28, 6);
const SEC = 1000;
const at = (ms: number): Date => new Date(T0 + ms);
const fleet = [...sampleShips('SHIELD', 2, 3), ...sampleShips('SNIPER', 2, 6)];
const plan: BattleCommand = { tick: 0, side: 'S', places: formationPlaces(fleet, 'STANDARD', 'ATTACK') };
const order = (tick: number): BattleCommand => ({ tick, ships: [0, 1], building: 'cc' });
const battle = {
  fleet, capsules: { RAGE: 1 }, commands: [plan], committedAt: at(0), lastHeartbeatAt: at(0), ttlAt: at(TTL_MS),
  snapshot: { layout: sampleKm5Base(), garrisons: sampleKm5Garrisons(), formation: 'STANDARD' as const },
};
/** The code a refusal carries: `BAD_COMMANDS` with its reason, or its own. */
const refusal = (run: () => unknown): unknown => {
  try { run(); } catch (e) { if (e instanceof GameError) return e.params?.code ?? e.code; throw e; }
  return null;
};

describe('the battle clock', () => {
  it('counts 30 ticks a second from the commit, and hears the commander at the last word', () => {
    expect(elapsed(battle, at(0))).toBe(0);
    expect(elapsed(battle, at(10 * SEC))).toBe(300);
    expect(elapsed({ committedAt: null }, at(10 * SEC))).toBe(0);
    expect(heard({ ...battle, lastHeartbeatAt: at(10 * SEC) })).toBe(300);
    expect(heard({ ...battle, lastHeartbeatAt: null })).toBe(0);
  });

  it('is over 30 s after the last word or at the TTL, whichever comes first, and not a millisecond before', () => {
    expect(battleOver(battle, at(SILENCE_MS - 1))).toBe(false);
    expect(battleOver(battle, at(SILENCE_MS))).toBe(true);
    const talking = { ...battle, lastHeartbeatAt: at(TTL_MS - SEC) };
    expect(battleOver(talking, at(TTL_MS - 1))).toBe(false);
    expect(battleOver(talking, at(TTL_MS))).toBe(true);
    expect(battleOver({ ttlAt: null, lastHeartbeatAt: null }, at(TTL_MS))).toBe(false);
  });

  it('takes a command up to 60 ticks ahead of the clock and 150 behind the last word, and none past either', () => {
    expect(addCommands(battle, [order(360)], 300, 0)).toEqual([plan, order(360)]);
    expect(refusal(() => addCommands(battle, [order(361)], 300, 0))).toBe('FUTURE');
    expect(addCommands(battle, [order(150)], 600, 300)).toHaveLength(2);
    expect(refusal(() => addCommands(battle, [order(149)], 600, 300))).toBe('LATE');
  });

  it('holds new commands to the fleet, the capsules and what was already sent, and names the bad one among the new', () => {
    expect(refusal(() => addCommands({ ...battle, commands: [] }, [order(1)], 300, 0))).toBe('NO_PLAN');
    expect(refusal(() => addCommands({ ...battle, commands: [plan, order(100)] }, [order(90)], 300, 0))).toBe('OUT_OF_ORDER');
    expect(refusal(() => addCommands(battle, [{ tick: 5, ships: [99], building: 'cc' }], 300, 0))).toBe('BAD_ORDER');
    const rage: BattleCommand = { tick: 5, capsule: 'RAGE', x: 21, y: 21 };
    expect(refusal(() => addCommands(battle, [rage, rage], 300, 0))).toBe('NO_CAPSULE_LEFT');
    expect(refusal(() => addCommands({ ...battle, capsules: null }, [rage], 300, 0))).toBe('NO_CAPSULE_LEFT');
    try { addCommands(battle, [rage, rage], 300, 0); } catch (e) { expect(e).toMatchObject({ code: 'BAD_COMMANDS', status: 409, params: { index: 1 } }); }
  });

  it('ends a battle neither before its last command nor ahead of the clock', () => {
    const now = at(10 * SEC);
    expect(endCommands(battle, { commands: [order(200)], endTick: 200 }, now)).toEqual([plan, order(200)]);
    expect(endCommands(battle, { commands: [], endTick: 360 }, now)).toEqual([plan]);
    expect(endCommands(battle, { commands: [order(200)] }, now)).toHaveLength(2);
    expect(refusal(() => endCommands(battle, { commands: [order(200)], endTick: 199 }, now))).toBe('BAD_END');
    expect(refusal(() => endCommands(battle, { commands: [], endTick: 361 }, now))).toBe('BAD_END');
  });
});

describe('a challenge week is final', () => {
  it('five minutes after its end to the millisecond, when every battle of it is settled or called off', () => {
    const end = (week: number): number => challengeWindow(week).endsAt;
    const MIN = 60 * SEC;
    expect(finalWeek(new Date(end(1) + 5 * MIN - 1))).toBe(0);
    expect(finalWeek(new Date(end(1) + 5 * MIN))).toBe(1);
    expect(finalWeek(new Date(end(9) + 5 * MIN - 1))).toBe(8);
    expect(finalWeek(new Date(end(9) + 5 * MIN))).toBe(9);
    expect(finalWeek(new Date(challengeWindow(1).startsAt - 1))).toBe(0);
    expect(TTL_MS + CALL_OFF_MS).toBeLessThan(5 * MIN);
  });
});

describe('the second fight', () => {
  const stored = { ...battle, id: 'b1', seed: 7, commands: [plan, order(90)] };

  it('is the battle a client fought from the same inputs', () => {
    const { snapshot, seed, commands } = stored;
    const local = battleResult(runBattle({ layout: snapshot.layout, seed, fleet, held: snapshot.garrisons, formation: 'STANDARD', silenced: false }, commands, null));
    expect(battleResult(fightAgain(stored, null))).toEqual(local);
    expect(battleResult(fightAgain(stored, 120)).ticks, 'surrendered there').toBe(120);
  });

  it('refuses a stored command list no client could have made', () => {
    expect(() => fightAgain({ ...stored, commands: [] }, null)).toThrow('b1 stored an invalid command: NO_PLAN');
  });
});
