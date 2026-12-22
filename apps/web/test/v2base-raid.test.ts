import { describe, expect, it } from 'vitest';
import { raidViewSchema, type RaidView } from '../src/api/v2Schemas.js';
import { RAID_READS, baseAlarm, layoutLocked, myRaids, nextRefresh, overMe, raidStatus, unfinishedRaid } from '../src/v2base/raidModel.js';
import { keys } from '../src/api/keys.js';
import { refusalKey } from '../src/v2base/names.js';
import i18n from '../src/i18n/index.js';

/**
 * A RAID OVER ITS TARGET, ON THE PHONE (owner 2026-12-03; notebook §11 G2/G5). The flights are the galaxy's own; a
 * raid is here from the fleet's arrival: it waits in orbit, is fought, or goes home. While someone else fights over
 * the same base its clock stands still.
 */
const T0 = Date.UTC(2026, 11, 3, 12);
const iso = (ms: number) => new Date(ms).toISOString();
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
function raid(over: Partial<RaidView> = {}): RaidView {
  return { id: uuid(1), missionId: uuid(51), role: 'ATTACKER', status: 'ORBIT_READY', planetId: uuid(91), opponent: 'Vega',
    arrivesAt: iso(T0), orbitExpiresAt: iso(T0 + 300_000), busy: false, aborted: null, result: null,
    fleet: [{ ship: 'SWARM', level: 1, hpLost: 0 }], ...over };
}

describe('v2 raid wire', () => {
  it('reads a raid as the server sends it, and refuses a stranger status', () => {
    expect(raidViewSchema.parse(raid())).toMatchObject({ status: 'ORBIT_READY', planetId: uuid(91) });
    expect(raidViewSchema.parse({ ...raid(), role: 'DEFENDER', fleet: undefined }).fleet).toBeUndefined();
    expect(() => raidViewSchema.parse({ ...raid(), status: 'IN_FLIGHT' })).toThrow();
  });
});

