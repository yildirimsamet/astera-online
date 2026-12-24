import { COMMUNITY_POLICY_VERSION } from '@astera/rules';
import { starterBase } from '@astera/rules/base2d';
import { challengeOf } from '@astera/rules/siege2d';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import type { ChallengeView } from '../src/api/v2Schemas.js';
import i18n, { currentLanguage } from '../src/i18n/index.js';
import { ChatScreen } from '../src/screens/ChatScreen.js';
import { ClanScreen } from '../src/screens/ClanScreen.js';
import { LeaderboardScreen } from '../src/screens/LeaderboardScreen.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import { ChampionMark } from '../src/v2base/ChampionMark.js';

/** THE CHAMPION MARK (C3 item 5) beside the names of last week's first three, and the clan list's friendly battle (item 4). */
const now = new Date();
const view: ChallengeView = {
  week: 2, startsAt: '', endsAt: '', setup: challengeOf(2), attacks: { used: 0, max: 3 }, open: null, mine: null, top: [], rewards: [],
  champions: [{ rank: 1, playerId: 'ada', name: 'Ada' }, { rank: 3, playerId: 'me', name: 'Vantage' }],
};
const fight = vi.fn();
const game: BaseGame = {
  raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), fight, watchMock: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false,
  openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn(),
};
const mark = (rank: number) => i18n.t('base2.challenge.champion', { rank });

