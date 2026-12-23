import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import i18n from '../src/i18n/index.js';
import type * as Sound from '../src/lib/sound.js';
import { RewardsScreen } from '../src/screens/RewardsScreen.js';
import { WelcomeWeek } from '../src/screens/WelcomeWeek.js';
import { useRewardsWaiting } from '../src/api/queries.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import { urlOf } from './starterVesselFixture.js';

const sound = vi.hoisted(() => ({ playSound: vi.fn() }));
vi.mock('../src/lib/sound.js', async (original) => ({ ...await original<typeof Sound>(), ...sound }));
vi.mock('../src/screens/CosmeticPreview.js', () => ({ CosmeticPreview: ({ id, asleep = false }: { id: string; asleep?: boolean }) => <div data-testid="live-skin" data-asleep={String(asleep)}>{id}</div> }));

const HOUR = 3_600_000;
const BASE_GAME: BaseGame = {
  raids: [], attack: () => undefined, abort: () => undefined, aborting: null, watch: () => undefined, openBase: () => undefined, toGalaxy: () => undefined,
  onBase: false, openStore: () => undefined, openShop: () => undefined, handsOn: false, ordersFor: null, openOrders: () => undefined, closeOrders: () => undefined,
};
const state = (over: Record<string, unknown> = {}) => ({ welcome: { opened: 2, box: 3, readyAt: new Date(Date.now() - 1000).toISOString(), preview: { alloy: 160, crystal: 240 }, ...over } });

const harness = (welcome: object) => {
  const fetcher = vi.fn((input: RequestInfo | URL) => {
    const url = urlOf(input);
    const body = url.includes('/api/welcome/open')
      ? { granted: { alloy: 160, crystal: 240 }, ...state({ opened: 3, box: 4, readyAt: new Date(Date.now() + 20 * HOUR).toISOString() }) }
      : welcome;
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }));
  });
  const api = new Api({ fetch: fetcher as unknown as typeof globalThis.fetch });
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={queries}><ApiProvider api={api}><ToastProvider><WelcomeWeek /></ToastProvider></ApiProvider></QueryClientProvider>);
  return { opened: () => fetcher.mock.calls.filter(([input]) => urlOf(input as RequestInfo).includes('/api/welcome/open')) };
};
const cell = (box: number) => screen.getByTestId(`welcome-box-${String(box)}`);

beforeEach(async () => { await i18n.changeLanguage('en'); sound.playSound.mockClear(); });
afterEach(() => { cleanup(); });

