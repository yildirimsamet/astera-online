import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
import { FreeGemsTile } from '../src/screens/GemShopContent.js';
import { ResourceSheet } from '../src/v2base/ResourceSheet.js';
import { ComebackOffer } from '../src/v2base/ComebackOffer.js';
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
    <QueryClientProvider client={client}><ApiProvider api={api}><ToastProvider>{children}</ToastProvider></ApiProvider></QueryClientProvider>
  );
  return render(<AdButton placement={PLACEMENT} reward="−30 dk" context={{ targetKind: 'research' }} {...props} />, { wrapper });
};
const speedup = (props: { endsAt: number; tile?: boolean }) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}><ApiProvider api={api}><ToastProvider>{children}</ToastProvider></ApiProvider></QueryClientProvider>
  );
  return render(<SpeedupAd target={{ targetKind: 'building', buildingId: 'b1' }} now={1_000_000} {...props} />, { wrapper });
};

beforeEach(() => {
  api = new Api({ fetch: vi.fn<typeof globalThis.fetch>() });
  vi.spyOn(api, 'ads').mockResolvedValue(status());
  vi.spyOn(api, 'openAdTicket').mockResolvedValue({ ticketId: TICKET, adUnitId: 'u', userId: 'opaque', customData: TICKET, expiresAt: new Date(Date.now() + 900_000).toISOString() });
  vi.spyOn(api, 'adTicket').mockResolvedValue({ id: TICKET, placement: PLACEMENT, status: 'GRANTED', outcome: { kind: 'speedup' },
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
    await waitFor(() => { expect(onGranted).toHaveBeenCalledWith({ kind: 'speedup' }); });
    expect(api.openAdTicket).toHaveBeenCalledWith(PLACEMENT, { targetKind: 'research' });
    expect(playSound).toHaveBeenCalledWith('claim');
    expect(await screen.findByText(i18n.t('ads.granted', { reward: '−30 dk' }))).toBeInTheDocument();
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

describe('the free gems card on the gem shelf', () => {
  const shelf = () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    vi.mocked(api.ads).mockResolvedValue({ ...status(), placements: [{ id: 'v2.shop_gems', available: true, reason: null, retryAt: null, remainingToday: 3, lastWatchedAt: null }] });
    return render(<QueryClientProvider client={client}><ApiProvider api={api}><ToastProvider><FreeGemsTile /></ToastProvider></ApiProvider></QueryClientProvider>);
  };

  it('stands first on the shelf as a card that pays 5 gems for an ad', async () => {
    shelf();
    const card = await screen.findByRole('button', { name: new RegExp(i18n.t('ads.freeGems')) });
    expect(card).toHaveTextContent('5');
    fireEvent.click(card);
    await waitFor(() => { expect(api.openAdTicket).toHaveBeenCalledWith('v2.shop_gems', {}); });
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
    return render(<QueryClientProvider client={client}><ApiProvider api={api}><ToastProvider>
      <ResourceSheet resource="ALLOY" doc={doc} now={T0} machines={machinesOf(doc, T0)} onCollect={vi.fn()} onClose={vi.fn()} />
    </ToastProvider></ApiProvider></QueryClientProvider>);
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

describe('the comeback bonus at a raid\'s end', () => {
  const RAID = '3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b';
  const end = (
    bonus: { ALLOY: number; CRYSTAL: number; DEUTERIUM: number },
    adsStatus: AdStatus = { ...status(), placements: [{ id: 'v2.comeback_bonus', available: true, reason: null, retryAt: null, remainingToday: 3, lastWatchedAt: null }] },
  ) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    vi.spyOn(api, 'v2RaidComeback').mockResolvedValue({ bonus, netLoss: { ALLOY: 9000, CRYSTAL: 2000, DEUTERIUM: 0 } });
    vi.mocked(api.ads).mockResolvedValue(adsStatus);
    return render(<QueryClientProvider client={client}><ApiProvider api={api}><ToastProvider><ComebackOffer raidId={RAID} /></ToastProvider></ApiProvider></QueryClientProvider>);
  };

  it('says why it is offered and what it pays, and the ad is for this raid', async () => {
    end({ ALLOY: 1000, CRYSTAL: 500, DEUTERIUM: 0 });
    expect(await screen.findByText(i18n.t('ads.comebackWhy'))).toBeInTheDocument();
    const button = await screen.findByRole('button', { name: new RegExp(i18n.t('ads.comebackShort').replace(/[+%]/g, '.')) });
    expect(screen.getByTestId('comeback-pays')).toHaveTextContent('1,000');
    expect(screen.getByTestId('comeback-pays')).toHaveTextContent('500');
    fireEvent.click(button);
    await waitFor(() => { expect(api.openAdTicket).toHaveBeenCalledWith('v2.comeback_bonus', { raidId: RAID }); });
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

  it('is hidden once the day\'s comeback ads are spent', async () => {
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
