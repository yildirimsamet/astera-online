import type { ReactNode } from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import type { DailyQuests } from '../src/api/schemas.js';
import i18n from '../src/i18n/index.js';
import { RewardsScreen } from '../src/screens/RewardsScreen.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';

/**
 * THE REWARDS SHEET IN ROOMS (owner 2026-12-31: "Ödüller sayfası baştan sona yeniden… Örn: mağaza sayfası"). A painted rail,
 * as the shop has. Today is the front: the capsule of everything earned, the day's jobs, the ads, the ways to earn more.
 * The goals, the week's boxes and the invites each have a room; every way in lands on Today unless a box, or only an
 * invite, waits.
 */
const game: BaseGame = { raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
const harness = (opts: { goals?: boolean; daily?: DailyQuests | null; claimable?: number; base?: boolean; welcome?: object } = {}) => {
  const api = new Api({ fetch: vi.fn() as unknown as typeof globalThis.fetch });
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (opts.goals !== false) queries.setQueryData(keys.rewards, { chains: [probeChain], claimable: opts.claimable ?? 2 });
  if (opts.welcome) queries.setQueryData(keys.welcome, { welcome: opts.welcome });
  if (opts.daily) queries.setQueryData(keys.dailyQuests, opts.daily);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queries}><ApiProvider api={api}><ToastProvider><BaseGameContext.Provider value={opts.base ? game : null}>{children}</BaseGameContext.Provider></ToastProvider></ApiProvider></QueryClientProvider>
  );
  return wrapper;
};

const probeChain = {
  id: 'PROBE', metric: 'count', progress: 3,
  tiers: [1, 3, 5].map((goal, index) => ({ id: `PROBE:${String(goal)}`, goal, alloy: 200, crystal: 70, state: index < 2 ? 'claimable' : 'locked' })),
};
const quest = (id: string, state: 'locked' | 'claimable' | 'claimed') =>
  ({ id, goal: 1, progress: state === 'locked' ? 0 : 1, state, alloy: 300, crystal: 130, deuterium: 0, honor: 250_000 });
const daily = (...states: ('locked' | 'claimable' | 'claimed')[]): DailyQuests => {
  const quests = states.map((state, index) => quest(['PROBES', 'RIFT', 'PIRATE', 'ASTEROID'][index]!, state));
  return { day: '2026-11-24', resetsAt: new Date(Date.now() + 5 * 3_600_000), quests, claimable: quests.filter((one) => one.state === 'claimable').length };
};

beforeEach(async () => { await i18n.changeLanguage('en'); });
afterEach(() => { cleanup(); });
const tab = (name: RegExp) => screen.getByRole('tab', { name });
const box = (readyInMs: number) => ({ opened: 2, box: 3, readyAt: new Date(Date.now() + readyInMs), preview: { alloy: 160, crystal: 240 } });

describe('the rooms of the rewards sheet', () => {
  it('opens on Today, with the capsule over the day\'s jobs, and keeps the goals in a room of their own', async () => {
    const Wrapper = harness({ daily: daily('locked', 'locked', 'locked', 'locked') });
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    expect(tab(/^Today/)).toHaveAttribute('aria-selected', 'true');
    const stage = await screen.findByTestId('reward-stage');
    expect(stage.compareDocumentPosition(screen.getByTestId('daily-quests')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText('3 / 5')).toBeNull();
    await userEvent.setup().click(tab(/^Goals/));
    expect(tab(/^Goals/)).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('3 / 5')).toBeInTheDocument();
    expect(screen.queryByTestId('daily-quests')).toBeNull();
  });

  it('marks each room with what waits in it', () => {
    const Wrapper = harness({ daily: daily('claimable', 'locked', 'locked', 'locked'), welcome: box(-1000) });
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    expect(within(tab(/^Today/)).getByText('1')).toBeInTheDocument();
    expect(within(tab(/^Goals/)).getByText('2')).toBeInTheDocument();
    expect(within(tab(/^Boxes/)).getByText('1')).toBeInTheDocument();
  });

  it('opens on the room it was asked for', async () => {
    const Wrapper = harness({ daily: daily('claimable') });
    render(<Wrapper><RewardsScreen commander="Vantage" initialTab="goals" /></Wrapper>);
    expect(tab(/^Goals/)).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('3 / 5')).toBeInTheDocument();
  });

  it('opens on the boxes while one is ready, and has no such room once the week is over', () => {
    const Ready = harness({ welcome: box(-1000) });
    render(<Ready><RewardsScreen commander="Vantage" /></Ready>);
    expect(tab(/^Boxes/)).toHaveAttribute('aria-selected', 'true');
    cleanup();
    const Waiting = harness({ welcome: box(5 * 3_600_000) });
    render(<Waiting><RewardsScreen commander="Vantage" /></Waiting>);
    expect(tab(/^Today/)).toHaveAttribute('aria-selected', 'true');
    expect(tab(/^Boxes/)).toBeInTheDocument();
    cleanup();
    const Over = harness({ welcome: { opened: 7, box: null, readyAt: null, preview: null } });
    render(<Over><RewardsScreen commander="Vantage" /></Over>);
    expect(screen.queryByRole('tab', { name: /^Boxes/ })).toBeNull();
  });

  it('keeps the day\'s jobs when the goals cannot be read, and says so in their place', async () => {
    const Wrapper = harness({ goals: false, daily: daily('locked', 'claimable', 'locked', 'locked') });
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    expect(screen.getByTestId('daily-quests')).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('keeps the player in the room they chose when what waited there is taken', async () => {
    const Wrapper = harness({ welcome: box(-1000) });
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    await userEvent.setup().click(tab(/^Goals/));
    expect(tab(/^Goals/)).toHaveAttribute('aria-selected', 'true');
  });
});

/** v2's three small jobs (owner 2026-12-26) stand on the same front. */
describe('Today on the base game', () => {
  const jobs = (...states: ('locked' | 'claimable' | 'claimed')[]): DailyQuests => {
    const quests = states.map((state, index) => ({ ...quest(['RAID', 'MINE', 'PROBE'][index]!, state), honor: 0 }));
    return { day: '2026-12-26', resetsAt: new Date(Date.now() + 5 * 3_600_000), quests, claimable: quests.filter((one) => one.state === 'claimable').length };
  };
  it('lists the three jobs and marks how many wait', () => {
    const Wrapper = harness({ base: true, daily: jobs('claimable', 'locked', 'claimable') });
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    expect(within(tab(/^Today/)).getByText('2')).toBeInTheDocument();
    expect(within(screen.getByTestId('daily-quests')).getAllByRole('listitem')).toHaveLength(3);
  });
  it('shows no list, and says nothing of it, where the API is one release behind', async () => {
    const Wrapper = harness({ base: true, claimable: 0, daily: jobs() });
    render(<Wrapper><RewardsScreen commander="Vantage" /></Wrapper>);
    expect(await screen.findByTestId('reward-stage')).toBeInTheDocument();
    expect(screen.queryByTestId('daily-quests')).toBeNull();
  });
});
