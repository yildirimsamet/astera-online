import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase } from '@astera/rules/base2d';
import { LESSON_IDS, challengeOf } from '@astera/rules/siege2d';
import type { ChallengeView, LessonsView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame, type ChallengePage } from '../src/v2base/baseGame.js';

/** The weekly challenge's button on the base (C3 item 4): right over the battle log, with the news it carries, and gone where the log is. */
const T0 = Date.UTC(2026, 11, 24, 12);
const api = vi.hoisted(() => ({ v2Base: vi.fn(), v2RaidLog: vi.fn(), v2Command: vi.fn(), welcome: vi.fn(), openWelcome: vi.fn(), v2Challenge: vi.fn(), v2Lessons: vi.fn(), v2FriendlyLog: vi.fn() }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/api/queries.js', async () => ({
  ...await vi.importActual<Record<string, unknown>>('../src/api/queries.js'),
  usePending: () => ({ data: { pending: [] } }), useClanBadge: () => ({ data: undefined }),
}));
vi.mock('../src/v2base/BaseScene.js', () => ({
  BaseScene: ({ onWarm }: { onWarm?: () => void }) => { useEffect(() => { onWarm?.(); }, [onWarm]); return <div data-testid="base-scene" />; },
}));
vi.mock('../src/v2base/sceneReady.js', () => ({ ArrivalCurtain: () => null, ScenePending: () => null }));
vi.mock('../src/v2base/MachineLayer.js', () => ({ MachineLayer: () => null }));
vi.mock('../src/v2base/ParkedFleet.js', () => ({ ParkedFleet: () => null }));
const { V2Shell } = await import('../src/v2base/V2Shell.js');

const view = (over: Partial<ChallengeView> = {}): ChallengeView => ({
  week: 1, startsAt: '2026-12-21T06:00:00.000Z', endsAt: '2026-12-28T06:00:00.000Z', setup: challengeOf(1), attacks: { used: 1, max: 3 }, open: null, mine: null, top: [], champions: [], rewards: [], ...over,
});
/** The teaching battles with the first ones won (`paid`) or won and unpaid; all of them paid unless said. */
const lessons = (paid = 6, unpaid = 0): LessonsView => ({ lessons: LESSON_IDS.map((id, k) => ({ id, state: k < paid ? 'claimed' : k < paid + unpaid ? 'passed' : k === paid + unpaid ? 'open' : 'locked', reward: { alloy: 1, crystal: 1, gems: 2 } })) });
// jsdom has no scrollIntoView, which the chapters call.
Element.prototype.scrollIntoView = () => undefined;
const fight = vi.fn();
const game: BaseGame = {
  raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), fight, watchMock: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: true,
  openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn(),
};
const onAsk = vi.fn();
const shell = (ask: ChallengePage | null = null) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ToastProvider><BaseGameContext.Provider value={game}>
      <V2Shell shown story={null} onStory={() => undefined} shopShelf={null} onShopShelf={() => undefined} onHands={() => undefined} challengeAsk={ask} onChallengeAsk={onAsk} />
    </BaseGameContext.Provider></ToastProvider>
  </QueryClientProvider>,
);
const title = i18n.t('base2.challenge.title');
const chapters = i18n.t('base2.lessons.title');
/** While a chapter is left to win its spoken name leads with the chapters; the week's follows. */
const door = () => screen.findByRole('button', { name: new RegExp(`^(${chapters}|${title})`) });
const log = () => screen.findByRole('button', { name: i18n.t('base2.log.open') });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.setItem('astera.v2.tutorial', JSON.stringify({ skipped: true }));
  api.v2Base.mockResolvedValue({ planetId: 'p1', version: 1, serverNow: T0, trophies: 100, doc: settleDoc(starterBase(T0), T0) });
  api.v2RaidLog.mockResolvedValue([]);
  api.v2FriendlyLog.mockResolvedValue([]);
  api.welcome.mockResolvedValue({ welcome: null });
  api.v2Challenge.mockResolvedValue(view());
  api.v2Lessons.mockResolvedValue(lessons());
});
afterEach(() => { cleanup(); localStorage.clear(); });

