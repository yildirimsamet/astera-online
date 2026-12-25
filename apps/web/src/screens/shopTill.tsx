import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cosmeticEurCents, isPlanetCosmetic, skinGemPrice, type CosmeticId, type StoreItemId } from '@astera/rules';
import { Banner, GameButton } from '../game-ui/index.js';
import { BUNDLE_PRICE, SKIN_PRICE, bundleSaving, priceText, type Currency } from '../lib/skinStore.js';
import { SKIN_COLLECTIONS } from '../ui/skinCatalog.js';
import { ShopierPayButton, ShopierProgress, shopierPrice, useShopierCheckout, type ShopierOffer } from './ShopierCheckout.js';
import { SkinGemBuy, type GemPurse } from './SkinGemBuy.js';

/** `amount`: the same price in hundredths of its money. */
export interface PriceQuote { formatted: string; currencyCode: string; amount?: number }
type Item = CosmeticId | 'bundle';

/** Polar sells the country looks but Turkey's in euros only. */
const EUR_ONLY = new Set<StoreItemId>([...SKIN_COLLECTIONS.country.ids.filter((id) => id !== 'planet-turkey'), ...SKIN_COLLECTIONS.legendary.ids]);

export interface TillProps {
  prices?: Partial<Record<StoreItemId, PriceQuote>>;
  countryCode?: string;
  /** Checkout is open. */
  enabled?: boolean;
  /**
   * The prices are the app store's own, in the player's money (Play): the euro-only rule of the web's country
   * looks (Polar sells them in euros only) does not apply (review 2026-12-19).
   */
  storePrices?: boolean;
  /** A checkout is being created: its press waits rather than vanishing. */
  pending?: boolean;
  purchaseError?: { itemId: StoreItemId; message: string };
  pricingState?: 'loading' | 'error' | 'ready';
  onPurchase?: (itemId: StoreItemId) => void | Promise<void>;
  /** Shopier is open: its lira prices and the commander's own page. Offered only in Turkey. */
  shopier?: ShopierOffer;
}

export interface Till {
  /** The price as the reader pays it; nothing where none is known yet. */
  money: (item: Item) => string | undefined;
  gems: (item: Item) => number | undefined;
  /** What the set's four cost apart and what is saved, where both prices are known in one money and the set is the cheaper. */
  apart: { price: string; saving: number } | undefined;
  canPay: (item: Item) => boolean;
  /** Every way to pay for it, the first one lit, and what each answered. */
  presses: (item: Item) => ReactNode;
}

/**
 * THE SHOP'S ONE TILL: what a look costs and the presses that buy it, the same for every look and for the set. In Turkey an
 * item with a Shopier product is paid there first (owner 2026-10-16: Polar's fixed fee takes half of a ₺49–99 sale) and Polar
 * stays below it as the second way; gems stand beside the money (owner 2026-12-24).
 */
export function useShopTill({ prices = {}, countryCode, enabled = false, storePrices = false, pending = false, purchaseError, pricingState = 'ready', onPurchase, shopier, purse }: TillProps & {
  purse: GemPurse | undefined;
}): Till {
  const { t } = useTranslation();
  const checkout = useShopierCheckout(shopier);
  const locale = t('units.numberLocale');
  const known = prices['planet-lava']?.currencyCode;
  const currency: Currency = known === 'EUR' || known === 'TRY' ? known : countryCode ? 'EUR' : 'TRY';
  const quote = (item: Item): PriceQuote | undefined => {
    const found = prices[item];
    return !storePrices && EUR_ONLY.has(item) && found?.currencyCode !== 'EUR' ? undefined : found;
  };
  const lira = (item: Item): number | undefined => countryCode === 'TR' && !EUR_ONLY.has(item) ? shopier?.prices[item] : undefined;
  const open = (item: Item): boolean => enabled && pricingState === 'ready' && onPurchase !== undefined && quote(item) !== undefined;
  const money = (item: Item): string | undefined => {
    const quoted = quote(item);
    if (quoted) return quoted.formatted;
    const amount = lira(item);
    if (amount !== undefined) return shopierPrice(amount, locale);
    // Only the planets and their set have a list price of their own to fall back on, and the app store has none of ours.
    if (storePrices || (item !== 'bundle' && !isPlanetCosmetic(item)) || (enabled && pricingState !== 'ready')) return undefined;
    const paid = EUR_ONLY.has(item) ? 'EUR' : currency;
    return priceText(item === 'bundle' ? BUNDLE_PRICE[paid] : paid === 'EUR' ? cosmeticEurCents(item) / 100 : SKIN_PRICE.TRY, paid, locale);
  };
  /** The price `money` says, as a number. */
  const worth = (item: 'planet-lava' | 'bundle'): { amount: number; code: string } | undefined => {
    const quoted = quote(item);
    if (quoted) return quoted.amount === undefined ? undefined : { amount: quoted.amount / 100, code: quoted.currencyCode };
    const kurus = lira(item);
    if (kurus !== undefined) return { amount: kurus / 100, code: 'TRY' };
    return money(item) === undefined ? undefined : { amount: (item === 'bundle' ? BUNDLE_PRICE : SKIN_PRICE)[currency], code: currency };
  };
  const one = worth('planet-lava');
  const set = worth('bundle');
  const saving = set && one?.code === set.code ? bundleSaving(one.amount, set.amount) : 0;
  const shut = enabled && pricingState !== 'ready' ? t(pricingState === 'loading' ? 'skins.priceLoading' : 'skins.priceUnavailable') : t('skins.onSaleSoon');
  const store = (item: Item, tone: 'action' | 'ghost'): ReactNode => {
    const price = money(item);
    const key = item === 'bundle' ? (storePrices ? 'skins.bundleBuyInApp' : 'skins.bundleBuy') : storePrices ? 'skins.buyInApp' : 'skins.buy';
    return <GameButton tone={tone} wide heavy={tone === 'action'} size={tone === 'ghost' ? 'sm' : 'md'} pending={pending} disabledReason={pending ? t('skins.checkoutStarting') : null}
      {...(pending ? {} : { spoken: t(key, { price }) })} cost={<span className="gk-num">{price}</span>} onPress={() => { void onPurchase?.(item); }}>{t(storePrices ? 'skins.payApp' : 'skins.payPolar')}</GameButton>;
  };
  const presses = (item: Item): ReactNode => {
    const amount = lira(item);
    return <>
      <div className="gk-shop__pay">
        {amount !== undefined ? <ShopierPayButton amount={amount} state={checkout.of(item)} onPress={() => { void checkout.start(item); }} wide />
          : open(item) ? store(item, 'action') : <GameButton wide disabledReason={shut} onPress={() => undefined}>{shut}</GameButton>}
        {purse && <SkinGemBuy key={item} itemId={item} purse={purse} />}
      </div>
      {purchaseError?.itemId === item && <Banner tone="warn" role="alert" title={purchaseError.message} />}
      {amount !== undefined && <ShopierProgress state={checkout.of(item)} />}
      {amount !== undefined && open(item) && store(item, 'ghost')}
    </>;
  };
  return {
    money, presses,
    apart: one && saving > 0 ? { price: priceText(one.amount * 4, one.code, locale), saving } : undefined,
    gems: (item) => purse ? skinGemPrice(item) ?? undefined : undefined,
    canPay: (item) => open(item) || lira(item) !== undefined,
  };
}
