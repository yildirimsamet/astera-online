import { useTranslation } from 'react-i18next';
import { AD_PLACEMENTS, AD_SHOP_GEMS_REWARD } from '@astera/rules';
import { Glyph, ShopTile } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { nativeAds } from '../platform/ads.js';
import { useAdSlot } from '../ui/AdButton.js';
import { V2_ART } from '../ui/assets.js';

/**
 * THE DAY'S FREE GEMS ON THE GEM SHELF (owner 2026-12-19, 2026-12-31): 5 gems for an ad, three a day, first on the shelf, with
 * the rights left ("2/3"). Spent, the card stays where it is and says when the next one opens. A device without ads does not
 * see it. The rewards page has its own card for them (`WatchShelf.tsx`).
 */
const PER_DAY = AD_PLACEMENTS['v2.shop_gems'].perDay;

export function FreeGemsTile() {
  return nativeAds.available() ? <Tile /> : null;
}

function Tile() {
  const { t } = useTranslation();
  const slot = useAdSlot('v2.shop_gems');
  if (!slot.offered) return null;
  return (
    <ShopTile tile="free-gems" family="gem" scene art="/assets/v2base/ui/gems/gems-80.webp" name={t('ads.freeGems')}
      facts={[
        { art: V2_ART.gem, label: t('skins.gemsTab'), value: full(AD_SHOP_GEMS_REWARD) },
        { glyph: 'play', label: t('ads.leftToday'), value: `${full(slot.left)}/${full(PER_DAY)}`, short: t('ads.leftShort') },
      ]}
      cost={<span className="gk-num gk-cost__free"><Glyph id="play" className="gk-glyph gk-cost__play" />{slot.busy ? '…' : t('ads.free')}</span>}
      costLabel={t('ads.watchFor', { reward: t('ads.shopGemsReward', { gems: full(AD_SHOP_GEMS_REWARD) }), left: slot.left })} locked={slot.wait} onPress={slot.start} />
  );
}
