import { describe, expect, it } from 'vitest';
import type { ArmyShip } from '@astera/rules/base2d';
import type { PendingThread } from '../src/api/schemas.js';
import type { RaidView } from '../src/api/v2Schemas.js';
import { rocketPlace } from '../src/galaxy/cargoRocket.js';
import { rocketHome, rocketRefusal } from '../src/v2base/rocketHome.js';
import { arrivalAt, newArrivals, ARRIVAL_S, ARRIVAL_STAGGER_S, ARRIVAL_FROM } from '../src/v2base/parkedModel.js';
import { parkedShips } from '../src/v2base/parkedModel.js';
import type { SceneItem } from '../src/v2base/baseView.js';

/**
 * THE CARGO ROCKET AT HOME (owner 2026-12-04 L10, C4). One rule for where it is, mirroring the server's `assertRocketHome`:
 * no pad, away (out or over a target), riding home on the return, or home.
 */
const NOW = Date.UTC(2026, 11, 5, 12);
const iso = (ms: number): string => new Date(ms).toISOString();
const raid = (over: Partial<RaidView> = {}): RaidView => ({
  id: 'r', missionId: 'm', role: 'ATTACKER', status: 'ORBIT_READY', planetId: 'p', opponent: 'Vega',
  arrivesAt: iso(NOW - 600_000), orbitExpiresAt: iso(NOW), busy: false, aborted: null, result: null, ...over,
});
const done = (homeAt: number, status: RaidView['status'] = 'RESOLVED'): RaidView => raid({ status, result: { homeAt: iso(homeAt) } });

/** Owner 2026-12-08 (chat, C9): "Savaş kapsülü filom ile yola çıkıyor ama aynı zamanda evde görünüyor". */
describe('the rocket is where the galaxy draws it: with our flights before the raid row exists', () => {
  const flight = (over: Partial<PendingThread> = {}): PendingThread => ({
    kind: 'fleet', targetName: 'Vega', minutesRemaining: 5, arriveAt: new Date(NOW + 300_000), leg: 'outbound', fleet: { SWARM: 3 }, ...over,
  });
  it('a raid flying out, not there yet, has it: away', () => {
    expect(rocketHome(true, [], NOW, [flight()])).toEqual({ kind: 'AWAY' });
  });
  it('a raid called back before it got there brings it home: returning, at its landing', () => {
    expect(rocketHome(true, [], NOW, [flight({ leg: 'return', arriveAt: new Date(NOW + 7_000) })])).toEqual({ kind: 'RETURNING', homeAt: NOW + 7_000 });
  });
  it('the later of a flight home and a raid\'s homeAt', () => {
    expect(rocketHome(true, [done(NOW + 9_000)], NOW, [flight({ leg: 'return', arriveAt: new Date(NOW + 7_000) })])).toEqual({ kind: 'RETURNING', homeAt: NOW + 9_000 });
  });
  it('flights that carry no rocket in the galaxy leave it home: probes, transfers, clan support, foes coming in', () => {
    const others = [flight({ kind: 'probe' }), flight({ kind: 'transfer' }), flight({ clanSupport: true }), flight({ kind: 'incoming' })];
    expect(rocketHome(true, [], NOW, others)).toEqual({ kind: 'HOME' });
    for (const f of others) expect(rocketPlace(f, true)).toBeNull();
    expect(rocketPlace(flight(), true)).not.toBeNull();
  });
  it('no pad still beats everything', () => { expect(rocketHome(false, [], NOW, [flight()])).toEqual({ kind: 'NO_PAD' }); });
});

describe('where the rocket is', () => {
  it('no pad: no rocket', () => { expect(rocketHome(false, [], NOW)).toEqual({ kind: 'NO_PAD' }); });
  it('no pad beats a raid that is out', () => { expect(rocketHome(false, [raid()], NOW)).toEqual({ kind: 'NO_PAD' }); });
  it('nothing out: home', () => { expect(rocketHome(true, [], NOW)).toEqual({ kind: 'HOME' }); });
  it('a raid of ours not resolved or turned is away', () => {
    for (const status of ['ORBIT_READY', 'SCOUTING', 'ACTIVE'] as const) expect(rocketHome(true, [raid({ status })], NOW), status).toEqual({ kind: 'AWAY' });
  });
  it('a raid against us does not take our rocket', () => { expect(rocketHome(true, [raid({ role: 'DEFENDER' })], NOW)).toEqual({ kind: 'HOME' }); });
  it('a resolved raid still flying home is returning, with its homeAt', () => {
    expect(rocketHome(true, [done(NOW + 5_000)], NOW)).toEqual({ kind: 'RETURNING', homeAt: NOW + 5_000 });
  });
  it('two returning raids: the later homeAt', () => {
    expect(rocketHome(true, [done(NOW + 5_000), done(NOW + 9_000)], NOW)).toEqual({ kind: 'RETURNING', homeAt: NOW + 9_000 });
  });
  /** Owner 2026-12-29: with every ship lost the rocket still flies home. The base asks for a new fleet meanwhile (`nextGoal`). */
  it('says when it rides home alone, whichever is read first: the flight or the raid', () => {
    const lost = (survivors: ArmyShip[]) => raid({ status: 'RESOLVED', result: { homeAt: iso(NOW + 5_000), survivors } });
    const flight = (fleet: PendingThread['fleet']): PendingThread => ({ kind: 'fleet', targetName: 'Vega', minutesRemaining: 1, arriveAt: new Date(NOW + 5_000), leg: 'return', fleet });
    const alone = { kind: 'RETURNING', homeAt: NOW + 5_000, alone: true };
    expect(rocketHome(true, [lost([])], NOW)).toEqual(alone);
    expect(rocketHome(true, [], NOW, [flight({})])).toEqual(alone);
    expect(rocketHome(true, [lost([])], NOW, [flight({})])).toEqual(alone);
    expect(rocketHome(true, [lost([{ ship: 'SWARM', level: 1, hpLost: 0 }])], NOW, [flight({ SWARM: 1 })])).toEqual({ kind: 'RETURNING', homeAt: NOW + 5_000 });
    // An earlier raid's row, long home, says nothing of the one flying now.
    expect(rocketHome(true, [done(NOW - 9_000), lost([])], NOW, [flight({})])).toEqual(alone);
  });
  it('a turned raid still flying home is returning too', () => {
    expect(rocketHome(true, [done(NOW + 3_000, 'TURNED')], NOW)).toEqual({ kind: 'RETURNING', homeAt: NOW + 3_000 });
  });
  it('a turned raid with no homeAt is home', () => { expect(rocketHome(true, [raid({ status: 'TURNED' })], NOW)).toEqual({ kind: 'HOME' }); });
  it('a resolved raid whose homeAt has passed is home', () => { expect(rocketHome(true, [done(NOW - 1)], NOW)).toEqual({ kind: 'HOME' }); });
  it('away beats returning', () => {
    expect(rocketHome(true, [done(NOW + 5_000), raid({ status: 'ACTIVE' })], NOW)).toEqual({ kind: 'AWAY' });
  });
});

