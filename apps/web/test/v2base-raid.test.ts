import { describe, expect, it } from 'vitest';
import { settleDoc, starterBase, shipMaxHp, type BaseDoc } from '@astera/rules/base2d';
import { raidViewSchema, raidTargetsSchema, type RaidView } from '../src/api/v2Schemas.js';
import { incomingAlarm, myRaid, nextRefresh, raidStatus, readyShips } from '../src/v2base/raidModel.js';

/**
 * v2 STEP 4.6 (notebook §10.7). A raid flies, waits in orbit, is fought, and flies home; the phone
 * shows each leg's clock from the server's times and asks the server again the moment one ends.
 * A defender sees a fleet coming but not what is in it.
 */
const T0 = Date.UTC(2026, 11, 2, 12);
const iso = (ms: number) => new Date(ms).toISOString();
function raid(over: Partial<RaidView> = {}): RaidView {
  return { id: '00000000-0000-4000-8000-000000000001', role: 'ATTACKER', status: 'IN_FLIGHT', flightSec: 180,
    launchedAt: iso(T0), arrivesAt: iso(T0 + 180_000), orbitExpiresAt: null, returnArrivesAt: null, aborted: null, result: null,
    fleet: [{ ship: 'SWARM', level: 1, hpLost: 0 }], ...over };
}

describe('v2 raid wire', () => {
  it('reads a raid and the target list as the server sends them, and refuses a stranger status', () => {
    expect(raidViewSchema.parse(raid())).toMatchObject({ status: 'IN_FLIGHT', flightSec: 180 });
    expect(raidViewSchema.parse({ ...raid(), role: 'DEFENDER', fleet: undefined }).fleet).toBeUndefined();
    expect(() => raidViewSchema.parse({ ...raid(), status: 'LOST' })).toThrow();
    expect(raidTargetsSchema.parse([{ id: 'a', name: 'Vega', km: 2, trophies: 40, flightSec: 60 }])).toHaveLength(1);
  });
});

describe('v2 raid status', () => {
  it('times each leg from the server: flight, orbit, the flight home', () => {
    expect(raidStatus(raid(), T0 + 60_000)).toMatchObject({ phase: 'FLYING', endsAt: T0 + 180_000, totalMs: 180_000, canAbort: true, canAttack: false });
    const orbit = raid({ status: 'ORBIT_READY', orbitExpiresAt: iso(T0 + 780_000) });
    expect(raidStatus(orbit, T0 + 200_000)).toMatchObject({ phase: 'ORBIT', endsAt: T0 + 780_000, canAbort: true, canAttack: true });
    const home = raid({ status: 'RETURNING', returnArrivesAt: iso(T0 + 900_000) });
    expect(raidStatus(home, T0 + 800_000)).toMatchObject({ phase: 'RETURNING', endsAt: T0 + 900_000, canAbort: false });
  });

  it('never lets the defender turn the raid back or attack', () => {
    const theirs = raid({ role: 'DEFENDER', status: 'ORBIT_READY', orbitExpiresAt: iso(T0 + 780_000) });
    expect(raidStatus(theirs, T0 + 200_000)).toMatchObject({ canAbort: false, canAttack: false });
  });

  it('marks a leg whose clock has run out as due, so the phone asks again', () => {
    expect(raidStatus(raid(), T0 + 181_000).due).toBe(true);
    expect(raidStatus(raid(), T0 + 1_000).due).toBe(false);
  });

  it('asks again at the soonest end among the raids, and not for one already due', () => {
    const later = raid({ id: 'b', status: 'RETURNING', returnArrivesAt: iso(T0 + 900_000) });
    expect(nextRefresh([raid(), later], T0)).toBe(T0 + 180_000);
    expect(nextRefresh([raid(), later], T0 + 200_000)).toBe(T0 + 900_000);
    expect(nextRefresh([], T0)).toBeNull();
  });

  it('picks the own open raid and the first fleet coming in', () => {
    const done = raid({ id: 'd', status: 'COMPLETED' });
    const theirs = raid({ id: 'x', role: 'DEFENDER', status: 'IN_FLIGHT', arrivesAt: iso(T0 + 60_000) });
    expect(myRaid([done, theirs])).toBeNull();
    expect(myRaid([done, raid()])?.id).toBe(raid().id);
    expect(incomingAlarm([raid(), theirs], T0)).toMatchObject({ id: 'x', phase: 'FLYING', endsAt: T0 + 60_000 });
    expect(incomingAlarm([raid({ role: 'DEFENDER', status: 'RETURNING' })], T0)).toBeNull();
  });
});

describe('v2 ships that can fly', () => {
  it('counts each type in the army that can still fight, not the badly wounded', () => {
    const d = settleDoc(starterBase(T0), T0);
    const doc: BaseDoc = { ...d, army: [
      { ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: shipMaxHp('SWARM', 1) },
      { ship: 'SNIPER', level: 1, hpLost: 1 },
    ] };
    expect(readyShips(doc)).toEqual({ SWARM: 1, SNIPER: 1 });
  });
});
