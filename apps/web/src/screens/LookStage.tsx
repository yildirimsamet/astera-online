import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cosmeticById, isPlanetCosmetic, type CosmeticId, type PlanetSkinStatus } from '@astera/rules';
import { Glyph } from '../game-ui/index.js';
import { hullLabel } from '../i18n/names.js';
import { cosmeticCopy } from '../ui/cosmeticCopy.js';
import { lookAccent } from '../ui/lookArt.js';
import { CosmeticPreview } from './CosmeticPreview.jsx';
import { SkinPreview } from './SkinPreview.jsx';

/**
 * THE SHOWROOM (owner 2026-12-24): the look itself, live and turned by the thumb, over the deck of a hangar whose lamps
 * burn in its colour. The shop and the inventory show a look on the same stage; `room` says which wall stands behind it.
 */
export function LookStage({ id, status = 'NORMAL', room = 'showroom', won = false, children }: {
  id: CosmeticId;
  status?: PlanetSkinStatus;
  room?: 'showroom' | 'locker';
  /** It has just become the commander's: the seal comes down on it. */
  won?: boolean;
  /** Small presses that belong to the model, in the stage's corner. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const item = cosmeticById(id);
  if (!item) return null;
  return (
    <section aria-label={t('skins.inspect')} className="gk-lookstage" data-room={room} {...(won ? { 'data-won': '' } : {})}
      style={{ '--look': lookAccent(id) } as CSSProperties}>
      <span aria-hidden className="gk-lookstage__wall" />
      <div key={id} className="gk-lookstage__model">
        {isPlanetCosmetic(id) ? <SkinPreview skinId={id} status={status} className="h-full" /> : <CosmeticPreview id={id} />}
      </div>
      <div className="gk-lookstage__name">
        <span className="gk-label">{t(`skins.category${item.category}`)}{item.hull && <> · {t('skins.shipFits', { hull: hullLabel(item.hull) })}</>}</span>
        <h2 className="gk-display gk-outlined">{t(cosmeticCopy(id).nameKey)}</h2>
      </div>
      <p className="gk-note gk-lookstage__drag"><Glyph id="refresh" />{t('skins.dragHint')}</p>
      {children !== undefined && <div className="gk-lookstage__tools">{children}</div>}
      {won && <p role="status" className="gk-display gk-lookstage__seal"><Glyph id="check" />{t('skins.owned')}</p>}
    </section>
  );
}
