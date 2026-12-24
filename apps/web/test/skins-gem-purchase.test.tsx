import type { ComponentProps } from 'react';
import { Capacitor } from '@capacitor/core';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider, onlineManager, useQuery } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Api, ApiError } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import { useBuySkinWithGems } from '../src/api/queries.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { startAndroidBack } from '../src/platform/nativeBack.js';
import SkinsScreen, { SkinShopContent } from '../src/screens/SkinsScreen.js';

vi.mock('../src/screens/SkinPreview.js', () => ({ SkinPreview: () => <div /> }));
vi.mock('../src/screens/CosmeticPreview.js', () => ({ CosmeticPreview: ({ id }: { id: string }) => <div>{id}</div> }));

const app = vi.hoisted(() => ({ back: undefined as (() => void) | undefined, minimizeApp: vi.fn(() => Promise.resolve()) }));
vi.mock('@capacitor/app', () => ({ App: { addListener: (_: string, on: () => void) => { app.back = on; return Promise.resolve({ remove: () => Promise.resolve() }); },
  minimizeApp: app.minimizeApp, toggleBackButtonHandler: () => Promise.resolve() } }));
vi.mock('../src/v2base/useBaseHud.js', () => ({ useBaseHud: () => ({ gems: 1_000 }) }));
vi.mock('../src/platform/billing.js', () => ({ nativeBilling: { available: () => true, configure: () => Promise.resolve(), loadProducts: () => Promise.resolve({}) } }));
vi.mock('../src/platform/meta.js', () => ({ nativeMeta: { getAttributionIds: () => Promise.resolve({}) } }));

type Props = ComponentProps<typeof SkinShopContent>;
const none: Props['collection'] = { ownedSkinIds: [], planets: [] };
const euro = Object.fromEntries(['planet-lava', 'planet-ice', 'planet-toxic', 'planet-desert', 'ring-aurora', 'ship-red-dragon', 'bundle']
  .map((id) => [id, { formatted: '€2.99', currencyCode: 'EUR' }]));

function shop(props: Partial<Props> = {}) {
  const onGemPurchase = vi.fn<NonNullable<Props['onGemPurchase']>>(() => Promise.resolve());
  const view = render(<SkinShopContent collection={none} commander="Samet" onOpenInventory={vi.fn()} enabled prices={euro}
    onPurchase={vi.fn()} gems={1_000} onGemPurchase={onGemPurchase} {...props} />);
  return { ...view, onGemPurchase };
}
/** The gem press of the look on the stage; the four together have their own section. */
const press = () => within(screen.getByRole('region', { name: i18n.t('skins.priceTitle') })).getByRole('button', { name: /with gems/ });

