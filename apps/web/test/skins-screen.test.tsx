import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { PLANET_SKIN_IDS } from '@astera/rules';
import { SkinShopContent } from '../src/screens/SkinsScreen.js';
import { SkinInventoryContent } from '../src/screens/SkinInventoryScreen.js';

vi.mock('../src/screens/SkinPreview.js', () => ({
  SkinPreview: ({ skinId, status }: { skinId: string; status: string }) =>
    <div data-testid="preview">{skinId}:{status}</div>,
}));

vi.mock('../src/screens/CosmeticPreview.js', () => ({ CosmeticPreview: () => <div /> }));

beforeEach(async () => { await i18n.changeLanguage('en'); });

const collection = {
  ownedSkinIds: ['planet-lava', 'planet-ice'] as ('planet-lava' | 'planet-ice')[],
  planets: [
    { id: 'one', name: 'Orion', skinId: null },
    { id: 'two', name: 'Vega', skinId: 'planet-lava' as const },
  ],
};

/**
 * THE STORE SELLS (owner, 2026-09-25: "Bu sayfa şuanda tek para kaynağımız olacak"). ₺99 / $2.99
 * a look through Paddle, the four together for less, and only true
 * claims on the page — no invented counts, no invented scarcity.
 */
const prices = {
  'planet-lava': { formatted: '€2.99', currencyCode: 'EUR', amount: 299 },
  'planet-ice': { formatted: '€2.99', currencyCode: 'EUR' },
  'planet-toxic': { formatted: '€2.99', currencyCode: 'EUR' },
  'planet-desert': { formatted: '€2.99', currencyCode: 'EUR' },
  'planet-turkey': { formatted: '€2.99', currencyCode: 'EUR' },
  'planet-germany': { formatted: '€2.99', currencyCode: 'EUR' },
  'planet-france': { formatted: '€2.99', currencyCode: 'EUR' },
  'planet-spain': { formatted: '€2.99', currencyCode: 'EUR' },
  'planet-japan': { formatted: '€2.99', currencyCode: 'EUR' },
  bundle: { formatted: '€8.49', currencyCode: 'EUR', amount: 849 },
} as const;
const turkishPrices = { ...prices,
  'planet-lava': { formatted: '₺99.00', currencyCode: 'TRY', amount: 9_900 },
  'planet-ice': { formatted: '₺99.00', currencyCode: 'TRY' },
  'planet-toxic': { formatted: '₺99.00', currencyCode: 'TRY' },
  'planet-desert': { formatted: '₺99.00', currencyCode: 'TRY' },
  'planet-turkey': { formatted: '₺99.00', currencyCode: 'TRY' },
  'planet-germany': { formatted: '₺99.00', currencyCode: 'TRY' },
  'planet-france': { formatted: '₺99.00', currencyCode: 'TRY' },
  'planet-spain': { formatted: '₺99.00', currencyCode: 'TRY' },
  'planet-japan': { formatted: '₺99.00', currencyCode: 'TRY' },
  bundle: { formatted: '₺279.00', currencyCode: 'TRY', amount: 27_900 },
} as const;
const none = { ownedSkinIds: [] as ('planet-lava' | 'planet-ice')[], planets: collection.planets };

