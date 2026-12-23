import { describe, expect, it } from 'vitest';
import {
  battleResult, formationPlaces, runBattle, sampleKm5Base, sampleKm5Garrisons, sampleShips, type BattleCommand, type FleetShip,
} from '@astera/rules/siege2d';
import { raidLogSchema, replaySchema, resumeSchema } from '../src/api/v2Schemas.js';
import { advanceLive, takeOutbox } from '../src/v2base/liveRaid.js';
import { logOutcome, readLogSeen, unseenDefences, writeLogSeen } from '../src/v2base/battleLog.js';
import { replaySession } from '../src/v2base/replay.js';

/**
 * v2 STEP 4.8 (notebook §10.7; plan §4.3 rule 8; meydan plan 2026-12-06). A fought raid plays again from what the
 * server stored (the seed, the base, the defender's formation, the held ships, the fleet and every command) to the
 * same outcome; the viewer only chooses how fast. An old engine's raid gives its summary and no playback.
 */
const layout = sampleKm5Base();
const fleet: FleetShip[] = [...sampleShips('SHIELD', 2, 2), ...sampleShips('SNIPER', 2, 3)];
const commands: BattleCommand[] = [
  { tick: 0, side: 'E', places: formationPlaces(fleet, 'HOOK', 'ATTACK') },
  { tick: 400, ships: [0, 1], building: 'cc' },
];

describe('v2 replay', () => {
  it('plays the stored inputs to the outcome the server fought', () => {
    const server = runBattle({ layout, seed: 5, fleet, held: sampleKm5Garrisons(), formation: 'PINCER' }, commands, null);
    const s = replaySession({ raidId: 'r', seed: 5, layout, garrisons: sampleKm5Garrisons(), formation: 'PINCER', fleet, commands });
    expect(s.phase).toBe('LIVE');
    expect(s.side).toBe('E');
    for (let i = 0; i < 2000 && !s.battle!.finished; i++) advanceLive(s, 1000);
    expect(battleResult(s.battle!)).toEqual(battleResult(server));
  });

  it('a battle come back to after a reload runs on to where the server\'s clock is, nothing sent twice (A)', () => {
    const s = replaySession({ raidId: 'r', seed: 5, layout, garrisons: sampleKm5Garrisons(), formation: 'PINCER', fleet, commands,
      loot: { perBuilding: {}, total: { ALLOY: 9, CRYSTAL: 0, DEUTERIUM: 0 }, cap: { ALLOY: 9, CRYSTAL: 0, DEUTERIUM: 0 } }, startedAt: 70_000 });
    for (let i = 0; i < 40; i++) advanceLive(s, 16, 70_000 + 20_000);
    expect(s.battle!.tick, '20 s in').toBe(600);
    expect(s.loot?.total.ALLOY).toBe(9);
    expect(takeOutbox(s)).toEqual([]);
  });

  it('reads a scout or a battle come back to, told apart by its status (A)', () => {
    const view = { id: '00000000-0000-4000-8000-000000000001', missionId: '00000000-0000-4000-8000-000000000002', role: 'ATTACKER', planetId: '00000000-0000-4000-8000-000000000003',
      opponent: 'Vega', arrivesAt: new Date(0).toISOString(), orbitExpiresAt: new Date(0).toISOString(), busy: false, aborted: null, result: null };
    const res = { ALLOY: 1, CRYSTAL: 0, DEUTERIUM: 0 };
    const scout = resumeSchema.parse({ ...view, status: 'SCOUTING', scoutMs: 4000, base: { layout, loot: res } });
    expect(scout.status === 'SCOUTING' && scout.scoutMs).toBe(4000);
    const battle = resumeSchema.parse({ ...view, status: 'ACTIVE', battleMs: 9000, seed: 5, commands,
      base: { layout, garrisons: [], loot: { perBuilding: {}, total: res, cap: res } } });
    expect(battle.status === 'ACTIVE' && battle.commands.length).toBe(commands.length);
    expect(() => resumeSchema.parse({ ...view, status: 'ACTIVE', seed: 5, base: { layout, garrisons: [], loot: { perBuilding: {}, total: res, cap: res } } })).toThrow();
  });

  it('reads the replay and the battle log as the server sends them', () => {
    const replay = replaySchema.parse({ engineVersion: 'v3.0', replayable: true, status: 'RESOLVED', result: null, seed: 5, layout,
      garrisons: sampleKm5Garrisons(), formation: 'PINCER', fleet, commands });
    expect(replay.commands).toHaveLength(2);
    expect(replay.formation).toBe('PINCER');
    // A focus order on the field (owner 2026-12-15) comes back as it was sent, not as a siege order.
    const focused = replaySchema.parse({ engineVersion: 'v4.0.1', replayable: true, status: 'RESOLVED', result: null, seed: 5, layout,
      garrisons: sampleKm5Garrisons(), formation: 'PINCER', fleet, commands: [...commands, { tick: 450, ships: [2], foes: [0, 1] }] });
    expect(focused.commands?.[2]).toEqual({ tick: 450, ships: [2], foes: [0, 1] });
    expect(replaySchema.parse({ engineVersion: 'v2.0', replayable: false, status: 'RESOLVED', result: { stars: 1 } }).layout).toBeUndefined();
    const log = raidLogSchema.parse([{ id: 'r', missionId: 'm', role: 'DEFENDER', status: 'RESOLVED', planetId: 'p', arrivesAt: 'b', orbitExpiresAt: 'c',
      busy: false, aborted: null, result: { stars: 2, percent: 60, trophies: -10 }, opponent: 'Vega', resolvedAt: '2026-12-02T12:00:00.000Z' }]);
    expect(log[0]).toMatchObject({ opponent: 'Vega', role: 'DEFENDER' });
  });
});

