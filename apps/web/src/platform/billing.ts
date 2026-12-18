import { PRODUCT_CATEGORY, Purchases, type PurchasesStoreProduct } from '@revenuecat/purchases-capacitor';
import { capabilities } from './runtime.js';

/**
 * REVENUECAT / GOOGLE PLAY BILLING BRIDGE (Android app only; owner 2026-12-18).
 *
 * The client never grants gems or cosmetics on its own (EN-09, EN-21): after Google Play
 * finishes a purchase, the caller invokes `POST /api/store/revenuecat/sync` so the server
 * verifies the receipt with RevenueCat (and the webhook acts as the durable backup).
 */
export interface StoreProductQuote {
  playSku: string;
  formatted: string;
  currencyCode: string;
  price: number;
  product: PurchasesStoreProduct;
}

export interface NativeBilling {
  available: () => boolean;
  configure: (accountId: string) => Promise<void>;
  logOut: () => Promise<void>;
  loadProducts: (playSkus: readonly string[]) => Promise<Record<string, StoreProductQuote>>;
  purchase: (product: PurchasesStoreProduct) => Promise<{ productIdentifier: string }>;
  restore: () => Promise<void>;
  setAttributionIds: (ids: { fbAnonId?: string | null; gpsAdId?: string | null }) => Promise<void>;
}

let configuredAccountId: string | null = null;
let configured = false;

const apiKey = (): string => (import.meta.env.VITE_REVENUECAT_ANDROID_KEY ?? '').trim();

export const nativeBilling: NativeBilling = {
  available: () => capabilities().storeBilling,

  async configure(accountId: string): Promise<void> {
    if (!capabilities().storeBilling) return;
    const key = apiKey();
    if (!key) return;
    if (!configured) {
      await Purchases.configure({ apiKey: key, appUserID: accountId });
      configured = true;
      configuredAccountId = accountId;
      return;
    }
    if (configuredAccountId !== accountId) {
      await Purchases.logIn({ appUserID: accountId });
      configuredAccountId = accountId;
    }
  },

  async logOut(): Promise<void> {
    if (!configured || !capabilities().storeBilling) return;
    configuredAccountId = null;
    await Purchases.logOut().catch(() => undefined);
  },

  async loadProducts(playSkus: readonly string[]): Promise<Record<string, StoreProductQuote>> {
    if (!capabilities().storeBilling || playSkus.length === 0) return {};
    const { products } = await Purchases.getProducts({
      productIdentifiers: [...playSkus],
      type: PRODUCT_CATEGORY.NON_SUBSCRIPTION,
    });
    const out: Record<string, StoreProductQuote> = {};
    for (const product of products) {
      out[product.identifier] = {
        playSku: product.identifier,
        formatted: product.priceString,
        currencyCode: product.currencyCode,
        price: product.price,
        product,
      };
    }
    return out;
  },

  async purchase(product: PurchasesStoreProduct): Promise<{ productIdentifier: string }> {
    const result = await Purchases.purchaseStoreProduct({ product });
    return { productIdentifier: result.productIdentifier };
  },

  async restore(): Promise<void> {
    if (!capabilities().storeBilling) return;
    await Purchases.restorePurchases();
  },

  async setAttributionIds(ids: { fbAnonId?: string | null; gpsAdId?: string | null }): Promise<void> {
    if (!configured || !capabilities().storeBilling) return;
    if (ids.fbAnonId !== undefined) {
      await Purchases.setFBAnonymousID({ fbAnonymousID: ids.fbAnonId }).catch(() => undefined);
    }
    if (ids.gpsAdId !== undefined) {
      await Purchases.setAttributes({ $gpsAdId: ids.gpsAdId }).catch(() => undefined);
    }
  },
};
