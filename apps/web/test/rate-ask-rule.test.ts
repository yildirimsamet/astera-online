import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RaidLogEntry } from '../src/api/v2Schemas.js';
import { markAsked, newVisit, visitTaken } from '../src/lib/pushAsk.js';
import { rememberCrash } from '../src/shell/crashReport.js';
import { RATE_GAP_MS, RATE_MAX, markPaymentFailed, markRateAsked, markRateWent, rateDue, rateFigures } from '../src/v2base/rateAsk.js';

/** WHEN THE GAME MAY ASK FOR A RATING (owner 2027-01-01): right after a three-star win, never on a bad day, never twice in a row. */
const NOW = new Date(2027, 0, 5, 15, 0).getTime();
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
let id = 0;
type Result = NonNullable<RaidLogEntry['result']>;
const battle = (ago: number, result: Result | null, over: Partial<RaidLogEntry> = {}): RaidLogEntry => {
  const at = new Date(NOW - ago).toISOString();
  return { id: `r${String(id++)}`, missionId: 'm', role: 'ATTACKER', status: 'RESOLVED', planetId: 'p', opponent: 'Vega', arrivesAt: at, orbitExpiresAt: at, busy: false, aborted: null, result, resolvedAt: at, ...over };
};
const LOOT = { ALLOY: 1_000, CRYSTAL: 500, DEUTERIUM: 10 };
const won = (ago: number, stars = 3, more: Partial<Result> = {}) => battle(ago, { stars, percent: 100, loot: LOOT, ...more });
/** Three wins over two days, the newest a minute ago with all three stars. */
const good = () => [won(MIN), won(5 * HOUR, 1), won(2 * DAY, 2)];

beforeEach(() => { localStorage.clear(); newVisit(); });
afterEach(() => { localStorage.clear(); newVisit(); });

describe('the moment', () => {
  it('is a three-star win just fought, by a commander who has won before and played on another day', () => {
    expect(rateDue(good(), NOW)).toBe(true);
    expect(rateDue([...good()].reverse(), NOW)).toBe(true);
  });
  it('is no smaller win, no old one, and none the fleet fought alone', () => {
    expect(rateDue([won(MIN, 2), won(5 * HOUR), won(2 * DAY)], NOW)).toBe(false);
    expect(rateDue([won(16 * MIN), won(5 * HOUR), won(2 * DAY)], NOW)).toBe(false);
    expect(rateDue([won(MIN, 3, { auto: true }), won(5 * HOUR), won(2 * DAY)], NOW)).toBe(false);
    expect(rateDue([], NOW)).toBe(false);
  });
  it('waits for the third win and for the second day', () => {
    expect(rateDue([won(MIN), won(2 * DAY)], NOW)).toBe(false);
    expect(rateDue([won(MIN), won(HOUR), won(2 * HOUR)], NOW)).toBe(false);
  });
  it('takes a full log as time enough: it no longer reaches back to another day', () => {
    expect(rateDue(Array.from({ length: 20 }, (_, i) => won((i + 1) * MIN)), NOW)).toBe(true);
  });
  it('is over once the base has been raided since; a fleet turned home changes nothing', () => {
    expect(rateDue([battle(0, { stars: 0 }, { role: 'DEFENDER' }), ...good()], NOW)).toBe(false);
    expect(rateDue([battle(0, null, { status: 'TURNED', aborted: 'RECALLED' }), ...good()], NOW)).toBe(true);
  });
});

describe('a bad day', () => {
  it('is one with a lost attack in it; yesterday\'s loss is forgotten', () => {
    expect(rateDue([...good(), battle(2 * HOUR, { stars: 0 })], NOW)).toBe(false);
    expect(rateDue([...good(), battle(20 * HOUR, { stars: 0 })], NOW)).toBe(true);
  });
  it('is one a payment failed on', () => {
    markPaymentFailed(NOW - 2 * HOUR);
    expect(rateDue(good(), NOW)).toBe(false);
    markPaymentFailed(NOW - 20 * HOUR);
    expect(rateDue(good(), NOW)).toBe(true);
  });
  it('lasts a week after a crash', () => {
    const crash = (ago: number) => { rememberCrash({ at: new Date(NOW - ago).toISOString(), message: 'x', stack: null, componentStack: null, agent: null, viewport: null }); };
    crash(8 * DAY);
    expect(rateDue(good(), NOW)).toBe(true);
    crash(6 * DAY);
    expect(rateDue(good(), NOW)).toBe(false);
  });
});

describe('how often', () => {
  it('leaves two months between two questions and stops after the third', () => {
    let now = NOW;
    const log = () => good().map((e) => ({ ...e, resolvedAt: new Date(Date.parse(e.resolvedAt) + now - NOW).toISOString() }));
    for (let n = 0; n < RATE_MAX; n++) {
      expect(rateDue(log(), now), String(n)).toBe(true);
      markRateAsked(now);
      newVisit();
      now += RATE_GAP_MS - HOUR;
      expect(rateDue(log(), now), String(n)).toBe(false);
      now += HOUR;
    }
    expect(rateDue(log(), now)).toBe(false);
  });
  it('never asks again once the player went to the store', () => {
    markRateAsked(NOW);
    markRateWent();
    newVisit();
    const later = NOW + 2 * RATE_GAP_MS;
    expect(rateDue(good().map((e) => ({ ...e, resolvedAt: new Date(Date.parse(e.resolvedAt) + later - NOW).toISOString() })), later)).toBe(false);
  });
  it('shares the visit with the question about alerts: one of the two, whichever came first', () => {
    markAsked('job');
    expect(rateDue(good(), NOW)).toBe(false);
    newVisit();
    markRateAsked(NOW);
    expect(visitTaken()).toBe(true);
  });
  it('a broken store does not stop the question', () => {
    localStorage.setItem('astera:rate-ask:v1', '{not json');
    localStorage.setItem('astera:payment-failed', 'soon');
    expect(rateDue(good(), NOW)).toBe(true);
  });
});

it('tells the commander their own wins and what those brought home', () => {
  expect(rateFigures([...good(), battle(HOUR, { stars: 0, loot: LOOT }), battle(HOUR, { stars: 3, loot: LOOT }, { role: 'DEFENDER' }), battle(DAY, { won: true, loot: LOOT })])).toEqual({ wins: 4, loot: 4 * 1_510 });
});
