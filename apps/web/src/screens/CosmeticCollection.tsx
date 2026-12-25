import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cosmeticsInCategory, type CosmeticCategory, type CosmeticDefinition, type CosmeticEquipment, type CosmeticId, type MobileHullId } from '@astera/rules';
import { capabilities } from '../platform/runtime.js';
import { Banner, EmptyState, GameButton, Glyph, artIconSrc } from '../game-ui/index.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { COSMETIC_SCOPE } from '../ui/cosmeticCopy.js';
import { roomTile } from '../ui/shopWindow.js';
import { CATEGORY_ART } from './CosmeticCategories.js';
import { LookStage } from './LookStage.js';
import { LookTile } from './LookTile.js';

/** WHAT THE COMMANDER HAS OF ONE KIND, before the locker wall: the look chosen on the stage, the press that wears it, the rest below. */
export function CosmeticCollection({ category, owned, equipment, onOpenShop, onEquip, busy = false, error, canEquipFlag = true }: {
  category: CosmeticCategory;
  owned: readonly string[];
  equipment: CosmeticEquipment;
  onOpenShop: () => void;
  onEquip?: ((category: CosmeticCategory, id: CosmeticId | null, hull?: MobileHullId) => void) | undefined;
  canEquipFlag?: boolean;
  busy?: boolean | undefined;
  error?: string | undefined;
}) {
  const { t } = useTranslation();
  const items = cosmeticsInCategory(category).filter((item) => item.free || owned.includes(item.id));
  const worn = (item: CosmeticDefinition): boolean => item.category === 'SHIP'
    ? Boolean(item.hull && equipment.SHIP?.[item.hull] === item.id) : equipment[item.category] === item.id;
  const [selection, setSelection] = useState<CosmeticId | undefined>(items.find(worn)?.id);
  const selected = items.find((item) => item.id === selection) ?? items[0];
  const equipped = selected ? worn(selected) : false;
  // A look that lands on the one being looked at is heard and felt: the confirmation is the shelf itself.
  const was = useRef({ id: selected?.id, equipped });
  useEffect(() => {
    if (was.current.id === selected?.id && !was.current.equipped && equipped) {
      playSound('confirm');
      haptic('commit');
    }
    was.current = { id: selected?.id, equipped };
  }, [selected?.id, equipped]);
  if (!selected) return <section className="gk-shop__body">
    <EmptyState
      art={artIconSrc(CATEGORY_ART[category])}
      title={t('skins.categoryEmpty')}
      body={t('skins.categoryEmptyHint')}
      action={capabilities().shopAvailable ? <GameButton tone="action" onPress={onOpenShop}>{t('skins.openShop')}</GameButton> : undefined}
    />
  </section>;
  const canRestore = selected.category === 'SHIP' ? Boolean(selected.hull && equipment.SHIP?.[selected.hull]) : Boolean(equipment[selected.category]);
  const locked = !onEquip || (category === 'FLAG' && !canEquipFlag);
  const equip = (id: CosmeticId | null) => {
    if (selected.hull) onEquip?.(category, id, selected.hull);
    else onEquip?.(category, id);
  };
  return <section className="gk-shop">
    <LookStage id={selected.id} room="locker" />
    <div className="gk-shop__body">
      <div className="gk-shop__pay">
        <GameButton tone="action" glyph={equipped ? 'check' : undefined} pending={busy}
          disabledReason={equipped ? t('skins.equipped') : busy || locked ? t('skins.equip') : null} onPress={() => { equip(selected.id); }}>
          {t('skins.equip')}
        </GameButton>
        <GameButton disabledReason={busy || !canRestore || locked ? t('skins.restoreDefault') : null} onPress={() => { equip(null); }}>{t('skins.restoreDefault')}</GameButton>
      </div>
      {category === 'FLAG' && !canEquipFlag && <p className="gk-note gk-shop__lock"><Glyph id="lock" />{t('skins.flagLeaderOnly')}</p>}
      {error !== undefined && <Banner tone="warn" role="alert" title={error} />}
      <p className="gk-note">{t(COSMETIC_SCOPE[category])}</p>
      <div className="gk-shop__cards">
        {items.map((item, i) => <LookTile key={item.id} id={item.id} size={roomTile(category, i, items.length)} chosen={item.id === selected.id} onPick={() => { setSelection(item.id); }}
          standing={t(worn(item) ? 'skins.equipped' : item.free ? 'skins.included' : 'skins.owned')} />)}
      </div>
    </div>
  </section>;
}
