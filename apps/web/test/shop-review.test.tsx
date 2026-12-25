import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COSMETIC_IDS, PLANET_SKIN_IDS, isRetiredCosmetic, type CosmeticId } from '@astera/rules';
import i18n from '../src/i18n/index.js';
import { SkinShopContent } from '../src/screens/SkinsScreen.js';
import { headliners } from '../src/ui/shopWindow.js';

vi.mock('../src/screens/SkinPreview.js', () => ({ SkinPreview: ({ skinId, status }: { skinId: string; status: string }) => <div data-testid="planet">{`${skinId}:${status}`}</div> }));
vi.mock('../src/screens/CosmeticPreview.js', () => ({ CosmeticPreview: () => <div /> }));

beforeEach(async () => { await i18n.changeLanguage('en'); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); Reflect.deleteProperty(Element.prototype, 'scrollTo'); });

type Props = Parameters<typeof SkinShopContent>[0];
/** `one` and `set` in hundredths of the money. */
const priced = (currencyCode: string, formatted: string, one = 299, set = 849) => Object.fromEntries([...COSMETIC_IDS, 'bundle'].map((id) => [id, { formatted, currencyCode, amount: id === 'bundle' ? set : one }]));
const owning = (...ids: CosmeticId[]): Props['collection'] => ({ ownedSkinIds: PLANET_SKIN_IDS.filter((id) => ids.includes(id)), ownedCosmeticIds: ids, planets: [] });
const shop = (over: Partial<Props> = {}) => render(<SkinShopContent collection={owning()} commander="Samet" onOpenInventory={vi.fn()} prices={priced('EUR', '€2.99')} enabled onPurchase={vi.fn()} {...over} />);
const set = () => screen.getByRole('region', { name: i18n.t('skins.bundleTitle') });

describe('review of the shop, 2026-12-24', () => {
  it('goes on turning its headlines after the app comes back from the background', () => {
    vi.useFakeTimers();
    const turned = vi.fn();
    Object.defineProperty(Element.prototype, 'scrollTo', { value: turned, configurable: true, writable: true });
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    shop();
    act(() => { vi.advanceTimersByTime(20_000); });
    expect(turned).not.toHaveBeenCalled();
    hidden.mockReturnValue(false);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); vi.advanceTimersByTime(6_000); });
    expect(turned).toHaveBeenCalled();
  });

  /** ML-05: Play may charge in any money, and Shopier in lira where Polar's prices never came. */
  it('sets the four together against what the four cost apart, in the money that is paid', () => {
    const app = shop({ prices: priced('USD', '$8.99', 349, 899), storePrices: true });
    expect(set().querySelector('s')).toHaveTextContent('$13.96');
    expect(set()).toHaveTextContent(i18n.t('skins.bundleSave', { pct: 36 }));
    expect(set()).not.toHaveTextContent(/₺|TRY|€/);
    app.unmount();
    const web = shop();
    expect(set().querySelector('s')).toHaveTextContent('€11.96');
    web.unmount();
    shop({ prices: {}, countryCode: 'TR', shopier: { prices: { 'planet-lava': 9_900, bundle: 27_900 }, requestCheckout: vi.fn() } });
    expect(set().querySelector('s')).toHaveTextContent('396');
    expect(set()).not.toHaveTextContent('€');
  });

  it('claims no saving where the store prices the set no lower, and names no price it was not given', () => {
    const dear = shop({ prices: priced('USD', '$3.49', 349, 1_400), storePrices: true });
    expect(set().querySelector('s')).toBeNull();
    expect(set().querySelector('.gk-shop__save')).toBeNull();
    dear.unmount();
    const { container } = shop({ prices: {}, storePrices: true });
    expect(container).not.toHaveTextContent(/₺|TRY|€/);
  });

  it('says on a press the purse cannot pay both what is missing and where it leads', () => {
    shop({ initialId: 'planet-lava', gems: 130, onGemPurchase: vi.fn() });
    const press = within(screen.getByRole('region', { name: i18n.t('skins.priceTitle') })).getByRole('button', { name: /170 more gems/ });
    expect(press).toHaveTextContent(i18n.t('skins.gemGet'));
    expect(press).toHaveTextContent('170 more gems needed');
  });

  it('tells a screen reader which ship a look fits', () => {
    shop();
    expect(screen.getAllByRole('button', { name: /^Dragon · .*Sniper/ }).length).toBeGreaterThan(0);
  });

  it('puts no look at the head that is off sale', () => {
    expect(headliners([]).filter((id) => isRetiredCosmetic(id))).toEqual([]);
  });

  /** UI-08: the set bought from the window vanished with no word that it had come. */
  it('confirms the four when they are bought from the window', () => {
    const onOpenInventory = vi.fn();
    const view = shop({ onOpenInventory });
    view.rerender(<SkinShopContent collection={owning('planet-lava', 'planet-ice', 'planet-toxic', 'planet-desert')} commander="Samet" onOpenInventory={onOpenInventory} prices={priced('EUR', '€2.99')} enabled onPurchase={vi.fn()} />);
    expect(within(set()).getByRole('status')).toHaveTextContent(i18n.t('skins.owned'));
    expect(within(set()).queryByText(i18n.t('skins.payPolar'))).toBeNull();
    fireEvent.click(within(set()).getByRole('button', { name: i18n.t('skins.wearIt') }));
    expect(onOpenInventory).toHaveBeenCalledTimes(1);
  });

  it('shows no set to a commander who came with part of it, or with all of it', () => {
    shop({ collection: owning('planet-lava') }).unmount();
    shop({ collection: owning('planet-lava', 'planet-ice', 'planet-toxic', 'planet-desert') });
    expect(screen.queryByRole('region', { name: i18n.t('skins.bundleTitle') })).toBeNull();
  });

  /** Owner 2026-12-24: a country's world wears the same surface under its recovery shield, so there is no second look to inspect. */
  it('offers the recovery look only of a world that has one', () => {
    const lava = shop({ initialId: 'planet-lava' });
    expect(screen.getByRole('radio', { name: i18n.t('skins.recovery') })).toBeInTheDocument();
    expect(screen.getByText(i18n.t('skins.valueLooks'))).toBeInTheDocument();
    lava.unmount();
    shop({ initialId: 'planet-turkey' });
    expect(screen.queryByRole('radio', { name: i18n.t('skins.recovery') })).toBeNull();
    expect(screen.queryByText(i18n.t('skins.valueLooks'))).toBeNull();
  });

  it('shows a country whole, whatever was inspected before it', () => {
    shop({ initialId: 'planet-lava' });
    fireEvent.click(screen.getByRole('radio', { name: i18n.t('skins.recovery') }));
    expect(screen.getByTestId('planet')).toHaveTextContent('planet-lava:RECOVERY_SHIELD');
    fireEvent.click(screen.getByRole('button', { name: /^Turkey/ }));
    expect(screen.getByTestId('planet')).toHaveTextContent('planet-turkey:NORMAL');
  });

  /** Owner 2026-12-24: the counter over the sheet says how many there are; the tab says what it opens. */
  it('names the gems on their tab, beside a gem', () => {
    shop({ gems: 1_000, onGemPurchase: vi.fn() });
    const tab = screen.getByRole('tab', { name: i18n.t('skins.gemsTab') });
    expect(tab).toHaveTextContent(new RegExp(`^${i18n.t('skins.gemsTab')}$`));
    expect(tab.querySelector('img')).not.toBeNull();
  });
});
