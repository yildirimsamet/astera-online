import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../src/i18n/index.js';
import SkinsScreen from '../src/screens/SkinsScreen.js';

const mocks = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('../src/lib/polarCheckout.js', () => ({ navigateToPolarCheckout: mocks.navigate }));
vi.mock('../src/screens/SkinPreview.js', () => ({ SkinPreview: () => <div>Skin preview</div> }));
// The shop reads the base's Gem balance (v2); this file tests the Polar checkout, not the balance.
vi.mock('../src/v2base/useBaseHud.js', () => ({ useBaseHud: () => null }));
vi.mock('../src/api/queries.js', () => ({
  useSkins: () => ({ data: { ownedSkinIds: [], planets: [] }, isPending: false }),
  usePolarShop: () => ({ data: { enabled: true } }),
  usePolarPricing: () => ({ data: { prices: { 'planet-lava': { formatted: '€2.99', currencyCode: 'EUR', amount: 299 } } } }),
  usePurchasePolarSkin: () => ({ mutateAsync: mocks.mutateAsync, isPending: false }),
  useShopierShop: () => ({ data: { enabled: false, prices: {} } }),
  useOpenShopierCheckout: () => ({ mutateAsync: vi.fn() }),
  useBuySkinWithGems: () => ({ mutateAsync: vi.fn() }),
}));

beforeEach(async () => {
  await i18n.changeLanguage('en');
  mocks.mutateAsync.mockReset();
  mocks.navigate.mockReset();
});

/** The shop opens on its window; the checkout starts from a look's room. */
const openPlanets = () => { fireEvent.click(screen.getByRole('button', { name: i18n.t('skins.categoryPLANET') })); };

describe('checkout failure', () => {
  it('shows a retryable error when the transaction cannot be created', async () => {
    mocks.mutateAsync.mockRejectedValueOnce(new Error('Polar unavailable'));
    render(<SkinsScreen commander="Samet" onOpenInventory={vi.fn()} />);
    openPlanets();
    const buy = await screen.findByRole('button', { name: /Buy with Polar · €2\.99/i });
    fireEvent.click(buy);

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/checkout could not start/i));
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('opens the authenticated Polar checkout URL for the selected skin', async () => {
    mocks.mutateAsync.mockResolvedValueOnce({ checkoutId: '9a046305-84df-4892-8e1f-6869479b9783',
      url: 'https://sandbox.polar.sh/checkout/9a046305-84df-4892-8e1f-6869479b9783' });
    render(<SkinsScreen commander="Samet" onOpenInventory={vi.fn()} />);
    openPlanets();
    fireEvent.click(await screen.findByRole('button', { name: /Buy with Polar · €2\.99/i }));
    await waitFor(() => { expect(mocks.mutateAsync).toHaveBeenCalledWith('planet-lava'); });
    expect(mocks.navigate).toHaveBeenCalledWith('https://sandbox.polar.sh/checkout/9a046305-84df-4892-8e1f-6869479b9783');
  });
});
