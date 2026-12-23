import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GEM_PACKS, type GemPackId } from '@astera/rules';
import { Banner, GameButton, SectionTag, ShopTile } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { V2_ART } from '../ui/assets.js';
import { useHeldGems } from '../v2base/gemsLanding.js';
import { FreeGemsTile } from './FreeGems.js';
import { ShopierProgress, shopierPrice, useShopierCheckout, type ShopierOffer } from './ShopierCheckout.js';

export interface GemPriceQuote {
  formatted: string;
  currencyCode: string;
}

export interface GemShopContentProps {
  gems?: number;
  enabled: boolean;
  pending?: boolean;
  countryCode?: string;
  prices: Partial<Record<GemPackId, GemPriceQuote>>;
  shopier?: ShopierOffer;
  purchaseError?: { itemId: string; message: string };
  restoreMessage?: { tone: 'info' | 'warn'; text: string };
  restoring?: boolean;
  onPurchase: (packId: GemPackId) => void | Promise<void>;
  onRestore?: () => void | Promise<void>;
}

/** Each pack's painted scene, a handful up to a vault (owner 2026-12-19). */
const packArt = (id: GemPackId): string => `/assets/v2base/ui/gems/${id}.webp`;

/**
 * GEM STORE (owner 2026-12-18, CoC shelf 2026-12-19): the six Clash of Clans packs (80..14,000)
 * as painted shop cards, one press buys (the store's own sheet confirms). Honest localized prices
 * (ML-05), the rewarded daily ad offer on Android (`v2.shop_gems`), the debt notice after refunds
 * (CoC model) and Restore Purchases (EN-09). In Turkey on the web Shopier in lira is the card's
 * price, and the euro card checkout stays offered under the pack being paid.
 */
export function GemShopContent({
  gems,
  enabled,
  pending = false,
  countryCode,
  prices,
  shopier,
  purchaseError,
  restoreMessage,
  restoring = false,
  onPurchase,
  onRestore,
}: GemShopContentProps) {
  const { t } = useTranslation();
  const checkout = useShopierCheckout(shopier);
  const [paying, setPaying] = useState<GemPackId | null>(null);
  // Paid and being delivered: the page that waited for the payment has nothing left to wait for.
  const delivered = useHeldGems() > 0;
  useEffect(() => { if (delivered) setPaying(null); }, [delivered]);
  const liraOf = (id: GemPackId): number | undefined => countryCode === 'TR' ? shopier?.prices[id] : undefined;
  const payingQuote = paying ? prices[paying] : undefined;

  return (
    <div className="gk-gemshop" data-gem-shop="">
      {gems !== undefined && gems < 0 && (
        <Banner tone="warn" role="alert" title={t('skins.gemsDebtTitle', { balance: full(gems) })} body={t('skins.gemsDebtBody')} />
      )}
      {restoreMessage && <Banner tone={restoreMessage.tone} role="status" title={restoreMessage.text} />}

      <SectionTag>{t('skins.gemsTitle')}</SectionTag>
      <p className="gk-note">{t('skins.gemsHint')}</p>

      <div className="gk-bshop-grid">
        <FreeGemsTile />
        {GEM_PACKS.map((pack) => {
          const lira = liraOf(pack.id);
          const quote = enabled ? prices[pack.id] : undefined;
          const price = lira !== undefined ? shopierPrice(lira, t('units.numberLocale')) : quote?.formatted;
          return (
            <ShopTile
              key={pack.id}
              tile={pack.id}
              family="gem"
              scene
              art={packArt(pack.id)}
              name={t(`skins.pack-${pack.id}`)}
              facts={[{ art: V2_ART.gem, label: t('skins.gemsTab'), value: full(pack.gems) }]}
              cost={price === undefined ? null : <span className="gk-num">{price}</span>}
              {...(price === undefined ? {} : { costLabel: price })}
              locked={price === undefined ? t('skins.packSoon') : null}
              onPress={() => {
                if (pending) return;
                if (lira !== undefined) {
                  setPaying(pack.id);
                  void checkout.start(pack.id);
                } else {
                  void onPurchase(pack.id);
                }
              }}
            />
          );
        })}
      </div>

      {pending && <Banner tone="info" role="status" title={t('skins.checkoutStarting')} />}
      {purchaseError && <Banner tone="warn" role="alert" title={purchaseError.message} />}
      {paying && (
        <div className="gk-gemshop__pay">
          <SectionTag>{t(`skins.pack-${paying}`)}</SectionTag>
          <ShopierProgress state={checkout.of(paying)} waiting={t('skins.shopierWaitingGems')} />
          {payingQuote && (
            <GameButton tone="ghost" wide pending={pending} disabledReason={pending ? t('skins.checkoutStarting') : null}
              onPress={() => { void onPurchase(paying); }}>
              {t('skins.buy', { price: payingQuote.formatted })}
            </GameButton>
          )}
        </div>
      )}

      {onRestore && (
        <GameButton tone="ghost" size="sm" wide pending={restoring} onPress={() => { void onRestore(); }}>
          {t('skins.restorePurchases')}
        </GameButton>
      )}
    </div>
  );
}
