import type { ReactNode } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { GemShopContent } from '../src/screens/GemShopContent.js';
import { TopBar } from '../src/v2/hud/TopBar.js';
import { SkinShopContent } from '../src/screens/SkinsScreen.js';
import i18n from '../src/i18n/index.js';
import { holdGems, releaseGems } from '../src/v2base/gemsLanding.js';

vi.mock('../src/screens/SkinPreview.js', () => ({ SkinPreview: () => <div /> }));
vi.mock('../src/screens/CosmeticPreview.js', () => ({ CosmeticPreview: ({ id }: { id: string }) => <div data-testid="cosmetic-preview">{id}</div> }));

afterEach(() => { vi.restoreAllMocks(); });

function wrap(ui: ReactNode) {
  const api = new Api({
    fetch: vi.fn(() => Promise.resolve(new Response(JSON.stringify({ enabled: false, adUnitId: null, limits: null, account: null, placements: [] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }))),
  });
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queries}>
      <ApiProvider api={api}>{ui}</ApiProvider>
    </QueryClientProvider>,
  );
}

describe('Gem shop UI and TopBar gem entry', () => {
  const PRICES = {
    'gems-80': { formatted: '₺39,99', currencyCode: 'TRY' },
    'gems-500': { formatted: '₺199,99', currencyCode: 'TRY' },
    'gems-1200': { formatted: '₺399,99', currencyCode: 'TRY' },
    'gems-2500': { formatted: '₺799,99', currencyCode: 'TRY' },
    'gems-6500': { formatted: '₺1.999,99', currencyCode: 'TRY' },
    'gems-14000': { formatted: '₺3.999,99', currencyCode: 'TRY' },
  } as const;

  /** Owner 2026-12-19: a CoC-like gem store: six painted pack cards, each its name, its gems and its price. */
  it('shows the six packs as painted shop cards with name, amount and price; a press buys that pack', () => {
    const onPurchase = vi.fn();
    const onRestore = vi.fn();
    const { container } = wrap(<GemShopContent gems={500} enabled prices={PRICES} onPurchase={onPurchase} onRestore={onRestore} />);

    const cards = container.querySelectorAll('[data-gem-shop] .gk-bshop');
    expect(cards).toHaveLength(6);
    for (const card of cards) {
      expect(card).toHaveAttribute('data-scene', '');
      expect(card).toHaveAttribute('data-family', 'gem');
    }
    expect(container.querySelector('[data-tile="gems-1200"] img')?.getAttribute('src')).toBe('/assets/v2base/ui/gems/gems-1200.webp');
    expect(screen.getByText(i18n.t('skins.pack-gems-14000'))).toBeInTheDocument();
    expect(screen.getByText('₺3.999,99')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: `${i18n.t('skins.pack-gems-500')}. ${i18n.t('skins.gemsTab')} 500. ₺199,99` }));
    expect(onPurchase).toHaveBeenCalledWith('gems-500');

    fireEvent.click(screen.getByRole('button', { name: i18n.t('skins.restorePurchases') }));
    expect(onRestore).toHaveBeenCalledTimes(1);
  });

  it('wears no old v2 paint', () => {
    const { container } = wrap(<GemShopContent enabled prices={PRICES} onPurchase={vi.fn()} />);
    expect(container.innerHTML).not.toMatch(/text-v2-|bg-v2-/);
  });

  it('a pack without a price is locked with its reason and a press buys nothing', () => {
    const onPurchase = vi.fn();
    const { container } = wrap(<GemShopContent enabled prices={{ 'gems-80': PRICES['gems-80'] }} onPurchase={onPurchase} />);
    const card = container.querySelector('[data-tile="gems-500"]');
    expect(card).toHaveAttribute('data-state', 'locked');
    expect(card).toHaveTextContent(i18n.t('skins.packSoon'));
    fireEvent.click(card?.querySelector('button') ?? document.body);
    expect(onPurchase).not.toHaveBeenCalled();
  });

  it('a press while a purchase is starting buys nothing more', () => {
    const onPurchase = vi.fn();
    const { container } = wrap(<GemShopContent enabled pending prices={PRICES} onPurchase={onPurchase} />);
    fireEvent.click(container.querySelector('[data-tile="gems-80"] button') ?? document.body);
    expect(onPurchase).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(i18n.t('skins.checkoutStarting'));
  });

  it("says why a pack's purchase failed", () => {
    wrap(<GemShopContent enabled prices={PRICES} purchaseError={{ itemId: 'gems-500', message: 'Ödeme açılamadı' }} onPurchase={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Ödeme açılamadı');
  });

  /** Turkey on the web: Shopier in lira is the card's price; the euro card checkout stays one press away. */
  it('in Turkey a press opens the Shopier page in lira, and the euro checkout stays offered for that pack', async () => {
    const onPurchase = vi.fn();
    const requestCheckout = vi.fn(() => Promise.resolve({ url: 'https://shopier.example/p/1' }));
    const lira = { 'gems-80': 1500, 'gems-500': 7900, 'gems-1200': 15900, 'gems-2500': 32900, 'gems-6500': 81900, 'gems-14000': 159900 };
    const euro = { ...PRICES, 'gems-500': { formatted: '€5.99', currencyCode: 'EUR' } };
    const { container } = wrap(<GemShopContent enabled countryCode="TR" prices={euro} shopier={{ prices: lira, requestCheckout }} onPurchase={onPurchase} />);
    expect(container.querySelector('[data-tile="gems-500"]')).toHaveTextContent('₺79');
    fireEvent.click(container.querySelector('[data-tile="gems-500"] button') ?? document.body);
    expect(requestCheckout).toHaveBeenCalledWith('gems-500');
    expect(await screen.findByRole('link', { name: new RegExp(i18n.t('skins.shopierGo')) })).toHaveAttribute('href', 'https://shopier.example/p/1');
    expect(container.querySelector('.gk-gemshop__pay')).toHaveTextContent(i18n.t('skins.pack-gems-500'));
    expect(screen.getByText(i18n.t('skins.shopierWaitingGems'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: i18n.t('skins.buy', { price: '€5.99' }) }));
    expect(onPurchase).toHaveBeenCalledWith('gems-500');
  });

  /** Owner 2026-12-23: it said "waiting for payment" for good, over gems already in the account. */
  it('stops waiting for the Shopier payment once the paid gems arrive', async () => {
    const lira = { 'gems-500': 7900 };
    const requestCheckout = vi.fn(() => Promise.resolve({ url: 'https://shopier.example/p/1' }));
    const { container } = wrap(<GemShopContent enabled countryCode="TR" prices={PRICES} shopier={{ prices: lira, requestCheckout }} onPurchase={vi.fn()} />);
    fireEvent.click(container.querySelector('[data-tile="gems-500"] button') ?? document.body);
    expect(await screen.findByText(i18n.t('skins.shopierWaitingGems'))).toBeInTheDocument();
    act(() => { holdGems(500); });
    expect(screen.queryByText(i18n.t('skins.shopierWaitingGems'))).toBeNull();
    act(() => { releaseGems(); });
    expect(screen.queryByText(i18n.t('skins.shopierWaitingGems'))).toBeNull();
  });

  it('shows a clear debt notice when gems are negative after a refund', () => {
    wrap(<GemShopContent gems={-400} enabled prices={{}} onPurchase={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/-400|400/);
  });

  it('opens the gem store when pressing the gem counter in TopBar', () => {
    const onGems = vi.fn();
    render(
      <TopBar
        stock={{
          alloy: { value: 100, cap: 1000 },
          crystal: { value: 100, cap: 1000 },
          deuterium: { value: 0, cap: 0 },
        }}
        gems={250}
        commander={{ initials: 'YK', name: 'Commander' }}
        onResource={vi.fn()}
        onGems={onGems}
        onCommander={vi.fn()}
      />,
    );
    const gemBtn = screen.getByRole('button', { name: /250/ });
    fireEvent.click(gemBtn);
    expect(onGems).toHaveBeenCalledTimes(1);
  });

  /** The HUD's gem counter opens the store on its gem shelf (owner 2026-12-18). */
  it('the store opens on the gem shelf when asked to', () => {
    const { container } = wrap(<SkinShopContent collection={{ ownedSkinIds: [], planets: [] }} commander="Samet" onOpenInventory={vi.fn()} showGemsTab initialSection="gems" />);
    expect(container.querySelector('[data-gem-shop]')).not.toBeNull();
  });

  it('names its two shelves on the one row with the inventory: looks and gems (G-12)', () => {
    wrap(<SkinShopContent collection={{ ownedSkinIds: [], planets: [] }} commander="Samet" onOpenInventory={vi.fn()} showGemsTab />);
    expect(screen.queryByRole('tab', { name: i18n.t('menu.skinsShopLabel') })).toBeNull();
    expect(screen.getByRole('tab', { name: i18n.t('skins.looksTab') })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: i18n.t('skins.gemsTab') })).toBeInTheDocument();
  });
});