beforeEach(async () => { await i18n.changeLanguage('en'); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

/** Owner 2026-12-24: every look can be bought with gems too, for about its money's worth. */
describe('a look bought with gems', () => {
  it('asks first, and spends only on the second press, at the price it showed', async () => {
    const { onGemPurchase } = shop({ initialId: 'planet-lava' });
    expect(press()).toHaveTextContent('300');
    fireEvent.click(press());
    expect(onGemPurchase).not.toHaveBeenCalled();
    const ask = screen.getByRole('dialog');
    expect(ask).toHaveTextContent(i18n.t('skins.lava'));
    expect(ask).toHaveTextContent('300');
    // What stays in the purse is part of the decision.
    expect(ask).toHaveTextContent('700');
    await act(async () => { fireEvent.click(within(ask).getByRole('button', { name: /with gems/ })); await Promise.resolve(); });
    expect(onGemPurchase.mock.calls).toEqual([['planet-lava', 300]]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('spends nothing when the commander steps back', () => {
    const { onGemPurchase } = shop({ initialId: 'planet-lava' });
    fireEvent.click(press());
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onGemPurchase).not.toHaveBeenCalled();
  });

  it('a second press while the first is on its way sends nothing', async () => {
    let answer: () => void = () => undefined;
    const onGemPurchase = vi.fn<NonNullable<Props['onGemPurchase']>>(() => new Promise<void>((done) => { answer = done; }));
    shop({ initialId: 'planet-lava', onGemPurchase });
    fireEvent.click(press());
    const yes = within(screen.getByRole('dialog')).getByRole('button', { name: /with gems/ });
    fireEvent.click(yes);
    fireEvent.click(yes);
    expect(onGemPurchase).toHaveBeenCalledTimes(1);
    await act(async () => { answer(); await Promise.resolve(); });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says how many gems are missing and leads to the gem shelf', () => {
    const { container, onGemPurchase } = shop({ initialId: 'planet-lava', gems: 130 });
    const short = within(screen.getByRole('region', { name: i18n.t('skins.priceTitle') })).getByRole('button', { name: /170 more gems/ });
    // Owner 2026-12-04, L8: a key whose price cannot be paid goes grey by its short price, and still answers a press.
    expect(short.querySelector('.gk-cost__part[data-short]')).not.toBeNull();
    expect(short).toBeEnabled();
    fireEvent.click(short);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(container.querySelector('[data-gem-shop]')).toBeInTheDocument();
    expect(onGemPurchase).not.toHaveBeenCalled();
  });

  it('counts the debt of a refund into what is missing', () => {
    shop({ initialId: 'planet-lava', gems: -400 });
    expect(screen.getAllByRole('button', { name: /700 more gems/ })).toHaveLength(1);
  });

  it('sells the exact balance', () => {
    shop({ initialId: 'planet-lava', gems: 300 });
    expect(press()).toBeEnabled();
    expect(press().querySelector('[data-short]')).toBeNull();
  });

  it.each([['ring-aurora', 200], ['ship-red-dragon', 400]] as const)('sells %s for %i gems too', async (id, price) => {
    const { onGemPurchase } = shop({ initialId: id });
    fireEvent.click(screen.getByRole('button', { name: /with gems/ }));
    await act(async () => { fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /with gems/ })); await Promise.resolve(); });
    expect(onGemPurchase.mock.calls).toEqual([[id, price]]);
  });

  it('sells the four together for 850, and not to a commander who owns one', async () => {
    const { onGemPurchase, unmount } = shop();
    const set = screen.getByRole('region', { name: i18n.t('skins.bundleTitle') });
    fireEvent.click(within(set).getByRole('button', { name: /with gems/ }));
    await act(async () => { fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /with gems/ })); await Promise.resolve(); });
    expect(onGemPurchase.mock.calls).toEqual([['bundle', 850]]);
    unmount();
    shop({ collection: { ownedSkinIds: ['planet-ice'], planets: [] } });
    expect(screen.queryByRole('region', { name: i18n.t('skins.bundleTitle') })).toBeNull();
  });

  it('offers no gem press for an owned look, nor where gems are not in the game', () => {
    const { unmount } = shop({ initialId: 'planet-lava', collection: { ownedSkinIds: ['planet-lava'], planets: [] } });
    expect(screen.queryByRole('button', { name: /with gems|more gems/ })).toBeNull();
    unmount();
    shop({ initialId: 'planet-lava', gems: undefined });
    expect(screen.queryByRole('button', { name: /with gems/ })).toBeNull();
  });

  it('is there in the app and in Turkey, beside the money presses', () => {
    const app = shop({ initialId: 'planet-lava', storePrices: true, showGemsTab: true });
    expect(press()).toBeInTheDocument();
    app.unmount();
    shop({ initialId: 'planet-lava', countryCode: 'TR', shopier: { prices: { 'planet-lava': 9900 }, requestCheckout: vi.fn() } });
    expect(press()).toBeInTheDocument();
  });

  it('works while money sales are closed or their prices are loading', () => {
    shop({ initialId: 'planet-lava', enabled: false, prices: {} }).unmount();
    shop({ initialId: 'planet-lava', prices: {}, pricingState: 'loading' });
    expect(press()).toBeEnabled();
  });

  it('says why a purchase was refused, on the look it was for', async () => {
    const onGemPurchase = vi.fn(() => Promise.reject(new ApiError('SKIN_PRICE_CHANGED', 'Private detail', 409, { price: 260 })));
    shop({ initialId: 'planet-lava', onGemPurchase });
    fireEvent.click(press());
    await act(async () => { fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /with gems/ })); await Promise.resolve(); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent(i18n.t('errors.SKIN_PRICE_CHANGED', { price: 260 }));
    expect(screen.getByRole('alert')).not.toHaveTextContent('Private detail');
  });

  it.each(LANGUAGES)('is written in %s', async (language) => {
    await i18n.changeLanguage(language);
    for (const key of ['skins.gemBuy', 'skins.gemShort_other', 'skins.gemGet', 'skins.gemAsk', 'skins.gemLeft', 'errors.SKIN_PRICE_CHANGED'] as const) {
      expect(i18n.exists(key, { lng: language, fallbackLng: [] }), key).toBe(true);
    }
  });
});

