import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cosmeticById, isPlanetCosmetic, type CosmeticCategory, type CosmeticEquipment, type CosmeticId, type PlanetSkinStatus } from '@astera/rules';
import { Choices, GameButton, Glyph, SectionTag, type GlyphId } from '../game-ui/index.js';
import { COSMETIC_SCOPE, cosmeticCopy } from '../ui/cosmeticCopy.js';
import { roomTile, shopShelf } from '../ui/shopWindow.js';
import { SHOP_COLLECTIONS, hasRecoveryLook } from '../ui/skinCatalog.js';
import { LookStage } from './LookStage.js';
import { LookTile } from './LookTile.js';
import { SetOffer } from './SetOffer.js';
import type { Till } from './shopTill.js';

/** It opens on something to buy, where there is anything left to buy. */
export const firstToBuy = (category: CosmeticCategory, owned: readonly string[]): CosmeticId | undefined => {
  const shelf = shopShelf(category, owned);
  return (shelf.find((item) => !item.free && !owned.includes(item.id)) ?? shelf[0])?.id;
};

/**
 * ONE KIND OF LOOK, ON ITS STAGE (owner 2026-12-24): the look live over the hangar deck, the presses that buy it right under
 * it, and the rest of its kind on the shelf below; a press on one brings it to the stage. Every claim is true of the game,
 * with no invented counts and no invented scarcity.
 */
export function ShopRoom({ category, selected, owned, equipment, till, commander, note, onSelect, onTry, onOpenInventory }: {
  category: CosmeticCategory;
  selected: CosmeticId;
  owned: readonly string[];
  equipment: CosmeticEquipment;
  till: Till;
  commander: string;
  /** Said under the shelf: how the purchase is delivered, or that sales have not opened; nothing while prices are unknown. */
  note: 'trust' | 'trustSoon' | null;
  onSelect: (id: CosmeticId) => void;
  onTry?: ((id: CosmeticId) => void) | undefined;
  onOpenInventory: () => void;
}) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<PlanetSkinStatus>('NORMAL');
  const planet = isPlanetCosmetic(selected);
  const recovers = hasRecoveryLook(selected);
  const mine = owned.includes(selected) || cosmeticById(selected)?.free === true;
  // A look bought while it stands on the stage is sealed there.
  const [was, setWas] = useState({ id: selected, mine });
  const [won, setWon] = useState(false);
  if (was.id !== selected || was.mine !== mine) {
    setWon(was.id === selected && mine && !was.mine);
    setWas({ id: selected, mine });
  }
  const worn = (id: CosmeticId): boolean => {
    const item = cosmeticById(id);
    if (!item) return false;
    return item.category === 'SHIP' ? Boolean(item.hull && equipment.SHIP?.[item.hull] === id) : equipment[item.category] === id;
  };
  const standing = (id: CosmeticId): string | undefined =>
    worn(id) ? t('skins.equipped') : cosmeticById(id)?.free ? t('skins.included') : owned.includes(id) ? t('skins.owned') : undefined;
  const cards = (ids: readonly CosmeticId[]) => (
    <div className="gk-shop__cards">
      {ids.map((id, i) => <LookTile key={id} id={id} size={roomTile(category, i, ids.length)} chosen={id === selected}
        price={till.money(id)} gems={till.gems(id)} standing={standing(id)} onPick={() => { onSelect(id); }} />)}
    </div>
  );
  const shelf = shopShelf(category, owned).map((item) => item.id);
  const collections = SHOP_COLLECTIONS[category];
  const facts: readonly (readonly [GlyphId, string])[] = [
    ...(planet ? [['eye', t('skins.valueSeen')], ['star', t('skins.valueYours')], ...(recovers ? [['shield', t('skins.valueLooks')]] as const : [])] as const
      : [['eye', t(COSMETIC_SCOPE[category])], ['star', t('skins.valueYours')]] as const),
    ['help', t('skins.cosmeticOnly')],
    ...(note === null ? [] : [['lock', t(`skins.${note}`, { commander })] as const]),
  ];
  return (
    <div className="gk-shop">
      <LookStage id={selected} status={recovers ? status : 'NORMAL'} won={won}>
        {onTry && (planet || category === 'RING') && <GameButton tone="self" size="sm" className="gk-btn--compact" glyph="eye" onPress={() => { onTry(selected); }}>{t('skins.tryOnWorld')}</GameButton>}
      </LookStage>
      <div className="gk-shop__body">
        <section aria-label={t('skins.priceTitle')} className="gk-cut gk-shop__price">
          {mine ? <GameButton tone="self" wide glyph="check" onPress={onOpenInventory}>{t(planet ? 'skins.wearIt' : 'menu.skinsInventoryLabel')}</GameButton> : till.presses(selected)}
          <p className="gk-note">{t(mine ? 'skins.ownedNote' : 'skins.oneTime')}</p>
        </section>
        <p className="gk-copy">{t(cosmeticCopy(selected).storyKey)}</p>
        {recovers && <Choices label={t('skins.inspect')} value={status} onChange={setStatus}
          options={[{ id: 'NORMAL', label: t('skins.normal') }, { id: 'RECOVERY_SHIELD', label: t('skins.recovery') }]} />}
        {collections ? collections.map(({ id, nameKey, ids: all }) => {
          const ids = all.filter((look) => shelf.includes(look));
          const title = t(nameKey);
          return (
            <section key={id} aria-label={title} className="gk-shop__collection">
              <SectionTag aside={<span className="gk-num">{ids.filter((look) => owned.includes(look)).length}/{ids.length} {t('skins.collected')}</span>}>{title}</SectionTag>
              {cards(ids)}
              {category === 'PLANET' && id === 'elemental' && <SetOffer till={till} owned={owned} onOpenInventory={onOpenInventory} />}
            </section>
          );
        }) : shelf.length > 1 && cards(shelf)}
        <ul className="gk-shop__values">{facts.map(([glyph, text]) => <li key={glyph}><Glyph id={glyph} /><span>{text}</span></li>)}</ul>
      </div>
    </div>
  );
}
