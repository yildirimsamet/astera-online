import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BaseDoc, BaseItemType } from '@astera/rules/base2d';
import { CostLine, GameTabs, ShopTile, TileGrid } from '../game-ui/index.js';
import { countdown } from '../lib/time.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { costOf } from './cost.js';
import { SHOP_TABS, shopEntries, type ShopTab } from './shopModel.js';

/**
 * THE BASE SHOP (notebook §10.7, step 4.4c; CoC). Four shelves; each thing shows its picture, how
 * many stand of how many, and its price. One that cannot be bought now says the Command Center
 * level that allows it. Choosing one closes the shop and puts its ghost on the base.
 */
const TABS = Object.keys(SHOP_TABS).filter((k): k is ShopTab => k in SHOP_TABS);

export function ShopSheet({ doc, held, onChoose, onClose }: {
  doc: BaseDoc;
  held: { alloy: number; crystal: number; deuterium: number; gem: number };
  onChoose: (type: BaseItemType) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<ShopTab>('RESOURCES');
  return (
    <Sheet kit={{ tone: 'self' }} title={t('base2.shop.title')} detents={['fit']} placement="page" onClose={onClose}>
      <div className="grid gap-3">
        <GameTabs label={t('base2.shop.title')} value={tab} onChange={setTab}
          tabs={TABS.map((id) => ({ id, label: t(`base2.shop.tabs.${id}`) }))} />
        <TileGrid>
          {shopEntries(doc, tab).map((e) => {
            const locked = e.built < e.limit ? null
              : e.unlockKm === null ? t('base2.shop.allBuilt') : t('base2.shop.needsKm', { km: e.unlockKm });
            return (
              <ShopTile key={e.type} tile={e.type} art={`/assets/v2base/icons/${e.type}.webp`} name={t(`base2.items.${e.type}`)}
                count={`${String(e.built)}/${String(e.limit)}`} locked={locked} onPress={() => { onChoose(e.type); }}
                cost={<CostLine cost={costOf(e.resource, e.cost)} held={held} {...(e.seconds > 0 ? { time: <span className="gk-num">{countdown(e.seconds * 1000)}</span> } : {})} />} />
            );
          })}
        </TileGrid>
      </div>
    </Sheet>
  );
}
