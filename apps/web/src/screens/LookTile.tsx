import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { cosmeticById, type CosmeticId } from '@astera/rules';
import { Glyph } from '../game-ui/index.js';
import { hullLabel } from '../i18n/names.js';
import { full } from '../lib/format.js';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { V2_ART } from '../ui/assets.js';
import { cosmeticCopy } from '../ui/cosmeticCopy.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { lookAccent, lookCutout } from '../ui/lookArt.js';
import type { TileSize } from '../ui/shopWindow.js';

/**
 * ONE LOOK ON A SHELF (owner 2026-12-24): the thing itself, cut out of its 3D model, standing in a bay lit in its own colour,
 * over its name and one strip that says what it costs or that it is yours.
 */
export function LookTile({ id, size = 'third', chosen, price, gems, standing, onPick }: {
  id: CosmeticId;
  size?: TileSize;
  /** On the stage now; left out where a press opens another page. */
  chosen?: boolean;
  /** Its price in money, as the reader pays it. */
  price?: string | undefined;
  /** Its price in gems. */
  gems?: number | undefined;
  /** Said in place of a price: owned, worn, included. */
  standing?: string | undefined;
  onPick: () => void;
}) {
  const { t } = useTranslation();
  const own = useOwnPress(() => { playSound('tap'); haptic('tap'); onPick(); });
  const item = cosmeticById(id);
  const name = t(cosmeticCopy(id).nameKey);
  const fits = item?.hull && t('skins.shipFits', { hull: hullLabel(item.hull) });
  const spoken = [name, fits, standing ?? price, standing === undefined && gems !== undefined ? t('skins.gemPrice', { amount: full(gems) }) : undefined];
  return (
    <button type="button" {...OWN_SOUND} {...(chosen === undefined ? {} : { 'aria-pressed': chosen })} aria-label={spoken.filter(Boolean).join(' · ')}
      className="gk-shop__card" data-size={size} data-kind={item?.category} style={{ '--look': lookAccent(id) } as CSSProperties}
      onPointerDown={own.onPointerDown} onClick={own.onClick}>
      <span className="gk-shop__bay"><img src={lookCutout(id)} alt="" loading="lazy" decoding="async" draggable={false} /></span>
      <span className="gk-shop__cardname">{name}</span>
      {fits && <span className="gk-shop__cardfits">{fits}</span>}
      <span className="gk-shop__cardfoot" {...(standing === undefined ? {} : { 'data-standing': '' })}>
        {standing !== undefined ? <span className="gk-shop__standing">{standing}</span> : <>
          {price !== undefined && <span className="gk-num gk-shop__cardprice">{price}</span>}
          {gems !== undefined && <span className="gk-num gk-shop__cardgems"><img src={V2_ART.gem} alt="" draggable={false} />{full(gems)}</span>}
          {price === undefined && gems === undefined && <Glyph id="eye" />}
        </>}
      </span>
    </button>
  );
}
