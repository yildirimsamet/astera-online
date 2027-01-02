import type { ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TROPHY_RANKS, TROPHY_ROAD_STOPS, VICTORY_CHEST, VICTORY_CHEST_ODDS } from '@astera/rules/base2d';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import type { TrophyRoadView, VictoryChestView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { LeaderboardScreen } from '../src/screens/LeaderboardScreen.js';
import { RewardsScreen } from '../src/screens/RewardsScreen.js';
import { TrophyRoadScreen } from '../src/screens/TrophyRoadScreen.js';
import { VictoryChestCard } from '../src/screens/VictoryChestCard.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import { RaidEnd } from '../src/v2base/RaidEnd.js';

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

function makeRoad(trophies = 420, peakTrophies = 520, claimed: number[] = []): TrophyRoadView {
  const claimedSet = new Set(claimed);
  const rank = [...TROPHY_RANKS].reverse().find((r) => trophies >= r.minTrophies) ?? TROPHY_RANKS[0];
  const nextRank = TROPHY_RANKS.find((r) => r.minTrophies > trophies) ?? null;
  const stops = TROPHY_ROAD_STOPS.map((s) => ({
    trophies: s.trophies,
    rank: s.rank ?? null,
    alloy: s.alloy,
    crystal: s.crystal,
    deuterium: s.deuterium,
    gems: s.gems,
    capsules: s.capsules ?? null,
    cosmeticId: s.cosmeticId ?? null,
    state: claimedSet.has(s.trophies)
      ? ('claimed' as const)
      : peakTrophies >= s.trophies
        ? ('claimable' as const)
        : ('locked' as const),
  }));
  return {
    trophies,
    peakTrophies,
    rank,
    nextRank,
    claimable: stops.filter((s) => s.state === 'claimable').length,
    stops,
  };
}

function makeChest(over: Partial<VictoryChestView> = {}): VictoryChestView {
  return {
    day: '2027-01-02',
    stars: 1,
    goal: VICTORY_CHEST.starsGoal,
    rank: 'RAIDER',
    state: 'locked',
    pity: 4,
    pityMax: VICTORY_CHEST.jackpotPity,
    preview: { alloy: 12_000, crystal: 12_000, deuterium: 0, gems: 7, adGems: 5 },
    odds: [...VICTORY_CHEST_ODDS],
    claimed: null,
    adClaimed: false,
    resetsAt: new Date('2027-01-03T00:00:00.000Z'),
    ...over,
  };
}

function makeApi(overrides: Partial<Record<keyof Api, unknown>> = {}): Api {
  const api = new Api('http://example.invalid');
  Object.assign(api, {
    rewards: async () => ({ claimable: 0, chains: [] }),
    welcome: async () => ({ welcome: null }),
    dailyQuests: async () => ({ day: '2027-01-02', claimable: 0, resetsAt: new Date('2027-01-03T00:00:00.000Z'), quests: [] }),
    referrals: async () => ({ open: false, code: '', claimable: 0, count: 0, invitedBy: null, tiers: [] }),
    skins: async () => ({
      owned: [],
      planets: [{ id: 'pl1', name: 'Astera', skinId: null }],
      equipment: { ENGINE: null, RING: null },
      clanFlagId: null,
      canEquipFlag: true,
    }),
    v2TrophyRoad: async () => makeRoad(),
    v2ClaimTrophyStop: async (stop: number) => ({
      granted: { alloy: 2_500, crystal: 2_500, deuterium: 0, gems: 15, capsules: null, cosmeticId: stop === 500 ? 'flag-apex' : null },
      gems: 115,
      road: makeRoad(420, 520, [stop]),
    }),
    v2VictoryChest: async () => makeChest(),
    v2ClaimVictoryChest: async () => ({
      granted: {
        guaranteed: { alloy: 12_000, crystal: 12_000, deuterium: 0, gems: 7 },
        surprise: { kind: 'JACKPOT' as const, alloy: 24_000, crystal: 24_000, deuterium: 0, gems: 14, capsules: null, commanderXp: null },
        total: { alloy: 36_000, crystal: 36_000, deuterium: 0, gems: 21 },
        adGems: 5,
      },
      gems: 121,
      chest: makeChest({
        stars: 3,
        state: 'claimed',
        pity: 0,
        claimed: {
          guaranteed: { alloy: 12_000, crystal: 12_000, deuterium: 0, gems: 7 },
          surprise: { kind: 'JACKPOT', alloy: 24_000, crystal: 24_000, deuterium: 0, gems: 14, capsules: null, commanderXp: null },
          total: { alloy: 36_000, crystal: 36_000, deuterium: 0, gems: 21 },
          adGems: 5,
        },
      }),
    }),
    ...overrides,
  });
  return api;
}

function mount(node: ReactNode, api: Api) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ApiProvider api={api}>
        <ToastProvider>
          <BaseGameContext.Provider value={BASE_GAME}>{node}</BaseGameContext.Provider>
        </ToastProvider>
      </ApiProvider>
    </QueryClientProvider>,
  );
}

