import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import type { AdStatus } from '../src/api/adSchemas.js';
import type { NativeAds } from '../src/platform/ads.js';
import { MenuPanel } from '../src/shell/MenuPanel.js';
import { AdWatchProvider } from '../src/ui/AdWatch.js';
import { ToastProvider } from '../src/ui/Toast.js';
import i18n from '../src/i18n/index.js';
import type * as AdsModule from '../src/platform/ads.js';
import type * as MetaModule from '../src/platform/meta.js';
import type { NativeMeta } from '../src/platform/meta.js';

/**
 * SETTINGS, ON A PHONE THAT SHOWS ADS.
 *
 * In the EEA and the UK the player must be able to reopen Google's ad consent
 * choice at any time, so the row exists exactly when Google's consent check said
 * so. The test broadcast is the dev/stage proof of the whole watch → earn path and
 * shows only where the server offers it.
 */

const native = vi.hoisted(() => ({
  available: vi.fn(() => true),
  prepare: vi.fn(() => Promise.resolve({ canRequestAds: true, privacyOptionsRequired: true })),
  consent: vi.fn(() => Promise.resolve({ canRequestAds: true, privacyOptionsRequired: true })),
  load: vi.fn(() => Promise.resolve()),
  show: vi.fn(() => Promise.resolve({ earned: true })),
  privacyOptions: vi.fn(() => Promise.resolve()),
  privacyRequired: vi.fn(() => true),
}));

const meta = vi.hoisted(() => ({
  available: vi.fn(() => true),
  getAttributionIds: vi.fn(() => Promise.resolve({ fbAnonId: null, adTrackingEnabled: false })),
  setAdTrackingEnabled: vi.fn(() => Promise.resolve()),
  syncFromConsent: vi.fn(() => Promise.resolve()),
  readAdTrackingPreference: vi.fn(() => false),
  logRegistration: vi.fn(() => Promise.resolve()),
  logTutorialComplete: vi.fn(() => Promise.resolve()),
  logInitiatedCheckout: vi.fn(() => Promise.resolve()),
  start: vi.fn(() => Promise.resolve()),
}));

vi.mock('../src/platform/ads.js', async (original) => ({
  ...(await original<typeof AdsModule>()),
  nativeAds: native satisfies NativeAds,
}));
vi.mock('../src/platform/meta.js', async (original) => ({
  ...(await original<typeof MetaModule>()),
  nativeMeta: meta satisfies NativeMeta,
}));

const offering = (placements: AdStatus['placements']): AdStatus => ({
  enabled: true,
  adUnitId: 'ca-app-pub-3940256099942544/5224354917',
  limits: { perHour: 3, perDay: 10, minGapSeconds: 30 },
  account: { available: true, reason: null, retryAt: null, hourLeft: 3, dayLeft: 10, lastWatchedAt: null },
  placements,
});
const TEST_SIGNAL = { id: 'test.signal', available: true, reason: null, retryAt: null, remainingToday: 10, lastWatchedAt: null };

let adStatus: AdStatus = offering([]);

const settings = () => {
  const fetch = vi.fn((input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const body = new URL(url, 'http://local').pathname === '/api/ads' ? adStatus : { servers: [], placement: null };
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }));
  });
  const api = new Api({ fetch });
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queries}><ApiProvider api={api}><ToastProvider><AdWatchProvider>{children}</AdWatchProvider></ToastProvider></ApiProvider></QueryClientProvider>
  );
  render(<MenuPanel galaxy="Vantage" shard="EU-1" endsAt={null} onOpen={vi.fn()} onSignOut={vi.fn()} />, { wrapper });
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${i18n.t('menu.navigation.settings')}\\.`) }));
};

beforeEach(() => {
  adStatus = offering([]);
  native.available.mockReturnValue(true);
  native.privacyRequired.mockReturnValue(true);
  meta.available.mockReturnValue(true);
  meta.readAdTrackingPreference.mockReturnValue(false);
});
afterEach(() => { vi.clearAllMocks(); });

describe('ad privacy in Settings', () => {
  it('lets the player reopen Google\'s ad consent choice where it is required', async () => {
    settings();
    const open = screen.getByRole('button', { name: new RegExp(i18n.t('ads.privacyOpen')) });
    fireEvent.click(open);
    await waitFor(() => { expect(native.privacyOptions).toHaveBeenCalledTimes(1); });
  });

  it('has no ad privacy row where Google did not ask for one', () => {
    native.privacyRequired.mockReturnValue(false);
    settings();
    expect(screen.queryByRole('button', { name: new RegExp(i18n.t('ads.privacyOpen')) })).toBeNull();
  });

  it('lets the player toggle Android ad measurement tracking in Settings', async () => {
    settings();
    const toggle = screen.getByRole('button', { name: new RegExp(i18n.t('ads.metaTrackingRow')) });
    fireEvent.click(toggle);
    await waitFor(() => { expect(meta.setAdTrackingEnabled).toHaveBeenCalledWith(true); });
  });
});

describe('the test broadcast in Settings', () => {
  it('appears where the server offers the test reward', async () => {
    adStatus = offering([TEST_SIGNAL]);
    settings();
    // The kit's small ad press, as on every game surface (owner 2026-12-19: the old big card is gone).
    expect(await screen.findByRole('button', { name: i18n.t('ads.watchFor', { reward: i18n.t('ads.testReward'), left: 10 }) })).toBeInTheDocument();
    expect(document.querySelector('[data-testid="rewarded-offer"]')).toBeNull();
  });

  it('is absent where the server does not offer it', async () => {
    settings();
    await new Promise((resolve) => { setTimeout(resolve, 30); });
    expect(screen.queryByText(i18n.t('ads.testReward'))).toBeNull();
  });

  it('is absent where the device cannot show ads, without asking the server', async () => {
    native.available.mockReturnValue(false);
    native.privacyRequired.mockReturnValue(false);
    adStatus = offering([TEST_SIGNAL]);
    settings();
    await new Promise((resolve) => { setTimeout(resolve, 30); });
    expect(screen.queryByText(i18n.t('ads.testReward'))).toBeNull();
  });
});
