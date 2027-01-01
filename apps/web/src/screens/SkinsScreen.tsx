import {
  GEM_PACK_IDS,
  PLAY_STORE_PRODUCTS,
  cosmeticById,
  playSkuForStoreItem,
  type CosmeticId,
  type GemPackId,
  type StoreItemId,
} from '@astera/rules';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import type { skinCollectionSchema } from '../api/schemas.js';
import { useApi } from '../api/context.js';
import {
  useBuySkinWithGems,
  useOpenShopierCheckout,
  usePolarPricing,
  usePolarShop,
  usePurchasePolarSkin,
  useShopierShop,
  useSkins,
  useSyncRevenueCat,
} from '../api/queries.js';
import { SKIN_COLLECTIONS } from '../ui/skinCatalog.js';
import { Banner, GameButton } from '../game-ui/index.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { Waiting } from '../ui/kit/index.js';
import { navigateToPolarCheckout } from '../lib/polarCheckout.js';
import { CosmeticCategories, type ShopPlace } from './CosmeticCategories.js';
import { CosmeticNavigation } from './CosmeticNavigation.js';
import { ApiError } from '../api/client.js';
import { describeError } from '../i18n/errors.js';
import { capabilities } from '../platform/runtime.js';
import { nativeBilling, type StoreProductQuote } from '../platform/billing.js';
import { serverNow } from '../lib/clock.js';
import { buyThenSync } from '../lib/storePurchase.js';
import { nativeMeta } from '../platform/meta.js';
import { markPaymentFailed } from '../v2base/rateAsk.js';
import { useBaseHud } from '../v2base/useBaseHud.js';
import { GemShopContent, type GemPriceQuote } from './GemShopContent.js';
import { type GemPurse } from './SkinGemBuy.js';
import SkinInventoryScreen from './SkinInventoryScreen.js';
import { ShopRoom, firstToBuy } from './ShopRoom.js';
import { ShopWindow } from './ShopWindow.js';
import { useShopTill, type PriceQuote, type TillProps } from './shopTill.js';
import './shopfront.css';

type Collection = z.infer<typeof skinCollectionSchema>;
type ItemId = StoreItemId;
type PriceMap = Partial<Record<ItemId, PriceQuote>>;

/**
 * THE SHOP (owner 2026-12-24: "gösterişli, cezbedici olmalı"; it is the game's income). It opens on its window, where the
 * most striking looks pass one by one and each kind has a shelf; a look pressed anywhere stands live on the stage of its
 * room, over the presses that buy it. Gems and the inventory are the next two rooms.
 *
 * Polar creates a hosted checkout through the authenticated server route; Shopier leads in Turkey; the app pays through its
 * own store; gems buy a look too (`shopTill`).
 */
