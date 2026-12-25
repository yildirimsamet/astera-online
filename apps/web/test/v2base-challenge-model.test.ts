import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHALLENGE_IDS, challengeFleet, challengeOf, challengeSetup } from '@astera/rules/siege2d';
import { SHIPS, housingOf } from '@astera/rules/base2d';
import type { ChallengeLine, ChallengeView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { attackLock, attacksLeft, moreFit, pickWith, practiceLock, rankingOf, readPick, rewardOf, roomTaken, scoreClock, tickClock, writePick } from '../src/v2base/challengeModel.js';

/** The weekly challenge's screen as plain figures (C3 item 3): what fits, what may be pressed and why not, and who stands where. */
const setup = challengeOf(1);
const [first, second] = setup.ships.map((s) => s.ship);
if (!first || !second) throw new Error('the first base offers two ships or more');
const view = (over: Partial<ChallengeView> = {}): ChallengeView => ({
  week: 1, startsAt: '2026-12-21T06:00:00.000Z', endsAt: '2026-12-28T06:00:00.000Z', setup, attacks: { used: 1, max: 3 }, open: null, mine: null, top: [], champions: [], rewards: [], ...over,
});
const line = (rank: number, name = `Commander ${String(rank)}`): ChallengeLine => ({ rank, playerId: `p${String(rank)}`, name, stars: 3, percent: 100, ticks: 3000 + rank });

describe('the fleet on loan', () => {
  it('takes room by each ship\'s own size', () => {
    expect(roomTaken({})).toBe(0);
    expect(roomTaken({ [first]: 2, [second]: 1 })).toBe(2 * SHIPS[first].housing + SHIPS[second].housing);
  });
  it.each(CHALLENGE_IDS)('%s: a plus stops at the room and never makes a fleet the server refuses', (id) => {
    const base = challengeSetup(id);
    for (const { ship } of base.ships) {
      const most = Math.floor(base.room / SHIPS[ship].housing);
      expect(moreFit(base, {}, ship)).toBe(most);
      const full = pickWith(base, {}, ship, 99);
      expect(full).toEqual({ [ship]: most });
      expect(moreFit(base, full, ship)).toBe(0);
      expect(challengeFleet(base, full).ok).toBe(true);
    }
  });
  it('a minus stops at none, and leaves no empty entry behind', () => {
    expect(pickWith(setup, { [first]: 2 }, first, 1)).toEqual({ [first]: 1 });
    expect(pickWith(setup, { [first]: 2, [second]: 1 }, first, 0)).toEqual({ [second]: 1 });
    expect(pickWith(setup, {}, first, -1)).toEqual({});
  });
  it('what one ship takes the others no longer have', () => {
    const full = pickWith(setup, {}, first, 99);
    expect(moreFit(setup, full, second)).toBe(Math.floor((setup.room - housingOf(full)) / SHIPS[second].housing));
  });
});

describe('the fleet this phone remembers', () => {
  beforeEach(() => { localStorage.clear(); });
  it('is the last one of this week', () => {
    writePick(1, { [first]: 3 });
    expect(readPick(1, setup)).toEqual({ [first]: 3 });
    expect(readPick(2, challengeOf(2))).toEqual({});
  });
  it('is dropped when the setup no longer takes it, or when it is broken', () => {
    writePick(1, { [first]: 60 });
    expect(readPick(1, setup)).toEqual({});
    const other = challengeSetup('SWARM_NEST').ships.map((s) => s.ship).find((s) => !setup.ships.some((o) => o.ship === s));
    if (other) { writePick(1, { [other]: 1 }); expect(readPick(1, setup)).toEqual({}); }
    localStorage.setItem('astera.v2.challengeFleet', '{"week":1,"pick":{"SWARM":"many"}}');
    expect(readPick(1, setup)).toEqual({});
    localStorage.setItem('astera.v2.challengeFleet', 'not json');
    expect(readPick(1, setup)).toEqual({});
  });
  it('a phone that keeps nothing only starts empty', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(() => { writePick(1, { [first]: 1 }); }).not.toThrow();
    expect(readPick(1, setup)).toEqual({});
    get.mockRestore();
    set.mockRestore();
  });
});

describe('what may be pressed', () => {
  const pick = { [first]: 1 };
  it('an empty fleet locks both', () => {
    expect(practiceLock({})).toBe('EMPTY');
    expect(attackLock(view(), {})).toBe('EMPTY');
    expect(practiceLock(pick)).toBeNull();
    expect(attackLock(view(), pick)).toBeNull();
  });
  it('no attack left locks the attack alone, and is said before the empty fleet', () => {
    const spent = view({ attacks: { used: 3, max: 3 } });
    expect(attacksLeft(spent)).toBe(0);
    expect(attackLock(spent, pick)).toBe('SPENT');
    expect(attackLock(spent, {})).toBe('SPENT');
    expect(practiceLock(pick)).toBeNull();
  });
  it('counts what is left, never under none', () => {
    expect(attacksLeft(view())).toBe(2);
    expect(attacksLeft(view({ attacks: { used: 4, max: 3 } }))).toBe(0);
  });
});

describe('a reward that waits', () => {
  it('is the newest week\'s first, with how long ago it was', () => {
    expect(rewardOf(view())).toBeNull();
    const rewards = [{ week: 6, rank: 9, stars: 2, gems: 10 }, { week: 8, rank: 2, stars: 3, gems: 40 }];
    expect(rewardOf(view({ week: 9, rewards }))).toEqual({ week: 8, rank: 2, stars: 3, gems: 40, weeksAgo: 1 });
    expect(rewardOf(view({ week: 9, rewards: rewards.slice(0, 1) }))).toMatchObject({ week: 6, weeksAgo: 3 });
  });
});

describe('the list', () => {
  const mine = { rank: 73, stars: 1, percent: 55, ticks: 2700 };
  it('marks my own row in it, and pins nothing', () => {
    const { rows, pinned } = rankingOf([line(1), line(2), line(3)], { ...mine, rank: 2 });
    expect(rows.map((r) => r.self)).toEqual([false, true, false]);
    expect(pinned).toBeNull();
  });
  it('pins my place under it when I am not in it', () => {
    const { rows, pinned } = rankingOf(Array.from({ length: 50 }, (_, i) => line(i + 1)), mine);
    expect(rows).toHaveLength(50);
    expect(rows.some((r) => r.self)).toBe(false);
    expect(pinned).toEqual(mine);
  });
  it('knows nobody as me before my first attack', () => {
    expect(rankingOf([line(1)], null)).toEqual({ rows: [{ ...line(1), self: false }], pinned: null });
  });
});

it('says a battle\'s time in minutes and seconds, thirty ticks to a second', () => {
  expect([0, 29, 30, 59 * 30, 60 * 30, 130 * 30, 180 * 30].map(tickClock)).toEqual(['0:00', '0:00', '0:01', '0:59', '1:00', '2:10', '3:00']);
});

describe('a ranking\'s time', () => {
  afterEach(async () => { await i18n.changeLanguage('en'); });
  it('goes on to the hundredth, so that no two times of a second read the same', () => {
    expect([0, 1, 29, 30, 3617, 5400].map(scoreClock)).toEqual(['0:00.00', '0:00.03', '0:00.96', '0:01.00', '2:00.56', '3:00.00']);
    expect(new Set(Array.from({ length: 30 }, (_, tick) => scoreClock(3600 + tick))).size).toBe(30);
  });
  it('writes the comma where the language does', async () => {
    await i18n.changeLanguage('tr');
    expect(scoreClock(3617)).toBe('2:00,56');
  });
});
