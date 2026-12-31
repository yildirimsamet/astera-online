import type { ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { RewardsScreen } from '../src/screens/RewardsScreen.js';
import type * as Sound from '../src/lib/sound.js';
import type { RewardChainView } from '../src/api/schemas.js';
import { planetView } from './fixtures.js';

const sound = vi.hoisted(() => ({ playSound: vi.fn() }));
const haptics = vi.hoisted(() => ({ haptic: vi.fn() }));
vi.mock('../src/lib/sound.js', async (original) => ({ ...await original<typeof Sound>(), ...sound }));
vi.mock('../src/lib/haptics.js', () => haptics);

const harness = (answer: unknown = {}) => {
  const fetcher = vi.fn(() => Promise.resolve(new Response(JSON.stringify(answer), { status: 200, headers: { 'content-type': 'application/json' } })));
  const api = new Api({ fetch: fetcher as unknown as typeof globalThis.fetch });
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queries}><ApiProvider api={api}><ToastProvider>{children}</ToastProvider></ApiProvider></QueryClientProvider>
  );
  return { Wrapper, queries, api, fetcher };
};
type State = 'locked' | 'claimable' | 'claimed';
const tier = (chain: string, goal: number, state: State) => ({ id: `${chain}:${String(goal)}`, goal, alloy: 200, crystal: 70, deuterium: 0, gems: 0, state });
const core = (states: State[]): RewardChainView => ({ id: 'CORE', metric: 'level', scope: 'season', progress: 3, tiers: [2, 3, 5].map((goal, i) => tier('CORE', goal, states[i]!)) });
const social = (state: State): RewardChainView => ({ id: 'SOCIAL', metric: 'grant', scope: 'account', progress: 0, tiers: [{ id: 'SOCIAL:1', goal: 1, alloy: 1000, crystal: 500, deuterium: 0, gems: 0, state }] });
const view = (chains: RewardChainView[]) => ({ chains, claimable: chains.flatMap(chain => chain.tiers).filter(one => one.state === 'claimable').length });

beforeEach(() => { sound.playSound.mockClear(); haptics.haptic.mockClear(); });

/**
 * EVERYTHING EARNED, IN ONE CAPSULE (owner 2026-12-31; plan 2026-11-06 §7.1 R4). The front of the page is a capsule on its
 * deck: what is in it is written over it, and one press rattles it open and takes the lot.
 */
