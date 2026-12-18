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
import { RewardedOffer } from '../src/ui/RewardedOffer.js';
import type * as AdsModule from '../src/platform/ads.js';
import type * as SoundModule from '../src/lib/sound.js';
import type * as HapticsModule from '../src/lib/haptics.js';

/**
 * THE ONE CONTROL EVERY "WATCH → EARN" GOES THROUGH.
 *
 * What a player must be able to read off it before pressing: what the ad pays,
 * how many ads are left this hour and today, and — when none are — why and for
 * how long. After pressing: that the ad is coming, that it is being checked, and
 * whether the reward landed, was refused, or is still on its way. None of it may
 * appear where ads do not exist (the web, an old app without the bridge, a
 * server that switched them off).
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

vi.mock('../src/platform/ads.js', async (original) => ({
  ...(await original<typeof AdsModule>()),
  nativeAds: native satisfies NativeAds,
}));
vi.mock('../src/lib/sound.js', async (original) => ({
  ...(await original<typeof SoundModule>()),
  playSound: vi.fn(),
}));
vi.mock('../src/lib/haptics.js', async (original) => ({
  ...(await original<typeof HapticsModule>()),
  haptic: vi.fn(),
}));

const TICKET = '7b0f6a52-1c1e-4b55-9a3e-2b2f3c4d5e6f';

const status = (over: Partial<AdStatus['placements'][number]> = {}, account: Partial<NonNullable<AdStatus['account']>> = {}): AdStatus => ({
  enabled: true,
  adUnitId: 'ca-app-pub-3940256099942544/5224354917',
  limits: { perHour: 3, perDay: 10, minGapSeconds: 30 },
  account: { available: true, reason: null, retryAt: null, hourLeft: 2, dayLeft: 7, lastWatchedAt: null, ...account },
  placements: [{ id: 'test.signal', available: true, reason: null, retryAt: null, remainingToday: 7, lastWatchedAt: null, ...over }],
});

const ticketStatus = (state: 'ISSUED' | 'VERIFIED' | 'GRANTED' | 'VOID', outcome: Record<string, unknown> | null = null) => ({
  id: TICKET,
  placement: 'test.signal',
  status: state,
  outcome,
  issuedAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 900_000).toISOString(),
  verifiedAt: state === 'ISSUED' ? null : new Date().toISOString(),
  grantedAt: state === 'GRANTED' ? new Date().toISOString() : null,
});

let api: Api;

const offer = (props: { onGranted?: (outcome: Record<string, unknown>) => void } = {}) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}><ApiProvider api={api}>{children}</ApiProvider></QueryClientProvider>
  );
  return render(<RewardedOffer placement="test.signal" title="Test broadcast" reward="A test signal" {...props} />, { wrapper });
};

/** The keyboard's hold: Enter arms, Enter confirms (HoldButton, K4). */
const hold = () => {
  const button = screen.getByRole('button', { name: /watch an ad/i });
  fireEvent.keyDown(button, { key: 'Enter' });
  fireEvent.keyDown(button, { key: 'Enter' });
};

beforeEach(() => {
  api = new Api({ fetch: vi.fn<typeof globalThis.fetch>() });
  vi.spyOn(api, 'ads').mockResolvedValue(status());
  vi.spyOn(api, 'openAdTicket').mockResolvedValue({
    ticketId: TICKET, adUnitId: 'ca-app-pub-3940256099942544/5224354917', userId: 'opaque-user', customData: TICKET,
    expiresAt: new Date(Date.now() + 900_000).toISOString(),
  });
  vi.spyOn(api, 'completeTestAd').mockResolvedValue({ outcome: 'GRANTED' });
  vi.spyOn(api, 'adTicket').mockResolvedValue(ticketStatus('GRANTED', { kind: 'test' }));
  native.available.mockReturnValue(true);
  native.show.mockResolvedValue({ earned: true });
  native.load.mockResolvedValue(undefined);
});

afterEach(() => { vi.clearAllMocks(); });

describe('RewardedOffer — where it appears', () => {
  it('draws nothing and asks the server nothing where the device cannot show ads', async () => {
    native.available.mockReturnValue(false);
    const { container } = offer();
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(container).toBeEmptyDOMElement();
    expect(api.ads).not.toHaveBeenCalled();
  });

  it('draws nothing when the server has ads switched off', async () => {
    vi.mocked(api.ads).mockResolvedValue({ enabled: false, adUnitId: null, limits: null, account: null, placements: [] });
    const { container } = offer();
    await waitFor(() => { expect(api.ads).toHaveBeenCalled(); });
    expect(container).toBeEmptyDOMElement();
  });

  it('draws nothing for a reward the server does not offer', async () => {
    vi.mocked(api.ads).mockResolvedValue({ ...status(), placements: [] });
    const { container } = offer();
    await waitFor(() => { expect(api.ads).toHaveBeenCalled(); });
    expect(container).toBeEmptyDOMElement();
  });
});

