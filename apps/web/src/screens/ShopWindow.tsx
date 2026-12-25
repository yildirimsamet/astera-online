import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { cosmeticById, type CosmeticCategory, type CosmeticId } from '@astera/rules';
import { Glyph } from '../game-ui/index.js';
import { hullLabel } from '../i18n/names.js';
import { full } from '../lib/format.js';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { V2_ART } from '../ui/assets.js';
import { cosmeticCopy } from '../ui/cosmeticCopy.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { lookAccent, lookCutout } from '../ui/lookArt.js';
import { headliners, shopWindow } from '../ui/shopWindow.js';
import { LookTile } from './LookTile.js';
import { SetOffer } from './SetOffer.js';
import type { Till } from './shopTill.js';

/** How long a headline look stands before the next one comes, until a thumb takes the strip over. */
const HEADLINE_MS = 5200;

/**
 * THE SHOP WINDOW (owner 2026-12-24: "gösterişli, cezbedici olmalı"): what the shop opens on. The most striking looks pass
 * over the hangar deck one by one, then every kind has its own shelf, laid out in its own way; a press on any of them opens
 * it on the stage of its room.
 */
export function ShopWindow({ owned, till, onOpen, onRoom, onOpenInventory }: {
  owned: readonly string[];
  till: Till;
  onOpen: (id: CosmeticId) => void;
  onRoom: (category: CosmeticCategory) => void;
  onOpenInventory: () => void;
}) {
  const { t } = useTranslation();
  const heads = headliners(owned);
  return (
    <div className="gk-shopwindow">
      {heads.length > 0 && <Headlines key={heads.join()} looks={heads} till={till} onOpen={onOpen} />}
      <div className="gk-shopwindow__shelves">
        <SetOffer till={till} owned={owned} onOpenInventory={onOpenInventory} />
        {shopWindow(owned).map(({ category, total, tiles }) => (
          <section key={category} aria-label={t(`skins.category${category}`)} className="gk-shopwindow__shelf">
            <header className="gk-shopwindow__head">
              <h3 className="gk-display">{t(`skins.category${category}`)}</h3>
              {total > tiles.length && <SeeAll category={category} total={total} onPress={() => { onRoom(category); }} />}
            </header>
            <div className="gk-shop__cards">
              {tiles.map(({ id, size }) => (
                <LookTile key={id} id={id} size={size} price={till.money(id)} gems={till.gems(id)} standing={owned.includes(id) ? t('skins.owned') : undefined} onPick={() => { onOpen(id); }} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function SeeAll({ category, total, onPress }: { category: CosmeticCategory; total: number; onPress: () => void }) {
  const { t } = useTranslation();
  const own = useOwnPress(() => { playSound('tab'); haptic('tap'); onPress(); });
  return (
    <button type="button" {...OWN_SOUND} className="gk-shopwindow__all" aria-label={`${t('skins.seeAll', { count: total })} · ${t(`skins.category${category}`)}`} onPointerDown={own.onPointerDown} onClick={own.onClick}>
      {t('skins.seeAll', { count: total })}<Glyph id="next" />
    </button>
  );
}

function Headlines({ looks, till, onOpen }: { looks: readonly CosmeticId[]; till: Till; onOpen: (id: CosmeticId) => void }) {
  const { t } = useTranslation();
  const strip = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held || looks.length < 2) return undefined;
    // It keeps asking: a turn that came due while the app was away is taken once it is back.
    const timer = window.setInterval(() => {
      const el = strip.current;
      if (el && 'scrollTo' in el && !document.hidden) el.scrollTo({ left: ((at + 1) % looks.length) * el.clientWidth, behavior: 'smooth' });
    }, HEADLINE_MS);
    return () => { window.clearInterval(timer); };
  }, [at, held, looks.length]);
  return (
    <section aria-label={t('skins.showcase')} className="gk-headlines">
      <div ref={strip} className="gk-headlines__strip" onPointerDown={() => { setHeld(true); }}
        onScroll={(event) => { const el = event.currentTarget; if (el.clientWidth > 0) setAt(Math.round(el.scrollLeft / el.clientWidth)); }}>
        {looks.map((id, i) => <Headline key={id} id={id} on={i === at} eager={i === 0} till={till} onOpen={() => { onOpen(id); }} />)}
      </div>
      <span aria-hidden className="gk-headlines__marks">
        {looks.map((id, i) => <i key={id} {...(i === at ? { 'data-on': '' } : {})} {...(held ? { 'data-held': '' } : {})} style={{ '--look': lookAccent(id) } as CSSProperties} />)}
      </span>
    </section>
  );
}

function Headline({ id, on, eager, till, onOpen }: { id: CosmeticId; on: boolean; eager: boolean; till: Till; onOpen: () => void }) {
  const { t } = useTranslation();
  const own = useOwnPress(() => { playSound('tap'); haptic('tap'); onOpen(); });
  const item = cosmeticById(id);
  if (!item) return null;
  const price = till.money(id);
  const gems = till.gems(id);
  return (
    <button type="button" {...OWN_SOUND} className="gk-headline" data-kind={item.category} {...(on ? { 'data-on': '' } : {})} style={{ '--look': lookAccent(id) } as CSSProperties}
      onPointerDown={own.onPointerDown} onClick={own.onClick}>
      <span aria-hidden className="gk-lookstage__wall" />
      <span aria-hidden className="gk-headline__stand"><img src={lookCutout(id)} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} /></span>
      <span className="gk-headline__words">
        <span className="gk-label">{t(`skins.category${item.category}`)}{item.hull && <> · {t('skins.shipFits', { hull: hullLabel(item.hull) })}</>}</span>
        <span className="gk-display gk-outlined gk-headline__name">{t(cosmeticCopy(id).nameKey)}</span>
        <span className="gk-headline__story">{t(cosmeticCopy(id).storyKey)}</span>
      </span>
      <span className="gk-headline__go">
        {price !== undefined && <span className="gk-num">{price}</span>}
        {gems !== undefined && <span className="gk-num gk-shop__cardgems"><img src={V2_ART.gem} alt="" draggable={false} />{full(gems)}</span>}
        <Glyph id="next" />
      </span>
    </button>
  );
}
