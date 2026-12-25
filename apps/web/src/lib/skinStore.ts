import { BUNDLE_EUR_CENTS, BUNDLE_TRY_KURUS, COSMETIC_EUR_CENTS, cosmeticTryKurus } from '@astera/rules';

/** Prices shown by the live Paddle catalog. Paddle supplies the formatted total,
 * including tax and currency, so the UI does not re-compute checkout amounts. */
export type Currency = 'TRY' | 'EUR';

export const SKIN_PRICE: Readonly<Record<Currency, number>> = { TRY: cosmeticTryKurus('planet-lava') / 100, EUR: COSMETIC_EUR_CENTS.PLANET / 100 };
export const BUNDLE_PRICE: Readonly<Record<Currency, number>> = { TRY: BUNDLE_TRY_KURUS / 100, EUR: BUNDLE_EUR_CENTS / 100 };

/** Currency follows the visitor's country, independent of the selected UI language. */
export const currencyFor = (countryCode: string): Currency =>
  countryCode.toUpperCase() === 'TR' ? 'TRY' : 'EUR';

/** Any money a store may charge in; whole lira drop the decimals. */
export function priceText(amount: number, currency: string, locale: string): string {
  const whole = currency === 'TRY' && Number.isInteger(amount);
  return new Intl.NumberFormat(locale, {
    style: 'currency', currency, currencyDisplay: 'narrowSymbol',
    ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
  }).format(amount);
}

/** By how much the four together are cheaper than the four apart, in percent. */
export const bundleSaving = (one: number, set: number): number => Math.round((1 - set / (one * 4)) * 100);
