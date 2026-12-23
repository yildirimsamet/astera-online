import { WELCOME_WEEK, welcomeBox } from '@astera/rules';
import { describe, expect, it } from 'vitest';
import { featuredSkin, welcomeBoard, welcomeSkins } from '../src/screens/welcomeBoard.js';

/**
 * NEW COMMANDER 7 DAYS AS ONE BOARD (owner 2026-11-18; updated 2026-11-23). Every box has its place:
 * the opened ones, the one to open now or its wait, and the ones still ahead with their fixed
 * escalating rewards, deuterium on boxes 4–7, and cosmetics on boxes 3 and 7.
 */
const NOW = Date.UTC(2026, 10, 18, 12);
const HOUR = 3_600_000;
const state = (over: Partial<{ opened: number; box: number | null; readyAt: Date | null; preview: { alloy: number; crystal: number; deuterium?: number; cosmeticId?: string } | null }> = {}) => ({
  opened: 2, box: 3, readyAt: new Date(NOW - 1000), preview: welcomeBox(3), ...over,
});

describe('the welcome board', () => {
  it('is not there without a week', () => {
    expect(welcomeBoard(null, NOW)).toBeNull();
    expect(welcomeBoard(undefined, NOW)).toBeNull();
  });

  it('has a place for each of the seven boxes, the seventh the big one', () => {
    const board = welcomeBoard(state(), NOW)!;
    expect(board.map(cell => cell.box)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(board.length).toBe(WELCOME_WEEK.boxes);
    expect(board.filter(cell => cell.big).map(cell => cell.box)).toEqual([7]);
  });

  it('marks the opened boxes, the ready one with its contents, and the ones ahead', () => {
    const board = welcomeBoard(state(), NOW)!;
    expect(board.map(cell => cell.state)).toEqual(['opened', 'opened', 'ready', 'later', 'later', 'later', 'later']);
    expect(board[2]!.holds).toEqual(welcomeBox(3));
    expect(board[2]!.cosmeticId).toBe('ring-helios');
    // Opened boxes retain their granted reward summary so claimed cards never look empty.
    expect(board[0]!.holds).toEqual(welcomeBox(1));
  });

  it('never stalls day 1 on a waiting countdown even under minor client/server clock skew', () => {
    const skewed = welcomeBoard(state({ opened: 0, box: 1, readyAt: new Date(NOW + 2000), preview: welcomeBox(1) }), NOW)!;
    expect(skewed[0]).toMatchObject({ state: 'ready', readyInMs: null });
  });

  it('gives the next box its wait while it is not ready', () => {
    const board = welcomeBoard(state({ readyAt: new Date(NOW + 5 * HOUR) }), NOW)!;
    expect(board[2]).toMatchObject({ state: 'waiting', readyInMs: 5 * HOUR });
    expect(board[3]!.readyInMs).toBeNull();
  });

  it('shows the fixed escalating rewards and cosmetics for the boxes ahead', () => {
    const board = welcomeBoard(state(), NOW)!;
    expect(board[3]!.holds).toEqual(welcomeBox(4));
    expect(board[4]!.holds).toEqual(welcomeBox(5));
    expect(board[6]!.holds).toEqual(welcomeBox(7));
    expect(board[6]!.cosmeticId).toBe('engine-titan');
  });

  it('reads a first box and a last box the same way', () => {
    const first = welcomeBoard(state({ opened: 0, box: 1, preview: welcomeBox(1) }), NOW)!;
    expect(first.map(cell => cell.state)).toEqual(['ready', 'later', 'later', 'later', 'later', 'later', 'later']);
    const last = welcomeBoard(state({ opened: 6, box: 7, preview: welcomeBox(7) }), NOW)!;
    expect(last[6]).toMatchObject({ state: 'ready', holds: welcomeBox(7) });
    const done = welcomeBoard(state({ opened: 7, box: null, readyAt: null, preview: null }), NOW)!;
    expect(done.every(cell => cell.state === 'opened')).toBe(true);
  });
});

/** Owner 2026-12-23: "skinler gözükmüyor, oyuncuyu cezbetmiyor". The week's two looks stand over the boxes. */
describe('the looks of the week', () => {
  const at = (opened: number, readyAt = new Date(NOW - 1000)) => welcomeSkins(welcomeBoard(
    opened < 7 ? { opened, box: opened + 1, readyAt, preview: welcomeBox(opened + 1) } : { opened, box: null, readyAt: null, preview: null }, NOW)!);

  it('counts the boxes left to each look, the one that holds it included', () => {
    expect(at(0)).toEqual([
      { id: 'ring-helios', box: 3, state: 'ahead', left: 3 },
      { id: 'engine-titan', box: 7, state: 'ahead', left: 7 },
    ]);
    expect(at(1)[0]).toMatchObject({ state: 'ahead', left: 2 });
  });

  it('tells a look that can be opened now from one that waits for its hour', () => {
    expect(at(2)[0]).toMatchObject({ state: 'ready', left: 1 });
    expect(at(2, new Date(NOW + 5 * HOUR))[0]).toMatchObject({ state: 'next', left: 1 });
    expect(at(6)[1]).toMatchObject({ state: 'ready', left: 1 });
  });

  it('puts the next look not yet won on the stage, and the last one once both are', () => {
    expect([0, 1, 2].map(opened => featuredSkin(at(opened)).id)).toEqual(['ring-helios', 'ring-helios', 'ring-helios']);
    expect([3, 4, 5, 6].map(opened => featuredSkin(at(opened)).id)).toEqual(['engine-titan', 'engine-titan', 'engine-titan', 'engine-titan']);
    expect(at(3)[0]).toMatchObject({ state: 'owned', left: 0 });
    expect(featuredSkin(at(7)).id).toBe('engine-titan');
  });
});
