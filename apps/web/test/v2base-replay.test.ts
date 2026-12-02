import { describe, expect, it } from 'vitest';
import { deployMask } from '@astera/rules/base2d';
import {
  createSiege, queueDrops, sampleKm5Base, sampleKm5Garrisons, sampleShips, siegeResult, stepSiege, validateDrops,
  type DropCommand, type FleetShip,
} from '@astera/rules/siege2d';
import { raidLogSchema, replaySchema } from '../src/api/v2Schemas.js';
import { advanceLive } from '../src/v2base/liveRaid.js';
import { logOutcome, readLogSeen, replaySession, unseenDefences, writeLogSeen } from '../src/v2base/replay.js';

/**
 * v2 STEP 4.8 (notebook §10.7; plan §4.3 rule 8). A fought raid plays again from what the server
 * stored — the seed, the base, the held ships, the fleet and every drop — to the same outcome; the
 * viewer only chooses how fast. An old engine's raid gives its summary and no playback.
 */
const layout = sampleKm5Base();
const fleet: FleetShip[] = [...sampleShips('SHIELD', 2, 2), ...sampleShips('SNIPER', 2, 3)];
const at = (() => {
  const mask = deployMask(layout);
  for (let y = 0; y < 42; y++) for (let x = 0; x < 42; x++) if (mask[y * 42 + x] === 0) return { x: x + 0.5, y: y + 0.5 };
  throw new Error('no free tile');
})();
const commands: DropCommand[] = [
  { tick: 0, ship: 'SHIELD', ...at }, { tick: 3, ship: 'SHIELD', ...at },
  { tick: 60, ship: 'SNIPER', ...at }, { tick: 63, ship: 'SNIPER', ...at }, { tick: 66, ship: 'SNIPER', ...at },
];

describe('v2 replay', () => {
  it('plays the stored inputs to the outcome the server fought', () => {
    const checked = validateDrops(commands, fleet, deployMask(layout));
    if (!checked.ok) throw new Error(checked.code);
    const server = createSiege({ layout, seed: 5, reserve: checked.drops.length, garrisons: sampleKm5Garrisons() });
    queueDrops(server, checked.drops);
    while (!server.finished) stepSiege(server);

    const s = replaySession({ raidId: 'r', seed: 5, layout, garrisons: sampleKm5Garrisons(), fleet, commands });
    expect(s.phase).toBe('LIVE');
    for (let i = 0; i < 2000 && !s.siege!.finished; i++) advanceLive(s, 1000);
    const a = siegeResult(s.siege!);
    const b = siegeResult(server);
    expect({ stars: a.stars, percent: a.percent, destroyed: a.destroyed }).toEqual({ stars: b.stars, percent: b.percent, destroyed: b.destroyed });
  });

  it('reads the replay and the battle log as the server sends them', () => {
    const replay = replaySchema.parse({ engineVersion: 'v2.1', replayable: true, status: 'COMPLETED', result: null, seed: 5, layout,
      garrisons: sampleKm5Garrisons(), fleet, commands });
    expect(replay.commands).toHaveLength(5);
    expect(replaySchema.parse({ engineVersion: 'v2.0', replayable: false, status: 'COMPLETED', result: { stars: 1 } }).layout).toBeUndefined();
    const log = raidLogSchema.parse([{ id: 'r', role: 'DEFENDER', status: 'COMPLETED', flightSec: 60, launchedAt: 'a', arrivesAt: 'b', orbitExpiresAt: null,
      returnArrivesAt: null, aborted: null, result: { stars: 2, percent: 60, trophies: -10 }, opponent: 'Vega', resolvedAt: '2026-12-02T12:00:00.000Z' }]);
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
