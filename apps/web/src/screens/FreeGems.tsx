import { useTranslation } from 'react-i18next';
import { AD_PLACEMENTS, AD_SHOP_GEMS_REWARD } from '@astera/rules';
import { GameButton, Glyph, ShopTile } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { nativeAds } from '../platform/ads.js';
import { useAdSlot } from '../ui/AdButton.js';
import { V2_ART } from '../ui/assets.js';

/**
 * THE DAY'S FREE GEMS (owner 2026-12-19, 2026-12-22, 2026-12-23): 3 gems for an ad, three a day. They stand in two places, first
 * on the gem shelf and in a row of their own on the rewards page, and count the rights left ("2/3"). Spent, they stay
 * where they are and say when the next one opens. A device without ads sees neither.
 */
const PER_DAY = AD_PLACEMENTS['v2.shop_gems'].perDay;

function useFreeGems() {
  const { t } = useTranslation();
  const slot = useAdSlot('v2.shop_gems');
  const reward = t('ads.shopGemsReward', { gems: full(AD_SHOP_GEMS_REWARD) });
  return { slot, reward, count: `${full(slot.left)}/${full(PER_DAY)}`, spoken: t('ads.watchFor', { reward, left: slot.left }) };
}

export function FreeGemsTile() {
  return nativeAds.available() ? <Tile /> : null;
}

function Tile() {
  const { t } = useTranslation();
  const { slot, count, spoken } = useFreeGems();
  if (!slot.offered) return null;
  return (
    <ShopTile tile="free-gems" family="gem" scene art="/assets/v2base/ui/gems/gems-80.webp" name={t('ads.freeGems')}
      facts={[
        { art: V2_ART.gem, label: t('skins.gemsTab'), value: full(AD_SHOP_GEMS_REWARD) },
        { glyph: 'play', label: t('ads.leftToday'), value: count, short: t('ads.leftShort') },
      ]}
      cost={<span className="gk-num gk-cost__free"><Glyph id="play" className="gk-glyph gk-cost__play" />{slot.busy ? '…' : t('ads.free')}</span>}
      costLabel={spoken} locked={slot.wait} onPress={slot.start} />
  );
}

export function FreeGemsRow() {
  return nativeAds.available() ? <Row /> : null;
}

function Row() {
  const { t } = useTranslation();
  const { slot, reward, count, spoken } = useFreeGems();
  if (!slot.offered) return null;
  return (
    <article className="gk-cut gk-reward gk-freegems" aria-label={t('ads.freeGems')}>
      <div className="gk-reward__head">
        <span className="gk-reward__mark"><img src={V2_ART.gem} alt="" draggable={false} /></span>
        <div className="gk-reward__words">
          <div className="gk-reward__titleline">
            <h3 className="gk-reward__name gk-display">{t('ads.freeGems')}</h3>
            <span className="gk-reward__standing gk-num" {...(slot.left > 0 ? { 'data-on': '' } : {})} title={t('ads.leftToday')}>{count} {t('ads.leftShort')}</span>
          </div>
          <p className="gk-reward__tag">{t('ads.freeGemsHow', { gems: AD_SHOP_GEMS_REWARD })}</p>
        </div>
      </div>
      <GameButton tone="self" size="sm" glyph="play" wide pending={slot.busy} disabledReason={slot.wait} spoken={spoken} onPress={slot.start}>
        {reward}
      </GameButton>
    </article>
  );
}
