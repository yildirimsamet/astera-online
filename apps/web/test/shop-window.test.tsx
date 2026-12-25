import { existsSync } from 'node:fs';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COSMETICS, COSMETIC_IDS, LEGEND_RING_IDS, LEGEND_SKIN_IDS, PLANET_SKIN_IDS, cosmeticsInCategory, isLegendRing, isLegendSkin, type CosmeticId } from '@astera/rules';
import i18n from '../src/i18n/index.js';
import { SkinShopContent } from '../src/screens/SkinsScreen.js';
import { lookCutout } from '../src/ui/lookArt.js';
import { headliners, roomTile, shopShelf, shopWindow } from '../src/ui/shopWindow.js';

vi.mock('../src/screens/SkinPreview.js', () => ({ SkinPreview: ({ skinId }: { skinId: string }) => <div data-testid="live">{skinId}</div> }));
vi.mock('../src/screens/CosmeticPreview.js', () => ({ CosmeticPreview: ({ id }: { id: string }) => <div data-testid="live">{id}</div> }));

beforeEach(async () => { await i18n.changeLanguage('en'); });

type Props = Parameters<typeof SkinShopContent>[0];
const prices = Object.fromEntries([...COSMETIC_IDS, 'bundle'].map((id) => [id, { formatted: '€2.99', currencyCode: 'EUR' }]));
const owning = (...ids: CosmeticId[]): Props['collection'] => ({ ownedSkinIds: PLANET_SKIN_IDS.filter((id) => ids.includes(id)), ownedCosmeticIds: ids, planets: [] });
const front = (over: Partial<Props> = {}) => <SkinShopContent collection={owning()} commander="Samet" onOpenInventory={vi.fn()} prices={prices} enabled onPurchase={vi.fn()} gems={1000} onGemPurchase={() => Promise.resolve()} {...over} />;
const rail = () => screen.getByRole('navigation', { name: i18n.t('skins.categories') });
const place = (name: string) => within(rail()).getByRole('button', { name });
const headline = () => screen.queryByRole('region', { name: i18n.t('skins.showcase') });

