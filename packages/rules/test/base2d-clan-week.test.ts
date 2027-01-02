import { describe, expect, it } from 'vitest';
import { clanTagTier } from '../src/index.js';
import {
  CLAN_LEVEL_TOP, CLAN_WEEK, cargoHold, clanGives, clanHelpTaps, clanStepNeeds, clanStepReward, clanNextGift, clanStepsFilled, clanWeekTally, clanWeekTarget, levelsOf, starterBase,
  type BaseState, type ClanDeed,
} from '../src/base2d/index.js';
import { baseProspectorHold } from '../src/index.js';
import { challengeWindow } from '../src/siege2d/index.js';

/** THE CLAN'S WEEK (owner 2026-12-26, docs/v2-buyume/faz-13-klan-haftasi.md): one pool, four steps, a level for a full week. */
const HOUR = 3_600_000, DAY = 24 * HOUR;
const { startsAt: START, endsAt: END } = challengeWindow(3);

describe('the target', () => {
  const at = (members: number, foundedAt = START - DAY): number => clanWeekTarget(members, foundedAt, { startsAt: START, endsAt: END });
  it('is 24 points a member of the week’s first moment, and never less than two members’', () => {
    expect([1, 2, 3, 4, 5].map((n) => at(n))).toEqual([48, 48, 72, 96, 120]);
    expect(at(0), 'nobody stood in it yet').toBe(48);
    expect(CLAN_WEEK.points).toEqual({ RAID: 2, PVP_WIN: 4, MINE: 1, PROBE: 1 });
    expect(CLAN_WEEK.perMember).toBe(24);
  });
  it('of a clan founded inside the week shrinks with the days that are left, and stays within reach of its last day', () => {
    expect(at(1, START)).toBe(48);
    expect(at(1, START + 1)).toBe(48);
    expect(at(1, START + DAY)).toBe(41);
    expect(at(1, START + 3.5 * DAY)).toBe(27);
    expect(at(1, END - HOUR)).toBe(7);
    // One commander's own day is worth 12.
    expect(at(1, END - HOUR)).toBeLessThanOrEqual(CLAN_WEEK.perDay);
  });
  it('is filled in four steps, each its own number of points', () => {
    expect(clanStepNeeds(48)).toEqual([12, 24, 36, 48]);
    expect(clanStepNeeds(7)).toEqual([2, 4, 6, 7]);
    for (let target = 7; target <= 120; target++) {
      const needs = clanStepNeeds(target);
      expect(new Set(needs).size).toBe(4);
      expect(needs[3]).toBe(target);
      expect(needs.map((need) => clanStepsFilled(target, need))).toEqual([1, 2, 3, 4]);
      expect(needs.map((need) => clanStepsFilled(target, need - 1))).toEqual([0, 1, 2, 3]);
    }
    expect(clanStepsFilled(48, 500)).toBe(4);
  });
});

describe('who did what', () => {
  const deed = (playerId: string, kind: ClanDeed['kind'], at: number): ClanDeed => ({ playerId, kind, at });
  const seat = (playerId: string, from = START - DAY, to: number | null = null) => ({ playerId, from, to });
  const week = { startsAt: START, endsAt: END };
  const MID = START + 18 * HOUR; // The first UTC midnight of the week.
  it('a raid is two, a real player win is four (2x), a mining flight one, a probe one', () => {
    const points = clanWeekTally([deed('a', 'RAID', START), deed('a', 'PVP_WIN', START + 1), deed('a', 'MINE', START + 2), deed('a', 'PROBE', START + 3), deed('b', 'MINE', START)], [seat('a'), seat('b')], week);
    expect([...points]).toEqual([['a', 8], ['b', 1]]);
  });
  it('at most twelve a day, by the day’s jobs’ own midnight', () => {
    const raids = (n: number, from: number): ClanDeed[] => Array.from({ length: n }, (_, i) => deed('a', 'RAID', from + i));
    expect(clanWeekTally(raids(9, START), [seat('a')], week).get('a')).toBe(12);
    expect(clanWeekTally([...raids(9, START), ...raids(2, MID)], [seat('a')], week).get('a')).toBe(16);
    // Today alone, as the screen tells it: the same count over the day.
    expect(clanWeekTally([...raids(9, START), ...raids(1, MID)], [seat('a')], { startsAt: MID, endsAt: MID + DAY }).get('a')).toBe(2);
  });
  it('only inside the week, its first moment in and its last one out', () => {
    expect(clanWeekTally([deed('a', 'RAID', START - 1), deed('a', 'RAID', END)], [seat('a')], week).get('a')).toBe(0);
    expect(clanWeekTally([deed('a', 'RAID', END - 1)], [seat('a')], week).get('a')).toBe(2);
  });
  it('only while in the clan: before joining and after leaving nothing counts, a second stay does', () => {
    const work = [1, 2, 3, 4, 5].map((d) => deed('a', 'RAID', START + d * DAY));
    expect(clanWeekTally(work, [seat('a', START + 2 * DAY)], week).get('a')).toBe(8);
    expect(clanWeekTally(work, [seat('a', START - DAY, START + 2 * DAY)], week).get('a')).toBe(2);
    expect(clanWeekTally(work, [seat('a', START - DAY, START + 2 * DAY), seat('a', START + 4 * DAY)], week).get('a')).toBe(6);
    expect(clanWeekTally(work, [], week).size).toBe(0);
  });
  it('two stays on one day are one day', () => {
    const work = Array.from({ length: 8 }, (_, i) => deed('a', 'RAID', START + i * HOUR));
    expect(clanWeekTally(work, [seat('a', START, START + 3 * HOUR), seat('a', START + 3 * HOUR)], week).get('a')).toBe(12);
  });
  it('as the week stood at a moment: what came after it is not in it', () => {
    const work = [deed('a', 'RAID', START), deed('a', 'RAID', START + DAY)];
    expect(clanWeekTally(work, [seat('a')], week, START + DAY).get('a')).toBe(2);
  });
});