describe('the skin store', () => {
  const shop = (over: Partial<Parameters<typeof SkinShopContent>[0]> = {}) => {
    const onOpenInventory = vi.fn();
    const onPurchase = vi.fn();
    render(<SkinShopContent collection={collection} commander="Samet" onOpenInventory={onOpenInventory}
      prices={prices} enabled onPurchase={onPurchase} {...over} />);
    // The shop opens on its window (shop-window.test.tsx); this file is about the planets' room.
    fireEvent.click(within(screen.getByRole('navigation', { name: i18n.t('skins.categories') })).getByRole('button', { name: i18n.t('skins.categoryPLANET') }));
    return { onOpenInventory, onPurchase };
  };
  const card = (name: RegExp) => screen.getByRole('button', { name });
  const plate = () => within(screen.getByRole('region', { name: i18n.t('skins.priceTitle') }));

  it('lets the player inspect the actual look, and its shielded look', () => {
    shop();
    expect(screen.getByTestId('preview')).toHaveTextContent(/:NORMAL$/);
    for (const id of ['planet-lava', 'planet-ice', 'planet-toxic', 'planet-desert']) {
      expect(card(new RegExp(`^${id.replace('planet-', '')}`, 'i')).querySelector('img')).toHaveAttribute('src', `/assets/images/shop/looks/${id}.webp`);
    }
    fireEvent.click(screen.getByRole('radio', { name: /recovery shield/i }));
    expect(screen.getByTestId('preview')).toHaveTextContent(/:RECOVERY_SHIELD$/);
    expect(screen.queryByRole('button', { name: /apply to orion/i })).not.toBeInTheDocument();
  });

  it('opens on a look the player does not own yet', () => {
    shop();
    expect(screen.getByTestId('preview')).toHaveTextContent(/^planet-toxic:/);
  });

  /** G-12 (visual audit 2026-12-22): four rows of choices stood before the first look; the two collections are headings now. */
  it('lists elemental and country worlds under a heading each, without mixing their offers', () => {
    shop({ collection: none });
    const elemental = screen.getByRole('region', { name: /elemental worlds/i });
    const countries = screen.getByRole('region', { name: /country worlds/i });
    expect(within(elemental).getByRole('button', { name: /lava/i })).toBeInTheDocument();
    expect(within(elemental).queryByRole('button', { name: /turkey/i })).toBeNull();
    for (const name of [/turkey/i, /spain/i, /japan/i]) expect(within(countries).getByRole('button', { name })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /worlds/i })).toBeNull();
    // The set of four is the elemental worlds' own offer.
    expect(within(elemental).getByRole('region', { name: i18n.t('skins.bundleTitle') })).toBeInTheDocument();
    expect(within(countries).queryByRole('region')).toBeNull();

    fireEvent.click(card(/germany/i));
    expect(screen.getByTestId('preview')).toHaveTextContent(/^planet-germany:/);
    expect(plate().getByRole('button', { name: /buy.*€2\.99/i })).toBeEnabled();
  });

  it('prices each look the player lacks in the reader’s money, and marks the ones they own', async () => {
    shop();
    expect(card(/toxic/i)).toHaveTextContent('€2.99');
    expect(card(/desert/i)).toHaveTextContent('€2.99');
    expect(card(/lava/i)).toHaveTextContent(i18n.t('skins.owned'));
    await i18n.changeLanguage('tr');
    expect(card(/zehir/i)).toHaveTextContent('€2.99');
  });

  it('buys the selected live item through the authenticated checkout action', () => {
    const { onPurchase } = shop();
    fireEvent.click(card(/desert/i));
    fireEvent.click(screen.getByRole('button', { name: /buy.*€2\.99/i }));
    expect(onPurchase).toHaveBeenCalledWith('planet-desert');
  });

  it('sells Japan at the country price through the authenticated checkout action', () => {
    const { onPurchase } = shop({ collection: none });
    fireEvent.click(card(/japan/i));
    expect(screen.getByTestId('preview')).toHaveTextContent(/^planet-japan:/);
    fireEvent.click(screen.getByRole('button', { name: /buy.*€2\.99/i }));
    expect(onPurchase).toHaveBeenCalledWith('planet-japan');
  });

  it('keeps the payment press visible with explicit progress while its checkout is being created', () => {
    shop({ pending: true });
    expect(screen.getByRole('button', { name: 'Opening checkout…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Opening checkout…' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.getAllByText('€2.99').length).toBeGreaterThan(0);
  });

  it('sends a look the player owns to the collection to put it on', () => {
    const { onOpenInventory } = shop();
    fireEvent.click(card(/lava/i));
    fireEvent.click(screen.getByRole('button', { name: i18n.t('skins.wearIt') }));
    expect(onOpenInventory).toHaveBeenCalledTimes(1);
  });

  it('offers the four together to a player who owns none, set against the four apart', () => {
    const { onPurchase } = shop({ collection: none });
    const set = screen.getByRole('region', { name: i18n.t('skins.bundleTitle') });
    expect(set).toHaveTextContent('€11.96');
    expect(set).toHaveTextContent('€8.49');
    expect(set).toHaveTextContent(i18n.t('skins.bundleSave', { pct: 29 }));
    const buy = within(set).getByRole('button', { name: /buy/i });
    fireEvent.click(buy);
    expect(onPurchase).toHaveBeenCalledWith('bundle');
  });

  it('offers no set to a player who already owns part of it', () => {
    shop();
    expect(screen.queryByRole('region', { name: i18n.t('skins.bundleTitle') })).toBeNull();
  });

  it('says what a look gives, and names the commander the purchase is granted to', () => {
    shop();
    for (const key of ['skins.valueSeen', 'skins.valueYours', 'skins.valueLooks'] as const) {
      expect(screen.getByText(i18n.t(key))).toBeInTheDocument();
    }
    expect(screen.getByText(i18n.t('skins.trust', { commander: 'Samet' }))).toBeInTheDocument();
  });

  it('states the service lifetime beside the price instead of promising permanent access', () => {
    shop({ collection: none });
    expect(screen.getAllByText(/while Astera Online operates/i)).toHaveLength(2);
    expect(screen.queryByText(/yours for good/i)).not.toBeInTheDocument();
  });

  it('shows Turkish location prices even in English, the country looks in lira too (owner 2026-12-25)', () => {
    shop({ collection: none, prices: turkishPrices });
    for (const name of [/lava/i, /turkey/i, /germany/i, /france/i, /spain/i, /japan/i]) expect(card(name)).toHaveTextContent('₺99.00');
  });

  it('in the app, sells a country look at the Play store\'s own price in any currency (review 2026-12-19)', () => {
    const play = Object.fromEntries(Object.keys(prices).map((id) => [id, { formatted: '₺129,99', currencyCode: 'TRY' }]));
    const { onPurchase } = shop({ collection: none, prices: play, storePrices: true });
    fireEvent.click(card(/germany/i));
    fireEvent.click(plate().getByRole('button', { name: /buy.*129,99/i }));
    expect(onPurchase).toHaveBeenCalledWith('planet-germany');
  });

  /** Owner 2026-12-24: the app is paid through Google Play alone; its presses still said "Buy with Polar". */
  it.each(LANGUAGES)('in the app, no buying press names Polar (%s)', async (language) => {
    await i18n.changeLanguage(language);
    const play = Object.fromEntries(['ring-aurora', ...Object.keys(prices)].map((id) => [id, { formatted: '€2.99', currencyCode: 'EUR' }]));
    for (const initialId of ['planet-lava', 'ring-aurora'] as const) {
      const view = render(<SkinShopContent collection={none} commander="Samet" onOpenInventory={vi.fn()} prices={play} storePrices enabled onPurchase={vi.fn()} initialId={initialId} />);
      expect(within(view.container).getAllByRole('button', { name: /€2\.99/ }).length).toBeGreaterThan(0);
      expect(view.container).not.toHaveTextContent(/polar/i);
      view.unmount();
    }
    await i18n.changeLanguage('en');
  });

  it('gives a country look the list price of every other planet when location pricing is unavailable (owner 2026-12-25)', () => {
    shop({ collection: none, prices: {}, enabled: false });
    for (const name of ['Germany', 'France', 'Spain', 'Japan']) {
      fireEvent.click(card(new RegExp(name, 'i')));
      expect(screen.getByRole('button', { name: new RegExp(`${name}.*₺99`, 'i') })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /shopier/i })).toBeNull();
    }
  });
});

