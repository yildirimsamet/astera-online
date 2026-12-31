import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Api, ApiError } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import type { AdStatus } from '../src/api/adSchemas.js';
import { AdFailure, type NativeAds } from '../src/platform/ads.js';
import { playSound } from '../src/lib/sound.js';
import { haptic } from '../src/lib/haptics.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { AdButton, SpeedupAd } from '../src/ui/AdButton.js';
import { AdWatchProvider } from '../src/ui/AdWatch.js';
import { FreeGemsRow, FreeGemsTile } from '../src/screens/FreeGems.js';
import { ResourceSheet } from '../src/v2base/ResourceSheet.js';
import { MoreLoot } from '../src/v2base/MoreLoot.js';
import { machinesOf } from '../src/v2base/machines.js';
import { settleDoc, starterBase, storageCapacity } from '@astera/rules/base2d';
import { GLYPH_IDS } from '../src/game-ui/icons.js';
import i18n from '../src/i18n/index.js';
import type * as AdsModule from '../src/platform/ads.js';
import type * as SoundModule from '../src/lib/sound.js';
import type * as HapticsModule from '../src/lib/haptics.js';
import { withStarterCollectors } from './starterCollectors';

/**
 * THE SMALL WATCH-TO-EARN PRESS (owner 2026-12-19: "Reklam izle butonu tasarımı okey mi?"). It sits beside the
 * thing it helps — a job's row, a resource's collect, a raid's result — and says only what the ad pays. One tap
 * opens the ad. It hides where no ad can run and once the day's rights are spent; a short wait counts down.
 */

const native = vi.hoisted(() => ({
  available: vi.fn(() => true),
  prepare: vi.fn(() => Promise.resolve({ canRequestAds: true, privacyOptionsRequired: false })),
  consent: vi.fn(() => Promise.resolve({ canRequestAds: true, privacyOptionsRequired: false })),
  load: vi.fn(() => Promise.resolve()),
  show: vi.fn(() => Promise.resolve({ earned: true })),
  privacyOptions: vi.fn(() => Promise.resolve()),
  privacyRequired: vi.fn(() => false),
}));
vi.mock('../src/platform/ads.js', async (original) => ({ ...(await original<typeof AdsModule>()), nativeAds: native satisfies NativeAds }));
vi.mock('../src/lib/sound.js', async (original) => ({ ...(await original<typeof SoundModule>()), playSound: vi.fn() }));
vi.mock('../src/lib/haptics.js', async (original) => ({ ...(await original<typeof HapticsModule>()), haptic: vi.fn() }));

const TICKET = '7b0f6a52-1c1e-4b55-9a3e-2b2f3c4d5e6f';
const PLACEMENT = 'v2.queue_speedup';

const status = (over: Partial<AdStatus['placements'][number]> = {}, account: Partial<NonNullable<AdStatus['account']>> = {}): AdStatus => ({
  enabled: true,
  adUnitId: 'ca-app-pub-3940256099942544/5224354917',
  limits: { perHour: 3, perDay: 10, minGapSeconds: 30 },
  account: { available: true, reason: null, retryAt: null, hourLeft: 2, dayLeft: 7, lastWatchedAt: null, ...account },
  placements: [{ id: PLACEMENT, available: true, reason: null, retryAt: null, remainingToday: 4, lastWatchedAt: null, ...over }],
});

let api: Api;
const press = (props: { onGranted?: (outcome: Record<string, unknown>) => void } = {}) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}><ApiProvider api={api}><ToastProvider><AdWatchProvider>{children}</AdWatchProvider></ToastProvider></ApiProvider></QueryClientProvider>
  );
  return render(<AdButton placement={PLACEMENT} reward="−30 dk" context={{ targetKind: 'research' }} {...props} />, { wrapper });
};
const speedup = (props: { endsAt: number; tile?: boolean }) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}><ApiProvider api={api}><ToastProvider><AdWatchProvider>{children}</AdWatchProvider></ToastProvider></ApiProvider></QueryClientProvider>
  );
  return render(<SpeedupAd target={{ targetKind: 'building', buildingId: 'b1' }} now={1_000_000} {...props} />, { wrapper });
};

