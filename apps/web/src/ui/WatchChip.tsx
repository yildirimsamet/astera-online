import { useTranslation } from 'react-i18next';
import { RoundButton, artIconSrc } from '../game-ui/index.js';
import { nativeAds } from '../platform/ads.js';
import { useWatchOffers } from './watchOffers.js';

/** A commander still raising the Command Center for the first time has a game to learn, not an ad to watch. */
const FROM_KM = 2;

/**
 * THE ADS' OWN KEY BESIDE THE GIFT (owner 2026-12-31: seen, never pushed). It counts the rewards an ad pays this moment, in
 * teal and not in the red of news, swings once when one opens again, and leads to their shelf: it never plays an ad itself.
 * Through a short wait it stays without a count; once the day's ads are spent it leaves the HUD until they open again.
 */
export function WatchChip({ onOpen }: { onOpen: () => void }) {
  return nativeAds.available() ? <Key onOpen={onOpen} /> : null;
}

function Key({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const { open, spent, km } = useWatchOffers();
  if (spent || km < FROM_KM) return null;
  return <RoundButton art={artIconSrc('ad-reward')} calm count={open} label={open > 0 ? `${t('ads.shelf')} · ${t('ads.openNow', { count: open })}` : t('ads.shelf')} onPress={onOpen} />;
}