/** New Commander 7 Days as one board (owner 2026-11-18): the whole week at a glance, the box opened in place. */
describe('the welcome board', () => {
  it('shows all seven boxes: the opened ones, the one to open with what it holds, and those ahead', async () => {
    harness(state());
    expect(await screen.findByTestId('welcome-week')).toHaveTextContent(/New Commander · 7 Boxes/u);
    expect([1, 2, 3, 4, 5, 6, 7].map(box => cell(box).dataset.state)).toEqual(['opened', 'opened', 'ready', 'later', 'later', 'later', 'later']);
    expect(cell(1)).toHaveAccessibleName(/Commander box 1\/7.*Opened/u);
    const ready = within(cell(3)).getByRole('button', { name: /Commander box 3\/7/u });
    expect(ready).toHaveTextContent('240');
    expect(ready).toHaveTextContent('160');
  });

  it('says when the next box comes, in the rules\' own number', async () => {
    harness(state());
    // Owner 2026-12-23: one line. What the boxes hold is drawn on them and on the stage.
    expect(await screen.findByTestId('welcome-rule')).toHaveTextContent('The next box is ready 20 hours after you open one, and it waits for you.');
  });

  it('opens the ready box with the crate\'s hold, and pours it into the store', async () => {
    const { opened } = harness(state());
    const ready = await within(await screen.findByTestId('welcome-box-3')).findByRole('button');
    fireEvent.keyDown(ready, { key: 'Enter' });
    await waitFor(() => { expect(opened()).toHaveLength(1); });
    expect(sound.playSound).toHaveBeenCalledWith('crate');
    expect(await screen.findByTestId('welcome-poured')).toHaveTextContent(/240.*160|160.*240/u);
  });

  it('gives the next box its wait while it is not ready, with nothing to press', async () => {
    harness(state({ readyAt: new Date(Date.now() + 5 * HOUR).toISOString() }));
    await screen.findByTestId('welcome-week');
    expect(cell(3).dataset.state).toBe('waiting');
    expect(cell(3)).toHaveTextContent(/in 5h/u);
    expect(within(cell(3)).queryByRole('button')).toBeNull();
  });

  it('shows the third with the Helios Ring and the seventh as the big box with Titan Drive and escalating fixed cache', async () => {
    harness(state());
    await screen.findByTestId('welcome-week');
    expect(cell(3)).toHaveTextContent(/Helios Ring/u);
    expect(cell(7).dataset.big).toBe('');
    expect(cell(7)).toHaveTextContent(/Big box/u);
    expect(cell(7)).toHaveTextContent(/Titan Drive/u);
    expect(cell(7)).toHaveTextContent('3K');
    expect(cell(7)).toHaveTextContent('1.8K');
    expect(cell(7)).toHaveTextContent('500');
  });

  it('shows nothing once the seven are open, or for an account without the week', async () => {
    harness(state({ opened: 7, box: null, readyAt: null, preview: null }));
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(screen.queryByTestId('welcome-week')).toBeNull();
    cleanup();
    harness({ welcome: null });
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(screen.queryByTestId('welcome-week')).toBeNull();
  });
});

/** Owner 2026-12-23: the week's looks are seen, not read: on a stage over the boxes, on their own boxes, and as they are won. */
describe('the looks of the week', () => {
  const stage = () => screen.findByTestId('welcome-stage');
  const picture = (el: HTMLElement) => [...el.querySelectorAll('img')].map(img => img.getAttribute('src')).join(' ');

  // A stage scrolled out of sight must not go on drawing: that is heat on the phone for nothing.
  it('sleeps while it is scrolled out of sight', async () => {
    const seen: ((entries: { isIntersecting: boolean }[]) => void)[] = [];
    vi.stubGlobal('IntersectionObserver', class { constructor(tell: (entries: { isIntersecting: boolean }[]) => void) { seen.push(tell); } observe() { /* the test tells */ } disconnect() { /* nothing held */ } });
    harness(state());
    const live = await within(await stage()).findByTestId('live-skin');
    expect(live.dataset.asleep).toBe('false');
    act(() => { seen.forEach(tell => { tell([{ isIntersecting: false }]); }); });
    expect(live.dataset.asleep).toBe('true');
    act(() => { seen.forEach(tell => { tell([{ isIntersecting: true }]); }); });
    expect(live.dataset.asleep).toBe('false');
    vi.unstubAllGlobals();
  });

  it('stands the next look on the stage with its name, where it shows and the boxes left', async () => {
    harness(state({ opened: 0, box: 1 }));
    const show = await stage();
    expect(show).toHaveTextContent(/Helios Ring/u);
    expect(show).toHaveTextContent(/all your planets/u);
    expect(show).toHaveTextContent(/3 boxes left/u);
    expect(await within(show).findByTestId('live-skin')).toHaveTextContent('ring-helios');
  });

  it('turns to the other look at a tap, and to the Titan Drive by itself once the ring is won', async () => {
    harness(state());
    const show = await stage();
    expect(show).toHaveTextContent(/Open it now/u);
    fireEvent.click(within(show).getByRole('button', { name: /Titan Drive/u }));
    expect(await within(show).findByTestId('live-skin')).toHaveTextContent('engine-titan');
    expect(show).toHaveTextContent(/5 boxes left/u);
    cleanup();
    harness(state({ opened: 3, box: 4 }));
    expect(await stage()).toHaveTextContent(/Titan Drive.*4 boxes left/u);
  });

  it('draws the look itself on its box, not one more capsule', async () => {
    harness(state());
    await screen.findByTestId('welcome-week');
    expect(picture(cell(3))).toMatch(/ring-helios/u);
    expect(picture(cell(7))).toMatch(/engine-titan/u);
    expect(picture(cell(3))).not.toMatch(/pod-/u);
    expect(picture(cell(4))).toMatch(/pod-closed/u);
  });
});

