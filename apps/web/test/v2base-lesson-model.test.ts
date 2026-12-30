import { afterEach, describe, expect, it, vi } from 'vitest';
import { LESSON_IDS, lessonSetup } from '@astera/rules/siege2d';
import { ApiError } from '../src/api/client.js';
import type { LessonsView } from '../src/api/v2Schemas.js';
import { LESSON_FACE, bestStars, firstPage, keepStars, keepWon, lentFleet, lessonAt, lessonGifts, sendWon, waitingWon, type WonFight } from '../src/v2base/lessonModel.js';
import { en } from '../src/i18n/locales/en/index.js';

const view = (...states: LessonsView['lessons'][number]['state'][]): LessonsView => ({ lessons: LESSON_IDS.map((id, k) => ({ id, state: states[k] ?? 'locked', reward: { alloy: 1, crystal: 1, gems: 2 } })) });
const all = (state: 'passed' | 'claimed') => LESSON_IDS.map(() => state);
const fight: WonFight = { plan: { tick: 0, side: 'E', places: [{ x: 3, y: 50 }] }, commands: [{ tick: 40, ships: [0], foes: [1] }, { tick: 90, capsule: 'MEND', x: 4, y: 5 }] };

afterEach(() => { localStorage.clear(); });

describe('where the key leads', () => {
  it('to the lessons until every one is won and paid, then to the week', () => {
    expect(firstPage(view('open'), 0)).toBe('LESSONS');
    expect(firstPage(view(...all('claimed').slice(1), 'passed'), 0)).toBe('LESSONS');
    expect(firstPage(view(...all('claimed')), 0)).toBe('ATTACK');
    expect(firstPage(undefined, 0)).toBe('ATTACK');
  });
  it('to the week\'s gift when that is what the key wears it for', () => {
    expect(firstPage(view('claimed', 'open'), 1)).toBe('ATTACK');
    expect(firstPage(view('passed', 'open'), 1)).toBe('LESSONS');
  });
  it('stands on a waiting reward, then on the next lesson, then on the first', () => {
    expect(lessonAt(view('claimed', 'passed', 'open'))).toBe(LESSON_IDS[1]);
    expect(lessonAt(view('claimed', 'claimed', 'open'))).toBe(LESSON_IDS[2]);
    expect(lessonAt(view(...all('claimed')))).toBe(LESSON_IDS[0]);
    expect(lessonGifts(view('passed', 'passed', 'open'))).toBe(2);
    expect(lessonGifts(undefined)).toBe(0);
  });
});

it('counts the lent ships type by type', () => {
  for (const id of LESSON_IDS) expect(lentFleet(id).reduce((n, s) => n + s.count, 0)).toBe(lessonSetup(id).fleet.length);
});

describe('a win on its way', () => {
  const lost = new ApiError('UNREACHABLE', '', 0);
  it('stays until the server has judged it, once a lesson and base, and in the order of the wins', async () => {
    keepWon('p1', 'TWO_BATTERIES', fight);
    keepWon('p1', 'TWO_BATTERIES', { ...fight, endTick: 700 });
    keepWon('p2', 'TWO_BATTERIES', fight);
    keepWon('p1', 'HAIL', fight);
    const v2PassLesson = vi.fn().mockRejectedValue(lost);
    expect(await sendWon({ v2PassLesson }, 'p1')).toEqual([]);
    expect(v2PassLesson).toHaveBeenCalledOnce();
    expect(waitingWon('p1')).toEqual(['TWO_BATTERIES', 'HAIL']);
    v2PassLesson.mockResolvedValue({});
    expect(await sendWon({ v2PassLesson }, 'p1')).toEqual([]);
    expect(v2PassLesson.mock.calls.slice(1)).toEqual([['TWO_BATTERIES', { ...fight, endTick: 700 }, expect.any(String)], ['HAIL', fight, expect.any(String)]]);
    expect(waitingWon('p1')).toEqual([]);
    expect(waitingWon('p2')).toEqual(['TWO_BATTERIES']);
  });
  it('is let go and named when the server says no, kept when it could not say', async () => {
    for (const [code, status, kept] of [['LESSON_LOST', 409, 0], ['BAD_COMMANDS', 409, 0], ['UPDATE_REQUIRED', 426, 1], ['RATE_LIMITED', 429, 1], ['INTERNAL', 500, 1]] as const) {
      localStorage.clear();
      keepWon('p1', 'HAIL', fight);
      expect(await sendWon({ v2PassLesson: vi.fn().mockRejectedValue(new ApiError(code, '', status)) }, 'p1'), code).toEqual(kept ? [] : ['HAIL']);
      expect(waitingWon('p1'), code).toHaveLength(kept);
    }
  });
  it('a broken note is no win', () => {
    localStorage.setItem('astera.v2.lessonsWon', '[{"planetId":"p1","id":"NO_SUCH"}]');
    expect(waitingWon('p1')).toEqual([]);
  });
});

it('no lesson\'s words name what to do', () => {
  const said = JSON.stringify([en.base2.lessons.items, en.base2.lessons.rule, en.base2.lessons.won]).toLowerCase();
  for (const word of ['side', 'east', 'front', 'focus', 'target', 'repair', 'tower first', 'capsule', 'easy', 'hard', 'chance']) expect(said, word).not.toContain(word);
});

describe('what a chapter shows (design audit 2026-12-30, B1)', () => {
  it('its picture is of what stands in its base or flies from it', () => {
    for (const id of LESSON_IDS) {
      const { layout, held } = lessonSetup(id);
      const there = new Set<string>([...layout.map((i) => i.type), ...held.flatMap((h) => h.ships.map((s) => s.ship))]);
      expect(LESSON_FACE[id].length, id).toBeGreaterThan(0);
      for (const type of LESSON_FACE[id]) expect(there.has(type), `${id} ${type}`).toBe(true);
    }
  });
  it('the best stars stay with the base they were won from, and a worse win takes none', () => {
    localStorage.clear();
    keepStars('p1', 'HAIL', 2);
    keepStars('p1', 'HAIL', 1);
    keepStars('p1', 'MENDERS', 0);
    keepStars('p2', 'HAIL', 3);
    expect(bestStars('p1')).toEqual({ HAIL: 2 });
    expect(bestStars('p2')).toEqual({ HAIL: 3 });
    expect(bestStars(undefined)).toEqual({});
    localStorage.setItem('astera.v2.lessonStars', '{"p1":{"HAIL":9}}');
    expect(bestStars('p1')).toEqual({});
  });
});
