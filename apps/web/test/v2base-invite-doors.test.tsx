import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REFERRAL } from '@astera/rules';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys, useRewardsWaiting } from '../src/api/queries.js';
import type { InviteLine, Referrals } from '../src/api/referralSchemas.js';
import i18n from '../src/i18n/index.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import { readInvitesEvery } from '../src/v2base/invites/useReferrals.js';

/** The show itself has its own test (`game-ui/gem-delivery`): here it is a card with the moments the host hears. */
vi.mock('../src/game-ui/GemDelivery.js', () => ({
  GemDelivery: (p: { gems: number; title: string; onCollect: () => void; onLand: () => void; onDone: () => void }) => (
    <div role="dialog" aria-label={`${p.title} ${String(p.gems)}`}>
      <button type="button" onClick={p.onLand}>land</button><button type="button" onClick={p.onDone}>done</button>
    </div>
  ),
}));
vi.mock('../src/screens/CosmeticPreview.js', () => ({ CosmeticPreview: ({ id }: { id: string }) => <div data-testid="live-skin">{id}</div> }));
/** The reveal has its own test (`welcome-week`). */
vi.mock('../src/screens/SkinReveal.js', () => ({
  SkinReveal: (p: { id: string; onClose: () => void }) => <div role="dialog" aria-label={`New look ${p.id}`}><button type="button" onClick={p.onClose}>go on</button></div>,
}));
const { RewardsScreen } = await import('../src/screens/RewardsScreen.js');
const { InviteChip } = await import('../src/v2base/invites/InviteChip.js');
const { heldGems, releaseGems } = await import('../src/v2base/gemsLanding.js');

const line = (over: Partial<InviteLine> = {}): InviteLine => ({ id: '6f1d1c0e-2b6a-4d7e-9a51-0c1f5a2b3c01', name: 'Ada', mail: false, level: 1, state: 'STEPS', tier: null, ...over });
const view = (over: Partial<Referrals> = {}): Referrals => ({ code: 'KH7PQ2XM', taken: 0, claimable: 0, canAccept: false, friends: [], invite: null, ...over });
const goals = (claimable: number) => ({
  claimable,
  chains: [{ id: 'PROBE', metric: 'count', scope: 'season', progress: 3, tiers: [{ id: 'PROBE:5', goal: 5, alloy: 200, crystal: 70, deuterium: 0, gems: 0, state: 'locked' }] }],
});
const GAME = { raids: [], openBase: () => undefined, onBase: false } as unknown as BaseGame;

function harness({ open = true, invites = view(), claimable = 0, answer }: { open?: boolean; invites?: Referrals; claimable?: number; answer?: unknown } = {}) {
  const asked: string[] = [];
  const api = new Api({ fetch: (input) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input, 'http://x');
    asked.push(pathname);
    const body = pathname.endsWith('/capabilities') ? { engineMode: 'v2', starterGalaxy: false, referrals: open }
      : pathname === '/api/v2/referrals' ? invites : pathname === '/api/v2/referrals/claim' ? answer : null;
    return Promise.resolve(body == null ? new Response('{}', { status: 404 }) : Response.json(body));
  } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(keys.rewards, goals(claimable));
  client.setQueryData(keys.authCapabilities, { engineMode: 'v2', starterGalaxy: false, referrals: open });
  if (open) client.setQueryData(keys.referrals, invites);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}><ApiProvider api={api}><ToastProvider><BaseGameContext.Provider value={GAME}>{children}</BaseGameContext.Provider></ToastProvider></ApiProvider></QueryClientProvider>
  );
  return { asked, client, wrapper };
}

beforeEach(async () => { await i18n.changeLanguage('en'); });
afterEach(() => { cleanup(); releaseGems(); });