describe('a look is won', () => {
  const purse = { alloy: 4_000, crystal: 4_000, deuterium: 0, gems: 5 };
  const week = (opened: number, box: number | null) => ({ welcome: { opened, box, readyAt: box === null ? null : new Date(Date.now() - 1000).toISOString(), preview: box === null ? null : purse } });
  const setup = ({ opened = 2, equipment = {}, fails = false, after }: { opened?: number; equipment?: Record<string, string>; fails?: boolean; after?: Promise<void> } = {}) => {
    const cosmeticId = opened === 6 ? 'engine-titan' : 'ring-helios';
    const worn: Record<string, string> = { ...equipment };
    const fetcher = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = urlOf(input);
      const answer = (body: object, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
      if (url.includes('/api/welcome/open')) {
        if (after) return after.then(() => answer({ granted: { ...purse, cosmeticId }, ...week(opened + 1, opened + 2) }));
        return fails ? answer({ error: 'UNDER_ATTACK', message: 'Your base is under attack' }, 409)
          : answer({ granted: { ...purse, cosmeticId }, ...(opened === 6 ? week(7, null) : week(opened + 1, opened + 2)) });
      }
      if (url.includes('/api/cosmetics/equip')) {
        const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as { category: string; cosmeticId: string };
        worn[body.category] = body.cosmeticId;
        return answer({ category: body.category, cosmeticId: body.cosmeticId });
      }
      if (url.includes('/api/skins')) return answer({ ownedSkinIds: [], ownedCosmeticIds: [cosmeticId], equipment: worn, planets: [{ id: 'home', name: 'Home', skinId: null }] });
      return answer(week(opened, opened + 1));
    });
    const api = new Api({ fetch: fetcher as unknown as typeof globalThis.fetch });
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const showWorld = vi.fn();
    render(<QueryClientProvider client={queries}><ApiProvider api={api}><ToastProvider>
      <BaseGameContext.Provider value={{ ...BASE_GAME, showWorld }}><WelcomeWeek /></BaseGameContext.Provider>
    </ToastProvider></ApiProvider></QueryClientProvider>);
    return { showWorld, opens: () => fetcher.mock.calls.filter(([input]) => urlOf(input as RequestInfo).includes('/api/welcome/open')), equips: () => fetcher.mock.calls.filter(([input]) => urlOf(input as RequestInfo).includes('/api/cosmetics/equip')) };
  };
  const openBox = async (box: number) => { fireEvent.keyDown(await within(await screen.findByTestId(`welcome-box-${String(box)}`)).findByRole('button'), { key: 'Enter' }); };
  const reveal = () => screen.findByRole('dialog', { name: 'New look' });

  it('shows the ring that was in the box with what came beside it, and says it is on', async () => {
    const { showWorld } = setup({ equipment: { RING: 'ring-helios' } });
    await openBox(3);
    const won = await reveal();
    expect(won).toHaveTextContent(/Helios Ring/u);
    expect(won).toHaveTextContent('4K');
    expect(await within(won).findByText('On all your planets now')).toBeInTheDocument();
    expect(within(won).queryByRole('button', { name: 'Equip appearance' })).toBeNull();
    fireEvent.click(await within(won).findByRole('button', { name: 'Show in the galaxy' }));
    expect(showWorld).toHaveBeenCalledWith('home');
    await waitFor(() => { expect(screen.queryByRole('dialog', { name: 'New look' })).toBeNull(); });
  });

  it('offers to equip it when another ring is worn, and says so once it is on', async () => {
    const { equips } = setup({ equipment: { RING: 'ring-saturn' } });
    await openBox(3);
    const won = await reveal();
    fireEvent.click(await within(won).findByRole('button', { name: 'Equip appearance' }));
    await waitFor(() => { expect(equips()).toHaveLength(1); });
    expect(await within(won).findByText('On all your planets now')).toBeInTheDocument();
  });

  it('keeps the seventh box\'s moment although the week is over', async () => {
    setup({ opened: 6, equipment: { ENGINE: 'engine-titan' } });
    await openBox(7);
    const won = await reveal();
    expect(won).toHaveTextContent(/Titan Drive/u);
    expect(await within(won).findByText('On all your fleets now')).toBeInTheDocument();
    expect(within(won).queryByRole('button', { name: 'Show in the galaxy' })).toBeNull();
    fireEvent.click(await within(won).findByRole('button', { name: 'Continue' }));
    await waitFor(() => { expect(screen.queryByTestId('welcome-week')).toBeNull(); });
  });

  // Review 2026-12-23: past the lid's own second the box offered itself again, and a second press took the first one's answer away.
  it('waits for a slow server with the box shut to a second press, and still shows what was won', async () => {
    let land: () => void = () => undefined;
    const { opens } = setup({ equipment: { RING: 'ring-helios' }, after: new Promise<void>(resolve => { land = resolve; }) });
    await openBox(3);
    await new Promise(resolve => setTimeout(resolve, 1_400));
    expect(cell(3).dataset.state).toBe('opening');
    expect(within(cell(3)).getByRole('button')).toBeDisabled();
    land();
    expect(await reveal()).toHaveTextContent(/Helios Ring/u);
    expect(opens()).toHaveLength(1);
  });

  it('has no such moment for a box of resources, nor for a box that did not open', async () => {
    harness(state({ opened: 3, box: 4 }));
    await openBox(4);
    await screen.findByTestId('welcome-poured');
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    setup({ fails: true });
    await openBox(3);
    await waitFor(() => { expect(cell(3).dataset.state).toBe('ready'); });
    expect(screen.queryByRole('dialog', { name: 'New look' })).toBeNull();
  });
});

