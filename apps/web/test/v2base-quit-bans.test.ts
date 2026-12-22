import { describe, expect, it } from 'vitest';
import { EARLY_QUIT, PAIR_RAIDS } from '@astera/rules/base2d';
import type { RaidLogEntry } from '../src/api/v2Schemas.js';
import { pairLimits, quitBans } from '../src/v2base/raidModel.js';

/**
 * AN EARLY QUIT'S BANS ON THE GALAXY (owner 2026-12-08): the attack key says them before the press, read from the
 * commander's own battle log: an hour of an upset fleet from the newest quit, four hours off the world it ran from.
 */
const H = 3_600_000;
const NOW = Date.parse('2026-12-08T12:00:00.000Z');
const entry = (resolvedAt: string, over: { id?: string; planetId?: string; role?: 'ATTACKER' | 'DEFENDER'; neutral?: boolean; result?: RaidLogEntry['result'] } = {}): RaidLogEntry => ({
  id: over.id ?? 'r', role: over.role ?? 'ATTACKER', status: 'RESOLVED', missionId: 'm', planetId: over.planetId ?? 'p1', opponent: 'Rival',
  arrivesAt: resolvedAt, orbitExpiresAt: resolvedAt, busy: false, aborted: null, result: over.result ?? { stars: 0, quit: true }, resolvedAt,
  ...(over.neutral === true ? { neutral: true } : {}),
});
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe('v2 early quit bans', () => {
  it('upsets the fleet for an hour from the newest quit and keeps each world it ran from off limits for four', () => {
    const bans = quitBans([entry(ago(10 * 60_000)), entry(ago(3 * H), { id: 'r2', planetId: 'p2' })], NOW);
    expect(bans.upsetUntil).toBe(NOW - 10 * 60_000 + EARLY_QUIT.upsetMs);
    expect(bans.offLimits.get('p1')).toBe(NOW - 10 * 60_000 + EARLY_QUIT.targetMs);
    expect(bans.offLimits.get('p2')).toBe(NOW - 3 * H + EARLY_QUIT.targetMs);
  });
  it('lets go once the time is up, and counts no ordinary loss, defence or neutral world', () => {
    const bans = quitBans([
      entry(ago(5 * H)),
      entry(ago(60_000), { id: 'a', planetId: 'p3', result: { stars: 0 } }),
      entry(ago(60_000), { id: 'b', planetId: 'p4', role: 'DEFENDER' }),
      entry(ago(2 * H), { id: 'c', planetId: 'p5', neutral: true }),
    ], NOW);
    expect(bans.upsetUntil).toBeNull();
    expect([...bans.offLimits.keys()]).toEqual([]);
  });
});

/** Three fights with one player in a day (owner 2026-12-22): the attack key says so, and when it opens, before the press. */
describe('v2 raids on one player in a day', () => {
  const fought = (hours: number, over: Parameters<typeof entry>[1] = {}) => entry(ago(hours * H), { id: String(hours), result: { stars: 1 }, ...over });
  it('closes a world after the third fight, until a day after the oldest of them', () => {
    expect(pairLimits([fought(1), fought(2)], NOW).size).toBe(0);
    expect(pairLimits([fought(1), fought(2), fought(20)], NOW).get('p1')).toBe(NOW - 20 * H + PAIR_RAIDS.windowMs);
    expect(pairLimits([fought(1), fought(2), fought(24)], NOW).size).toBe(0);
  });
  it('counts each world alone, and no defence, neutral base or raid that turned home unfought', () => {
    const turned = { ...fought(3), status: 'TURNED' as const, aborted: 'RECALLED' as const, result: { aborted: 'RECALLED' as const } };
    expect(pairLimits([fought(1), fought(2), fought(3, { planetId: 'p2' }), turned], NOW).size).toBe(0);
    expect(pairLimits([1, 2, 3].map((h) => fought(h, { role: 'DEFENDER' })), NOW).size).toBe(0);
    expect(pairLimits([1, 2, 3].map((h) => fought(h, { neutral: true })), NOW).size).toBe(0);
  });
});