describe('what a step pays', () => {
  const base = (pad: number): BaseState => {
    const { econ } = starterBase(START);
    return { ...econ, buildings: [...econ.buildings.filter((b) => b.type !== 'LAUNCH_PAD'), ...(pad > 0 ? [{ id: 'pad', type: 'LAUNCH_PAD' as const, level: pad }] : [])] };
  };
  it('a tenth of both metals the rocket carries, the last step a little more and five gems', () => {
    const hold = cargoHold(3);
    const tenth = { alloy: Math.floor(hold.ALLOY * 0.1), crystal: Math.floor(hold.CRYSTAL * 0.1), gems: 0 };
    expect([0, 1, 2, 3].map((step) => clanStepReward(step, base(3)))).toEqual([tenth, tenth, tenth, { alloy: Math.floor(hold.ALLOY * 0.15), crystal: Math.floor(hold.CRYSTAL * 0.15), gems: 5 }]);
  });
  it('a base with no pad yet is paid as one with its first', () => { expect(clanStepReward(0, base(0))).toEqual(clanStepReward(0, base(1))); });
  it.each([2, 4, 6, 8])('a full week at KM %i stays under 30 % of what a member’s own share of it brings home', (km) => {
    const pad = levelsOf('LAUNCH_PAD').filter((l) => l.km <= km).length, dock = levelsOf('MINING_DOCK').filter((l) => l.km <= km).length;
    const paid = [0, 1, 2, 3].reduce((sum, step) => { const r = clanStepReward(step, base(pad)); return sum + r.alloy + r.crystal; }, 0);
    // The member's 24 points as four days of the three jobs: four raids and eight flights. Even with a rocket that comes home less than half full.
    const hold = cargoHold(pad), earned = 4 * 0.4 * (hold.ALLOY + hold.CRYSTAL) + 8 * 2 * baseProspectorHold(dock) / 2;
    expect(paid / earned).toBeLessThan(0.3);
  });
});

describe('the ladder', () => {
  it('ten levels: one more help at every second, the tag’s colours at 3, 6 and 10', () => {
    expect(CLAN_LEVEL_TOP).toBe(10);
    expect(Array.from({ length: 10 }, (_, i) => clanHelpTaps(i + 1))).toEqual([10, 11, 11, 12, 12, 13, 13, 14, 14, 15]);
    expect(Array.from({ length: 10 }, (_, i) => clanTagTier(i + 1))).toEqual([null, null, 'BRONZE', 'BRONZE', 'BRONZE', 'SILVER', 'SILVER', 'SILVER', 'SILVER', 'GOLD']);
  });
  it('a clan with no level is on its first', () => { expect(clanHelpTaps(null)).toBe(10); });
  it('what a level gives, and the next one that gives something', () => {
    expect(clanGives(2)).toEqual({ helps: 11, tier: null });
    expect(clanGives(3)).toEqual({ helps: null, tier: 'BRONZE' });
    expect(clanGives(6)).toEqual({ helps: 13, tier: 'SILVER' });
    expect(clanGives(10)).toEqual({ helps: 15, tier: 'GOLD' });
    expect(clanGives(5)).toEqual({ helps: null, tier: null });
    expect([1, 2, 4, 6, 8, 9].map((level) => clanNextGift(level)?.level)).toEqual([2, 3, 6, 8, 10, 10]);
    expect(clanNextGift(4)).toEqual({ level: 6, helps: 13, tier: 'SILVER' });
    expect(clanNextGift(10)).toBeNull();
  });
});
