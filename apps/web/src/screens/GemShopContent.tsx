import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { GEM_PACKS, type GemPackId } from '@astera/rules';
import { keys } from '../api/keys.js';
import { Banner, GameButton, Plate, SectionTag } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { V2_ART } from '../ui/assets.js';
import { RewardedOffer } from '../ui/RewardedOffer.js';
import { ShopierPayButton, ShopierProgress, useShopierCheckout, type ShopierOffer } from './ShopierCheckout.js';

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

/**
 * GEM STORE (owner 2026-12-18): Clash of Clans 6-pack gem ladder (80..14,000), honest localized
 * prices (ML-05), rewarded daily ad offer on Android (`v2.shop_gems`), negative-debt notice after
 * refunds (CoC model), and Restore Purchases button (EN-09).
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
  const queryClient = useQueryClient();
  const checkout = useShopierCheckout(shopier);

  return (
    <div className="grid gap-3 p-2" data-gem-shop="">
      {gems !== undefined && gems < 0 && (
        <Banner
          tone="warn"
          role="alert"
          title={t('skins.gemsDebtTitle', { balance: full(gems) })}
          body={t('skins.gemsDebtBody')}
        />
      )}

      {restoreMessage && (
        <Banner tone={restoreMessage.tone} role="status" title={restoreMessage.text} />
      )}

      <RewardedOffer
        placement="v2.shop_gems"
        title={t('ads.shopGemsTitle')}
        reward={t('ads.shopGemsReward')}
        onGranted={() => { void queryClient.invalidateQueries({ queryKey: keys.v2Base }); }}
      />

      <SectionTag>{t('skins.gemsTitle')}</SectionTag>
      <p className="text-caption text-v2-ink-2">{t('skins.gemsHint')}</p>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {GEM_PACKS.map((pack) => {
          const quote = prices[pack.id];
          const lira = countryCode === 'TR' ? shopier?.prices[pack.id] : undefined;
          const label = t('skins.gemsPackLabel', { count: full(pack.gems) });
          const errorForPack = purchaseError?.itemId === pack.id ? purchaseError.message : null;
          return (
            <Plate key={pack.id} className="grid gap-2 p-2.5">
              <div className="flex items-center gap-2">
                <img src={V2_ART.gem} alt="" className="size-7 shrink-0 object-contain" decoding="async" />
                <div className="min-w-0">
                  <div className="gk-num text-base font-bold text-v2-ink">{full(pack.gems)}</div>
                  <div className="truncate text-caption text-v2-ink-2">{label}</div>
                </div>
              </div>

              {lira !== undefined ? (
                <div className="grid gap-1.5">
                  <ShopierPayButton amount={lira} state={checkout.of(pack.id)} onPress={() => { void checkout.start(pack.id); }} wide />
                  <ShopierProgress state={checkout.of(pack.id)} />
                  {enabled && quote && (
                    <GameButton
                      tone="ghost"
                      size="sm"
                      wide
                      pending={pending}
                      disabledReason={pending ? t('skins.checkoutStarting') : null}
                      spoken={`${label} · ${quote.formatted}`}
                      onPress={() => { void onPurchase(pack.id); }}
                    >
                      {quote.formatted}
                    </GameButton>
                  )}
                </div>
              ) : enabled && quote ? (
                <GameButton
                  tone="action"
                  heavy
                  wide
                  pending={pending}
                  disabledReason={pending ? t('skins.checkoutStarting') : null}
                  spoken={`${label} · ${quote.formatted}`}
                  onPress={() => { void onPurchase(pack.id); }}
                >
                  {quote.formatted}
                </GameButton>
              ) : (
                <GameButton wide disabledReason={t('skins.onSaleSoon')} onPress={() => undefined}>
                  {t('skins.onSaleSoon')}
                </GameButton>
              )}

              {errorForPack && (
                <p role="alert" className="text-caption text-v2-warn">{errorForPack}</p>
              )}
            </Plate>
          );
        })}
      </div>

      {onRestore && (
        <div className="pt-1">
          <GameButton
            tone="ghost"
            size="sm"
            wide
            pending={restoring}
            onPress={() => { void onRestore(); }}
          >
            {t('skins.restorePurchases')}
          </GameButton>
        </div>
      )}
    </div>
  );
}
