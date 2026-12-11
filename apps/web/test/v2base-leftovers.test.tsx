import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { RewardsScreen } from '../src/screens/RewardsScreen.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import { planetView } from './fixtures.js';

const game: BaseGame = {
  raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(),
  openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn(),
};

const setup = () => {
  const api = new Api({ fetch: () => new Promise<Response>(() => undefined) });
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queries.setQueryData(['planet'], planetView({}, { alloy: 1950, alloyCap: 2000, crystal: 500, crystalCap: 1000 }));
  queries.setQueryData(['rewards'], {
    claimable: 1,
    chains: [{
      id: 'PROBE',
      metric: 'count',
      progress: 1,
      tiers: [{ id: 'PROBE:1', goal: 1, alloy: 200, crystal: 50, state: 'claimable' }],
    }],
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queries}>
      <ApiProvider api={api}><ToastProvider>{children}</ToastProvider></ApiProvider>
    </QueryClientProvider>
  );
  return Wrapper;
};

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('v2 base season reward overflow copy', () => {
  it('shows the v2 collector sentence in a base season and keeps the v1 line in v1', async () => {
    await i18n.changeLanguage('tr');
    const Wrapper = setup();

    const { rerender } = render(
      <Wrapper>
        <BaseGameContext.Provider value={game}>
          <RewardsScreen commander="Vantage" />
        </BaseGameContext.Provider>
      </Wrapper>,
    );
    expect(screen.getByText(i18n.t('rewards.overCapBase'))).toBeInTheDocument();
    expect(screen.queryByText(i18n.t('rewards.overCap'))).toBeNull();
    expect(i18n.t('rewards.overCapBase')).not.toBe('rewards.overCapBase');

    rerender(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );
    expect(screen.getByText(i18n.t('rewards.overCap'))).toBeInTheDocument();
    expect(screen.queryByText(i18n.t('rewards.overCapBase'))).toBeNull();
  });

  it('defines rewards.overCapBase in all six locales', () => {
    for (const lang of LANGUAGES) {
      const text = i18n.getFixedT(lang)('rewards.overCapBase');
      expect(text).not.toContain('rewards.overCapBase');
      expect(text.length).toBeGreaterThan(10);
    }
  });
});
