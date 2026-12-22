import { beforeEach, describe, expect, it } from 'vitest';
import type { PendingThread } from '../src/api/schemas.js';
import type { RaidView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { describeNow, nowEntries, nowGlyph, nowSpan, nowTone, type NowInput } from '../src/lib/nowLine.js';

/**
 * A FLEET OVER A BASE ON THE NOW LINE (v2 G5, notebook §11). Once overhead the flight's clock has run out, and what
 * counts is the orbit's: the minutes left to attack. An enemy over your own base outranks everything.
 */
const T0 = Date.UTC(2026, 11, 3, 12);
const iso = (ms: number) => new Date(ms).toISOString();
const raid = (over: Partial<RaidView> = {}): RaidView => ({
  id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'ORBIT_READY', planetId: 'p1', opponent: 'Vega',
  arrivesAt: iso(T0), orbitExpiresAt: iso(T0 + 300_000), busy: false, aborted: null, result: null, ...over,
});
const flight = (over: Partial<PendingThread> = {}): PendingThread => ({
  id: 'm1', kind: 'fleet', targetName: 'Halcyon-458', minutesRemaining: 0, arriveAt: new Date(T0), leg: 'outbound',
  fleet: { SWARM: 4 }, overBase: true, path: { from: { x: 0, y: 0, z: 0 }, to: { x: 1, y: 0, z: 0 }, departAt: new Date(T0 - 600_000), arriveAt: new Date(T0) }, ...over,
});
const input = (over: Partial<NowInput>): NowInput => ({ now: T0 + 60_000, threads: [], runs: [], builds: [], research: [], events: [], shieldUntil: null, ...over });

beforeEach(async () => { await i18n.changeLanguage('tr'); });

describe('the Now line over a base', () => {
  it('a fleet in orbit counts the orbit down, not its spent flight, and leads to the fleet', () => {
    const [head, ...rest] = nowEntries(input({ threads: [flight()], raids: [raid()] }));
    expect(rest).toEqual([]);
    expect(head).toMatchObject({ kind: 'raid', tier: 2, at: T0 + 300_000, focus: { kind: 'thread' } });
    if (!head) throw new Error('no entry');
    expect(describeNow(head)).toEqual({ title: 'Filon → Halcyon-458', detail: 'Emrini bekliyor' });
    expect(nowSpan(head)).toEqual({ from: T0, to: T0 + 300_000 });
    expect(nowGlyph(head)).toBe('attack');
    // It asks for you, so it stands out from a fleet that is only flying (G-08).
    expect(nowTone(head)).toBe('warn');
  });

  it('while someone else fights over the same base the clock stands', () => {
    const [head] = nowEntries(input({ threads: [flight()], raids: [raid({ busy: true })] }));
    if (!head) throw new Error('no entry');
    expect(describeNow(head).detail).toBe('Başkası saldırıyor, sıra bekleniyor');
    expect(nowSpan(head)).toBeNull();
  });

  it('an enemy over your own base outranks every flight, in red, named', () => {
    const entries = nowEntries(input({ threads: [flight({ id: 'm9', overBase: undefined, arriveAt: new Date(T0 + 90_000) })],
      raids: [raid({ id: 'r2', missionId: 'm2', role: 'DEFENDER', status: 'SCOUTING' })] }));
    const head = entries[0];
    if (!head) throw new Error('no entry');
    expect(head).toMatchObject({ kind: 'raid', tier: 1 });
    expect(describeNow(head)).toEqual({ title: 'Düşman üssünü inceliyor', detail: 'Vega' });
    expect(nowTone(head)).toBe('hostile');
    expect(nowGlyph(head)).toBe('siren');
    expect(entries).toHaveLength(2);
  });

  it('a raid that is over leaves the line to the flight home', () => {
    expect(nowEntries(input({ raids: [raid({ status: 'RESOLVED' }), raid({ id: 'r3', status: 'TURNED' })] }))).toEqual([]);
  });
});
