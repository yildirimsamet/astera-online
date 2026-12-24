import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHALLENGE, challengeOf, challengeWindow } from '@astera/rules/siege2d';
import type { ChallengeView } from '../src/api/v2Schemas.js';

/** The week turns under an open page: it reads the new week at once, and again when the last one is final and its reward is there. */
const api = vi.hoisted(() => ({ v2Challenge: vi.fn() }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
const { useChallenge } = await import('../src/api/queries.js');

const TURN = challengeWindow(1).endsAt;
const MIN = 60_000;
const view = (now: number): ChallengeView => {
  const week = now < TURN ? 1 : 2, { startsAt, endsAt } = challengeWindow(week);
  return {
    week, startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString(), setup: challengeOf(week), attacks: { used: 0, max: 3 }, open: null, mine: null, top: [], champions: [],
    rewards: now >= TURN + CHALLENGE.finalMs ? [{ week: 1, rank: 2, stars: 3, gems: 40 }] : [],
  };
};
const show = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return renderHook(() => useChallenge().data, { wrapper }).result;
};
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers({ now: TURN - 10 * MIN });
  api.v2Challenge.mockReset().mockImplementation(() => Promise.resolve(view(Date.now())));
});
afterEach(() => { focusManager.setFocused(undefined); vi.useRealTimers(); });

describe('the turn of the week', () => {
  it('shows the new base at once and the reward as soon as the old week is final, with one read each', async () => {
    const shown = show();
    await pass(0);
    expect(shown.current?.week).toBe(1);
    await pass(10 * MIN + 1000);
    expect(shown.current).toMatchObject({ week: 2, rewards: [] });
    await pass(CHALLENGE.finalMs + 6000);
    expect(shown.current?.rewards).toHaveLength(1);
    expect(api.v2Challenge).toHaveBeenCalledTimes(3);
    await pass(24 * 60 * MIN);
    expect(api.v2Challenge).toHaveBeenCalledTimes(3);
  });
  it('waits out a clock that runs a second ahead of the server', async () => {
    api.v2Challenge.mockImplementation(() => Promise.resolve(view(Date.now() - 1000)));
    const shown = show();
    await pass(20 * MIN);
    expect(shown.current?.rewards).toHaveLength(1);
  });
  it('asks again when the read of the final minute fails', async () => {
    const shown = show();
    await pass(12 * MIN);
    api.v2Challenge.mockRejectedValueOnce(new Error('gone'));
    await pass(8 * MIN);
    expect(shown.current?.rewards).toHaveLength(1);
  });
  it('is not missed by a page in the background', async () => {
    const shown = show();
    await pass(0);
    focusManager.setFocused(false);
    await pass(20 * MIN);
    expect(shown.current?.rewards).toHaveLength(1);
  });
});