beforeEach(() => {
  api = new Api({ fetch: vi.fn<typeof globalThis.fetch>() });
  vi.spyOn(api, 'ads').mockResolvedValue(status());
  vi.spyOn(api, 'openAdTicket').mockResolvedValue({ ticketId: TICKET, adUnitId: 'u', userId: 'opaque', customData: TICKET, expiresAt: new Date(Date.now() + 900_000).toISOString() });
  vi.spyOn(api, 'adTicket').mockResolvedValue({ id: TICKET, placement: PLACEMENT, status: 'GRANTED', outcome: { kind: 'speedup', targetKind: 'research', seconds: 1_800, finished: false },
    issuedAt: new Date().toISOString(), expiresAt: new Date().toISOString(), verifiedAt: new Date().toISOString(), grantedAt: new Date().toISOString() });
  native.available.mockReturnValue(true);
});
afterEach(() => { vi.clearAllMocks(); });

describe('the ad button', () => {
  it('the kit has a play mark for it', () => {
    expect(GLYPH_IDS).toContain('play');
  });

  it('says what the ad pays and the rights left today, and one tap plays it and lands the reward', async () => {
    const onGranted = vi.fn();
    press({ onGranted });
    const button = await screen.findByRole('button', { name: i18n.t('ads.watchFor', { reward: '−30 dk', left: 4 }) });
    expect(button).toHaveTextContent('−30 dk');
    fireEvent.click(button);
    await waitFor(() => { expect(onGranted).toHaveBeenCalledWith(expect.objectContaining({ kind: 'speedup' })); });
    expect(api.openAdTicket).toHaveBeenCalledWith(PLACEMENT, { targetKind: 'research' });
    expect(playSound).toHaveBeenCalledWith('claim');
    expect(await screen.findByRole('dialog', { name: i18n.t('ads.window.won') })).toHaveTextContent(i18n.t('ads.speedupShort', { minutes: 30 }));
  });

  it('draws nothing where the device cannot show ads', async () => {
    native.available.mockReturnValue(false);
    const { container } = press();
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(container.querySelector('button')).toBeNull();
  });

  it.each(['DAILY_CAP', 'PLACEMENT_DAILY_CAP'] as const)('hides once the day is spent (%s)', async (reason) => {
    vi.mocked(api.ads).mockResolvedValue(status({ available: false, reason, retryAt: new Date(Date.now() + 3_600_000).toISOString() }));
    const { container } = press();
    await waitFor(() => { expect(api.ads).toHaveBeenCalled(); });
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(container.querySelector('button')).toBeNull();
  });

  it('a short wait stays on the face as a countdown and cannot be pressed', async () => {
    vi.mocked(api.ads).mockResolvedValue(status({ available: false, reason: 'MIN_GAP', retryAt: new Date(Date.now() + 25_000).toISOString() }));
    press();
    const button = await screen.findByRole('button');
    expect(button).toBeDisabled();
    expect(button.textContent).toMatch(/\d/);
    expect(api.openAdTicket).not.toHaveBeenCalled();
  });
});

describe('the speedup ad beside a Finish press', () => {
  it('offers −30 min for a job with more than a minute left, for that job', async () => {
    speedup({ endsAt: 1_000_000 + 10 * 60_000 });
    const button = await screen.findByRole('button', { name: i18n.t('ads.watchFor', { reward: i18n.t('ads.speedupShort', { minutes: 30 }), left: 4 }) });
    fireEvent.click(button);
    await waitFor(() => { expect(api.openAdTicket).toHaveBeenCalledWith(PLACEMENT, { targetKind: 'building', buildingId: 'b1' }); });
  });

  it('is not drawn in a job\'s last minute', async () => {
    const { container } = speedup({ endsAt: 1_000_000 + 59_000 });
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(container.querySelector('button')).toBeNull();
  });

  it('wears the action-row tile in a building\'s row', async () => {
    const { container } = speedup({ endsAt: 1_000_000 + 10 * 60_000, tile: true });
    await screen.findByRole('button');
    expect(container.querySelector('.gk-act')).not.toBeNull();
  });
});