describe('v2 battle log outcome', () => {
  const entry = (role: 'ATTACKER' | 'DEFENDER', stars: number) => ({ role, result: { stars } });
  it('an attack is won with a star; a defence is won with none, lost at three, partly held between', () => {
    expect(logOutcome(entry('ATTACKER', 1))).toBe('win');
    expect(logOutcome(entry('ATTACKER', 0))).toBe('loss');
    expect(logOutcome(entry('DEFENDER', 0))).toBe('win');
    expect(logOutcome(entry('DEFENDER', 2))).toBe('partial');
    expect(logOutcome(entry('DEFENDER', 3))).toBe('loss');
    expect(logOutcome({ role: 'DEFENDER', result: null })).toBe('win');
  });
});


describe('v2 unread defences (comparison row 13)', () => {
  const row = (role: 'ATTACKER' | 'DEFENDER', at: string) => ({ role, resolvedAt: at });
  const rows = [row('DEFENDER', '2026-12-03T01:00:00Z'), row('ATTACKER', '2026-12-03T02:00:00Z'), row('DEFENDER', '2026-12-03T03:00:00Z')];
  it('counts the defences fought since the log was last opened; own attacks are never news', () => {
    expect(unseenDefences(rows, Date.parse('2026-12-03T00:00:00Z'))).toBe(2);
    expect(unseenDefences(rows, Date.parse('2026-12-03T01:00:00Z'))).toBe(1);
    expect(unseenDefences(rows, Date.parse('2026-12-03T03:00:00Z'))).toBe(0);
  });
  it('remembers when the log was last opened on this phone; a broken entry reads as never', () => {
    localStorage.removeItem('astera.v2.logSeenAt');
    expect(readLogSeen()).toBeNull();
    writeLogSeen(1796253790234);
    expect(readLogSeen()).toBe(1796253790234);
    localStorage.setItem('astera.v2.logSeenAt', 'garbage');
    expect(readLogSeen()).toBeNull();
  });
  it('a log never opened counts every defence in it', () => {
    expect(unseenDefences(rows, null)).toBe(2);
    expect(unseenDefences([], null)).toBe(0);
  });
});