beforeEach(async () => { await i18n.changeLanguage('tr'); });

describe('Phase 1 (2.2a + 2.2b): Trophy Road & Daily PvP Victory Chest UI', () => {
  it('renders VictoryChestCard locked → odds peek → claimable open → Jackpot reveal', async () => {
    const user = userEvent.setup();
    const onGo = vi.fn();
    const lockedApi = makeApi({ v2VictoryChest: async () => makeChest({ stars: 1, state: 'locked' }) });
    const { unmount } = mount(<VictoryChestCard onGo={onGo} />, lockedApi);

    const card = await screen.findByTestId('victory-chest');
    expect(card).toHaveAttribute('data-state', 'locked');
    expect(card.querySelectorAll('.vc__socket[data-lit]')).toHaveLength(1);
    expect(card.querySelectorAll('.vc__socket')).toHaveLength(3);

    await user.click(within(card).getByRole('button', { name: 'Savaşa git' }));
    expect(onGo).toHaveBeenCalledWith({ kind: 'intel' });

    unmount();

    const claimSpy = vi.fn(async () => ({
      granted: {
        guaranteed: { alloy: 12_000, crystal: 12_000, deuterium: 0, gems: 7 },
        surprise: { kind: 'JACKPOT' as const, alloy: 24_000, crystal: 24_000, deuterium: 0, gems: 14, capsules: null, commanderXp: null },
        total: { alloy: 36_000, crystal: 36_000, deuterium: 0, gems: 21 },
        adGems: 5,
      },
      gems: 121,
      chest: makeChest({
        stars: 3,
        state: 'claimed',
        pity: 0,
        claimed: {
          guaranteed: { alloy: 12_000, crystal: 12_000, deuterium: 0, gems: 7 },
          surprise: { kind: 'JACKPOT', alloy: 24_000, crystal: 24_000, deuterium: 0, gems: 14, capsules: null, commanderXp: null },
          total: { alloy: 36_000, crystal: 36_000, deuterium: 0, gems: 21 },
          adGems: 5,
        },
      }),
    }));
    const readyApi = makeApi({
      v2VictoryChest: async () => makeChest({ stars: 3, state: 'claimable' }),
      v2ClaimVictoryChest: claimSpy,
    });
    mount(<VictoryChestCard />, readyApi);

    const readyCard = await screen.findByTestId('victory-chest');
    expect(readyCard).toHaveAttribute('data-state', 'claimable');
    await user.click(within(readyCard).getByRole('button', { name: 'Sandığı aç' }));

    await waitFor(() => { expect(claimSpy).toHaveBeenCalledTimes(1); });
    expect(await within(readyCard).findByText('Büyük Ödül!')).toBeInTheDocument();
  });

  it('renders TrophyRoadScreen with permanent peakTrophies unlocks and claims both gem and prestige cosmetic stops', async () => {
    const user = userEvent.setup();
    const claimSpy = vi.fn(async (stop: number) => ({
      granted: {
        alloy: stop === 500 ? 18_000 : 2_500,
        crystal: stop === 500 ? 18_000 : 2_500,
        deuterium: 0,
        gems: stop === 500 ? 25 : 15,
        capsules: null,
        cosmeticId: stop === 500 ? 'flag-apex' : null,
      },
      gems: 140,
      road: makeRoad(420, 520, [stop]),
    }));
    const api = makeApi({
      v2TrophyRoad: async () => makeRoad(420, 520, []),
      v2ClaimTrophyStop: claimSpy,
    });
    mount(<TrophyRoadScreen />, api);

    const road = await screen.findByTestId('trophy-road');
    expect(within(road).getAllByRole('listitem')).toHaveLength(10);
    // Stop 500 is claimable via peakTrophies=520 even though current trophies dropped to 420.
    const stop500 = road.querySelector('[data-trophy-stop="500"]') as HTMLElement;
    expect(stop500).toHaveAttribute('data-state', 'claimable');
    expect(within(stop500).getByText('Özel · Satın Alınamaz')).toBeInTheDocument();

    await user.click(within(stop500).getByRole('button', { name: 'Al' }));
    await waitFor(() => { expect(claimSpy).toHaveBeenCalledWith(500); });
    // Exclusive cosmetic opens the SkinReveal dialog.
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('mounts VictoryChestCard in Rewards → Today and TrophyRoadScreen in the Trophy tab', async () => {
    const user = userEvent.setup();
    const api = makeApi({
      v2VictoryChest: async () => makeChest({ stars: 2, state: 'locked' }),
      v2TrophyRoad: async () => makeRoad(420, 520, [50, 150, 300]),
    });
    mount(<RewardsScreen commander="Vega" initialTab="today" />, api);

    expect(await screen.findByTestId('victory-chest')).toBeInTheDocument();
    const trophyTab = screen.getByRole('tab', { name: /Kupa Yolu/ });
    await user.click(trophyTab);
    expect(await screen.findByTestId('trophy-road')).toBeInTheDocument();
  });

  it('renders TrophyRoadStrip and compact TrophyRankBadge on v2 Trophy Leaderboard', async () => {
    const user = userEvent.setup();
    const onOpenTrophyRoad = vi.fn();
    const board = {
      ranking: 'TROPHIES' as const,
      honorEnabled: false,
      honorSoloCredit: false,
      honorStartsAt: null,
      honorReward: null,
      honorBenefits: null,
      you: { playerId: 'p1', rank: 1, score: 1850 },
      ladder: [
        { rank: 1, playerId: 'p1', username: 'Admiral', planetId: 'pl1', km: 7, score: 1850, country: 'TR', clan: null },
        { rank: 2, playerId: 'p2', username: 'Rookie', planetId: 'pl2', km: 3, score: 80, country: 'TR', clan: null },
      ],
    };
    const api = makeApi({
      honorLeaderboard: async () => board,
      leaderboard: async () => board,
      season: async () => ({ season: null, seasonReward: null, seasonRewards: null }),
      v2TrophyRoad: async () => makeRoad(1850, 1850, [50, 150, 300, 500, 750, 1000, 1400]),
      v2Challenge: async () => ({ open: false, champions: [] }),
    });
    mount(<LeaderboardScreen onFocusPlanet={vi.fn()} onOpenTrophyRoad={onOpenTrophyRoad} />, api);

    const strip = await screen.findByTestId('trophy-road-strip');
    await user.click(within(strip).getByRole('button', { name: /Kupa Yolu/ }));
    expect(onOpenTrophyRoad).toHaveBeenCalledTimes(1);

    const items = screen.getAllByRole('listitem');
    expect(within(items[0]!).getByText('Yıldız Amirali')).toBeInTheDocument();
    // Rookie (<150 trophies) is UNRANKED and compact hides the unranked pill.
    expect(within(items[1]!).queryByText('Acemi')).toBeNull();
  });

  it('shows compact Victory Chest chip on real-player RaidEnd and omits it on neutral raids', () => {
    const baseOutcome = { win: true, stars: 2, percent: 68, commandCenterDestroyed: true, ccDamagePct: 100, loot: [], trophies: 16, quit: false, fieldOnly: false };
    const { rerender } = render(
      <RaidEnd
        outcome={baseOutcome}
        trophies
        fleet={[]}
        victoryChest={{ stars: 2, goal: 3, state: 'locked' }}
        onDone={vi.fn()}
      />,
    );
    expect(screen.getByText('Zafer Sandığı: 2/3 ★')).toBeInTheDocument();

    rerender(
      <RaidEnd
        outcome={baseOutcome}
        trophies
        fleet={[]}
        victoryChest={{ stars: 3, goal: 3, state: 'claimable' }}
        onDone={vi.fn()}
      />,
    );
    expect(screen.getByText('Günlük Zafer Sandığı hazır!')).toBeInTheDocument();

    rerender(
      <RaidEnd
        outcome={baseOutcome}
        trophies={false}
        fleet={[]}
        victoryChest={{ stars: 3, goal: 3, state: 'claimable' }}
        onDone={vi.fn()}
      />,
    );
    expect(screen.queryByText('Günlük Zafer Sandığı hazır!')).toBeNull();
  });
});
