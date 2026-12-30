import { useTranslation } from 'react-i18next';
import { SectionTag } from '../game-ui/index.js';
import { PART_ART, capsuleArt, itemArt } from './art.js';
import { COMMANDER_PORTRAIT } from './commanderRunway.js';
import type { Unlock } from './infoModel.js';
import { useShipArt } from './shipSkin.js';
import { treeArt } from './treeModel.js';

/**
 * WHAT THE NEXT LEVEL BRINGS (owner 2026-12-22, D1-1): the buildings, ships, capsules, ship parts and research a level opens, each by
 * its picture and name, on a building's information and on its upgrade before the press.
 */
export function Arrivals({ unlocks, level }: { unlocks: readonly Unlock[]; level: number }) {
  const { t } = useTranslation();
  const shipArt = useShipArt();
  if (unlocks.length === 0) return null;
  const tile = (u: Unlock): { key: string; art: string; name: string; gain?: string } => {
    switch (u.kind) {
      case 'BUILDING': return { key: u.type, art: itemArt(u.type), name: t(`base2.items.${u.type}`), gain: `+${String(u.more)}` };
      case 'SHIP': return { key: u.ship, art: shipArt(u.ship), name: t(`base2.ships.${u.ship}`), ...(u.level ? { gain: t('base2.card.level', { level: u.level }) } : {}) };
      case 'COMMANDER': return { key: u.hull, art: COMMANDER_PORTRAIT[u.hull], name: t(`base2.commander.hulls.${u.hull}.name`) };
      case 'NODE': return { key: u.node, art: treeArt(u.node), name: t(`base2.tree.items.${u.node}.name`), gain: t('base2.card.level', { level: u.level }) };
      case 'CAPSULE': return { key: u.capsule, art: capsuleArt(u.capsule), name: t(`base2.capsules.items.${u.capsule}.name`) };
      case 'PART': return { key: u.part, art: PART_ART[u.part], name: t(`base2.modules.items.${u.part}.name`) };
    }
  };
  return (
    <>
      <SectionTag>{t('base2.info.unlocks', { level })}</SectionTag>
      <div className="grid grid-cols-4 gap-2">
        {unlocks.map(tile).map((x) => (
          <div key={x.key} className="v2-info__new"><img src={x.art} alt="" draggable={false} />
            <span className="gk-label">{x.name}</span>{x.gain && <span className="gk-num">{x.gain}</span>}</div>
        ))}
      </div>
    </>
  );
}