// Plan 2026-11-06 §7.2: the gift icon counts a ready box as one more thing waiting.
describe('the gift count', () => {
  const Count = () => <output data-testid="count">{useRewardsWaiting()}</output>;
  const count = (welcome: object, claimable: number) => {
    const fetcher = vi.fn((input: RequestInfo | URL) => {
      const body = urlOf(input).includes('/api/welcome') ? welcome : { chains: [], claimable };
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }));
    });
    const api = new Api({ fetch: fetcher as unknown as typeof globalThis.fetch });
    render(<QueryClientProvider client={new QueryClient()}><ApiProvider api={api}><Count /></ApiProvider></QueryClientProvider>);
  };
  it('adds a ready box to the rewards waiting, and not one still waiting itself', async () => {
    count(state(), 2);
    await waitFor(() => { expect(screen.getByTestId('count')).toHaveTextContent('3'); });
    cleanup();
    count(state({ readyAt: new Date(Date.now() + HOUR).toISOString() }), 2);
    await waitFor(() => { expect(screen.getByTestId('count')).toHaveTextContent('2'); });
  });
});

// Owner 2026-11-18: a ready box is what the gift icon called the player for, so it stands first on the panel.
describe('the board on the reward panel', () => {
  const panel = async (welcome: object) => {
    const { RewardsScreen } = await import('../src/screens/RewardsScreen.js');
    const api = new Api({ fetch: (() => new Promise<Response>(() => undefined)) as unknown as typeof globalThis.fetch });
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    queries.setQueryData(['rewards'], { chains: [{ id: 'CORE', metric: 'level', scope: 'season', progress: 3, tiers: [{ id: 'CORE:2', goal: 2, alloy: 200, crystal: 70, state: 'claimable' }] }], claimable: 1 });
    queries.setQueryData(['welcome'], welcome);
    render(<QueryClientProvider client={queries}><ApiProvider api={api}><ToastProvider><RewardsScreen commander="Vantage" /></ToastProvider></ApiProvider></QueryClientProvider>);
    const board = await screen.findByTestId('welcome-week');
    const pod = document.querySelector('.gk-rewards__pod');
    return board.compareDocumentPosition(pod!) & Node.DOCUMENT_POSITION_FOLLOWING ? 'first' : 'after';
  };
  const parsed = (over: Record<string, unknown>) => ({ welcome: { opened: 2, box: 3, readyAt: new Date(Date.now() - 1000), preview: { alloy: 160, crystal: 240 }, ...over } });

  it('stands above the capsule while a box is ready, below it while the next one waits', async () => {
    expect(await panel(parsed({}))).toBe('first');
    cleanup();
    expect(await panel(parsed({ readyAt: new Date(Date.now() + 5 * HOUR) }))).toBe('after');
  });
});

