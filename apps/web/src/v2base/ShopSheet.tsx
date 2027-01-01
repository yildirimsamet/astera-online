import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BaseDoc, BaseItemType } from '@astera/rules/base2d';
import { Banner, CostLine, GameTabs, ShopTile, type GlyphId, type ShopFamily } from '../game-ui/index.js';
import { cardClock } from '../lib/time.js';
import { V2_ART } from '../ui/assets.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { itemArt } from './art.js';
import { costOf } from './cost.js';
import { CommanderDoor } from './CommanderSheet.js';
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
/** Each shelf's mark over its name, as the Army's tabs wear theirs (owner 2026-12-27). */
const TAB_GLYPH: Readonly<Record<ShopTab, GlyphId>> = { RESOURCES: 'mine', DEFENSE: 'shield', ARMY: 'rocket', TRAPS: 'trap' };

export function ShopSheet({ doc, idle, held, tab: shelf = 'RESOURCES', guideTarget = null, onChoose, onCommander, onClose }: {
  doc: BaseDoc;
  /** Builder drones free now: with none, nothing but a new drone dock can be put up. */
  idle: number;
  held: { alloy: number; crystal: number; deuterium: number; gem: number };
  /** The shelf it opens on. */
  tab?: ShopTab;
  /** When onboarding guides the player to buy one specific building, lock all other tabs and cards. */
  guideTarget?: BaseItemType | null;
  onChoose: (type: BaseItemType) => void;
  /** The runway's own sheet leads to the ship that stands on it, before it is built too. */
  onCommander?: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<ShopTab>(shelf);
  const [about, setAbout] = useState<BaseItemType | null>(null);
  const activeTab = guideTarget ? shelf : tab;
  const noDrone = idle === 0 && guideTarget === null ? t('base2.refuse.NO_BUILDER') : null;
  if (about && !guideTarget) return <InfoSheet type={about} level={1} {...(doc.tree ? { tree: doc.tree } : {})} {...(about === 'COMMAND_PAD' && onCommander ? { commander: doc.commander?.hull, foot: <CommanderDoor onOpen={onCommander} /> } : {})} onClose={() => { setAbout(null); }} />;
  return (
    <Sheet kit={{ tone: 'self', art: V2_ART.build }} title={t('base2.shop.title')} detents={['fit']} placement="page" hideClose={guideTarget !== null} onClose={guideTarget ? () => undefined : onClose}>
      <div className="v2-shop__body grid gap-3">
        <div className={guideTarget ? 'v2-tutorial-dim' : undefined}>
          <GameTabs stacked label={t('base2.shop.title')} value={activeTab} onChange={(next) => { if (!guideTarget) setTab(next); }}
            tabs={TABS.map((id) => ({ id, label: t(`base2.shop.tabs.${id}`), glyph: { id: TAB_GLYPH[id] } }))} />
        </div>
        {noDrone !== null && <Banner tone="warn" glyph="repair" title={noDrone} />}
        <div role="group" className="gk-bshop-grid" aria-label={t(`base2.shop.tabs.${activeTab}`)}>
          {shopEntries(doc, activeTab).map((e) => {
            const done = e.built >= e.limit && e.unlockKm === null;
            const locked = e.built < e.limit ? null : done ? t('base2.shop.allBuilt') : t('base2.shop.needsKm', { km: e.unlockKm });
            const waits = locked === null && e.type !== 'BUILDER_DOCK' ? noDrone : null;
            const isTarget = guideTarget !== null && e.type === guideTarget;
            const dimmed = guideTarget !== null && !isTarget;
            return (
              <div key={e.type} className={`flex h-full${dimmed ? ' v2-tutorial-dim' : ''}`} {...(isTarget ? { 'data-tutorial-target': 'active' } : {})}>
                <ShopTile tile={e.type} family={FAMILY[activeTab]} done={done} owned={e.built > 0}
                  {...(locked !== null && !done && e.unlockKm !== null ? { unlock: { art: itemArt('COMMAND_CENTER'), level: e.unlockKm } } : {})} art={e.art} name={t(`base2.items.${e.type}`)}
                  count={`${String(e.built)}/${String(e.limit)}`} locked={locked} dim={waits} facts={tileFacts(e.type, t, doc.tree)}
                  {...(guideTarget ? {} : { info: { label: t('base2.info.of', { name: t(`base2.items.${e.type}`) }), onPress: () => { setAbout(e.type); } } })}
                  onPress={() => { if (waits !== null) setAbout(e.type); else if (!dimmed) onChoose(e.type); }}
                  cost={<CostLine cost={costOf(e.resource, e.cost)} held={held} {...(e.seconds > 0 ? { time: <span className="gk-num">{cardClock(e.seconds)}</span> } : {})} />} />
              </div>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}