export function SkinShopContent({ collection, commander, initialId, initialSection, onOpenInventory, onTry, gems, onGemPurchase, showGemsTab, onRestore, restoring, restoreMessage, onRetryPricing, ...till }: TillProps & {
  collection: Collection;
  commander: string;
  /** Opens on this look's room instead of the window. */
  initialId?: CosmeticId;
  /** The shelf it opens on: the HUD's gem counter opens the gems (owner 2026-12-18). */
  initialSection?: 'cosmetics' | 'gems';
  onOpenInventory: () => void;
  onTry?: (id: CosmeticId) => void;
  gems?: number;
  /** Buys a look for gems at the price it showed (owner 2026-12-24). */
  onGemPurchase?: GemPurse['buy'];
  showGemsTab?: boolean;
  onRestore?: () => void | Promise<void>;
  restoring?: boolean;
  restoreMessage?: { tone: 'info' | 'warn'; text: string };
  onRetryPricing?: () => void;
}) {
  const { t } = useTranslation();
  const { prices, shopier, enabled = false, pricingState = 'ready' } = till;
  const hasGems = showGemsTab ?? (gems !== undefined || GEM_PACK_IDS.some((id) => Boolean(prices?.[id] ?? shopier?.prices[id])));
  const [section, setSection] = useState<'cosmetics' | 'gems'>(hasGems ? initialSection ?? 'cosmetics' : 'cosmetics');
  const [look, setLook] = useState<CosmeticId | null>(initialId ?? null);
  const owned = collection.ownedCosmeticIds ?? collection.ownedSkinIds;
  const purse: GemPurse | undefined = gems !== undefined && onGemPurchase ? { gems, buy: onGemPurchase, onGems: () => { setSection('gems'); } } : undefined;
  const counter = useShopTill({ ...till, purse });
  const place: ShopPlace = (look && cosmeticById(look)?.category) ?? 'WINDOW';
  // Every look is met at the top, on its stage, wherever on the page it was pressed.
  const front = useRef<HTMLDivElement>(null);
  const shown = useRef(look);
  useEffect(() => {
    if (shown.current === look) return;
    shown.current = look;
    const el = front.current;
    if (el && 'scrollIntoView' in el) el.scrollIntoView({ block: 'start' });
  }, [look]);
  const go = (to: ShopPlace): void => { setLook(to === 'WINDOW' ? null : firstToBuy(to, owned) ?? null); };
  const setOffered = SKIN_COLLECTIONS.elemental.ids.every((id) => !owned.includes(id));
  const failed = pricingState === 'error';
  const canPay = (look !== null && counter.canPay(look)) || (setOffered && counter.canPay('bundle'));
  const gemPrices: Partial<Record<GemPackId, GemPriceQuote>> = {};
  for (const id of GEM_PACK_IDS) {
    const quote = prices?.[id];
    if (quote) gemPrices[id] = quote;
  }
  return <div ref={front} className="gk gk-shopfront">
    <CosmeticNavigation active={section === 'gems' ? 'gems' : 'shop'} onShop={() => { setSection('cosmetics'); }}
      {...(hasGems ? { onGems: () => { setSection('gems'); } } : {})} onInventory={onOpenInventory} />
    {section === 'gems' ? (
      <GemShopContent
        gems={gems}
        enabled={enabled && pricingState === 'ready'}
        pending={till.pending}
        countryCode={till.countryCode}
        prices={gemPrices}
        shopier={shopier}
        purchaseError={till.purchaseError}
        restoreMessage={restoreMessage}
        restoring={restoring}
        onPurchase={(packId) => till.onPurchase?.(packId)}
        onRestore={onRestore}
      />
    ) : (
      <>
        <CosmeticCategories active={place} onChange={go} />
        {enabled && pricingState !== 'ready' && <div className="gk-shopfront__status">
          <Banner tone={failed ? 'warn' : 'info'} role={failed ? 'alert' : 'status'}
            title={t(failed ? 'skins.pricingError' : 'skins.priceLoading')}
            action={failed && onRetryPricing ? <GameButton size="sm" glyph="refresh" onPress={onRetryPricing}>{t('skins.retryPrices')}</GameButton> : undefined} />
        </div>}
        {look === null || place === 'WINDOW' ? <ShopWindow owned={owned} till={counter} onOpen={setLook} onRoom={go} onOpenInventory={onOpenInventory} />
          : <ShopRoom key={place} category={place} selected={look} owned={owned} equipment={collection.equipment ?? {}} till={counter} commander={commander}
            note={canPay ? 'trust' : !enabled || pricingState === 'ready' ? 'trustSoon' : null} onSelect={setLook} onTry={onTry} onOpenInventory={onOpenInventory} />}
        {onRestore && (
          <div className="gk-shopfront__restore">
            <GameButton tone="ghost" size="sm" wide pending={restoring} onPress={() => { void onRestore(); }}>
              {t('skins.restorePurchases')}
            </GameButton>
          </div>
        )}
      </>
    )}
  </div>;
}

export default function SkinsScreen({ commander, onOpenInventory, onTry, initialId, initialSection }: { commander: string; onOpenInventory: () => void; onTry?: (id: CosmeticId) => void; initialId?: CosmeticId; initialSection?: 'cosmetics' | 'gems' }) {
  const platform = capabilities();
  // Do not mount web pricing/checkout hooks in an app, including a stale shop route.
  if (platform.webCheckout) {
    return <WebSkinsScreen commander={commander} onOpenInventory={onOpenInventory} onTry={onTry} initialId={initialId} initialSection={initialSection} />;
  }
  if (platform.storeBilling) {
    return <NativeSkinsScreen commander={commander} onOpenInventory={onOpenInventory} onTry={onTry} initialId={initialId} initialSection={initialSection} />;
  }
  return <SkinInventoryScreen onOpenShop={onOpenInventory} />;
}

function WebSkinsScreen({ commander, onOpenInventory, onTry, initialId, initialSection }: { commander: string; onOpenInventory: () => void; onTry?: (id: CosmeticId) => void; initialId?: CosmeticId; initialSection?: 'cosmetics' | 'gems' }) {
  const { t } = useTranslation();
  const collection = useSkins();
  const baseHud = useBaseHud(true);
  const shop = usePolarShop();
  const pricing = usePolarPricing();
  const purchase = usePurchasePolarSkin();
  const shopierShop = useShopierShop();
  const shopierCheckout = useOpenShopierCheckout();
  const gemPurchase = useBuySkinWithGems();
  const [checkoutFailure, setCheckoutFailure] = useState<{ itemId: ItemId; reason: unknown } | null>(null);
  const onPurchase = async (itemId: ItemId): Promise<void> => {
    if (!shop.data?.enabled) return;
    setCheckoutFailure(null);
    try {
      const created = await purchase.mutateAsync(itemId);
      navigateToPolarCheckout(created.url);
    } catch (reason) { setCheckoutFailure({ itemId, reason }); }
  };
  if (collection.isPending) return <Waiting>{t('skins.collection')}</Waiting>;
  if (!collection.data) return <div className="gk gk-shopfront__status"><Banner tone="warn" role="alert" title={t('skins.loadError')} /></div>;
  return <SkinShopContent collection={collection.data} commander={commander} onOpenInventory={onOpenInventory} onTry={onTry} initialId={initialId} initialSection={initialSection}
    gems={baseHud?.gems} onGemPurchase={(itemId, price) => gemPurchase.mutateAsync({ itemId, price })}
    prices={pricing.data?.prices} countryCode={pricing.data?.countryCode ?? 'ZZ'}
    enabled={Boolean(shop.data?.enabled)} pending={purchase.isPending}
    purchaseError={checkoutFailure ? { itemId: checkoutFailure.itemId,
      message: checkoutFailure.reason instanceof ApiError ? describeError(checkoutFailure.reason) : t('skins.checkoutError') } : undefined}
    pricingState={pricing.isPending || (pricing.isFetching && !pricing.data) ? 'loading' : pricing.isError ? 'error' : 'ready'}
    onRetryPricing={() => { void pricing.refetch(); }} onPurchase={onPurchase}
    shopier={shopierShop.data?.enabled ? { prices: shopierShop.data.prices, requestCheckout: itemId => shopierCheckout.mutateAsync(itemId) } : undefined} />;
}