/** Owner 2026-12-24: the shop opened on three rows of buttons and one small planet. It opens on its window now. */
describe('the shop window', () => {
  it('opens on the window, with every kind of look in sight on one rail', () => {
    render(front());
    expect(place(i18n.t('skins.showcase'))).toHaveAttribute('aria-pressed', 'true');
    expect(within(rail()).getAllByRole('button')).toHaveLength(7);
    expect(headline()).not.toBeNull();
    for (const kind of ['PLANET', 'RING', 'SHIP', 'PROBE', 'ENGINE', 'FLAG'] as const) expect(screen.getByRole('region', { name: i18n.t(`skins.category${kind}`) })).toBeInTheDocument();
    // The window shows pictures; a live model is drawn only on a stage.
    expect(screen.queryByTestId('live')).toBeNull();
  });

  it('opens a pressed look on the stage of its room, over its price', () => {
    render(front());
    fireEvent.click(within(screen.getByRole('region', { name: i18n.t('skins.categorySHIP') })).getByRole('button', { name: /^Dragon/ }));
    expect(screen.getByTestId('live')).toHaveTextContent('ship-red-dragon');
    expect(place(i18n.t('skins.categorySHIP'))).toHaveAttribute('aria-pressed', 'true');
    expect(within(screen.getByRole('region', { name: i18n.t('skins.priceTitle') })).getByRole('button', { name: /€2\.99/ })).toBeEnabled();
  });

  it('opens a headline the same way, and the window again from the rail', () => {
    render(front());
    fireEvent.click(within(headline()!).getAllByRole('button')[1]!);
    expect(screen.getByTestId('live')).toHaveTextContent(headliners([])[1]!);
    fireEvent.click(place(i18n.t('skins.showcase')));
    expect(headline()).not.toBeNull();
    expect(screen.queryByTestId('live')).toBeNull();
  });

  it('shows both ship looks on their shelf', () => {
    render(front());
    const ships = within(screen.getByRole('region', { name: i18n.t('skins.categorySHIP') }));
    for (const name of [/^Dragon/, /^Skull/]) expect(ships.getByRole('button', { name })).toBeInTheDocument();
  });

  it('leads from a shelf to all of its kind', () => {
    render(front());
    fireEvent.click(within(screen.getByRole('region', { name: i18n.t('skins.categoryFLAG') })).getByRole('button', { name: /^See all/ }));
    expect(place(i18n.t('skins.categoryFLAG'))).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelectorAll('.gk-shop__card')).toHaveLength(shopShelf('FLAG', []).length);
  });

  it('writes both prices on a tile, and only the money where there is no purse', () => {
    const view = render(front());
    const tile = () => within(screen.getByRole('region', { name: i18n.t('skins.categorySHIP') })).getByRole('button', { name: /^Dragon/ });
    expect(tile()).toHaveTextContent('€2.99');
    expect(tile()).toHaveTextContent('400');
    expect(tile()).toHaveAccessibleName('Dragon · For Sniper · €2.99 · 400 gems');
    view.rerender(front({ gems: undefined }));
    expect(tile()).toHaveAccessibleName('Dragon · For Sniper · €2.99');
  });

  it('opens on the look it was asked for', () => {
    render(front({ initialId: 'engine-titan' }));
    expect(screen.getByTestId('live')).toHaveTextContent('engine-titan');
  });

  it('opens a room on something to buy', () => {
    render(front({ collection: owning('ring-aurora', 'planet-lava') }));
    fireEvent.click(place(i18n.t('skins.categoryRING')));
    expect(screen.getByTestId('live')).toHaveTextContent('ring-helios');
    fireEvent.click(place(i18n.t('skins.categoryPLANET')));
    expect(screen.getByTestId('live')).toHaveTextContent('planet-ice');
  });

  it('shows no shelf of one: the only look of its kind is already on the stage', () => {
    render(front({ initialId: 'probe-ufo' }));
    expect(screen.queryByRole('button', { name: /^UFO/ })).toBeNull();
  });

  /** UI-08: what was paid for is confirmed where it was bought. */
  it('seals a look on the stage when it becomes the commander\'s, not when an owned one is opened', () => {
    const view = render(front({ initialId: 'planet-lava' }));
    const seal = () => document.querySelector('[data-won]');
    expect(seal()).toBeNull();
    view.rerender(front({ initialId: 'planet-lava', collection: owning('planet-lava') }));
    expect(seal()).not.toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(i18n.t('skins.owned'));
    fireEvent.click(screen.getByRole('button', { name: /^Ice/ }));
    expect(seal()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Lava/ }));
    expect(seal()).toBeNull();
  });
});

