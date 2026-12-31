import type { ReactNode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import type { AdStatus } from '../src/api/adSchemas.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import type * as AdsModule from '../src/platform/ads.js';
import type { NativeAds } from '../src/platform/ads.js';
import { WatchShelf } from '../src/screens/WatchShelf.js';
import { AdWatchProvider } from '../src/ui/AdWatch.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { WatchChip } from '../src/ui/WatchChip.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import { withStarterCollectors } from './starterCollectors';

/**
 * WATCH AN AD, EARN (owner 2026-12-31: seen, never pushed). One shelf on the rewards page names every reward an ad pays
 * right now; one key beside the gift on the HUD leads there. Neither exists on a device without ads.
 */
const native = vi.hoisted(() => ({
  available: vi.fn(() => true),
  prepare: vi.fn(() => Promise.resolve({ canRequestAds: true, privacyOptionsRequired: false })),
  consent: vi.fn(() => Promise.resolve({ canRequestAds: true, privacyOptionsRequired: false })),
  load: vi.fn(() => Promise.resolve()), show: vi.fn(() => Promise.resolve({ earned: true })),
  privacyOptions: vi.fn(() => Promise.resolve()), privacyRequired: vi.fn(() => false),
}));
vi.mock('../src/platform/ads.js', async (original) => ({ ...(await original<typeof AdsModule>()), nativeAds: native satisfies NativeAds }));

const MIN = 60_000;
type Entry = AdStatus['placements'][number];
const entry = (id: string, over: Partial<Entry> = {}): Entry => ({ id, available: true, reason: null, retryAt: null, remainingToday: 2, lastWatchedAt: null, ...over });
const ALL = () => [entry('v2.shop_gems', { remainingToday: 3 }), entry('v2.collector_boost'), entry('v2.queue_speedup', { remainingToday: 5 })];
const status = (placements: Entry[]): AdStatus => ({ enabled: true, adUnitId: 'x', limits: { perHour: 3, perDay: 10, minGapSeconds: 30 },
  account: { available: true, reason: null, retryAt: null, hourLeft: 3, dayLeft: 10, lastWatchedAt: null }, placements });
const baseDoc = (km = 2): BaseDoc => {
  const now = Date.now();
  const doc = settleDoc(withStarterCollectors(starterBase(now - 120 * MIN)), now);
  return { ...doc, econ: { ...doc.econ, resources: { ALLOY: 100, CRYSTAL: 100, DEUTERIUM: 0 },
    buildings: doc.econ.buildings.map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b.id === 'ref1' ? { ...b, upgradeEndsAt: now + 90 * MIN } : b) } };
};
const GAME = { raids: [], onBase: false } as unknown as BaseGame;

let api: Api;
const draw = (part: ReactNode, { placements = ALL(), doc = baseDoc() }: { placements?: Entry[]; doc?: BaseDoc } = {}) => {
  vi.mocked(api.ads).mockResolvedValue(status(placements));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  const now = Date.now();
  client.setQueryData(keys.v2Base, { km: 2, trophies: 0, shieldUntil: null, guardUntil: null, empUntil: null, planetId: 'p1', version: 1, serverNow: now, doc });
  return render(<QueryClientProvider client={client}><ApiProvider api={api}><ToastProvider><AdWatchProvider><BaseGameContext.Provider value={GAME}>{part}</BaseGameContext.Provider></AdWatchProvider></ToastProvider></ApiProvider></QueryClientProvider>);
};
const card = async (id: string) => { await screen.findByTestId('watch-shelf'); return document.querySelector<HTMLElement>(`[data-watch="${id}"]`)!; };