let api: Api;
let asked: ReturnType<typeof vi.fn<Api['v2Challenge']>>;
let client: QueryClient;
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn(); });
beforeEach(() => {
  vi.clearAllMocks();
  api = new Api({ fetch: () => new Promise<Response>(() => undefined) });
  asked = vi.fn<Api['v2Challenge']>(() => Promise.resolve(view));
  api.v2Challenge = asked;
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(cleanup);
const mount = (node: ReactNode, inBase = true) => render(
  <QueryClientProvider client={client}><ApiProvider api={api}><ToastProvider><BaseGameContext.Provider value={inBase ? game : null}>{node}</BaseGameContext.Provider></ToastProvider></ApiProvider></QueryClientProvider>,
);

describe('the mark itself', () => {
  it('is worn by the first three alone, and a list of names asks once', async () => {
    mount(<>{['ada', 'me', 'nobody', 'x1', 'x2', 'x3'].map((id) => <ChampionMark key={id} playerId={id} />)}</>);
    expect(await screen.findByRole('img', { name: mark(1) })).toBeInTheDocument();
    expect(screen.getAllByRole('img').map((i) => i.getAttribute('alt'))).toEqual([mark(1), mark(3)]);
    mount(<ChampionMark playerId="ada" />);
    expect(asked).toHaveBeenCalledTimes(1);
  });
  it('is not drawn, and nothing is asked, outside the base game', () => {
    mount(<ChampionMark playerId="ada" />, false);
    expect(screen.queryByRole('img')).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });
  it('a server that has no challenge leaves the names as they were', async () => {
    asked.mockRejectedValue(new Error('no'));
    mount(<ChampionMark playerId="ada" />);
    await waitFor(() => { expect(asked).toHaveBeenCalledTimes(1); });
    expect(screen.queryByRole('img')).toBeNull();
  });
});

it('the trophy ranking wears it', async () => {
  const ladder = ['ada', 'bora'].map((playerId, i) => ({ rank: i + 1, playerId, username: playerId === 'ada' ? 'Ada' : 'Bora', country: 'TR', planetId: `w${String(i)}`, planetName: 'Vega', score: 900 - i, km: 5, clan: null }));
  client.setQueryData(['leaderboard'], { ranking: 'TROPHIES', honorEnabled: false, ladder, you: ladder[1] });
  mount(<LeaderboardScreen onFocusPlanet={vi.fn()} />);
  const img = await screen.findByRole('img', { name: mark(1) });
  expect(img.closest('.gk-lb__row')).toHaveTextContent('Ada');
  expect(screen.queryAllByRole('img', { name: /last week’s challenge/ })).toHaveLength(1);
});

it('the chat wears it beside the author, on my own line too', async () => {
  client.setQueryData(keys.communityPolicy, { version: COMMUNITY_POLICY_VERSION, acceptedAt: now });
  client.setQueryData(keys.chatMessagesFor(currentLanguage()), { pageParams: [null], pages: [{ nextBefore: null, messages: [
    { id: 'one', authorPlayerId: 'ada', planetId: 'w1', username: 'Ada', content: 'Hello', language: 'en', createdAt: now, self: false },
    { id: 'two', authorPlayerId: 'bora', planetId: 'w2', username: 'Bora', content: 'Hi', language: 'en', createdAt: now, self: false },
    { id: 'three', authorPlayerId: 'me', planetId: 'w3', username: 'Vantage', content: 'Hey', language: 'en', createdAt: now, self: true },
  ] }] });
  client.setQueryData(keys.chatUnreadFor(currentLanguage()), { count: 0 });
  mount(<ChatScreen isAdmin={false} initialChannel="general" onFocusPlanet={vi.fn()} />);
  expect((await screen.findByRole('img', { name: mark(1) })).closest('.gk-bubble__head')).toHaveTextContent('Ada');
  expect(screen.getByRole('img', { name: mark(3) }).closest('.gk-bubble__head')).toHaveTextContent('Vantage');
  expect(screen.getAllByRole('img', { name: /last week’s challenge/ })).toHaveLength(2);
});

describe('the clan\'s member list', () => {
  const seat = (playerId: string, username: string, slot: number) => ({ playerId, username, role: slot === 0 ? 'LEADER' as const : 'MEMBER' as const, slot, joinedAt: now, matureAt: now, mature: true, aidEnabled: true, lastActiveAt: now, activeRecently: true });
  const open = async (inBase = true) => {
    client.setQueryData(keys.communityPolicy, { version: COMMUNITY_POLICY_VERSION, acceptedAt: now });
    client.setQueryData(keys.clanHome, { state: 'MEMBER', requests: [], members: [seat('ada', 'Ada', 0), seat('me', 'Vantage', 1), seat('bora', 'Bora', 2)],
      clan: { id: 'c', name: 'Orbit Wardens', tag: 'ORB', description: '', recruiting: true, score: 1, role: 'MEMBER', matureAt: now, mature: true, aidEnabled: true } });
    client.setQueryData(['leaderboard'], { ranking: 'TROPHIES', honorEnabled: false, ladder: [], you: { rank: 1, playerId: 'me', username: 'Vantage', score: 0, clan: null } });
    client.setQueryData(keys.v2Base, { planetId: 'p1', version: 1, serverNow: Date.now(), trophies: 0, doc: starterBase(Date.now()) });
    mount(<ClanScreen />, inBase);
    fireEvent.click(await screen.findByRole('tab', { name: new RegExp(i18n.t('clan.tabs.members')) }));
    return within(document.querySelector<HTMLElement>('.gk-crewlist')!).getAllByRole('listitem');
  };
  const friendly = i18n.t('base2.friendly.title');
  it('marks the champions, and gives each mate but me a friendly battle', async () => {
    const [ada, me, bora] = await open();
    expect(await within(ada!).findByRole('img', { name: mark(1) })).toBeInTheDocument();
    expect(within(me!).getByRole('img', { name: mark(3) })).toBeInTheDocument();
    expect(within(bora!).queryByRole('img')).toBeNull();
    for (const mate of [ada!, bora!]) expect(within(mate).getByRole('button', { name: new RegExp(friendly) })).toBeInTheDocument();
    expect(within(me!).queryByRole('button', { name: new RegExp(friendly) })).toBeNull();
    fireEvent.click(within(bora!).getByRole('button', { name: new RegExp(friendly) }));
    expect(screen.getByRole('dialog', { name: 'Bora' })).toHaveTextContent(i18n.t('base2.friendly.lost'));
  });
  it('has neither in the old galaxy', async () => {
    const rows = await open(false);
    expect(rows).toHaveLength(3);
    expect(screen.queryByRole('button', { name: new RegExp(friendly) })).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });
});