/**
 * DRESSING A WORLD IS ONE TAP ON THAT WORLD (owner 2026-09-27: "giydirme ve çıkartma …
 * user friendly mi?"). Each world carries its own choices — the default and every owned look —
 * so there is no pick-above-then-scroll-to-apply, and the chip that is lit is what it wears.
 */
describe('skin inventory', () => {
  const inventory = (over: Partial<Parameters<typeof SkinInventoryContent>[0]> = {}) => {
    const onEquip = vi.fn();
    const onOpenShop = vi.fn();
    render(<SkinInventoryContent collection={collection} onEquip={onEquip} pending={null} failure={null}
      onOpenShop={onOpenShop} {...over} />);
    return { onEquip, onOpenShop };
  };
  const world = (name: string) => screen.getByRole('group', { name: i18n.t('skins.looksFor', { name }) });

  it('offers each world the default and the owned looks only', () => {
    inventory();
    const orion = world('Orion');
    expect(within(orion).getAllByRole('button').map((chip) => chip.getAttribute('aria-label'))).toEqual([
      i18n.t('skins.reset', { name: 'Orion' }),
      i18n.t('skins.wear', { look: i18n.t('skins.lava'), world: 'Orion' }),
      i18n.t('skins.wear', { look: i18n.t('skins.ice'), world: 'Orion' }),
    ]);
    expect(screen.getByText(`2/${String(PLANET_SKIN_IDS.length)}`)).toBeInTheDocument();
  });

  it('puts a look on a world in one tap', () => {
    const { onEquip } = inventory();
    fireEvent.click(within(world('Orion')).getByRole('button', { name: i18n.t('skins.wear', { look: i18n.t('skins.ice'), world: 'Orion' }) }));
    expect(onEquip).toHaveBeenCalledWith('one', 'planet-ice');
  });

  it('takes a look off with the default choice', () => {
    const { onEquip } = inventory();
    fireEvent.click(within(world('Vega')).getByRole('button', { name: i18n.t('skins.reset', { name: 'Vega' }) }));
    expect(onEquip).toHaveBeenCalledWith('two', null);
  });

  it('lights what each world wears and never sends it again', () => {
    const { onEquip } = inventory();
    const worn = within(world('Vega')).getByRole('button', { name: i18n.t('skins.wear', { look: i18n.t('skins.lava'), world: 'Vega' }) });
    expect(worn).toHaveAttribute('aria-pressed', 'true');
    expect(worn).toBeDisabled();
    const plain = within(world('Orion')).getByRole('button', { name: i18n.t('skins.reset', { name: 'Orion' }) });
    expect(plain).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(worn);
    fireEvent.click(plain);
    expect(onEquip).not.toHaveBeenCalled();
    expect(within(screen.getByRole('article', { name: 'Vega' })).getByText(i18n.t('skins.current', { name: i18n.t('skins.lava') })))
      .toBeInTheDocument();
  });

  it('holds every choice while one world is being dressed, and shows which', () => {
    const { onEquip } = inventory({ pending: { planetId: 'one', skinId: 'planet-ice' } });
    const saving = within(world('Orion')).getByRole('button', { name: i18n.t('skins.wear', { look: i18n.t('skins.ice'), world: 'Orion' }) });
    expect(saving).toHaveAttribute('aria-busy', 'true');
    for (const chip of screen.getAllByRole('button', { name: /^(put|use default)/i })) expect(chip).toBeDisabled();
    fireEvent.click(within(world('Vega')).getByRole('button', { name: i18n.t('skins.reset', { name: 'Vega' }) }));
    expect(onEquip).not.toHaveBeenCalled();
  });

  it('says why a world could not be dressed, on that world', () => {
    inventory({ failure: { planetId: 'two', message: 'You do not control that world' } });
    expect(within(screen.getByRole('article', { name: 'Vega' })).getByRole('alert')).toHaveTextContent('You do not control that world');
    expect(within(screen.getByRole('article', { name: 'Orion' })).queryByRole('alert')).toBeNull();
  });

  it('opens included standards when the commander owns no purchased planet looks', () => {
    const { onOpenShop } = inventory({ collection: { ownedSkinIds: [], planets: collection.planets } });
    expect(screen.queryByRole('button', { name: /^planets/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^clan standards/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('group')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: i18n.t('menu.skinsShopLabel') }));
    expect(onOpenShop).toHaveBeenCalledTimes(1);
  });

  it('says so when there is no world to dress', () => {
    inventory({ collection: { ownedSkinIds: ['planet-lava'], planets: [] } });
    expect(screen.getByText(i18n.t('skins.empty'))).toBeInTheDocument();
  });
});
