import { COLLECTOR_HOLD_HOURS, starterBase } from '@astera/rules/base2d';
import { describe, expect, it } from 'vitest';
import type { LocalAlert } from '../src/lib/localAlerts.js';
import { IDLE_AFTER_MS, foldNights, planReminders } from '../src/lib/reminders.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/** The phone's own clock, whatever zone the test runs in. */
const local = (day: number, hour: number, minute = 0): number => new Date(2026, 11, day, hour, minute).getTime();
const LEFT = local(24, 10);
const quietBase = () => {
  const doc = starterBase(LEFT);
  return { ...doc, econ: { ...doc.econ, settledAt: LEFT, collectedAt: LEFT, boostUntil: 0, buildings: doc.econ.buildings.filter((b) => b.type === 'COMMAND_CENTER') } };
};
const withRefinery = () => {
  const doc = quietBase();
  return { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'r1', type: 'ALLOY_REFINERY' as const, level: 1 }] } };
};
const plan = (over: Partial<Parameters<typeof planReminders>[0]> = {}) =>
  planReminders({ leftAt: LEFT, planetId: 'home', doc: quietBase(), jobs: [], gift: null, idleRangAt: null, ...over });
const at = (list: LocalAlert[], kind: string) => list.find((a) => a.subject === kind)?.at;

/** WHAT BRINGS A PLAYER BACK (owner 2026-12-24): set as they leave, dropped as they return, always true of their base. */
describe('planReminders', () => {
  it('says the drones are idle 45 minutes after leaving a base with nothing under way', () => {
    expect(IDLE_AFTER_MS).toBe(45 * MIN);
    expect(at(plan(), 'idle')).toBe(LEFT + 45 * MIN);
  });

  it('leaves the first hour to a job that ends in it, and says nothing of idle drones while one builds', () => {
    expect(at(plan({ jobs: [LEFT + 30 * MIN] }), 'idle')).toBeUndefined();
    expect(at(plan({ jobs: [LEFT + 3 * HOUR] }), 'idle')).toBe(LEFT + 45 * MIN);
    const doc = quietBase();
    const building = { ...doc, econ: { ...doc.econ, buildings: [{ ...doc.econ.buildings[0]!, upgradeEndsAt: LEFT + 5 * HOUR }] } };
    expect(at(plan({ doc: building }), 'idle')).toBeUndefined();
  });

  it('says it once a day: not again within 24 hours of the last one that rang', () => {
    expect(at(plan({ idleRangAt: LEFT - 5 * HOUR }), 'idle')).toBeUndefined();
    expect(at(plan({ idleRangAt: LEFT - 25 * HOUR }), 'idle')).toBe(LEFT + 45 * MIN);
    // Set on the last leave and never heard: the player came back first.
    expect(at(plan({ idleRangAt: LEFT + 10 * MIN }), 'idle')).toBe(LEFT + 45 * MIN);
  });

  it('says the refineries are full when the last one is: twelve hours after an empty one was left', () => {
    expect(at(plan({ doc: withRefinery() }), 'full')).toBe(LEFT + COLLECTOR_HOLD_HOURS * HOUR);
    expect(at(plan(), 'full')).toBeUndefined();
  });

  it('says the next gift is ready, by its day, and nothing of one already waiting', () => {
    const list = plan({ gift: { box: 2, readyAt: LEFT + 20 * HOUR } });
    expect(list.find((a) => a.subject === 'gift')).toMatchObject({ at: LEFT + 20 * HOUR, count: 2 });
    expect(at(plan({ gift: { box: 2, readyAt: LEFT - MIN } }), 'gift')).toBeUndefined();
  });

  it('calls once on the third day and once on the seventh, then no more', () => {
    const list = plan();
    expect(at(list, 'day3')).toBe(LEFT + 3 * DAY);
    expect(at(list, 'day7')).toBe(LEFT + 7 * DAY);
    expect(Math.max(...list.map((a) => a.at))).toBe(LEFT + 7 * DAY);
  });

  it('gives every reminder its own steady id, so setting it again replaces it', () => {
    const ids = (list: LocalAlert[]) => list.map((a) => a.id);
    const first = plan({ doc: withRefinery(), gift: { box: 2, readyAt: LEFT + 20 * HOUR } });
    expect(new Set(ids(first)).size).toBe(first.length);
    expect(ids(plan({ leftAt: LEFT + MIN, doc: withRefinery(), gift: { box: 2, readyAt: LEFT + 20 * HOUR } }))).toEqual(ids(first));
  });
});

const alert = (key: string, when: number, over: Partial<LocalAlert> = {}): LocalAlert => ({ id: key.length, key, category: 'build', at: when, ...over });

/** QUIET FROM 23:00 TO 08:00 on the phone's clock; what fell in it is one message at 08:00 (owner 2026-12-24). */
describe('foldNights', () => {
  it('leaves the day alone: 08:00 and 22:59 ring as they are', () => {
    const day = [alert('a', local(24, 8)), alert('b', local(24, 22, 59))];
    expect(foldNights(day)).toEqual(day);
  });

  it('moves one job of the night to 08:00 in its own words', () => {
    expect(foldNights([alert('a', local(24, 23))])).toEqual([alert('a', local(25, 8))]);
    expect(foldNights([alert('a', local(25, 3, 20))])).toEqual([alert('a', local(25, 8))]);
  });

  it('counts two or more jobs of one night in one message, and keeps two nights apart', () => {
    const folded = foldNights([alert('a', local(24, 23, 30)), alert('b', local(25, 2)), alert('c', local(25, 7, 59)), alert('d', local(26, 1))]);
    expect(folded).toHaveLength(2);
    expect(folded[0]).toMatchObject({ category: 'night', count: 3, at: local(25, 8) });
    expect(folded[1]).toMatchObject({ key: 'd', at: local(26, 8) });
  });

  it('a job speaks for the night before any reminder, and of reminders alone the gift does', () => {
    const full = alert('remind:home:full', local(25, 1), { category: 'remind', subject: 'full' });
    const gift = alert('remind:home:gift', local(25, 5), { category: 'remind', subject: 'gift', count: 2 });
    expect(foldNights([alert('a', local(25, 0)), full, gift])).toEqual([alert('a', local(25, 8))]);
    expect(foldNights([full, gift])).toEqual([{ ...gift, at: local(25, 8) }]);
  });
});
