import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { skinGemPrice, type CosmeticId } from '@astera/rules';
import { ApiError } from '../api/client.js';
import { Banner, CostLine, Dialog, GameButton } from '../game-ui/index.js';
import { describeError } from '../i18n/errors.js';
import { full } from '../lib/format.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { cosmeticCopy } from '../ui/cosmeticCopy.js';
import { costOf } from '../v2base/cost.js';

/** The commander's gems, the order that spends them on a look, and the way to more of them. */
export interface GemPurse {
  gems: number;
  buy: (itemId: CosmeticId | 'bundle', price: number) => Promise<unknown>;
  onGems: () => void;
}

/**
 * A LOOK FOR GEMS (owner 2026-12-24), beside its money press. It asks once before spending, as finishing a building with gems
 * does; a purse too light says by how much and opens the gem shelf. Bought, the look is owned as one paid with money.
 */
export function SkinGemBuy({ itemId, purse }: { itemId: CosmeticId | 'bundle'; purse: GemPurse }) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  /** The purse as it was when the order left; null when none is under way. The new balance can land before the look does. */
  const [spentFrom, setSpentFrom] = useState<number | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const price = skinGemPrice(itemId);
  if (price === null) return null;
  const busy = spentFrom !== null;
  const gems = spentFrom ?? purse.gems;
  const missing = price - gems;
  const short = t('skins.gemShort', { count: missing, amount: full(missing) });
  const cost = <CostLine cost={costOf('GEMS', price)} held={costOf('GEMS', gems)} />;
  const buy = async (): Promise<void> => {
    if (busy || missing > 0) return;
    setSpentFrom(purse.gems);
    setFailure(null);
    try {
      await purse.buy(itemId, price);
      playSound('confirm');
      haptic('commit');
    } catch (reason) {
      // No answer at all: the order may have been paid, and the shelf is being read again to show it.
      setFailure(reason instanceof ApiError ? describeError(reason) : t('errors.unreachable'));
    }
    setSpentFrom(null);
    setAsking(false);
  };
  return <>
    {missing > 0
      ? <GameButton wide cost={cost} detail={short} spoken={`${short} · ${t('skins.gemGet')}`} onPress={purse.onGems}>{t('skins.gemGet')}</GameButton>
      : <GameButton wide cost={cost} pending={busy} onPress={() => { setAsking(true); }}>{t('skins.gemBuy')}</GameButton>}
    {failure !== null && <Banner tone="warn" role="alert" title={failure} />}
    {/* It closes while an order is under way too: an answer that never comes must not hold the screen. The press stays busy. */}
    {asking && createPortal(
      <Dialog ribbon={t(itemId === 'bundle' ? 'skins.bundleTitle' : cosmeticCopy(itemId).nameKey)} onBack={() => { setAsking(false); }} actions={<>
        <GameButton tone="action" wide heavy pending={busy} disabledReason={missing > 0 ? t('base2.refuse.NOT_ENOUGH_GEMS') : null} cost={cost} onPress={() => { void buy(); }}>{t('skins.gemBuy')}</GameButton>
        <GameButton tone="ghost" wide onPress={() => { setAsking(false); }}>{t('base2.place.cancel')}</GameButton>
      </>}>
        <div className="grid gap-2 text-center">
          <p className="m-0">{t('skins.gemAsk', { price: full(price) })}</p>
          {missing <= 0 && <p className="gk-sub m-0">{t('skins.gemLeft', { left: full(-missing) })}</p>}
        </div>
      </Dialog>,
      document.body,
    )}
  </>;
}
