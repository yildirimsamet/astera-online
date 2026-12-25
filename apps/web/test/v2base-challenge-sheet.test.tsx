import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SHIPS } from '@astera/rules/base2d';
import { challengeOf } from '@astera/rules/siege2d';
import type { ChallengeLine, ChallengeView } from '../src/api/v2Schemas.js';
import { keys } from '../src/api/keys.js';
import i18n from '../src/i18n/index.js';
import { BaseGameContext, type BaseGame, type ChallengePage, type MockFight } from '../src/v2base/baseGame.js';
import { readPick, writePick } from '../src/v2base/challengeModel.js';

/** The weekly challenge on the screen (C3 item 3). */
const api = vi.hoisted(() => ({ v2Challenge: vi.fn(), v2ChallengeTop: vi.fn(), v2ClaimChallenge: vi.fn(), v2Base: vi.fn(() => Promise.reject(new Error('not asked'))) }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/ui/Toast.js', () => ({ useToast: () => vi.fn(), describe: () => 'lost' }));
vi.mock('../src/game-ui/GemDelivery.js', () => ({ GemDelivery: ({ gems, title }: { gems: number; title: string }) => <p>{`${String(gems)} gems fly: ${title}`}</p> }));
const { ChallengeSheet } = await import('../src/v2base/ChallengeSheet.js');

const NOW = Date.parse('2026-12-24T06:00:00.000Z');
const setup = challengeOf(2);
const [first, second] = setup.ships.map((s) => s.ship);
if (!first || !second) throw new Error('two ships or more');
const line = (rank: number, over: Partial<ChallengeLine> = {}): ChallengeLine => ({ rank, playerId: `p${String(rank)}`, name: `Commander ${String(rank)}`, stars: 2, percent: 100 - rank, ticks: 3900 + rank * 30, skinId: null, ...over });
/** The places taken, podium and list as one: a free step of the podium is not one. */
const places = () => screen.getAllByRole('listitem').filter((li) => li.querySelector('[data-rank]') !== null);
const gemsOf = (el: Element) => el.querySelector('[data-gems]')?.getAttribute('data-gems') ?? null;
const base: ChallengeView = {
  week: 2, startsAt: '2026-12-21T06:00:00.000Z', endsAt: '2026-12-28T06:00:00.000Z', setup, attacks: { used: 1, max: 3 }, open: null,
  mine: { rank: 7, stars: 2, percent: 64, ticks: 3900 }, top: [], champions: [], rewards: [],
};
const shipName = (ship: keyof typeof SHIPS) => i18n.t(`base2.ships.${ship}`);

let onFight: ReturnType<typeof vi.fn<(f: MockFight) => void>>;
let onWatch: ReturnType<typeof vi.fn<(id: string, back: ChallengePage) => void>>;
const game: BaseGame = {
  raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: true, openStore: vi.fn(), openShop: vi.fn(),
  handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn(),
};
function Paged({ start }: { start: ChallengePage }) {
  const [page, setPage] = useState(start);
  return <ChallengeSheet now={NOW} page={page} onPage={setPage} onFight={onFight} onWatch={onWatch} onClose={() => undefined} />;
}
const open = (over: Partial<ChallengeView> = {}, page: ChallengePage = 'ATTACK') => {
  const view = { ...base, ...over };
  api.v2Challenge.mockResolvedValue(view);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(keys.v2Challenge, view);
  render(<QueryClientProvider client={client}><BaseGameContext.Provider value={game}><Paged start={page} /></BaseGameContext.Provider></QueryClientProvider>);
  return view;
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const more = (ship: keyof typeof SHIPS) => button(i18n.t('launch.more', { name: shipName(ship) }));
const fewer = (ship: keyof typeof SHIPS) => button(i18n.t('launch.fewer', { name: shipName(ship) }));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  onFight = vi.fn();
  onWatch = vi.fn();
});
afterEach(cleanup);

describe('the attack side', () => {
  it('says the base, what makes it hard, the time left, the attacks left and my best', () => {
    open();
    const sheet = screen.getByRole('dialog', { name: 'Weekly Challenge' });
    expect(sheet).toHaveTextContent('Gun Line');
    expect(sheet).toHaveTextContent('Snipers and Lancers');
    expect(sheet).toHaveTextContent('Ends in 4d');
    expect(sheet).toHaveTextContent('Attacks left: 2/3');
    expect(sheet).toHaveTextContent('64%');
    expect(sheet).toHaveTextContent('2:10.00');
    expect(sheet).toHaveTextContent('Place 7');
  });
  it('an empty fleet locks both presses with the reason; a ship opens them, and the fleet is remembered', () => {
    open();
    for (const name of [/Practice/, /^Attack.*Choose ships/]) expect(button(name)).toBeDisabled();
    fireEvent.click(more(first));
    fireEvent.click(more(first));
    fireEvent.click(more(second));
    fireEvent.click(fewer(first));
    expect(readPick(2, setup)).toEqual({ [first]: 1, [second]: 1 });
    expect(screen.getByRole('dialog')).toHaveTextContent(`${String(SHIPS[first].housing + SHIPS[second].housing)} / ${String(setup.room)}`);
    fireEvent.click(button(/^Practice/));
    fireEvent.click(button(/^Attack/));
    expect(onFight.mock.calls.map(([f]) => f)).toEqual([
      { kind: 'PRACTICE', view: expect.objectContaining({ week: 2 }) as ChallengeView, pick: { [first]: 1, [second]: 1 } },
      { kind: 'CHALLENGE', view: expect.objectContaining({ week: 2 }) as ChallengeView, pick: { [first]: 1, [second]: 1 } },
    ]);
  });
  it('a plus past the room is refused with the reason and changes nothing', () => {
    const full = { [first]: Math.floor(setup.room / SHIPS[first].housing) };
    writePick(2, full);
    open();
    expect(screen.queryByText('No room for this ship')).toBeNull();
    fireEvent.click(more(first));
    expect(screen.getByRole('status')).toHaveTextContent('No room for this ship');
    expect(readPick(2, setup)).toEqual(full);
    fireEvent.click(fewer(first));
    expect(screen.queryByText('No room for this ship')).toBeNull();
  });
  it('a held plus keeps adding, and stops at the room', () => {
    vi.useFakeTimers();
    try {
      open();
      fireEvent.pointerDown(more(first));
      act(() => { vi.advanceTimersByTime(20_000); });
      fireEvent.pointerUp(more(first));
      expect(readPick(2, setup)).toEqual({ [first]: Math.floor(setup.room / SHIPS[first].housing) });
    } finally { vi.useRealTimers(); }
  });
  it('no attack left locks the attack and says when the next week begins; practice stays', () => {
    writePick(2, { [first]: 1 });
    open({ attacks: { used: 3, max: 3 } });
    expect(button(/Attack.*New in 4d/)).toBeDisabled();
    fireEvent.click(button(/^Practice/));
    expect(onFight).toHaveBeenCalledTimes(1);
  });
  it('a battle still running offers to go on instead of a new attack', () => {
    open({ open: 'm9' });
    expect(screen.queryByRole('button', { name: /^Attack/ })).toBeNull();
    fireEvent.click(button('Continue'));
    expect(onFight).toHaveBeenCalledWith({ kind: 'RESUME', id: 'm9' });
  });
});

it('never says I have not attacked when no attack of mine is ranked', () => {
  open({ attacks: { used: 1, max: 3 }, mine: null });
  expect(screen.getByText('The best of your 3 attacks counts.')).toBeInTheDocument();
});

describe('a reward that waits', () => {
  it('is claimed once on a double press, and its gems fly to the counter', async () => {
    let pay: (paid: { applied: true; gems: number }) => void = () => undefined;
    api.v2ClaimChallenge.mockReturnValue(new Promise((resolve) => { pay = resolve; }));
    open({ rewards: [{ week: 1, rank: 2, stars: 3, gems: 40 }] });
    expect(screen.getByText('You came #2 last week')).toBeInTheDocument();
    const claim = button(/^Claim/);
    fireEvent.click(claim);
    fireEvent.click(claim);
    await act(async () => { pay({ applied: true, gems: 40 }); await Promise.resolve(); });
    expect(await screen.findByText('40 gems fly: You came #2 last week')).toBeInTheDocument();
    expect(api.v2ClaimChallenge).toHaveBeenCalledTimes(1);
    expect(api.v2ClaimChallenge).toHaveBeenCalledWith(1);
    expect(screen.queryByRole('button', { name: /^Claim/ })).toBeNull();
  });
  it('already taken elsewhere pays nothing and goes away', async () => {
    api.v2ClaimChallenge.mockResolvedValue({ applied: false });
    open({ rewards: [{ week: 1, rank: 2, stars: 3, gems: 40 }] });
    fireEvent.click(button(/^Claim/));
    await waitFor(() => { expect(screen.queryByRole('button', { name: /^Claim/ })).toBeNull(); });
    expect(screen.queryByText(/gems fly/)).toBeNull();
  });
});

describe('the ranking', () => {
  it('is the second tab: twelve places and more, mine lit, the rules one press away', () => {
    open({ top: Array.from({ length: 12 }, (_, i) => line(i + 1)) });
    fireEvent.click(screen.getByRole('tab', { name: /Ranking/ }));
    const rows = places();
    expect(rows).toHaveLength(12);
    expect(rows[11]).toHaveTextContent('Commander 12');
    expect(rows[11]).toHaveTextContent('88%');
    expect(rows[11]).toHaveTextContent('2:22.00');
    expect(rows.filter((r) => r.getAttribute('aria-current') === 'true')).toEqual([rows[6]]);
    expect(screen.queryByText(/One star earns 10 gems/)).toBeNull();
    fireEvent.click(button('Rewards and order'));
    expect(screen.getAllByText(/One star earns 10 gems/)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /^Attack/ })).toBeNull();
  });
  it('shows beside each commander the gems their place pays, none without a star', () => {
    open({ top: [...[1, 2, 3, 4].map((rank) => line(rank)), line(5, { stars: 0, percent: 40 })], mine: { rank: 73, stars: 1, percent: 55, ticks: 2700 } }, 'THIS');
    expect(places().map(gemsOf)).toEqual(['60', '40', '30', '10', null]);
    expect(places()[3]).toHaveTextContent('10 Gems');
    expect(gemsOf(document.querySelector('[data-challenge-mine]')!)).toBe('10');
  });
  it('keeps the free steps of the podium in sight, with what they pay', () => {
    open({ top: [line(1)], mine: null }, 'THIS');
    expect(places()).toHaveLength(1);
    expect([...document.querySelectorAll('[data-place]')].map(gemsOf)).toEqual(['60', '40', '30']);
    expect(screen.getAllByText('Free')).toHaveLength(2);
  });
  it('pins my place under a list I am not on', () => {
    open({ top: [line(1), line(2)], mine: { rank: 73, stars: 1, percent: 55, ticks: 2700 } }, 'THIS');
    expect(places()).toHaveLength(2);
    const pinned = document.querySelector('[data-challenge-mine]');
    expect(pinned).toHaveTextContent('73');
    expect(pinned).toHaveTextContent('55%');
    expect(pinned).toHaveTextContent('1:30.00');
  });
  it('tells two commanders within the same second apart, and says what decides', () => {
    open({ top: [line(1, { stars: 3, percent: 100, ticks: 3601 }), line(2, { stars: 3, percent: 100, ticks: 3625 })] }, 'THIS');
    const [ahead, behind] = places();
    expect(ahead).toHaveTextContent('2:00.03');
    expect(behind).toHaveTextContent('2:00.83');
    fireEvent.click(button('Rewards and order'));
    expect(screen.getAllByText('Order: stars, destruction, time. If all are equal, the battle that ended first ranks higher.')).toHaveLength(1);
  });
  it('last week\'s rows can be watched, and lead back to that list', async () => {
    api.v2ChallengeTop.mockResolvedValue({ week: 1, top: [1, 2, 3, 4].map((rank) => line(rank, { battleId: `b${String(rank)}` })), mine: null });
    open({ top: [1, 2, 3, 4].map((rank) => line(rank)), champions: [{ rank: 1, playerId: 'p1', name: 'Commander 1' }] }, 'THIS');
    // The champion of the last finished week wears the mark beside the name.
    expect(screen.getAllByRole('img', { name: /last week’s challenge/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole('radio', { name: 'Last week' }));
    const watch = await screen.findAllByRole('button', { name: /^Watch/ });
    expect(watch).toHaveLength(4);
    expect(api.v2ChallengeTop).toHaveBeenCalledWith(1);
    expect(screen.queryByRole('img', { name: /last week’s challenge/ }), 'the podium itself says it there').toBeNull();
    for (const [i, id] of [[1, 'b2'], [3, 'b4']] as const) {
      fireEvent.click(watch[i]!);
      expect(onWatch).toHaveBeenLastCalledWith(id, 'LAST');
    }
  });
  it('last week has its own base, no time left and my own place under its list', async () => {
    api.v2ChallengeTop.mockResolvedValue({ week: 1, top: [line(1)], mine: { rank: 64, stars: 1, percent: 51, ticks: 2700 } });
    open({}, 'LAST');
    await waitFor(() => { expect(document.querySelector('[data-challenge-mine]')).toHaveTextContent('64'); });
    const sheet = screen.getByRole('dialog');
    expect(sheet).toHaveTextContent(i18n.t(`base2.challenge.bases.${challengeOf(1).id}.name`));
    expect(sheet).not.toHaveTextContent('Gun Line');
    expect(sheet).not.toHaveTextContent('Ends in');
  });
  it('writes a percentage the way the language does', async () => {
    await i18n.changeLanguage('tr');
    open();
    expect(screen.getByRole('dialog')).toHaveTextContent('%64');
    await i18n.changeLanguage('en');
  });
  it('a week nobody has attacked says so', () => {
    open({ mine: null }, 'THIS');
    expect(screen.getByText('Nobody has attacked yet')).toBeInTheDocument();
  });
  it('the first week of all has no week before it to show', () => {
    open({ week: 1 }, 'THIS');
    expect(screen.queryByRole('radio', { name: 'Last week' })).toBeNull();
  });
});