describe('the capsule of everything earned', () => {
  const stage = () => screen.findByTestId('reward-stage');
  it('names the sum of every waiting tier and takes them in one request', async () => {
    const taken = view([core(['claimed', 'claimed', 'locked'])]);
    // Through the real client, so the answer is read by the same schema the game reads it with.
    const { Wrapper, queries, api } = harness({ granted: { alloy: 400, crystal: 140, deuterium: 0 }, count: 2, rewards: taken, planet: planetView() });
    queries.setQueryData(['rewards'], view([core(['claimable', 'claimable', 'locked'])]));
    const all = vi.spyOn(api, 'claimAllRewards');
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    const what = (await stage()).querySelector<HTMLElement>('[data-pod-reward]')!;
    expect(what).toHaveTextContent(/2 rewards ready/iu);
    expect(what).toHaveTextContent('400');
    expect(what).toHaveTextContent('140');
    // G-16 (visual audit 2026-12-22): the badge says how many wait, so the way to take them is the first thing in the room.
    expect(screen.getByRole('tabpanel').firstElementChild).toContainElement(what);
    await userEvent.setup().click(screen.getByRole('button', { name: /Take all · 2/u }));
    expect(sound.playSound).toHaveBeenCalledWith('rattle');
    await waitFor(() => { expect(all).toHaveBeenCalledTimes(1); });
    expect(sound.playSound).toHaveBeenCalledWith('unseal');
    expect(haptics.haptic).toHaveBeenCalledWith('commit');
    // Its loot stays on show a moment, then the next goal takes the stage.
    expect(await screen.findByTestId('reward-next', {}, { timeout: 4_000 })).toBeInTheDocument();
  });

  it('names the one waiting goal and takes that tier alone, once', async () => {
    const { Wrapper, queries, api } = harness({ granted: { alloy: 200, crystal: 70, deuterium: 0 }, rewards: view([core(['claimed', 'locked', 'locked'])]), planet: planetView() });
    queries.setQueryData(['rewards'], view([core(['claimable', 'locked', 'locked'])]));
    const one = vi.spyOn(api, 'claimReward');
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    expect((await stage()).querySelector('[data-pod-reward]')).toHaveTextContent('L2');
    const user = userEvent.setup();
    const pod = screen.getByRole('button', { name: 'Open the pod' });
    await user.click(pod);
    await user.click(pod);
    await waitFor(() => { expect(one).toHaveBeenCalledWith('CORE:2'); });
    expect(one).toHaveBeenCalledTimes(1);
  });

  it('closes again when the server refuses, so it can be tried once more', async () => {
    const { Wrapper, queries, api } = harness();
    queries.setQueryData(['rewards'], view([core(['claimable', 'locked', 'locked'])]));
    vi.spyOn(api, 'claimReward').mockRejectedValue(new Error('offline'));
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Open the pod' }));
    await waitFor(() => { expect(document.querySelector('.gk-pod')).toHaveAttribute('data-state', 'open'); });
    await waitFor(() => { expect(document.querySelector('.gk-pod')).toHaveAttribute('data-state', 'closed'); }, { timeout: 4_000 });
  });

  it('warns of a full store by what this one press would take, the sum and not a single tier', async () => {
    const { Wrapper, queries } = harness();
    queries.setQueryData(['planet'], { planet: { alloy: 700, crystal: 10, alloyCap: 1_000, crystalCap: 400 } });
    queries.setQueryData(['rewards'], view([core(['claimable', 'claimable', 'locked'])]));
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    expect(await screen.findByRole('button', { name: /nothing is lost/iu })).toBeInTheDocument();
  });

  it('offers the lot in the goals\' own room as well, from two waiting on', async () => {
    const { Wrapper, queries, api } = harness({ granted: { alloy: 400, crystal: 140, deuterium: 0 }, count: 2, rewards: view([core(['claimed', 'claimed', 'locked'])]), planet: planetView() });
    queries.setQueryData(['rewards'], view([core(['claimable', 'claimable', 'locked'])]));
    const all = vi.spyOn(api, 'claimAllRewards');
    render(<Wrapper><RewardsScreen commander="Vantage" initialTab="goals" /></Wrapper>);
    await userEvent.setup().click(await screen.findByRole('button', { name: /Take all · 2/u }));
    expect(all).toHaveBeenCalledTimes(1);
    await waitFor(() => { expect(screen.queryByRole('button', { name: /Take all/u })).toBeNull(); });
  });
});

/**
 * R5: the community card took most of the first screen. It stays pinned first (owner: the one reward no
 * play reveals), but short: what it pays, and its three steps one tap away.
 */
describe('the community card', () => {
  it('stays first but short, its steps folded', async () => {
    const { Wrapper, queries } = harness();
    queries.setQueryData(['rewards'], view([social('locked'), core(['claimable', 'locked', 'locked'])]));
    const { container } = render(<Wrapper><RewardsScreen commander="Vantage" initialTab="goals" /></Wrapper>);
    await screen.findAllByRole('button', { name: /^claim:/iu });
    const order = [...container.querySelectorAll('[data-reward-chain]')].map(node => node.getAttribute('data-reward-chain'));
    expect(order).toEqual(['SOCIAL', 'CORE']);
    const card = container.querySelector<HTMLElement>('[data-reward-chain="SOCIAL"]')!;
    expect(within(card).queryByText(/Vantage/u)).toBeNull();
    await userEvent.setup().click(within(card).getByRole('button', { name: /How to earn it/u }));
    expect(within(card).getByText(/Vantage/u)).toBeInTheDocument();
  });
});