describe('the doors to the Invites tab (owner 2026-12-23, named so 2026-12-31)', () => {
  it('stands beside the other rooms, marked with what waits behind each', () => {
    const { wrapper } = harness({ claimable: 2, invites: view({ claimable: 1, friends: [line({ state: 'READY' })] }) });
    render(<RewardsScreen commander="Vantage" />, { wrapper });
    const tabs = within(screen.getByRole('tablist'));
    expect(within(tabs.getByRole('tab', { name: /^Goals/ })).getByText('2')).toBeInTheDocument();
    expect(within(tabs.getByRole('tab', { name: /^Invites/ })).getByText('1')).toBeInTheDocument();
    expect(tabs.getByRole('tab', { name: /^Today/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(tabs.getByRole('tab', { name: /^Invites/ }));
    expect(screen.getByRole('button', { name: 'Send invite' })).toBeInTheDocument();
  });

  it('opens on the friends when the only reward that waits is there, or when it was asked for', () => {
    const { wrapper } = harness({ invites: view({ claimable: 1, friends: [line({ state: 'READY' })] }) });
    const first = render(<RewardsScreen commander="Vantage" />, { wrapper });
    expect(screen.getByRole('tab', { name: /^Invites/ })).toHaveAttribute('aria-selected', 'true');
    first.unmount();
    render(<RewardsScreen commander="Vantage" initialTab="friends" />, { wrapper: harness({ claimable: 1 }).wrapper });
    expect(screen.getByRole('tab', { name: /^Invites/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('is not there, and nothing is asked, where the server has invites closed', () => {
    const { asked, wrapper } = harness({ open: false });
    render(<RewardsScreen commander="Vantage" initialTab="friends" />, { wrapper });
    expect(screen.queryByRole('tab', { name: /^Invites/ })).toBeNull();
    expect(screen.getByRole('tab', { name: /^Today/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('button', { name: 'Send invite' })).toBeNull();
    expect(asked).not.toContain('/api/v2/referrals');
  });

  it('asks with this device\'s own value in a header, never in the address the server logs', async () => {
    const seen: { url: string; seal: string | null }[] = [];
    const api = new Api({ fetch: (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      seen.push({ url, seal: new Headers(init?.headers).get('x-astera-seal') });
      return Promise.resolve(Response.json(view()));
    } });
    await api.referrals('6f1d1c0e-2b6a-4d7e-9a51-0c1f5a2b3c01');
    expect(seen).toEqual([{ url: '/api/v2/referrals', seal: '6f1d1c0e-2b6a-4d7e-9a51-0c1f5a2b3c01' }]);
  });

  it('counts an invite reward on the gift key', () => {
    const { wrapper } = harness({ claimable: 2, invites: view({ claimable: 1 }) });
    expect(renderHook(() => useRewardsWaiting(), { wrapper }).result.current).toBe(3);
  });

  it('delivers the gems over the page, and the counter waits for them', async () => {
    const ready = view({ claimable: 1, friends: [line({ state: 'READY' })] });
    const { wrapper } = harness({ invites: ready, answer: { granted: { gems: 100 }, referrals: view({ taken: 1, friends: [line({ state: 'CLAIMED', tier: 1 })] }) } });
    render(<RewardsScreen commander="Vantage" />, { wrapper });
    fireEvent.click(screen.getByRole('button', { name: 'Take 100 gems' }));
    expect(await screen.findByRole('dialog', { name: 'Invite reward 100' })).toBeInTheDocument();
    expect(heldGems()).toBe(100);
    fireEvent.click(screen.getByText('land'));
    expect(heldGems()).toBe(0);
    fireEvent.click(screen.getByText('done'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('gives the ring its own moment once the third friend\'s gems are home, and no gem reward gets one', async () => {
    const { InviteReward } = await import('../src/v2base/invites/InviteReward.js');
    const { wrapper } = harness();
    const onDone = vi.fn();
    const third = render(<InviteReward granted={{ gems: 250, cosmeticId: 'ring-envoy' }} onDone={onDone} />, { wrapper });
    expect(screen.queryByRole('dialog', { name: 'New look ring-envoy' })).toBeNull();
    fireEvent.click(screen.getByText('land'));
    fireEvent.click(screen.getByText('done'));
    expect(screen.queryByRole('dialog', { name: 'Invite reward 250' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'New look ring-envoy' })).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('go on'));
    expect(onDone).toHaveBeenCalledTimes(1);
    third.unmount();
    render(<InviteReward granted={{ gems: 100 }} onDone={onDone} />, { wrapper });
    fireEvent.click(screen.getByText('done'));
    expect(screen.queryByRole('dialog', { name: /New look/ })).toBeNull();
    expect(onDone).toHaveBeenCalledTimes(2);
  });

  it('lets the counter go when the page closes over a delivery, but never what another delivery holds', async () => {
    const { holdGems } = await import('../src/v2base/gemsLanding.js');
    const { InviteReward } = await import('../src/v2base/invites/InviteReward.js');
    const { wrapper } = harness();
    const first = render(<InviteReward granted={{ gems: 250 }} onDone={() => undefined} />, { wrapper });
    expect(heldGems()).toBe(250);
    first.unmount();
    expect(heldGems()).toBe(0);
    const second = render(<InviteReward granted={{ gems: 100 }} onDone={() => undefined} />, { wrapper });
    fireEvent.click(screen.getByText('land'));
    act(() => { holdGems(500); });
    second.unmount();
    expect(heldGems()).toBe(500);
  });
});

describe('the invite a new commander came by, on the base', () => {
  it('counts the two steps and opens the friends', () => {
    const onOpen = vi.fn();
    const { wrapper } = harness({ invites: view({ invite: line({ name: 'KayaReis', mail: true, level: 2 }) }) });
    render(<InviteChip km={2} onOpen={onOpen} />, { wrapper });
    const chip = screen.getByRole('button', { name: /KayaReis invited you/ });
    expect(chip).toHaveTextContent('1/2');
    fireEvent.click(chip);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('stays until the reward is taken, and never stands for a held, refused or missing invite', () => {
    const shown = (invite: InviteLine | null) => {
      const r = render(<InviteChip km={3} onOpen={() => undefined} />, { wrapper: harness({ invites: view({ invite }) }).wrapper });
      const there = screen.queryByRole('button') !== null;
      r.unmount();
      return there;
    };
    expect(shown(line({ state: 'READY', mail: true, level: 3 }))).toBe(true);
    for (const state of ['REVIEW', 'REFUSED', 'CLAIMED'] as const) expect(shown(line({ state, mail: true, level: 3 })), state).toBe(false);
    expect(shown(null)).toBe(false);
  });
});

describe('how often the invites are read again', () => {
  it('asks now and then only while someone\'s steps are open', () => {
    expect(readInvitesEvery(undefined)).toBe(false);
    expect(readInvitesEvery(view({ code: null }))).toBe(false);
    expect(readInvitesEvery(view())).toBe(300_000);
    expect(readInvitesEvery(view({ code: null, invite: line() }))).toBe(300_000);
    expect(readInvitesEvery(view({ code: null, invite: line({ state: 'REVIEW' }) }))).toBe(300_000);
    expect(readInvitesEvery(view({ code: null, invite: line({ state: 'CLAIMED' }) }))).toBe(false);
    expect(readInvitesEvery(view({ taken: REFERRAL.tiers.length }))).toBe(false);
  });

  it('asks at once when the commander\'s own Command Center reaches the level', async () => {
    const { asked, wrapper } = harness({ invites: view({ invite: line({ mail: true, level: 2 }) }) });
    const { rerender } = render(<InviteChip km={2} onOpen={() => undefined} />, { wrapper });
    await act(async () => { await Promise.resolve(); });
    expect(asked).not.toContain('/api/v2/referrals');
    rerender(<InviteChip km={3} onOpen={() => undefined} />);
    expect(screen.getByRole('button')).toHaveTextContent('2/2');
    await waitFor(() => { expect(asked).toContain('/api/v2/referrals'); });
  });
});
