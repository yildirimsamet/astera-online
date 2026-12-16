import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BaseDoc, BaseItemType } from '@astera/rules/base2d';
import { CostLine, GameTabs, ShopTile, type ShopFamily } from '../game-ui/index.js';
import { cardClock } from '../lib/time.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { modelArt } from './art.js';
import { costOf } from './cost.js';
import { InfoSheet } from './InfoSheet.js';
import { tileFacts } from './infoModel.js';
import { SHOP_TABS, shopEntries, type ShopTab } from './shopModel.js';

/**
 * THE BASE SHOP (notebook §10.7, step 4.4c; CoC). Four shelves; each thing shows its picture, how
 * many stand of how many, and its price. One that cannot be bought now says the Command Center
 * level that allows it. Choosing one closes the shop and puts its ghost on the base.
 */
const TABS = Object.keys(SHOP_TABS).filter((k): k is ShopTab => k in SHOP_TABS);
/** Each shelf's colour on its cards' floor line. */
const FAMILY: Readonly<Record<ShopTab, ShopFamily>> = { RESOURCES: 'resource', DEFENSE: 'defense', ARMY: 'army', TRAPS: 'trap' };

export function ShopSheet({ doc, held, tab: shelf = 'RESOURCES', onChoose, onClose }: {
  doc: BaseDoc;
  held: { alloy: number; crystal: number; deuterium: number; gem: number };
  /** The shelf it opens on. */
  tab?: ShopTab;
  onChoose: (type: BaseItemType) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<ShopTab>(shelf);
  const [about, setAbout] = useState<BaseItemType | null>(null);
  if (about) return <InfoSheet type={about} level={1} {...(doc.tree ? { tree: doc.tree } : {})} onClose={() => { setAbout(null); }} />;
  return (
    <Sheet kit={{ tone: 'self' }} title={t('base2.shop.title')} detents={['fit']} placement="page" onClose={onClose}>
      <div className="v2-shop__body grid gap-3">
        <GameTabs label={t('base2.shop.title')} value={tab} onChange={setTab}
          tabs={TABS.map((id) => ({ id, label: t(`base2.shop.tabs.${id}`) }))} />
        <div role="group" className="gk-bshop-grid" aria-label={t(`base2.shop.tabs.${tab}`)}>
          {shopEntries(doc, tab).map((e) => {
            const done = e.built >= e.limit && e.unlockKm === null;
            const locked = e.built < e.limit ? null : done ? t('base2.shop.allBuilt') : t('base2.shop.needsKm', { km: e.unlockKm });
            return (
              <ShopTile key={e.type} tile={e.type} family={FAMILY[tab]} done={done} owned={e.built > 0}
                {...(locked !== null && !done && e.unlockKm !== null ? { unlock: { art: modelArt('COMMAND_CENTER'), level: e.unlockKm } } : {})} art={e.art} name={t(`base2.items.${e.type}`)}
                count={`${String(e.built)}/${String(e.limit)}`} locked={locked} facts={tileFacts(e.type, t, doc.tree)} info={{ label: t('base2.info.of', { name: t(`base2.items.${e.type}`) }), onPress: () => { setAbout(e.type); } }} onPress={() => { onChoose(e.type); }}
                cost={<CostLine cost={costOf(e.resource, e.cost)} held={held} {...(e.seconds > 0 ? { time: <span className="gk-num">{cardClock(e.seconds)}</span> } : {})} />} />
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}
