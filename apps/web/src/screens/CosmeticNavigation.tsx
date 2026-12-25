import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { GameTabs } from '../game-ui/index.js';
import { V2_ART } from '../ui/assets.js';
import { capabilities } from '../platform/runtime.js';

/** The shop's rooms on one row of tabs, above their categories: the looks, the gems where they are sold, the inventory (G-12). */
export function CosmeticNavigation({ active, onShop, onGems, onInventory }: {
  active: 'shop' | 'gems' | 'inventory';
  onShop: () => void;
  onGems?: (() => void) | undefined;
  onInventory: () => void;
}) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const showShop = capabilities().shopAvailable;
  useEffect(() => {
    if (!showShop) return;
    root.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
  }, [active, showShop]);
  if (!showShop) return null;
  return (
    <div ref={root} data-cosmetic-navigation className="gk-shopnav">
      <GameTabs
        label={t('skins.collection')}
        tabs={[
          { id: 'shop' as const, label: t(onGems ? 'skins.looksTab' : 'menu.skinsShopLabel') },
          ...(onGems ? [{ id: 'gems' as const, label: t('skins.gemsTab'), art: <span aria-hidden className="gk-shopnav__gem"><img src={V2_ART.gem} alt="" draggable={false} /></span> }] : []),
          { id: 'inventory' as const, label: t('menu.skinsInventoryLabel') },
        ]}
        value={active}
        onChange={(id) => { (id === 'shop' ? onShop : id === 'gems' ? onGems : onInventory)?.(); }}
      />
    </div>
  );
}
