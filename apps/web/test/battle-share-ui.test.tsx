import { readFileSync } from 'node:fs';
import type { ReactNode } from 'react';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Api, ApiError } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import type { BattleShare } from '../src/api/battleShareSchemas.js';
import { keys } from '../src/api/keys.js';
import i18n from '../src/i18n/index.js';

const phone = vi.hoisted(() => ({ can: true, send: vi.fn(), pasted: vi.fn(), visit: vi.fn(), films: [] as (Blob | null)[] }));
vi.mock('../src/platform/battleShare.js', () => ({ canShareFilm: () => phone.can, sendFilm: phone.send, pastedPost: phone.pasted, visitX: phone.visit }));
// No GPU here: the film comes as the test hands it out.
vi.mock('../src/v2base/BattleClip.js', async () => {
  const { useEffect } = await import('react');
  return { BattleClip: ({ onDone }: { onDone: (film: Blob | null) => void }) => { useEffect(() => { onDone(phone.films.shift() ?? null); }, []); return null; } };
});
vi.mock('../src/game-ui/GemDelivery.js', () => ({
  GemDelivery: (p: { gems: number; onCollect: () => void; onLand: () => void; onDone: () => void }) => (
    <div role="dialog" aria-label={`${String(p.gems)} gems`}>
      <button type="button" onClick={p.onCollect}>collect</button><button type="button" onClick={() => { p.onLand(); p.onDone(); }}>land</button>
    </div>
  ),
}));
const battleOf = vi.hoisted(() => ({ state: 'READY' }));
vi.mock('../src/v2base/share/battleOf.js', () => ({
  replayKey: (id: string) => ['v2', 'replay', id],
  useBattleOf: (id: string | null) => (id === null ? null : battleOf.state === 'READY' ? { state: 'READY', make: () => ({}), ships: 96, skins: undefined } : { state: battleOf.state }),
}));

import { RewardsScreen } from '../src/screens/RewardsScreen.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import { ShareBoard } from '../src/v2base/share/ShareBoard.js';
import { ShareOffer } from '../src/v2base/share/ShareOffer.js';
import { ShareReward } from '../src/v2base/share/ShareReward.js';
import { ShareStudio } from '../src/v2base/share/ShareStudio.js';
import { useShareReturn } from '../src/v2base/share/useShareReturn.js';
import { heldGems, releaseGems } from '../src/v2base/gemsLanding.js';
import { keepSent, sentWaiting } from '../src/v2base/share/sentPost.js';

const HOUR = 3_600_000;
const PATH = ['Share on X', 'Copy its link', 'Bring the link here', 'Get 50 gems after 24 hours'];
const BATTLE = { raidId: 'raid-1', stars: 3, percent: 87 };
const view = (over: Partial<BattleShare> = {}): BattleShare => ({
  gems: 50, resetsAt: new Date(Date.now() + 50 * HOUR + 30_000), open: true, lost: false, waiting: null, unseen: null, battle: null, ...over,
});
const waiting = { url: 'https://x.com/i/status/1', dueAt: new Date(Date.now() + 5 * HOUR + 30_000) };

function hold(share: BattleShare, { capability = true } = {}) {
  const api = new Api({ fetch: vi.fn(() => new Promise(() => undefined)) as unknown as typeof globalThis.fetch });
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  queries.setQueryData(keys.authCapabilities, { battleShare: capability, referrals: true });
  // A server without it is never asked.
  if (capability) queries.setQueryData(keys.battleShare, share);
  queries.setQueryData(keys.referrals, { code: 'ABCD2345', taken: 0, claimable: 0, friends: [], invite: null });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queries}><ApiProvider api={api}>{children}</ApiProvider></QueryClientProvider>;
  return { api, queries, wrapper };
}

beforeEach(async () => {
  await i18n.changeLanguage('en');
  localStorage.clear();
  phone.can = true; phone.films = [new Blob(['film'])];
  phone.send.mockReset().mockResolvedValue('x'); phone.pasted.mockReset().mockResolvedValue(null); phone.visit.mockReset().mockResolvedValue(undefined);
  URL.createObjectURL = () => 'blob:film'; URL.revokeObjectURL = () => undefined;
});
afterEach(() => { cleanup(); releaseGems(); });