function NativeSkinsScreen({ commander, onOpenInventory, onTry, initialId, initialSection }: { commander: string; onOpenInventory: () => void; onTry?: (id: CosmeticId) => void; initialId?: CosmeticId; initialSection?: 'cosmetics' | 'gems' }) {
  const { t } = useTranslation();
  const api = useApi();
  const collection = useSkins();
  const baseHud = useBaseHud(true);
  const sync = useSyncRevenueCat();
  const gemPurchase = useBuySkinWithGems();
  const [products, setProducts] = useState<Record<string, StoreProductQuote>>({});
  const [pricingState, setPricingState] = useState<'loading' | 'error' | 'ready'>('loading');
  const [purchasing, setPurchasing] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [purchaseError, setPurchaseError] = useState<{ itemId: ItemId; message: string } | undefined>();
  const [restoreMessage, setRestoreMessage] = useState<{ tone: 'info' | 'warn'; text: string } | undefined>();
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const alive = { current: true };
    const accountId = api.accountId;
    if (!accountId) { setPricingState('error'); return; }
    setPricingState('loading');
    void (async () => {
      try {
        await nativeBilling.configure(accountId);
        const ids = await nativeMeta.getAttributionIds();
        if (ids.fbAnonId) await nativeBilling.setAttributionIds({ fbAnonId: ids.fbAnonId });
        const loaded = await nativeBilling.loadProducts(PLAY_STORE_PRODUCTS.map((p) => p.playSku));
        if (!alive.current) return;
        setProducts(loaded);
        setPricingState('ready');
      } catch {
        if (alive.current) setPricingState('error');
      }
    })();
    return () => { alive.current = false; };
  }, [api.accountId, reloadTick]);

  const prices: PriceMap = {};
  for (const item of PLAY_STORE_PRODUCTS) {
    const quote = products[item.playSku];
    if (quote) prices[item.itemId] = { formatted: quote.formatted, currencyCode: quote.currencyCode, amount: Math.round(quote.price * 100) };
  }

  const onPurchase = async (itemId: ItemId): Promise<void> => {
    const sku = playSkuForStoreItem(itemId);
    const quote = sku ? products[sku] : undefined;
    if (!quote || purchasing) return;
    setPurchaseError(undefined);
    setPurchasing(true);
    void nativeMeta.logInitiatedCheckout(itemId);
    const outcome = await buyThenSync(() => nativeBilling.purchase(quote.product), () => sync.mutateAsync());
    setPurchasing(false);
    if (outcome === 'delivered') {
      playSound('confirm');
      haptic('commit');
    } else if (outcome !== 'cancelled') {
      if (outcome === 'failed') markPaymentFailed(serverNow());
      setPurchaseError({ itemId, message: t(outcome === 'paidPending' ? 'skins.purchasePending' : outcome === 'paymentPending' ? 'skins.paymentPending' : 'skins.checkoutError') });
    }
  };

  const onRestore = async (): Promise<void> => {
    if (restoring) return;
    setRestoring(true);
    setRestoreMessage(undefined);
    try {
      await nativeBilling.restore();
      await sync.mutateAsync();
      setRestoreMessage({ tone: 'info', text: t('skins.restoreDone') });
    } catch {
      setRestoreMessage({ tone: 'warn', text: t('skins.restoreFailed') });
    } finally {
      setRestoring(false);
    }
  };

  if (collection.isPending) return <Waiting>{t('skins.collection')}</Waiting>;
  if (!collection.data) return <div className="gk gk-shopfront__status"><Banner tone="warn" role="alert" title={t('skins.loadError')} /></div>;
  return (
    <SkinShopContent
      collection={collection.data}
      commander={commander}
      onOpenInventory={onOpenInventory}
      onTry={onTry}
      initialId={initialId}
      initialSection={initialSection}
      gems={baseHud?.gems}
      onGemPurchase={(itemId, price) => gemPurchase.mutateAsync({ itemId, price })}
      showGemsTab
      prices={prices}
      storePrices
      enabled
      pending={purchasing || sync.isPending}
      purchaseError={purchaseError}
      pricingState={pricingState}
      onRetryPricing={() => { setReloadTick((n) => n + 1); }}
      onPurchase={onPurchase}
      onRestore={onRestore}
      restoring={restoring}
      restoreMessage={restoreMessage}
    />
  );
}