/** The reward panel stands the board first while a box is ready (owner 2026-11-18). Opening it there must not lose the moment (found 2026-12-23). */
describe('the board in the reward panel', () => {
  const chains = [{ id: 'CORE', metric: 'level', scope: 'season', progress: 3, tiers: [{ id: 'CORE:5', goal: 5, alloy: 200, crystal: 70, deuterium: 0, gems: 0, state: 'locked' }] }];
  const panel = (welcome: object, granted: object) => {
    const fetcher = vi.fn((input: RequestInfo | URL) => {
      const url = urlOf(input);
      const body = url.includes('/api/welcome/open')
        ? { granted, ...state({ opened: 3, box: 4, readyAt: new Date(Date.now() + 20 * HOUR).toISOString() }) }
        : url.includes('/api/welcome') ? welcome : url.includes('/api/skins') ? { ownedSkinIds: [], equipment: {}, planets: [] } : {};
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }));
    });
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    queries.setQueryData(['rewards'], { chains, claimable: 0 });
    render(<QueryClientProvider client={queries}><ApiProvider api={new Api({ fetch: fetcher as unknown as typeof globalThis.fetch })}><ToastProvider><RewardsScreen commander="Vantage" /></ToastProvider></ApiProvider></QueryClientProvider>);
  };
  const boardIsFirst = () => document.querySelector('[data-v2-rewards]')?.firstElementChild === screen.getByTestId('welcome-week');
  const openIt = async () => { fireEvent.keyDown(await within(await screen.findByTestId('welcome-box-3')).findByRole('button'), { key: 'Enter' }); };

  it('keeps an opened box in its place and says what it paid', async () => {
    panel(state(), { alloy: 160, crystal: 240 });
    await openIt();
    expect(await screen.findByTestId('welcome-poured')).toHaveTextContent('240');
    await waitFor(() => { expect(cell(3).dataset.state).toBe('opened'); }, { timeout: 4000 });
    expect(boardIsFirst()).toBe(true);
  });

  it('shows the look that was won', async () => {
    panel(state(), { alloy: 160, crystal: 240, cosmeticId: 'ring-helios' });
    await openIt();
    await screen.findByRole('dialog', { name: 'New look' });
    await waitFor(() => { expect(cell(4).dataset.state).toBe('waiting'); });
    expect(screen.getByRole('dialog', { name: 'New look' })).toHaveTextContent(/Helios Ring/u);
  });

  it('stands the board below while its next box waits', async () => {
    panel(state({ readyAt: new Date(Date.now() + 5 * HOUR).toISOString() }), {});
    await screen.findByTestId('welcome-week');
    expect(boardIsFirst()).toBe(false);
  });
});