describe('what the launch sheet refuses for the rocket', () => {
  it('names no pad, a rocket away or still riding home, and nothing when it is home', () => {
    expect(rocketRefusal({ kind: 'NO_PAD' })).toBe('NO_PAD');
    expect(rocketRefusal({ kind: 'AWAY' })).toBe('CAPSULE_AWAY');
    expect(rocketRefusal({ kind: 'RETURNING', homeAt: 1 })).toBe('CAPSULE_AWAY');
    expect(rocketRefusal({ kind: 'HOME' })).toBeNull();
  });
});

const hangar = (id: string): SceneItem => ({ id, kind: 'BUILDING', type: 'FLEET_HANGAR', node: 'n', level: 1, x: 0, y: 10, w: 4, h: 4, span: 4, wx: -20, wz: -10, yaw: 0 });

describe('the returning fleet flies in', () => {
  it('starts out in the sky, ends on its circle, and gets there with ease-out', () => {
    const from = { x: 10, z: -10 }, to = { x: 0, z: 0 };
    expect(arrivalAt(from, to, 0)).toMatchObject({ x: 10, z: -10, up: 4 });
    expect(arrivalAt(from, to, 1)).toMatchObject({ x: 0, z: 0, up: 0, yaw: 0 });
    let last = -1;
    for (let t = 0; t <= 1.0001; t += 0.05) { const a = arrivalAt(from, to, Math.min(1, t)); const d = 10 - a.x; expect(d).toBeGreaterThanOrEqual(last - 1e-9); last = d; }
    expect(arrivalAt(from, to, 0.5).x).toBeLessThan(5);
  });

  it('flies high until the last 0.4 s, then sinks', () => {
    const from = { x: 10, z: -10 }, to = { x: 0, z: 0 };
    expect(arrivalAt(from, to, 0.5).up).toBe(4);
    const settle = 1 - 0.4 / ARRIVAL_S;
    expect(arrivalAt(from, to, settle - 0.01).up).toBe(4);
    expect(arrivalAt(from, to, (settle + 1) / 2).up).toBeLessThan(4);
    expect(arrivalAt(from, to, (settle + 1) / 2).up).toBeGreaterThan(0);
  });

  it('points its nose along the path, then turns to the parked facing', () => {
    const from = { x: 10, z: -10 }, to = { x: 0, z: 0 };
    expect(arrivalAt(from, to, 0.3).yaw).toBeCloseTo(Math.atan2(-10, 10), 9);
    expect(arrivalAt(from, to, 1).yaw).toBeCloseTo(0, 9);
  });

  it('timing: 2.6 s each, 0.12 s apart, 18 units out toward the top-right', () => {
    expect(ARRIVAL_S).toBe(2.6);
    expect(ARRIVAL_STAGGER_S).toBe(0.12);
    expect(ARRIVAL_FROM.x).toBeCloseTo(18 / Math.SQRT2, 9);
    expect(ARRIVAL_FROM.z).toBeCloseTo(-18 / Math.SQRT2, 9);
  });

  it('keys every parked ship by its hangar and its place on it', () => {
    const parked = parkedShips([hangar('a'), hangar('b')], [{ ship: 'SWARM' }, { ship: 'SWARM' }, { ship: 'SWARM' }, { ship: 'SWARM' }], { used: 8, cap: 8 });
    expect(parked.map((p) => p.key)).toEqual(['a:0', 'b:0', 'a:1', 'b:1']);
  });

  it('only a ship not seen before arrives, and never on the first look', () => {
    const parked = parkedShips([hangar('a')], [{ ship: 'SWARM' }, { ship: 'SWARM' }], { used: 4, cap: 4 });
    expect(newArrivals(null, parked)).toEqual([]);
    expect(newArrivals(new Set(['a:0']), parked).map((p) => p.key)).toEqual(['a:1']);
    expect(newArrivals(new Set(['a:0', 'a:1']), parked)).toEqual([]);
  });
});
