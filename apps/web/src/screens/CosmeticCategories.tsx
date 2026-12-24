import { useTranslation } from 'react-i18next';
import { cosmeticCategoriesFor, type CosmeticCategory } from '@astera/rules';
import { artIconSrc, type ArtIconId } from '../game-ui/index.js';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';

/** Where the shop stands: its window, or the room of one kind of look. */
export type ShopPlace = CosmeticCategory | 'WINDOW';

/** Each kind's painting: the same art the menu's tiles wear for it. */
export const CATEGORY_ART: Readonly<Record<ShopPlace, ArtIconId>> = {
  WINDOW: 'menu-shop', PLANET: 'cos-planet', RING: 'cos-ring', SHIP: 'cos-ship', PROBE: 'cos-probe', MINER: 'cos-miner', ENGINE: 'cos-engine', FLAG: 'cos-flag',
};

/**
 * THE KINDS OF LOOK, ALL IN SIGHT (owner 2026-12-24: the strip of chips ran off the phone's edge): one rail of paintings
 * with a short name each, the open one lit, and it stays at the top while its room is scrolled. The shop's rail starts with
 * its window; the inventory's holds only the kinds the commander has something of.
 */
export function CosmeticCategories({ active, onChange, owned }: { active: ShopPlace; onChange: (place: ShopPlace) => void; owned?: readonly string[] }) {
  const { t } = useTranslation();
  const places: readonly ShopPlace[] = [...(owned === undefined ? ['WINDOW' as const] : []), ...cosmeticCategoriesFor(owned)];
  return <nav aria-label={t('skins.categories')} className="gk-shoprail">
    {places.map((place) => <Place key={place} place={place} on={active === place} onPress={() => { onChange(place); }} />)}
  </nav>;
}

function Place({ place, on, onPress }: { place: ShopPlace; on: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const own = useOwnPress(() => { playSound('tab'); haptic('tap'); onPress(); });
  return <button type="button" {...OWN_SOUND} aria-pressed={on} aria-label={place === 'WINDOW' ? t('skins.showcase') : t(`skins.category${place}`)} className="gk-shoprail__place" onPointerDown={own.onPointerDown} onClick={own.onClick}>
    <img src={artIconSrc(CATEGORY_ART[place])} alt="" draggable={false} />
    <span>{place === 'WINDOW' ? t('skins.showcase') : t(`skins.short${place}`)}</span>
  </button>;
}