/** The review of 2026-12-24: what moves under the dialog while it is open. */
describe('the open dialog', () => {
  const shown = (gems: number, onGemPurchase: NonNullable<Props['onGemPurchase']>, extra: Partial<Props> = {}) =>
    <SkinShopContent collection={none} commander="Samet" onOpenInventory={vi.fn()} enabled prices={euro} onPurchase={vi.fn()} gems={gems} onGemPurchase={onGemPurchase} initialId="planet-lava" {...extra} />;
  const under = () => {
    let end: { ok: () => void; fail: (reason: unknown) => void } = { ok: () => undefined, fail: () => undefined };
    const order = vi.fn<NonNullable<Props['onGemPurchase']>>(() => new Promise<void>((ok, fail) => { end = { ok, fail }; }));
    return { order, end: () => end };
  };
  const confirm = () => within(screen.getByRole('dialog')).getByRole('button', { name: /with gems/ });
  const card = (name: string) => screen.getAllByRole('button', { name: new RegExp(name) }).find((b) => b.className.includes('card'))!;

  it('cannot spend a balance that has dropped below the price since it opened', () => {
    const { order } = under();
    const view = render(shown(1_000, order));
    fireEvent.click(press());
    view.rerender(shown(100, order));
    const shut = within(screen.getByRole('dialog')).getByRole('button', { name: i18n.t('base2.refuse.NOT_ENOUGH_GEMS') });
    expect(shut).toBeDisabled();
    fireEvent.click(shut);
    expect(order).not.toHaveBeenCalled();
    view.rerender(shown(400, order));
    expect(confirm()).toBeEnabled();
    expect(screen.getByRole('dialog')).toHaveTextContent('100');
  });

  it('keeps what stays in the purse true while the new balance arrives first', () => {
    const { order } = under();
    const view = render(shown(1_000, order));
    fireEvent.click(press());
    fireEvent.click(confirm());
    // The base is read again before the looks: 700 is the balance after the spend, not one to spend from again.
    view.rerender(shown(700, order));
    expect(screen.getByRole('dialog')).toHaveTextContent('700');
    expect(screen.getByRole('dialog')).not.toHaveTextContent('400');
  });

  it.each([['planet-lava', 'Ice'], ['ring-aurora', 'Saturn']] as const)('closes with its look when another is chosen over %s, and spends nothing', (from, to) => {
    const { order } = under();
    render(shown(1_000, order, { initialId: from }));
    fireEvent.click(screen.getAllByRole('button', { name: /with gems/ })[0]!);
    fireEvent.click(card(to));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(order).not.toHaveBeenCalled();
  });

  it('leaves a refusal with the look it was for', async () => {
    const { order, end } = under();
    render(shown(1_000, order));
    fireEvent.click(press());
    fireEvent.click(confirm());
    await act(async () => { end().fail(new ApiError('SKIN_PRICE_CHANGED', 'x', 409, { price: 260 })); await Promise.resolve(); });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.click(card('Ice'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(press()).toBeEnabled();
  });

  it('gives a look chosen while an order is under way neither its answer nor its spinner', async () => {
    const { order, end } = under();
    render(shown(1_000, order));
    fireEvent.click(press());
    fireEvent.click(confirm());
    fireEvent.click(card('Ice'));
    expect(press()).not.toHaveAttribute('aria-busy');
    await act(async () => { end().fail(new ApiError('UNREACHABLE', 'x', 0)); await Promise.resolve(); });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(order.mock.calls).toEqual([['planet-lava', 300]]);
  });

  it("the phone's Back closes it and nothing else, also while an order has no answer yet", async () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    vi.spyOn(Capacitor, 'isPluginAvailable').mockReturnValue(true);
    const stop = startAndroidBack();
    const { order, end } = under();
    render(shown(1_000, order));
    fireEvent.click(press());
    act(() => { app.back?.(); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(press()).toBeInTheDocument();
    expect(order).not.toHaveBeenCalled();
    fireEvent.click(press());
    fireEvent.click(confirm());
    act(() => { app.back?.(); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(app.minimizeApp).not.toHaveBeenCalled();
    expect(press()).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(press());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(order).toHaveBeenCalledTimes(1);
    await act(async () => { end().ok(); await Promise.resolve(); });
    expect(press()).not.toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('dialog')).toBeNull();
    stop();
  });

  it('says the server was not reached, not that something is wrong', async () => {
    const { order, end } = under();
    render(shown(1_000, order));
    fireEvent.click(press());
    fireEvent.click(confirm());
    await act(async () => { end().fail(new TypeError('Failed to fetch')); await Promise.resolve(); });
    expect(screen.getByRole('alert')).toHaveTextContent(i18n.t('errors.unreachable'));
  });
});

describe('what the phone does with the answer', () => {
  const run = async (status: number | 'lost', body: object) => {
    const sent: unknown[] = [];
    const fetch = vi.fn<typeof globalThis.fetch>((input, init) => {
      const path = new URL(input instanceof Request ? input.url : input, 'http://localhost').pathname;
      expect(path).toBe('/api/v2/skins/buy');
      sent.push(JSON.parse(init?.body as string));
      if (status === 'lost') return Promise.reject(new TypeError('Failed to fetch'));
      return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const read = { skins: vi.fn(() => Promise.resolve({})), base: vi.fn(() => Promise.resolve({})) };
    client.setQueryDefaults(keys.skins, { queryFn: read.skins });
    client.setQueryDefaults(keys.v2Base, { queryFn: read.base });
    const outcome: string[] = [];
    function Host() {
      const buy = useBuySkinWithGems();
      useQuery({ queryKey: keys.skins });
      useQuery({ queryKey: keys.v2Base });
      return <button type="button" onClick={() => { buy.mutateAsync({ itemId: 'planet-lava', price: 300 }).then(() => outcome.push('ok'), (e: unknown) => outcome.push(e instanceof ApiError ? e.code : 'lost')); }}>go</button>;
    }
    render(<QueryClientProvider client={client}><ApiProvider api={new Api({ fetch })}><Host /></ApiProvider></QueryClientProvider>);
    await waitFor(() => { expect([read.skins.mock.calls.length, read.base.mock.calls.length]).toEqual([1, 1]); });
    fireEvent.click(screen.getByText('go'));
    await waitFor(() => { expect(outcome).toHaveLength(1); });
    await waitFor(() => { expect([read.skins.mock.calls.length, read.base.mock.calls.length]).toEqual([2, 2]); });
    return { sent, outcome };
  };

  it('sends the look and the price shown, then reads the looks and the balance again', async () => {
    const { sent, outcome } = await run(200, { ok: true });
    expect(sent).toEqual([{ itemId: 'planet-lava', price: 300 }]);
    expect(outcome).toEqual(['ok']);
  });

  it.each([[409, 'SKIN_ALREADY_OWNED'], [409, 'NOT_ENOUGH_GEMS'], ['lost', 'lost']] as const)('reads both again after %s %s too: a lost answer may already have paid', async (status, code) => {
    expect((await run(status, { error: code, message: 'x' })).outcome).toEqual([code]);
  });

  it('a press with no network fails at once instead of spending later', async () => {
    onlineManager.setOnline(false);
    try {
      const send = vi.fn<typeof globalThis.fetch>(() => Promise.reject(new TypeError('Failed to fetch')));
      const outcome: string[] = [];
      function Host() {
        const buy = useBuySkinWithGems();
        return <button type="button" onClick={() => { buy.mutateAsync({ itemId: 'planet-lava', price: 300 }).then(() => outcome.push('ok'), () => outcome.push('lost')); }}>go</button>;
      }
      render(<QueryClientProvider client={new QueryClient()}><ApiProvider api={new Api({ fetch: send })}><Host /></ApiProvider></QueryClientProvider>);
      fireEvent.click(screen.getByText('go'));
      await waitFor(() => { expect(outcome).toEqual(['lost']); });
      expect(send).toHaveBeenCalledTimes(1);
    } finally { onlineManager.setOnline(true); }
  });
});

/** The whole way, from the press on the real screen to the order the server gets. */
it.each(['web', 'android'])('the %s shop sends the order and shows the look as owned', async (platform) => {
  if (platform === 'android') {
    vi.stubEnv('VITE_ASTERA_PLATFORM', 'android');
    vi.stubEnv('VITE_REVENUECAT_ANDROID_KEY', 'goog_test_key');
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    vi.spyOn(Capacitor, 'isPluginAvailable').mockReturnValue(true);
  }
  const orders: unknown[] = [];
  const answer = (path: string, body: BodyInit | null | undefined): object => {
    if (path === '/api/v2/skins/buy') { orders.push(JSON.parse(body as string)); return { ok: true }; }
    if (path === '/api/skins') return { ownedSkinIds: orders.length > 0 ? ['planet-lava'] : [], planets: [] };
    return path.includes('pricing') ? { countryCode: 'DE', prices: {} } : { enabled: false, prices: {} };
  };
  const fetch = vi.fn<typeof globalThis.fetch>((input, init) => {
    const path = new URL(input instanceof Request ? input.url : input, 'http://localhost').pathname;
    return Promise.resolve(new Response(JSON.stringify(answer(path, init?.body)), { headers: { 'content-type': 'application/json' } }));
  });
  const api = new Api({ fetch });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ApiProvider api={api}><SkinsScreen commander="Samet" onOpenInventory={vi.fn()} initialId="planet-lava" /></ApiProvider></QueryClientProvider>);
  await screen.findByRole('region', { name: i18n.t('skins.priceTitle') });
  fireEvent.click(press());
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /with gems/ }));
  expect(await screen.findByRole('button', { name: i18n.t('skins.wearIt') })).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(orders).toEqual([{ itemId: 'planet-lava', price: 300 }]);
});

it('a lost answer ends on the look shown as owned: the server had charged and the phone never heard', async () => {
  let charged = 0;
  const fetch = vi.fn<typeof globalThis.fetch>((input) => {
    const path = new URL(input instanceof Request ? input.url : input, 'http://localhost').pathname;
    if (path === '/api/v2/skins/buy') { charged += 1; return Promise.reject(new TypeError('Failed to fetch')); }
    const body = path === '/api/skins' ? { ownedSkinIds: charged > 0 ? ['planet-lava'] : [], planets: [] }
      : path.includes('pricing') ? { countryCode: 'DE', prices: {} } : { enabled: false, prices: {} };
    return Promise.resolve(new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } }));
  });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ApiProvider api={new Api({ fetch })}><SkinsScreen commander="Samet" onOpenInventory={vi.fn()} initialId="planet-lava" /></ApiProvider></QueryClientProvider>);
  await screen.findByRole('region', { name: i18n.t('skins.priceTitle') });
  fireEvent.click(press());
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /with gems/ }));
  expect(await screen.findByRole('button', { name: i18n.t('skins.wearIt') })).toBeInTheDocument();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(charged).toBe(1);
});