beforeEach(async () => {
  await i18n.changeLanguage('en');
  native.available.mockReturnValue(true);
  api = new Api({ fetch: () => new Promise<Response>(() => undefined) });
  vi.spyOn(api, 'ads');
  vi.spyOn(api, 'openAdTicket').mockImplementation(() => new Promise(() => undefined));
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('the shelf of rewards an ad pays', () => {
  it('says in its own title that these are ads, and names the three rewards', async () => {
    draw(<WatchShelf />);
    const shelf = await screen.findByTestId('watch-shelf');
    expect(within(shelf).getByRole('heading')).toHaveTextContent(/ad/iu);
    expect(await card('gems')).toHaveTextContent('5');
    expect(await card('gems')).toHaveTextContent('3/3');
    expect(await card('hour')).toHaveTextContent(i18n.t('ads.collectorShort'));
    expect(await card('job')).toHaveTextContent(i18n.t('base2.items.ALLOY_REFINERY'));
  });

  it.each([['gems', 'v2.shop_gems', {}], ['hour', 'v2.collector_boost', {}], ['job', 'v2.queue_speedup', { targetKind: 'building', buildingId: 'ref1' }]] as const)(
    'plays the ad of the %s card with one press, for that reward', async (id, placement, context) => {
      draw(<WatchShelf />);
      fireEvent.click(within(await card(id)).getByRole('button', { name: /^Watch an ad:/u }));
      await waitFor(() => { expect(api.openAdTicket).toHaveBeenCalledWith(placement, context); });
    });

  it('leaves out what an ad would pay nothing for: no job running, nothing to collect', async () => {
    draw(<WatchShelf />, { doc: { ...baseDoc(), econ: { ...baseDoc().econ, buildings: baseDoc().econ.buildings.filter((b) => b.id !== 'ref1' && b.id !== 'ext1') } } });
    expect(await card('gems')).not.toBeNull();
    expect(await card('hour')).toBeNull();
    expect(await card('job')).toBeNull();
  });

  it('keeps a spent card in its place, resting, with the time its next ad opens', async () => {
    draw(<WatchShelf />, { placements: [entry('v2.shop_gems', { available: false, reason: 'PLACEMENT_DAILY_CAP', remainingToday: 0, retryAt: new Date(Date.now() + 5 * 60 * MIN + 30_000).toISOString() })] });
    const gems = await card('gems');
    expect(gems).toHaveTextContent('0/3');
    expect(gems).toHaveTextContent(/5h/u);
    expect(within(gems).getByRole('button')).toBeDisabled();
  });

  it('is nowhere on a device without ads, and nothing is even asked there', () => {
    native.available.mockReturnValue(false);
    draw(<><WatchShelf /><WatchChip onOpen={vi.fn()} /></>);
    expect(screen.queryByTestId('watch-shelf')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(api.ads).not.toHaveBeenCalled();
  });

  it('says "ad" in its title in every language', async () => {
    const word = { tr: /reklam/iu, en: /\bad\b/iu, de: /werbung/iu, fr: /pub/iu, es: /anuncio/iu, ja: /広告/u };
    for (const language of LANGUAGES) { await i18n.changeLanguage(language); expect(i18n.t('ads.shelf')).toMatch(word[language]); }
  });
});

describe('its key beside the gift', () => {
  const key = () => screen.findByRole('button', { name: new RegExp(`^${i18n.t('ads.shelf')}`, 'u') });
  it('counts what can be watched now, not in the red of news, and opens the shelf', async () => {
    const onOpen = vi.fn();
    draw(<WatchChip onOpen={onOpen} />);
    const button = await key();
    expect(button).toHaveTextContent('3');
    expect(button.querySelector('.gk-round__count')).toHaveAttribute('data-calm');
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(api.openAdTicket).not.toHaveBeenCalled();
  });
  it('stays with no count through a short wait', async () => {
    draw(<WatchChip onOpen={vi.fn()} />, { placements: ALL().map((e) => ({ ...e, available: false, reason: 'MIN_GAP', retryAt: new Date(Date.now() + 20_000).toISOString() })) });
    expect((await key()).querySelector('.gk-round__count')).toBeNull();
  });
  it('leaves the HUD once the day\'s ads are spent, and waits for the first new Command Center level', async () => {
    const gone = { available: false, reason: 'DAILY_CAP' as const, remainingToday: 0, retryAt: new Date(Date.now() + 5 * 3_600_000).toISOString() };
    draw(<WatchChip onOpen={vi.fn()} />, { placements: ALL().map((e) => ({ ...e, ...gone })) });
    await waitFor(() => { expect(api.ads).toHaveBeenCalled(); });
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    draw(<WatchChip onOpen={vi.fn()} />, { doc: baseDoc(1) });
    await waitFor(() => { expect(api.ads).toHaveBeenCalledTimes(2); });
    expect(screen.queryByRole('button')).toBeNull();
  });
});