describe('v2 raid status', () => {
  it('counts the orbit down and lets its commander attack or turn back', () => {
    expect(raidStatus(raid(), T0 + 60_000)).toMatchObject({ phase: 'ORBIT', endsAt: T0 + 300_000, totalMs: 300_000, waiting: false, canAbort: true, canAttack: true, due: false });
    expect(raidStatus(raid(), T0 + 301_000).due).toBe(true);
  });

  it('stands still while someone else fights over the same base: no clock, no attack, still free to leave', () => {
    expect(raidStatus(raid({ busy: true }), T0 + 400_000)).toMatchObject({ phase: 'ORBIT', endsAt: null, waiting: true, canAttack: false, canAbort: true, due: false });
  });

  it('a scout or a battle has no orbit clock; once fought or turned it is done', () => {
    expect(raidStatus(raid({ status: 'SCOUTING' }), T0)).toMatchObject({ phase: 'SCOUTING', endsAt: null, canAbort: true, canAttack: false });
    expect(raidStatus(raid({ status: 'ACTIVE' }), T0)).toMatchObject({ phase: 'FIGHTING', canAbort: false });
    expect(raidStatus(raid({ status: 'RESOLVED' }), T0).phase).toBe('DONE');
    expect(raidStatus(raid({ status: 'TURNED' }), T0).phase).toBe('DONE');
  });

  it('never lets the defender turn the raid back or attack', () => {
    expect(raidStatus(raid({ role: 'DEFENDER' }), T0)).toMatchObject({ canAbort: false, canAttack: false });
  });

  it('asks again at the soonest end among the raids, and not for one already due', () => {
    const later = raid({ id: uuid(2), orbitExpiresAt: iso(T0 + 900_000) });
    expect(nextRefresh([raid(), later], T0)).toBe(T0 + 300_000);
    expect(nextRefresh([raid(), later], T0 + 400_000)).toBe(T0 + 900_000);
    expect(nextRefresh([raid({ busy: true })], T0)).toBeNull();
    expect(nextRefresh([], T0)).toBeNull();
  });

  it('lists the commander’s own fleets over targets, the one that must leave first in front', () => {
    const later = raid({ id: uuid(2), orbitExpiresAt: iso(T0 + 900_000) });
    const fought = raid({ id: uuid(3), status: 'RESOLVED' });
    const theirs = raid({ id: uuid(4), role: 'DEFENDER' });
    expect(myRaids([later, fought, theirs, raid()]).map((r) => r.id)).toEqual([uuid(1), uuid(2)]);
  });

  it('a raid turned back or fought re-reads the fleet flying home, so the galaxy and the base draw it at once (A)', () => {
    expect(RAID_READS).toEqual(expect.arrayContaining([keys.v2Raids, keys.v2Base, keys.pending, keys.v2RaidLog, keys.rewards]));
  });

  it('a page that dropped mid-raid finds its own scout or battle again, unless it closed that one itself (A)', () => {
    const scouting = raid({ id: uuid(2), status: 'SCOUTING' });
    const fighting = raid({ id: uuid(3), status: 'ACTIVE' });
    expect(unfinishedRaid([raid(), raid({ id: uuid(4), role: 'DEFENDER', status: 'ACTIVE' })], new Set())).toBeNull();
    expect(unfinishedRaid([raid(), scouting], new Set())?.id).toBe(uuid(2));
    expect(unfinishedRaid([scouting, fighting], new Set())?.id, 'a battle first').toBe(uuid(3));
    expect(unfinishedRaid([fighting], new Set([uuid(3)])), 'closed here, the list not yet fresh').toBeNull();
  });

  it('the worst thing over the base comes first: a battle, then a scout, then a fleet in orbit', () => {
    const orbit = raid({ id: uuid(1), role: 'DEFENDER' });
    const battle = raid({ id: uuid(2), role: 'DEFENDER', status: 'ACTIVE' });
    expect(overMe([orbit, battle, raid({ id: uuid(5) })])?.id).toBe(uuid(2));
    expect(overMe([raid()])).toBeNull();
  });

  it('the base’s siren: what is over it, else the soonest fleet flying at it', () => {
    const coming = [{ arriveAt: T0 + 90_000 }, { arriveAt: T0 + 30_000 }, { arriveAt: T0 - 5_000 }];
    expect(baseAlarm([raid({ role: 'DEFENDER' })], coming, T0)).toEqual({ phase: 'ORBIT', endsAt: T0 + 300_000, raidId: uuid(1) });
    expect(baseAlarm([], coming, T0)).toEqual({ phase: 'FLYING', endsAt: T0 + 30_000, raidId: null });
    expect(baseAlarm([], [], T0)).toBeNull();
  });
});

/** Owner 2026-12-03: an enemy in orbit locks the layout (upgrade, collect and spend stay free); the base says why. */
describe('v2 layout lock', () => {
  it('holds while an enemy is in orbit, scouting or fighting, and not for your own raids or one that is over', () => {
    expect(layoutLocked([raid({ role: 'DEFENDER' })])).toBe(true);
    expect(layoutLocked([raid({ role: 'DEFENDER', status: 'ACTIVE' })])).toBe(true);
    expect(layoutLocked([raid()])).toBe(false);
    expect(layoutLocked([raid({ role: 'DEFENDER', status: 'TURNED' })])).toBe(false);
  });

  it('the server’s refusals read as lines of their own', async () => {
    await i18n.changeLanguage('tr');
    expect(refusalKey('ENEMY_IN_ORBIT')).toBe('ENEMY_IN_ORBIT');
    expect(refusalKey('UNDER_ATTACK')).toBe('UNDER_ATTACK');
    expect(i18n.t('base2.refuse.ENEMY_IN_ORBIT')).toBe('Düşman filosu yörüngende: yerleşim değişemez');
  });
});