describe('the free gems, on the gem shelf and on the rewards page', () => {
  const offer = (over: Partial<AdStatus['placements'][number]> = {}) => {
    vi.mocked(api.ads).mockResolvedValue({ ...status(), placements: [{ id: 'v2.shop_gems', available: true, reason: null, retryAt: null, remainingToday: 3, lastWatchedAt: null, ...over }] });
  };
  const draw = (part: ReactNode) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(<QueryClientProvider client={client}><ApiProvider api={api}><ToastProvider><AdWatchProvider>{part}</AdWatchProvider></ToastProvider></ApiProvider></QueryClientProvider>);
  };
  const spent = () => { offer({ available: false, reason: 'PLACEMENT_DAILY_CAP', remainingToday: 0, retryAt: new Date(Date.now() + 5 * 3_600_000 + 30_000).toISOString() }); };

  it('stands first on the shelf as a card that pays 5 gems for an ad, 15 a day (owner 2026-12-31)', async () => {
    offer();
    draw(<FreeGemsTile />);
    const card = await screen.findByRole('button', { name: new RegExp(i18n.t('ads.freeGems')) });
    expect(within(card).getByText('5')).toBeInTheDocument();
    expect(card).toHaveAccessibleName(/\+5 /u);
    fireEvent.click(card);
    await waitFor(() => { expect(api.openAdTicket).toHaveBeenCalledWith('v2.shop_gems', {}); });
  });

  it('counts the ads left of the day\'s three on the card (owner 2026-12-22: "1/3 gibi")', async () => {
    offer({ remainingToday: 1 });
    draw(<FreeGemsTile />);
    expect(await screen.findByRole('button', { name: new RegExp(i18n.t('ads.freeGems')) })).toHaveTextContent(`1/3${i18n.t('ads.leftShort')}`);
  });

  it('keeps the card once the day\'s ads are spent, at 0/3 with the time the next one opens', async () => {
    spent();
    draw(<FreeGemsTile />);
    const card = await screen.findByRole('button', { name: new RegExp(i18n.t('ads.freeGems')) });
    expect(card).toHaveTextContent('0/3');
    expect(card).toHaveTextContent(/5h/);
    fireEvent.click(card);
    expect(api.openAdTicket).not.toHaveBeenCalled();
  });

  it('has a place of its own on the rewards page: what it pays, the same count, and the same ad', async () => {
    offer({ remainingToday: 2 });
    draw(<FreeGemsRow />);
    const row = await screen.findByRole('article', { name: i18n.t('ads.freeGems') });
    expect(row).toHaveTextContent('2/3');
    expect(row).toHaveTextContent(i18n.t('ads.freeGemsHow', { gems: 5 }));
    fireEvent.click(screen.getByRole('button', { name: i18n.t('ads.watchFor', { reward: '+5 Gems', left: 2 }) }));
    await waitFor(() => { expect(api.openAdTicket).toHaveBeenCalledWith('v2.shop_gems', {}); });
  });

  it('stays on the rewards page when spent, its press resting on the wait', async () => {
    spent();
    draw(<FreeGemsRow />);
    expect(await screen.findByRole('article', { name: i18n.t('ads.freeGems') })).toHaveTextContent('0/3');
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('draws nothing where no ad can run', () => {
    native.available.mockReturnValue(false);
    const { container } = draw(<><FreeGemsTile /><FreeGemsRow /></>);
    expect(container.querySelector('button, article')).toBeNull();
  });
});

/** Owner 2026-12-22: "Reklam sonrası kazanılan şey oyuncuya gösteriliyor mu?" One window for every ad, from the press to the prize. */
describe('the ad window', () => {
  const card = (name: string) => screen.findByRole('dialog', { name });
  const answer = (outcome: Record<string, unknown>) => {
    vi.mocked(api.adTicket).mockResolvedValue({ id: TICKET, placement: PLACEMENT, status: 'GRANTED', outcome,
      issuedAt: new Date().toISOString(), expiresAt: new Date().toISOString(), verifiedAt: new Date().toISOString(), grantedAt: new Date().toISOString() });
  };
  const tap = async () => { fireEvent.click(await screen.findByRole('button', { name: i18n.t('ads.watchFor', { reward: '−30 dk', left: 4 }) })); };

  it('says the ad is coming while it loads, and can be called off before it plays', async () => {
    let loaded: () => void = () => undefined;
    native.load.mockReturnValueOnce(new Promise<void>((resolve) => { loaded = resolve; }));
    press();
    await tap();
    await card(i18n.t('ads.window.opening'));
    fireEvent.click(screen.getByRole('button', { name: i18n.t('ads.window.cancel') }));
    await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull(); });
    await act(async () => { loaded(); await Promise.resolve(); });
    expect(native.show).not.toHaveBeenCalled();
  });

  it('says the reward is being confirmed once the ad closes; the player may go on, and the prize still comes up', async () => {
    let settle: () => void = () => undefined;
    const granted = { id: TICKET, placement: PLACEMENT, status: 'GRANTED' as const, outcome: { kind: 'gems', gems: 5 },
      issuedAt: new Date().toISOString(), expiresAt: new Date().toISOString(), verifiedAt: null, grantedAt: null };
    vi.mocked(api.adTicket).mockReturnValueOnce(new Promise((resolve) => { settle = () => { resolve(granted); }; }));
    press();
    await tap();
    await card(i18n.t('ads.window.verifying'));
    fireEvent.click(screen.getByRole('button', { name: i18n.t('ads.window.later') }));
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => { settle(); });
    expect(await card(i18n.t('ads.window.won'))).toHaveTextContent('+5');
  });

  it('shows the prize although the press that asked for it has left the screen', async () => {
    let settle: () => void = () => undefined;
    vi.mocked(api.adTicket).mockReturnValueOnce(new Promise((resolve) => { settle = () => { resolve({ id: TICKET, placement: PLACEMENT, status: 'GRANTED',
      outcome: { kind: 'speedup', targetKind: 'building', seconds: 900, finished: true }, issuedAt: '', expiresAt: '', verifiedAt: null, grantedAt: null }); }; }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const page = (offered: boolean) => <QueryClientProvider client={client}><ApiProvider api={api}><ToastProvider><AdWatchProvider>
      {offered && <AdButton placement={PLACEMENT} reward="−30 dk" context={{ targetKind: 'research' }} />}
    </AdWatchProvider></ToastProvider></ApiProvider></QueryClientProvider>;
    const view = render(page(true));
    await tap();
    await card(i18n.t('ads.window.verifying'));
    view.rerender(page(false));
    act(() => { settle(); });
    const won = await card(i18n.t('ads.window.won'));
    expect(won).toHaveTextContent(i18n.t('ads.window.finished'));
    fireEvent.click(screen.getByRole('button', { name: i18n.t('ads.window.take') }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows what was really paid: the stand-in gems with their reason, the hour of output by resource', async () => {
    answer({ kind: 'gems_fallback', gems: 5 });
    const first = press();
    await tap();
    const instead = await card(i18n.t('ads.window.won'));
    expect(instead).toHaveTextContent('+5');
    expect(instead).toHaveTextContent(i18n.t('ads.window.instead'));
    expect(instead).not.toHaveTextContent('−30');
    first.unmount();

    answer({ kind: 'collector', gained: { ALLOY: 1_200, CRYSTAL: 800, DEUTERIUM: 0 } });
    press();
    await tap();
    const hour = await card(i18n.t('ads.window.won'));
    expect(hour).toHaveTextContent('+1,200');
    expect(hour).toHaveTextContent('+800');
    expect(hour).not.toHaveTextContent('+0');
  });
});

describe('the collector boost on a resource\'s sheet', () => {
  const T0 = Date.UTC(2026, 11, 3);
  const sheet = (fill: boolean) => {
    const start = withStarterCollectors(starterBase(T0));
    const cap = storageCapacity(start.econ);
    const doc = settleDoc(fill ? { ...start, econ: { ...start.econ, resources: { ...cap } } } : start, T0);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    vi.mocked(api.ads).mockResolvedValue({ ...status(), placements: [{ id: 'v2.collector_boost', available: true, reason: null, retryAt: null, remainingToday: 2, lastWatchedAt: null }] });
    return render(<QueryClientProvider client={client}><ApiProvider api={api}><ToastProvider><AdWatchProvider>
      <ResourceSheet resource="ALLOY" doc={doc} now={T0} machines={machinesOf(doc, T0)} onCollect={vi.fn()} onClose={vi.fn()} />
    </AdWatchProvider></ToastProvider></ApiProvider></QueryClientProvider>);
  };

  it('offers an hour of every collector\'s output for an ad', async () => {
    sheet(false);
    fireEvent.click(await screen.findByRole('button', { name: i18n.t('ads.watchFor', { reward: i18n.t('ads.collectorShort'), left: 2 }) }));
    await waitFor(() => { expect(api.openAdTicket).toHaveBeenCalledWith('v2.collector_boost', {}); });
  });

  it('is not offered when the stores have no room for any of it', async () => {
    sheet(true);
    await new Promise((resolve) => { setTimeout(resolve, 30); });
    expect(screen.queryByRole('button', { name: new RegExp(i18n.t('ads.collectorShort')) })).toBeNull();
  });
});

describe('the ad that adds to a raid\'s loot', () => {
  const RAID = '3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b';
  const end = (
    bonus: { ALLOY: number; CRYSTAL: number; DEUTERIUM: number },
    adsStatus: AdStatus = { ...status(), placements: [{ id: 'v2.comeback_bonus', available: true, reason: null, retryAt: null, remainingToday: 5, lastWatchedAt: null }] },
    comeback = false,
  ) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    vi.spyOn(api, 'v2RaidComeback').mockResolvedValue({ bonus, netLoss: { ALLOY: 9000, CRYSTAL: 2000, DEUTERIUM: 0 }, comeback });
    vi.mocked(api.ads).mockResolvedValue(adsStatus);
    return render(<QueryClientProvider client={client}><ApiProvider api={api}><ToastProvider><AdWatchProvider><MoreLoot raidId={RAID} /></AdWatchProvider></ToastProvider></ApiProvider></QueryClientProvider>);
  };

  /** Owner 2026-12-31: "Oyuncuya %15 olarak değil şu kadar daha kazanabilirsin gibi sunmalısın". */
  it('is one key whose face is the amounts, never a share, and the ad is for this raid', async () => {
    end({ ALLOY: 1000, CRYSTAL: 500, DEUTERIUM: 0 });
    const button = await screen.findByRole('button');
    expect(screen.getByTestId('more-loot')).toHaveTextContent('+1,000+500');
    expect(button).toHaveTextContent(i18n.t('ads.moreLoot'));
    expect(`${button.textContent} ${button.getAttribute('aria-label') ?? ''}`).not.toContain('%');
    fireEvent.click(button);
    await waitFor(() => { expect(api.openAdTicket).toHaveBeenCalledWith('v2.comeback_bonus', { raidId: RAID }); });
  });

  it('says when it is the larger bonus of a robbed commander', async () => {
    end({ ALLOY: 1000, CRYSTAL: 0, DEUTERIUM: 0 }, undefined, true);
    expect(await screen.findByRole('button')).toHaveTextContent(i18n.t('ads.moreLootRobbed'));
  });

  it('is not shown to a commander it would pay nothing', async () => {
    const { container } = end({ ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 });
    await waitFor(() => { expect(api.v2RaidComeback).toHaveBeenCalledWith(RAID); });
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(container).toBeEmptyDOMElement();
  });

  it('is hidden when rewarded ads are disabled on the server', async () => {
    const { container } = end(
      { ALLOY: 1000, CRYSTAL: 500, DEUTERIUM: 0 },
      { enabled: false, adUnitId: null, limits: null, account: null, placements: [] },
    );
    await waitFor(() => { expect(api.ads).toHaveBeenCalled(); });
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(container).toBeEmptyDOMElement();
  });

  it('is hidden once the day\'s ads for it are spent', async () => {
    const { container } = end(
      { ALLOY: 1000, CRYSTAL: 500, DEUTERIUM: 0 },
      { ...status(), placements: [{ id: 'v2.comeback_bonus', available: false, reason: 'PLACEMENT_DAILY_CAP', retryAt: new Date(Date.now() + 3_600_000).toISOString(), remainingToday: 0, lastWatchedAt: null }] },
    );
    await waitFor(() => { expect(api.ads).toHaveBeenCalled(); });
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(container).toBeEmptyDOMElement();
  });
});

/** Carried over from the old big card's tests (owner 2026-12-19: the card is gone, the small press does it all). */
describe('the ad button — what a watch comes to', () => {
  const tap = async () => { fireEvent.click(await screen.findByRole('button', { name: new RegExp(i18n.t('ads.watchFor', { reward: '−30 dk', left: 4 }).replace(/[()]/g, '.')) })); };

  it('asks the server again the moment a short wait is over', async () => {
    vi.mocked(api.ads).mockResolvedValueOnce(status({ available: false, reason: 'MIN_GAP', retryAt: new Date(Date.now() + 900).toISOString() }));
    press();
    await waitFor(() => { expect(api.ads).toHaveBeenCalledTimes(2); }, { timeout: 3_000 });
    expect(await screen.findByRole('button')).not.toBeDisabled();
  });

  it('says an ad closed early pays nothing, and asks nothing of the server', async () => {
    native.show.mockResolvedValueOnce({ earned: false });
    press();
    await tap();
    expect(await screen.findByText(i18n.t('ads.skipped'))).toBeInTheDocument();
    expect(api.adTicket).not.toHaveBeenCalled();
    expect(playSound).not.toHaveBeenCalledWith('claim');
  });

  it('says there is no ad to show when none could be loaded', async () => {
    native.load.mockRejectedValueOnce(new AdFailure('NO_FILL'));
    press();
    await tap();
    expect(await screen.findByText(i18n.t('ads.failed.NO_FILL'))).toBeInTheDocument();
    expect(haptic).toHaveBeenCalledWith('warn');
  });

  it('says why a watched ad did not count', async () => {
    vi.mocked(api.adTicket).mockResolvedValue({ id: TICKET, placement: PLACEMENT, status: 'VOID', outcome: { reason: 'HOURLY_CAP' },
      issuedAt: new Date().toISOString(), expiresAt: new Date().toISOString(), verifiedAt: new Date().toISOString(), grantedAt: null });
    press();
    await tap();
    expect(await screen.findByText(i18n.t('ads.void', { reason: i18n.t('ads.voidReason.HOURLY_CAP') }))).toBeInTheDocument();
  });

  it('turns a refusal the server made at the press into its own sentence', async () => {
    vi.mocked(api.openAdTicket).mockRejectedValueOnce(new ApiError('AD_DAILY_CAP', 'You have watched every ad for today', 409));
    press();
    await tap();
    expect(await screen.findByText(i18n.t('errors.AD_DAILY_CAP'))).toBeInTheDocument();
  });
});
