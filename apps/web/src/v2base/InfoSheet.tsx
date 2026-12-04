import { useTranslation } from 'react-i18next';
import type { BaseItemType, TechId } from '@astera/rules/base2d';
import { Banner, LevelBadge, SectionTag, UnitStage } from '../game-ui/index.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { itemArt } from './art.js';
import { infoOf } from './infoModel.js';
import { StatBlock } from './StatBlock.js';
import { buildingView } from './statView.js';

/**
 * A BUILDING'S INFORMATION (notebook 5.6, D1): the building big on its stage, its growing figures as bars with what
 * the next level makes of them, its fixed ones as facts, its notes, and what a Command Center level brings.
 */
export function InfoSheet({ type, level, techs, warning, onClose }: { type: BaseItemType; level: number; techs?: readonly TechId[]; warning?: string; onClose: () => void }) {
  const { t } = useTranslation();
  const info = infoOf(type, level, techs);
  const name = t(`base2.items.${type}`);
  return (
    <Sheet kit={{ tone: 'self', meta: t('base2.card.level', { level }) }} title={name} detents={['fit']} placement="page" onClose={onClose}>
      <div className="grid gap-2">
        {warning !== undefined && <Banner variant="strip" tone="warn" glyph="warn" title={warning} />}
        <UnitStage art={itemArt(type, level)} label={name}><LevelBadge level={level} /></UnitStage>
        <StatBlock view={buildingView(type, level, techs, t)} />
        {info.notes.length > 0 && (
          <div className="grid gap-1">
            {info.notes.map((n) => (
              <p key={n.key} className="gk-sub" {...(n.level !== undefined ? { 'data-soon': '' } : {})}>
                {n.level !== undefined && <span className="gk-label">{`${t('base2.info.from', { level: n.level })} · `}</span>}
                {t(`base2.info.notes.${n.key}`, n.params ?? {})}
              </p>
            ))}
          </div>
        )}
        {info.unlocks.length > 0 && info.nextLevel !== null && (
          <>
            <SectionTag>{t('base2.info.unlocks', { level: info.nextLevel })}</SectionTag>
            <div className="grid grid-cols-4 gap-2">
              {info.unlocks.map((u) => (
                <div key={u.type} className="v2-info__new"><img src={itemArt(u.type, 1)} alt="" draggable={false} />
                  <span className="gk-label">{t(`base2.items.${u.type}`)}</span><span className="gk-num">{`+${String(u.more)}`}</span></div>
              ))}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
