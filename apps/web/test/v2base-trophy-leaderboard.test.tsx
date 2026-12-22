import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { ClanScreen } from '../src/screens/ClanScreen.js';
import { LeaderboardScreen } from '../src/screens/LeaderboardScreen.js';
import { V2_ART } from '../src/ui/assets.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';

const game: BaseGame = {
  raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(),
  openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn(),
};

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('trophy ranking UI in a base season', () => {
  it('shows only the trophy ranking with Kupa Sıralaması, trophy art, and Command Center level', async () => {
    await i18n.changeLanguage('tr');
    const api = new Api({ fetch: () => new Promise<Response>(() => undefined) });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const ladder = [
      { rank: 1, playerId: 'p1', username: 'Ayla', country: 'TR', planetId: 'w1', planetName: 'Vega', score: 1250, km: 5, clan: { id: 'c1', name: 'Yıldız', tag: 'YLD', tier: 'GOLD' as const } },
      { rank: 2, playerId: 'p2', username: 'Bora', country: 'DE', planetId: 'w2', planetName: 'Altair', score: 800, km: 4, clan: null },
    ];
    client.setQueryData(['leaderboard'], { ranking: 'TROPHIES', honorEnabled: false, ladder, you: ladder[0] });
    // A season's paid prize left over from v1 is not the base game's (owner 2026-12-18: no seasons any more).
    client.setQueryData(['season'], { seasonReward: { ranking: 'HONOR', sourceSeasonId: 's1', displayRank: 1, rewardPlace: 1, programVersion: 1, alloy: 1, crystal: 1, deuterium: 1 } });
    const Wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <ApiProvider api={api}>
          <ToastProvider>
            <BaseGameContext.Provider value={game}>{children}</BaseGameContext.Provider>
          </ToastProvider>
        </ApiProvider>
      </QueryClientProvider>
    );

    const { container } = render(<Wrapper><LeaderboardScreen onFocusPlanet={vi.fn()} /></Wrapper>);
    // The sheet's title already names it: no second heading over the list (owner 2026-12-18).
    expect(screen.queryByText('Kupa Sıralaması')).toBeNull();
    expect(container.querySelector('[data-season-prize-receipt]')).toBeNull();
    const list = screen.getByRole('list', { name: 'Kupa Sıralaması' });
    expect(within(list).getByText('Ayla')).toBeInTheDocument();
    expect(within(list).getByText('Komuta Merkezi 5')).toBeInTheDocument();
    expect(within(list).getByText('1.250')).toBeInTheDocument();
    // G-24 (visual audit 2026-12-22): a trophy count is one line, the cup and the number; no bar to measure it on.
    expect(list.querySelector('[data-score-bar]')).toBeNull();
    expect(list.querySelector('[data-trophy-score] .gk-scores__name')).toHaveTextContent('Kupa');
    expect(list.querySelector('[data-trophy-score] .gk-scores__name > .sr-only')).toHaveTextContent('Kupa');
    const trophyImgs = [...list.querySelectorAll<HTMLImageElement>(`img[src="${V2_ART.trophy}"]`)];
    expect(trophyImgs.length).toBeGreaterThanOrEqual(2);
    // No Honor or Dominion tabs in a base season.
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByText('Hâkimiyet')).toBeNull();
  });

  it('shows Klan Kupası on the clan standings in a base season', async () => {
    await i18n.changeLanguage('tr');
    const api = new Api({ fetch: () => new Promise<Response>(() => undefined) });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const now = new Date();
    client.setQueryData(['clan', 'home'], {
      state: 'MEMBER',
      clan: {
        id: 'c1', name: 'Yıldız', tag: 'YLD', description: '', recruiting: true,
        role: 'LEADER', level: 2, score: 2400, mature: true, matureAt: now,
      },
      members: [
        { playerId: 'p1', username: 'Ayla', role: 'LEADER', slot: 1, joinedAt: now, matureAt: now, mature: true, active: true },
      ],
      requests: [],
      depot: { alloy: 0, crystal: 0, deuterium: 0 },
    });
    client.setQueryData(['clan', 'leaderboard'], {
      ranking: 'TROPHIES',
      clans: [
        { id: 'c1', name: 'Yıldız', tag: 'YLD', description: '', recruiting: true, leaderName: 'Ayla', memberCount: 3, score: 2400, level: 2, members: [], rank: 1, self: true, watches: 0 },
      ],
    });
    client.setQueryData(['clan', 'depot'], { resources: { alloy: 0, crystal: 0, deuterium: 0 } });
    client.setQueryData(['clan', 'events'], { pages: [{ events: [], nextCursor: null }], pageParams: [undefined] });

    const Wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <ApiProvider api={api}>
          <ToastProvider>
            <BaseGameContext.Provider value={game}>{children}</BaseGameContext.Provider>
          </ToastProvider>
        </ApiProvider>
      </QueryClientProvider>
    );

    render(<Wrapper><ClanScreen /></Wrapper>);
    // Twice: the home clan's own score label and the standings' heading.
    expect(screen.getAllByText('Klan Kupası')).toHaveLength(2);
    expect(document.querySelector(`img[src="${V2_ART.trophy}"]`)).not.toBeNull();
  });

  it('defines trophy ranking copy in all six locales', () => {
    for (const lang of LANGUAGES) {
      const t = i18n.getFixedT(lang);
      expect(t('leaderboard.trophyTitle')).not.toContain('leaderboard.');
      expect(t('leaderboard.trophyUnit')).not.toContain('leaderboard.');
      expect(t('clan.standings.trophyHeading')).not.toContain('clan.');
    }
  });
});
