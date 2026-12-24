import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { GameButton, Glyph } from '../game-ui/index.js';
import { lookAccent, lookCutout } from '../ui/lookArt.js';
import { SKIN_COLLECTIONS } from '../ui/skinCatalog.js';
import type { Till } from './shopTill.js';

const SET = SKIN_COLLECTIONS.elemental.ids;

/** THE FOUR TOGETHER, set against the four apart — only to a player who owns none. Bought here, it says so where it stood. */
export function SetOffer({ till, owned, onOpenInventory }: { till: Till; owned: readonly string[]; onOpenInventory: () => void }) {
  const { t } = useTranslation();
  const mine = SET.filter((id) => owned.includes(id)).length;
  const [offered, setOffered] = useState(mine === 0);
  if (mine === 0 && !offered) setOffered(true);
  const won = offered && mine === SET.length;
  if (mine > 0 && !won) return null;
  return (
    <section aria-label={t('skins.bundleTitle')} className="gk-cut gk-shop__bundle">
      <span aria-hidden className="gk-shop__fan">
        {SET.map((id) => <span key={id} style={{ '--look': lookAccent(id) } as CSSProperties}><img src={lookCutout(id)} alt="" loading="lazy" decoding="async" draggable={false} /></span>)}
      </span>
      <div className="gk-shop__bundlehead">
        <p className="gk-display gk-shop__bundletitle">{t('skins.bundleTitle')}</p>
        {won ? <p role="status" className="gk-display gk-shop__save" data-won=""><Glyph id="check" />{t('skins.owned')}</p> : <>
          <p className="gk-shop__bundleprice">
            {till.apart && <s className="gk-num" aria-label={t('skins.bundleWas', { price: till.apart.price })}>{till.apart.price}</s>}
            <span className="gk-display gk-num">{till.money('bundle') ?? '—'}</span>
          </p>
          {till.apart && <span className="gk-display gk-num gk-shop__save">{t('skins.bundleSave', { pct: till.apart.saving })}</span>}
        </>}
      </div>
      {won ? <GameButton tone="self" wide glyph="check" onPress={onOpenInventory}>{t('skins.wearIt')}</GameButton> : till.presses('bundle')}
    </section>
  );
}
