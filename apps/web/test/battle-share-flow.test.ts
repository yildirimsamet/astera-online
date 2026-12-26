import { describe, expect, it } from 'vitest';
import type { BattleShare } from '../src/api/battleShareSchemas.js';
import { STUDIO, shareState, studioNext, type Studio, type StudioEvent } from '../src/v2base/share/shareFlow.js';

const NOW = Date.parse('2026-12-25T10:00:00Z');
const view = (over: Partial<BattleShare> = {}): BattleShare => ({
  gems: 50, resetsAt: new Date(NOW + 3 * 86_400_000), open: true, lost: false, waiting: null, unseen: null, battle: null, ...over,
});
const waiting = (inMs: number) => ({ url: 'https://x.com/i/status/1', dueAt: new Date(NOW + inMs) });

describe('where a week\'s share stands', () => {
  it.each([
    ['OPEN', view(), false],
    ['LINK', view(), true],
    ['WAITING', view({ open: false, waiting: waiting(1000) }), false],
    // The day is over and the worker has not looked yet.
    ['CHECKING', view({ open: false, waiting: waiting(-1000) }), false],
    ['LOST', view({ lost: true }), false],
    ['LINK', view({ lost: true }), true],
    // Last week's post still waits, and this week's reward is open: that is the one to act on.
    ['OPEN', view({ waiting: waiting(1000) }), false],
    ['LINK', view({ waiting: waiting(1000) }), true],
    ['DONE', view({ open: false }), false],
    // The week's reward is out: a link still to bring back would earn nothing.
    ['DONE', view({ open: false }), true],
  ] as const)('%s', (state, share, sent) => { expect(shareState(share, sent, NOW)).toBe(state); });
});

describe('the studio, step by step', () => {
  const film = new Blob(['film']);
  const after = (from: Studio, ...events: StudioEvent[]): Studio => events.reduce(studioNext, from);
  const ready = after(STUDIO.film, { kind: 'FILMED', film });

  it('films, shows the film, opens X and asks for the link', () => {
    expect(STUDIO.film.step).toBe('FILMING');
    expect(ready).toMatchObject({ step: 'READY', film });
    const sending = after(ready, { kind: 'SEND' });
    expect(sending.step).toBe('SENDING');
    expect(after(sending, { kind: 'OPENED', reward: true })).toMatchObject({ step: 'LINK', film });
  });

  it('asks for no link when this week pays nothing more', () => {
    expect(after(ready, { kind: 'SEND' }, { kind: 'OPENED', reward: false }).step).toBe('SHARED');
  });

  it('a film that did not come can be asked for again', () => {
    const failed = after(STUDIO.film, { kind: 'FILMED', film: null });
    expect(failed.step).toBe('FAILED');
    expect(after(failed, { kind: 'AGAIN' }).step).toBe('FILMING');
  });

  it('keeps the film when no app opened, and says so', () => {
    expect(after(ready, { kind: 'SEND' }, { kind: 'NOT_OPENED' })).toEqual({ step: 'READY', film, problem: 'NOT_OPENED' });
  });

  it('a refused link stays on the same step with its reason, and the next try clears it', () => {
    const refused = after(STUDIO.link, { kind: 'HAND_IN' }, { kind: 'REFUSED', code: 'SHARE_NO_LINK' });
    expect(refused).toMatchObject({ step: 'LINK', problem: 'SHARE_NO_LINK' });
    expect(after(refused, { kind: 'HAND_IN' })).toMatchObject({ step: 'CHECKING', problem: null });
  });

  it('an accepted link waits out its day', () => {
    expect(after(STUDIO.link, { kind: 'HAND_IN' }, { kind: 'TAKEN' })).toMatchObject({ step: 'WAITING', problem: null });
  });

  it('goes back from the link to the film while it still has one', () => {
    expect(after(ready, { kind: 'SEND' }, { kind: 'OPENED', reward: true }, { kind: 'BACK' })).toMatchObject({ step: 'READY', film });
    expect(after(STUDIO.link, { kind: 'BACK' }).step).toBe('LINK');
  });

  it('films again for a commander who left X without posting', () => {
    expect(after(STUDIO.link, { kind: 'FILM' })).toEqual(STUDIO.film);
    const checking = after(STUDIO.link, { kind: 'HAND_IN' });
    expect(studioNext(checking, { kind: 'FILM' })).toBe(checking);
  });

  it('a second press while one is on its way does nothing', () => {
    const sending = after(ready, { kind: 'SEND' });
    expect(studioNext(sending, { kind: 'SEND' })).toBe(sending);
    const checking = after(STUDIO.link, { kind: 'HAND_IN' });
    expect(studioNext(checking, { kind: 'HAND_IN' })).toBe(checking);
  });
});
