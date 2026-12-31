import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import i18n from '../src/i18n/index.js';
import { welcomeBoard } from '../src/screens/welcomeBoard.js';
import { RewardsScreen } from '../src/screens/RewardsScreen.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import { planetView } from './fixtures.js';

const BASE_GAME: BaseGame = {
  raids: [],
  attack: () => undefined,
  abort: () => undefined,
  aborting: null,
  watch: () => undefined,
  openBase: () => undefined,
  toGalaxy: () => undefined,
  onBase: false,
  openStore: () => undefined,
  openShop: () => undefined,
  handsOn: false,
  ordersFor: null,
  openOrders: () => undefined,
  closeOrders: () => undefined,
};

beforeEach(async () => { await i18n.changeLanguage('en'); });

describe('Faz 4: v2 welcome board and rewards UI', () => {
  it('uses v2 escalating resource + gem payouts on welcomeBoard when baseGame is true', () => {
    const cells = welcomeBoard({
      opened: 0,
      box: 1,
      readyAt: new Date('2026-12-20T00:00:00.000Z'),
      preview: { alloy: 1_000, crystal: 1_000, deuterium: 0, gems: 5 },
    }, Date.parse('2026-12-20T00:00:00.000Z'), true);
    expect(cells).toHaveLength(7);
    expect(cells![0]?.holds).toMatchObject({ alloy: 1_000, crystal: 1_000, deuterium: 0, gems: 5 });
    expect(cells![6]?.holds).toMatchObject({ alloy: 25_000, crystal: 25_000, deuterium: 750, gems: 15, cosmeticId: 'engine-titan' });
  });

  it('renders the v2 goals with their gems, and no list of daily jobs where the server has none', async () => {
    const rewardsPayload = {
      claimable: 1,
      chains: [
        {
          id: 'TROPHIES',
          metric: 'count',
          scope: 'season',
          progress: 260,
          tiers: [
            { id: 'TROPHIES:250', goal: 250, alloy: 10_000, crystal: 10_000, deuterium: 0, gems: 5, state: 'claimable' },
            { id: 'TROPHIES:600', goal: 600, alloy: 40_000, crystal: 40_000, deuterium: 400, gems: 10, state: 'locked' },
          ],
        },
        {
          id: 'CORE',
          metric: 'level',
          scope: 'season',
          progress: 1,
          tiers: [
            { id: 'CORE:2', goal: 2, alloy: 1_500, crystal: 1_500, deuterium: 0, gems: 5, state: 'locked' },
          ],
        },
        {
          id: 'RAID',
          metric: 'count',
          scope: 'season',
          progress: 0,
          tiers: [
            { id: 'RAID:1', goal: 1, alloy: 1_000, crystal: 1_000, deuterium: 0, gems: 2, state: 'locked' },
          ],
        },
      ],
    };
    const welcomePayload = {
      welcome: {
        opened: 0,
        box: 1,
        readyAt: '2026-12-20T00:00:00.000Z',
        preview: { alloy: 1_000, crystal: 1_000, deuterium: 0, gems: 5 },
      },
    };
    const api = new Api({
      fetch: (input) => {
        const path = new URL(input instanceof Request ? input.url : input, 'http://x').pathname;
        const body = path === '/api/rewards' ? JSON.stringify(rewardsPayload)
          : path === '/api/welcome' ? JSON.stringify(welcomePayload)
            : '{}';
        return Promise.resolve(new Response(body, { headers: { 'content-type': 'application/json' } }));
      },
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <ApiProvider api={api}>
          <ToastProvider>
            <BaseGameContext.Provider value={BASE_GAME}>{children}</BaseGameContext.Provider>
          </ToastProvider>
        </ApiProvider>
      </QueryClientProvider>
    );
    render(<RewardsScreen commander="Orion" initialTab="goals" />, { wrapper });
    // TROPHIES chain card is rendered and gem payout uses CostLine .gk-cost__part (not unstyled .gk-cost__art)
    expect(await screen.findByText(i18n.t('rewards.chains.TROPHIES.name'))).toBeVisible();
    expect(screen.getByText(i18n.t('rewards.chains.CORE_V2.name'))).toBeVisible();
    expect(screen.getByText(i18n.t('rewards.chains.RAID_V2.name'))).toBeVisible();
    expect(screen.queryByTestId('daily-quests')).toBeNull();
    const gemReward = document.querySelector('[data-reward-tier="TROPHIES:250"] [data-gem-reward]');
    expect(gemReward).not.toBeNull();
    expect(gemReward?.classList.contains('gk-cost__part')).toBe(true);
    expect(document.querySelector('.gk-cost__art')).toBeNull();
  });

  it('names only the gems when a reward pays no resources (a probe goal, owner 2026-12-22)', async () => {
    const probes = (state: 'claimable' | 'claimed') => ({
      claimable: state === 'claimable' ? 1 : 0,
      chains: [{
        id: 'PROBE', metric: 'count', scope: 'season', progress: 1,
        tiers: [{ id: 'PROBE:1', goal: 1, alloy: 0, crystal: 0, deuterium: 0, gems: 5, state }],
      }],
    });
    const api = new Api({
      fetch: (input) => {
        const path = new URL(input instanceof Request ? input.url : input, 'http://x').pathname;
        const body = path === '/api/rewards/claim'
          ? { granted: { alloy: 0, crystal: 0, deuterium: 0, gems: 5 }, rewards: probes('claimed'), planet: planetView() }
          : path === '/api/rewards' ? probes('claimable') : {};
        return Promise.resolve(new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } }));
      },
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<RewardsScreen commander="Orion" initialTab="goals" />, { wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <ApiProvider api={api}>
          <ToastProvider>
            <BaseGameContext.Provider value={BASE_GAME}>{children}</BaseGameContext.Provider>
          </ToastProvider>
        </ApiProvider>
      </QueryClientProvider>
    ) });
    const tier = await screen.findByRole('button', { name: new RegExp(`^${i18n.t('rewards.claim')}:`, 'u') });
    expect(document.querySelectorAll('[data-reward-tier="PROBE:1"] .gk-cost__part')).toHaveLength(1);
    await userEvent.setup().click(tier);
    expect(await screen.findByText(`+5 ${i18n.t('skins.gemsTab')}`)).toBeInTheDocument();
    expect(screen.queryByText(/\+0 /u)).toBeNull();
  });
});