describe('the offer on a won battle (owner 2026-12-25)', () => {
  const offer = (share: BattleShare, how?: { capability: boolean }) => {
    const onShare = vi.fn();
    render(<ShareOffer onShare={onShare} />, { wrapper: hold(share, how).wrapper });
    return onShare;
  };

  /** Owner 2026-12-29: "Savaşı paylaş kartı çok geç geliyor, oyuncular çıkmış oluyor": it waited 1.7 s. */
  it('stands on the plate as it lands: all of it is open within half a second', () => {
    const css = readFileSync('src/v2base/share/share.css', 'utf8');
    const rule = css.split('\n.share-offer {')[1]!.split('}')[0]!;
    const [length, wait] = [.../animation: share-shutter ([^;]+);/.exec(rule)![1]!.matchAll(/([\d.]+)ms/g)].map((m) => Number(m[1]));
    expect(length! + (wait ?? 0)).toBeLessThanOrEqual(500);
  });

  it('says what to do and what it pays, and opens the studio', async () => {
    const onShare = offer(view());
    const key = screen.getByRole('button', { name: /Share your battle/ });
    expect(key).toHaveTextContent('+50');
    await userEvent.click(key);
    expect(onShare).toHaveBeenCalledTimes(1);
  });

  it('is not there on a phone or a server that cannot do it', () => {
    phone.can = false;
    offer(view());
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    phone.can = true;
    offer(view(), { capability: false });
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('promises no gems it would not pay: this week done, or a post still waiting', () => {
    offer(view({ open: false }));
    expect(screen.getByRole('button')).not.toHaveTextContent('+50');
    cleanup();
    offer(view({ open: false, waiting }));
    expect(screen.getByRole('button')).not.toHaveTextContent('+50');
    expect(screen.getByRole('button')).toHaveAccessibleName(/5h/);
  });
});

describe('the card on the Rewards page', () => {
  const board = (share: BattleShare) => {
    const onShare = vi.fn(), onBattle = vi.fn();
    render(<ShareBoard onShare={onShare} onBattle={onBattle} />, { wrapper: hold(share).wrapper });
    return { onShare, onBattle };
  };

  it('sends a commander with nothing to share into battle', async () => {
    const { onBattle } = board(view());
    expect(screen.getByText(/Win a battle first/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Go to battle' }));
    expect(onBattle).toHaveBeenCalledTimes(1);
  });

  it('offers the last win', async () => {
    const { onShare } = board(view({ battle: BATTLE }));
    expect(screen.getAllByRole('listitem').map((stop) => stop.textContent)).toEqual(PATH);
    await userEvent.click(screen.getByRole('button', { name: 'Share your last win' }));
    expect(onShare).toHaveBeenCalledWith(BATTLE);
  });

  /** Owner 2026-12-31: X was opened, nothing was posted, and the page stood at "bring the link" for a week. */
  it('takes no post for granted because X was opened: the link can be brought, or the battle shared again', async () => {
    keepSent();
    const { onShare } = board(view({ battle: BATTLE }));
    expect(screen.getByText(/If you posted it on X, bring the link/)).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')[0]).toHaveAttribute('aria-current', 'step');
    await userEvent.click(screen.getByRole('button', { name: 'Bring the link' }));
    expect(onShare).toHaveBeenLastCalledWith(null);
    await userEvent.click(screen.getByRole('button', { name: 'Share your last win' }));
    expect(onShare).toHaveBeenLastCalledWith(BATTLE);
  });

  it('with X opened and no win left to share, the way is a new battle or the link', async () => {
    keepSent();
    const { onBattle } = board(view());
    expect(screen.getByRole('button', { name: 'Bring the link' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Go to battle' }));
    expect(onBattle).toHaveBeenCalledTimes(1);
  });

  it('says who can take part until the week has paid (owner 2026-12-25)', () => {
    for (const share of [view(), view({ battle: BATTLE }), view({ lost: true }), view({ open: false, waiting })]) {
      render(<ShareBoard onShare={vi.fn()} />, { wrapper: hold(share).wrapper });
      expect(screen.getByText('This event is for X users')).toBeInTheDocument();
      expect(screen.getByText(/Your X account must be public to take part/)).toBeInTheDocument();
      cleanup();
    }
    render(<ShareBoard onShare={vi.fn()} />, { wrapper: hold(view({ open: false })).wrapper });
    expect(screen.queryByText('This event is for X users')).toBeNull();
  });

  it('counts a waiting post down, and tells of the week that is done', () => {
    board(view({ open: false, waiting }));
    expect(screen.getByText(/50 gems in 5h/)).toBeInTheDocument();
    cleanup();
    board(view({ open: false }));
    expect(screen.getByText(/The next one opens in 2d 2h/)).toBeInTheDocument();
  });

  it('offers the new week while the last one\'s post still waits, and says so', () => {
    board(view({ battle: BATTLE, waiting }));
    expect(screen.getByRole('button', { name: 'Share your last win' })).toBeInTheDocument();
    expect(screen.getByText(/5h until your last post pays out/)).toBeInTheDocument();
  });

  it('a post that was not found can be handed in again, or replaced by a new one', async () => {
    const { onShare } = board(view({ lost: true, battle: BATTLE }));
    expect(screen.getByText(/could not find your post/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Bring the link' }));
    expect(onShare).toHaveBeenLastCalledWith(null);
    await userEvent.click(screen.getByRole('button', { name: 'Share your last win' }));
    expect(onShare).toHaveBeenLastCalledWith(BATTLE);
  });
});

describe('the studio', () => {
  const studio = (share = view(), battle: typeof BATTLE | null = BATTLE) => {
    const held = hold(share);
    const onClose = vi.fn();
    render(<ShareStudio battle={battle} commander="Vega" onClose={onClose} />, { wrapper: held.wrapper });
    return { ...held, onClose };
  };
  const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

  it('hands X the film with the commander\'s own link, then asks for the post', async () => {
    const { api } = studio();
    api.handInShare = vi.fn().mockResolvedValue(view({ open: false, waiting }));
    const words = await screen.findByTestId('share-message');
    expect(words).toHaveTextContent('/i/ABCD2345');
    expect(words).toHaveTextContent('@JoinAstera');
    // Before the post goes out, not after it.
    expect(screen.getByText('This event is for X users')).toBeInTheDocument();
    await press('Share on X');
    const [film, text, to] = phone.send.mock.calls[0] as [Blob, string, string];
    expect(film).toBeInstanceOf(Blob);
    expect(text).toContain('https://asteraonline.space/i/ABCD2345');
    expect(to).toBe('x');
    expect(sentWaiting()).toBe(true);
    phone.pasted.mockResolvedValue('https://x.com/a/status/1');
    await userEvent.click(await screen.findByRole('button', { name: 'I copied the link' }));
    expect(api.handInShare).toHaveBeenCalledWith('https://x.com/a/status/1');
    expect(await screen.findByText('Your post is up')).toBeInTheDocument();
    expect(sentWaiting()).toBe(false);
  });

  /** Seen with the owner on the S22 (2026-12-25): X closes after the post and the game is back in front, the link not copied. */
  const comeBack = () => act(async () => { document.dispatchEvent(new Event('visibilitychange')); await Promise.resolve(); });

  it('takes a link copied in X by itself when the commander comes back', async () => {
    keepSent();
    const sent = Number(localStorage.getItem('astera:share:sent'));
    const { api } = studio(view(), null);
    api.handInShare = vi.fn().mockResolvedValue(view({ open: false, waiting }));
    await comeBack();
    expect(api.handInShare).not.toHaveBeenCalled();
    // Nothing copied is no mistake yet.
    expect(screen.queryByRole('alert')).toBeNull();
    phone.pasted.mockResolvedValue('https://x.com/a/status/1');
    await comeBack();
    expect(phone.pasted).toHaveBeenLastCalledWith(sent);
    expect(api.handInShare).toHaveBeenCalledWith('https://x.com/a/status/1');
    expect(await screen.findByText('Your post is up')).toBeInTheDocument();
  });

  it('hands a link that was refused in again only when asked to', async () => {
    keepSent();
    const { api } = studio(view(), null);
    api.handInShare = vi.fn().mockRejectedValue(new ApiError('SHARE_POST_NOT_FOUND', 'x', 409));
    phone.pasted.mockResolvedValue('https://x.com/a/status/1');
    await comeBack();
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not take the link/);
    await comeBack();
    expect(api.handInShare).toHaveBeenCalledTimes(1);
    await press('I copied the link');
    expect(api.handInShare).toHaveBeenCalledTimes(2);
  });

  it('opens X, where the link is', async () => {
    keepSent();
    studio(view(), null);
    await press('Copy the link on X');
    expect(phone.visit).toHaveBeenCalledTimes(1);
  });

  it('says a missing link right over the buttons and marks the step it is about', async () => {
    keepSent();
    studio(view(), null);
    await press('I copied the link');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No link copied yet');
    expect(alert.nextElementSibling).toBe(screen.getByRole('button', { name: 'Copy the link on X' }));
    expect(screen.getByText(/tap the share icon under your post/).closest('li')).toHaveAttribute('data-state', 'wrong');
    await press('Copy the link on X');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('tells the same four steps from the first screen to the gems, the one at hand marked (owner 2026-12-25)', async () => {
    const at = () => screen.getAllByRole('listitem').findIndex((stop) => stop.getAttribute('aria-current') === 'step');
    const { api } = studio();
    await screen.findByTestId('share-message');
    expect(screen.getAllByRole('listitem').map((stop) => stop.textContent)).toEqual(PATH);
    expect(at()).toBe(0);
    await press('Share on X');
    await screen.findByRole('button', { name: 'Copy the link on X' });
    screen.getAllByRole('listitem').forEach((stop, i) => { expect(stop).toHaveTextContent(PATH[i]!); });
    expect(at()).toBe(1);
    api.handInShare = vi.fn().mockResolvedValue(view({ open: false, waiting }));
    phone.pasted.mockResolvedValue('https://x.com/a/status/1');
    await press('I copied the link');
    await screen.findByText('Your post is up');
    expect(at()).toBe(3);
  });

  it('has another message ready', async () => {
    studio();
    const first = (await screen.findByTestId('share-message')).textContent;
    await press('Another message');
    expect(screen.getByTestId('share-message').textContent).not.toBe(first);
  });

  it('says why a link was not taken and lets the next one in', async () => {
    keepSent();
    const { api } = studio(view(), null);
    await press('I copied the link');
    expect(await screen.findByRole('alert')).toHaveTextContent(/No link copied yet/);
    phone.pasted.mockResolvedValue('https://x.com/a/status/1');
    api.handInShare = vi.fn().mockRejectedValue(new ApiError('SHARE_NO_LINK', 'x', 409));
    await press('I copied the link');
    await waitFor(() => { expect(screen.getByRole('alert')).toHaveTextContent(/invite link is not in this post/); });
    expect(sentWaiting()).toBe(true);
    // No network is not X's fault.
    api.handInShare = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    await press('I copied the link');
    await waitFor(() => { expect(screen.getByRole('alert')).not.toHaveTextContent(/invite link is not/); });
    expect(screen.getByRole('alert')).not.toHaveTextContent(/X is not answering/);
  });

  it('films the last win again when X was left without a post', async () => {
    keepSent();
    studio(view({ battle: BATTLE }), null);
    expect(screen.getAllByRole('listitem')[0]).not.toHaveAttribute('data-state', 'done');
    await press('I haven’t posted yet');
    expect(await screen.findByTestId('share-message')).toHaveTextContent('/i/ABCD2345');
  });

  it('says so when the battle itself cannot be read, and reads it again on the next try', async () => {
    battleOf.state = 'GONE';
    studio();
    battleOf.state = 'READY';
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('share-message')).toBeInTheDocument();
  });

  it('asks for no link when the week has already paid', async () => {
    studio(view({ open: false }));
    await screen.findByTestId('share-message');
    expect(screen.queryByText('This event is for X users')).toBeNull();
    await press('Share on X');
    expect(await screen.findByText('Shared')).toBeInTheDocument();
    expect(sentWaiting()).toBe(false);
  });

  it('films again when it did not work, and keeps the film when no app opened', async () => {
    phone.films = [null, new Blob(['film'])];
    phone.send.mockRejectedValue(new Error('NOT_OPENED'));
    studio();
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await screen.findByTestId('share-message');
    await press('Share on X');
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be opened/);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByRole('button', { name: 'Share on X' })).toBeInTheDocument();
  });
});

describe('the gems of a post that stood', () => {
  const paid = view({ open: false, unseen: { id: 'share-1', gems: 50 } });
  it('arrive once, wherever the commander is, and are marked as seen', async () => {
    const { api, wrapper } = hold(paid);
    api.v2Base = vi.fn().mockRejectedValue(new Error('offline'));
    api.seeShare = vi.fn().mockResolvedValue(view({ open: false }));
    render(<ShareReward ready />, { wrapper });
    expect(await screen.findByRole('dialog', { name: '50 gems' })).toBeInTheDocument();
    expect(heldGems()).toBe(50);
    await userEvent.click(screen.getByText('collect'));
    expect(api.seeShare).toHaveBeenCalledWith('share-1');
    await userEvent.click(screen.getByText('land'));
    expect(heldGems()).toBe(0);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('wait while something else has the screen, and are shown on the web too', async () => {
    phone.can = false;
    const { wrapper } = hold(paid);
    const { rerender } = render(<ShareReward ready={false} />, { wrapper });
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<ShareReward ready />);
    expect(await screen.findByRole('dialog', { name: '50 gems' })).toBeInTheDocument();
  });
});

/** Seen on the S22 (2026-12-25): with X in front Android closed the game for its memory, and it came back on the galaxy. */
describe('the game was closed while the commander was in X', () => {
  const MINUTE = 60_000;
  const back = (share: BattleShare, sentAgo: number, ready = true) => {
    localStorage.setItem('astera:share:sent', String(performance.timeOrigin - sentAgo));
    const onLink = vi.fn();
    const Game = ({ on }: { on: boolean }) => { useShareReturn(on, onLink); return null; };
    const { rerender } = render(<Game on={ready} />, { wrapper: hold(share).wrapper });
    return { onLink, turn: (on: boolean) => { rerender(<Game on={on} />); } };
  };

  it('asks for the link once, as soon as the screen is free', () => {
    const { onLink, turn } = back(view(), 2 * MINUTE, false);
    expect(onLink).not.toHaveBeenCalled();
    turn(true); turn(false); turn(true);
    expect(onLink).toHaveBeenCalledTimes(1);
  });

  it('leaves it to the Rewards page when the post is older, went out in this very session, or is in already', () => {
    expect(back(view(), 40 * MINUTE).onLink).not.toHaveBeenCalled();
    expect(back(view(), -MINUTE).onLink).not.toHaveBeenCalled();
    expect(back(view({ open: false, waiting }), 2 * MINUTE).onLink).not.toHaveBeenCalled();
    phone.can = false;
    expect(back(view(), 2 * MINUTE).onLink).not.toHaveBeenCalled();
  });
});

describe('the weekly share among the ways to earn more on the Rewards page', () => {
  const game: BaseGame = { raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), share: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
  const page = (share: BattleShare) => {
    const { queries, wrapper: Wrapper } = hold(share);
    queries.setQueryData(keys.rewards, { chains: [], claimable: 0 });
    render(<Wrapper><ToastProvider><BaseGameContext.Provider value={game}><RewardsScreen commander="Vantage" /></BaseGameContext.Provider></ToastProvider></Wrapper>);
    return screen.getByTestId('reward-more');
  };

  it('is a card with its gems that opens the share room, while this week still pays', async () => {
    await userEvent.setup().click(within(page(view())).getByRole('button', { name: /\+50/u }));
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent(/^Share/u);
  });

  it('promises nothing once this week has paid; its room stays on the rail', () => {
    expect(within(page(view({ open: false }))).queryByRole('button', { name: /\+50/u })).toBeNull();
    expect(screen.getByRole('tab', { name: /^Share/u })).toBeInTheDocument();
  });
});