describe('RewardedOffer — before the press', () => {
  it('names the reward and the ads left this hour and today', async () => {
    offer();
    expect(await screen.findByText('A test signal')).toBeInTheDocument();
    expect(screen.getByTestId('rewarded-rights')).toHaveTextContent('This hour 2/3');
    expect(screen.getByTestId('rewarded-rights')).toHaveTextContent('Today 7/10');
    expect(screen.getByRole('button', { name: /watch an ad/i })).toHaveAttribute('data-hold');
  });

  it('says why it is closed and counts down to the next ad instead of offering a press', async () => {
    const retryAt = new Date(Date.now() + (2 * 60 + 14) * 60_000 + 30_000).toISOString();
    vi.mocked(api.ads).mockResolvedValue(status({ available: false, reason: 'HOURLY_CAP', retryAt }, { hourLeft: 0 }));
    offer();
    const refused = await screen.findByRole('button', { name: /hourly ads used/i });
    expect(refused).toBeDisabled();
    expect(refused).toHaveTextContent(/2h 14m/);
    expect(screen.queryByRole('button', { name: /watch an ad/i })).toBeNull();
  });

  it('asks the server again the moment the wait is over', async () => {
    const retryAt = new Date(Date.now() + 900).toISOString();
    vi.mocked(api.ads).mockResolvedValueOnce(status({ available: false, reason: 'MIN_GAP', retryAt }));
    offer();
    await screen.findByRole('button', { name: /next ad/i });
    await waitFor(() => { expect(api.ads).toHaveBeenCalledTimes(2); }, { timeout: 3_000 });
    expect(await screen.findByRole('button', { name: /watch an ad/i })).toBeInTheDocument();
  });
});

describe('RewardedOffer — the watch', () => {
  it('lands the reward the server granted, with sound and a buzz, and tells the screen', async () => {
    const onGranted = vi.fn();
    offer({ onGranted });
    await screen.findByRole('button', { name: /watch an ad/i });
    hold();
    expect(await screen.findByText(/reward received/i)).toBeInTheDocument();
    expect(api.completeTestAd).toHaveBeenCalledWith(TICKET);
    expect(onGranted).toHaveBeenCalledWith({ kind: 'test' });
    expect(playSound).toHaveBeenCalledWith('claim');
    expect(haptic).toHaveBeenCalledWith('thunk');
    expect(screen.getByTestId('rewarded-offer')).toHaveAttribute('data-phase', 'granted');
  });

  it('shows the ad is on screen while it plays', async () => {
    let finish: (value: { earned: boolean }) => void = () => undefined;
    native.show.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    offer();
    await screen.findByRole('button', { name: /watch an ad/i });
    hold();
    expect(await screen.findByText(/ad playing/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /watch an ad/i })).toBeNull();
    finish({ earned: true });
    expect(await screen.findByText(/reward received/i)).toBeInTheDocument();
  });

  it('says an ad closed early pays nothing, and asks nothing of the server', async () => {
    native.show.mockResolvedValue({ earned: false });
    offer();
    await screen.findByRole('button', { name: /watch an ad/i });
    hold();
    expect(await screen.findByText(/closed before the end/i)).toBeInTheDocument();
    expect(api.adTicket).not.toHaveBeenCalled();
    expect(playSound).not.toHaveBeenCalledWith('claim');
  });

  it('says there is no ad to show when none could be loaded', async () => {
    native.load.mockRejectedValue(new AdFailure('NO_FILL'));
    offer();
    await screen.findByRole('button', { name: /watch an ad/i });
    hold();
    expect(await screen.findByText(/no ad to show/i)).toBeInTheDocument();
    expect(haptic).toHaveBeenCalledWith('warn');
  });

  it('says why a watched ad did not count', async () => {
    vi.mocked(api.adTicket).mockResolvedValue(ticketStatus('VOID', { reason: 'HOURLY_CAP' }));
    offer();
    await screen.findByRole('button', { name: /watch an ad/i });
    hold();
    expect(await screen.findByText(/did not count/i)).toBeInTheDocument();
    expect(screen.getByTestId('rewarded-result')).toHaveTextContent(/hour/i);
  });

  it('turns a refusal the server made at the press into its own sentence', async () => {
    vi.mocked(api.openAdTicket).mockRejectedValue(new ApiError('AD_DAILY_CAP', 'You have watched every ad for today', 409));
    offer();
    await screen.findByRole('button', { name: /watch an ad/i });
    hold();
    expect(await screen.findByTestId('rewarded-result')).toHaveTextContent(/every ad/i);
  });
});