describe('the challenge\'s button', () => {
  it('stands right over the battle log with the attacks left', async () => {
    shell();
    const key = await door();
    expect(key).toHaveTextContent('2');
    expect(key).toHaveAccessibleName(`${title} · ${i18n.t('base2.challenge.attacks', { left: 2, max: 3 })}`);
    expect(key.compareDocumentPosition(await log()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(key.closest('.v2-base__left')).toContainElement(await log());
  });
  it('carries no count when the attacks are spent', async () => {
    api.v2Challenge.mockResolvedValue(view({ attacks: { used: 3, max: 3 } }));
    shell();
    expect((await door()).textContent).toBe('');
  });
  it('wears a gift instead of the count while a reward waits', async () => {
    api.v2Challenge.mockResolvedValue(view({ week: 2, rewards: [{ week: 1, rank: 2, stars: 3, gems: 40 }] }));
    shell();
    const key = await door();
    expect(key).toHaveAccessibleName(`${title} · ${i18n.t('base2.challenge.waits')}`);
    expect(key.textContent).toBe('');
    expect(key.querySelector('.gk-round__gift')).not.toBeNull();
  });
  it('wears a gift for a won lesson not yet paid, and none for one that is only open', async () => {
    api.v2Lessons.mockResolvedValue(lessons(1, 1));
    shell();
    await waitFor(async () => { expect((await door()).querySelector('.gk-round__gift')).not.toBeNull(); });
    expect(await door()).toHaveAccessibleName(`${chapters} · ${i18n.t('base2.lessons.count', { won: 2, total: 6 })} · ${title} · ${i18n.t('base2.challenge.waits')}`);
    cleanup();
    api.v2Lessons.mockResolvedValue(lessons(1));
    shell();
    expect(await door()).toHaveTextContent('2');
    expect((await door()).querySelector('.gk-round__gift')).toBeNull();
  });
  it('leads with the chapters while one is not won, and then says the week\'s attacks left', async () => {
    api.v2Lessons.mockResolvedValue(lessons(1));
    shell();
    const attacks = i18n.t('base2.challenge.attacks', { left: 2, max: 3 });
    await waitFor(async () => { expect(await door()).toHaveAccessibleName(`${chapters} · ${i18n.t('base2.lessons.count', { won: 1, total: 6 })} · ${title} · ${attacks}`); });
    expect(i18n.getFixedT('tr')('base2.lessons.count', { won: 1, total: 6 })).toBe('1/6 kazanıldı');
    cleanup();
    // The last one won and its reward still to be taken: nothing is left to win.
    api.v2Lessons.mockResolvedValue(lessons(5, 1));
    shell();
    await waitFor(async () => { expect(await door()).toHaveAccessibleName(`${title} · ${i18n.t('base2.challenge.waits')}`); });
  });
  it('opens on the lessons while one is left, and nothing of them opens by itself', async () => {
    api.v2Lessons.mockResolvedValue(lessons(0));
    shell();
    await waitFor(() => { expect(api.v2Lessons).toHaveBeenCalled(); });
    const key = await door();
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(key);
    expect(await screen.findByRole('dialog', { name: i18n.t('base2.lessons.title') })).toBeInTheDocument();
  });
  it('is not there, and nothing is asked, until the first lessons are over', async () => {
    localStorage.clear();
    shell();
    await screen.findByTestId('v2-tutorial-coach');
    expect(screen.queryByRole('button', { name: new RegExp(`^${title}`) })).toBeNull();
    expect(api.v2Challenge).not.toHaveBeenCalled();
    expect(api.v2Lessons).not.toHaveBeenCalled();
  });
  it('is not there when the server has no challenge to show', async () => {
    api.v2Challenge.mockRejectedValue(new Error('gone'));
    shell();
    await log();
    expect(screen.queryByRole('button', { name: new RegExp(`^${title}`) })).toBeNull();
  });
  it('opens the screen and steps aside with the log; a battle chosen there closes it and goes to the game', async () => {
    api.v2Challenge.mockResolvedValue(view({ open: 'm3' }));
    shell();
    fireEvent.click(await door());
    expect(await screen.findByRole('dialog', { name: title })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: i18n.t('base2.log.open') })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: i18n.t('base2.challenge.resume') }));
    expect(fight).toHaveBeenCalledWith({ kind: 'RESUME', id: 'm3' });
    expect(screen.queryByRole('dialog', { name: title })).toBeNull();
  });
  it('is opened from outside on the page it is asked for, and the ask is spent', async () => {
    shell('THIS');
    expect(await screen.findByRole('dialog', { name: title })).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: i18n.t('base2.challenge.tabs.RANKING') })).toHaveAttribute('aria-selected', 'true');
    expect(onAsk).toHaveBeenCalledWith(null);
    await act(async () => { await Promise.resolve(); });
  });
});