describe('what stands in the window', () => {
  it('puts nothing the commander owns at the head, and no head at all when everything is owned', () => {
    expect(headliners([])).toHaveLength(5);
    expect(headliners(['ship-red-dragon'])).not.toContain('ship-red-dragon');
    expect(headliners(['ship-red-dragon'])).toHaveLength(5);
    render(front({ collection: owning(...COSMETIC_IDS) }));
    expect(headline()).toBeNull();
  });

  it('leads with a legendary world and fills the planets\' shelf with looks the headlines do not show (owner 2026-12-24)', () => {
    const heads = headliners([]);
    expect(isLegendSkin(heads[0]!)).toBe(true);
    const planets = shopWindow([])[0]!.tiles.map((tile) => tile.id);
    expect(planets.filter((id) => isLegendSkin(id))).toHaveLength(LEGEND_SKIN_IDS.length - heads.filter((id) => isLegendSkin(id)).length);
    expect(isLegendSkin(planets[0]!)).toBe(true);
    expect(planets.filter((id) => heads.includes(id))).toEqual([]);
  });

  it('shows every legendary ring once, at the head or on its own shelf', () => {
    const heads = headliners([]);
    const rings = shopWindow([]).find((shelf) => shelf.category === 'RING')!.tiles.map((tile) => tile.id);
    expect(heads.some((id) => isLegendRing(id))).toBe(true);
    expect([...heads, ...rings].filter((id) => isLegendRing(id)).sort()).toEqual([...LEGEND_RING_IDS].sort());
  });

  it('sells a legendary ring for gems before its store product opens, and names no money', () => {
    render(front({ initialId: 'ring-dragon', prices: { 'planet-lava': { formatted: '€2.99', currencyCode: 'EUR' } } }));
    expect(screen.getByRole('button', { name: /^Dragon's Watch/ })).toHaveTextContent('300');
    expect(screen.getByRole('button', { name: /^Dragon's Watch/ })).not.toHaveTextContent('€');
    const till = within(screen.getByRole('region', { name: i18n.t('skins.priceTitle') }));
    expect(till.getByRole('button', { name: i18n.t('skins.onSaleSoon') })).toBeDisabled();
    expect(till.getByRole('button', { name: /300/ })).toBeEnabled();
  });

  it('names a legendary world\'s own price before its store product answers', () => {
    render(front({ initialId: 'planet-horizon', prices: { 'planet-lava': { formatted: '€2.99', currencyCode: 'EUR' } } }));
    expect(screen.getByRole('button', { name: /^Event Horizon/ })).toHaveTextContent('€3.49');
    expect(screen.getByRole('button', { name: /^Lava/ })).toHaveTextContent('€2.99');
    expect(screen.getByRole('button', { name: /^Event Horizon/ })).toHaveTextContent('350');
  });

  it('asks 119 ₺ for a legendary world in Turkey, as the app does (owner 2026-12-25)', () => {
    render(front({ initialId: 'planet-horizon', countryCode: 'TR', prices: { 'planet-lava': { formatted: '₺99', currencyCode: 'TRY' }, 'planet-horizon': { formatted: '₺119', currencyCode: 'TRY' } },
      shopier: { prices: { 'planet-horizon': 11_900 }, requestCheckout: () => Promise.resolve({ url: 'https://shopier.example' }) } }));
    expect(screen.getByRole('button', { name: /^Event Horizon/ })).toHaveTextContent('₺119');
    // Its list price, before its product answers.
    expect(screen.getByRole('button', { name: /^Sun Cage/ })).toHaveTextContent('₺119');
    expect(screen.getByRole('button', { name: /^Lava/ })).toHaveTextContent('₺99');
    const till = within(screen.getByRole('region', { name: i18n.t('skins.priceTitle') }));
    expect(till.getByRole('button', { name: i18n.t('skins.shopierBuy', { price: '₺119' }) })).toBeEnabled();
    expect(till.getByRole('button', { name: i18n.t('skins.buy', { price: '₺119' }) })).toBeEnabled();
  });

  it('never repeats a look on a shelf, offers nothing off sale, and keeps what is owned for last', () => {
    const owned = ['planet-ice', 'planet-toxic'];
    for (const { category, tiles, total } of shopWindow(owned)) {
      const ids = tiles.map((tile) => tile.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.every((id) => cosmeticsInCategory(category).some((item) => item.id === id && !item.free && !item.retired))).toBe(true);
      expect(total).toBe(shopShelf(category, owned).length);
    }
    const planets = shopWindow(owned)[0]!.tiles.map((tile) => tile.id);
    expect(planets.some((id) => owned.includes(id))).toBe(false);
  });

  it('fills every row of a room', () => {
    const width = { wide: 6, big: 4, side: 2, half: 3, third: 2 };
    for (const category of ['PLANET', 'RING', 'ENGINE', 'FLAG'] as const) for (let count = 2; count <= 24; count++) {
      const columns = Array.from({ length: count }, (_, i) => width[roomTile(category, i, count)]).reduce((sum, n) => sum + n, 0);
      expect(columns % 6, `${category} ${String(count)}`).toBe(0);
    }
  });

  it('has a cut-out of every look there is', () => {
    expect(COSMETICS.filter((item) => !existsSync(`public${lookCutout(item.id)}`)).map((item) => item.id)).toEqual([]);
  });
});
