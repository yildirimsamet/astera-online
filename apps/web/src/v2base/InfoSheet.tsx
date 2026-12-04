import { useTranslation } from 'react-i18next';
import type { BaseItemType, StoredResource, TechId } from '@astera/rules/base2d';
import { Banner, StatPlaque, SectionTag } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { RESOURCE_ART } from '../ui/assets.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { itemArt } from './art.js';
import { STAT_GLYPH, figureOf, infoOf } from './infoModel.js';

/** A BUILDING'S INFORMATION (notebook 5.6): its picture, each number with what the next level makes of it, and what a Command Center level brings. */
const ART: Record<StoredResource, string> = { ALLOY: RESOURCE_ART.alloy, CRYSTAL: RESOURCE_ART.crystal, DEUTERIUM: RESOURCE_ART.deuterium };

export function InfoSheet({ type, level, techs, warning, onClose }: { type: BaseItemType; level: number; techs?: readonly TechId[]; warning?: string; onClose: () => void }) {
  const { t } = useTranslation();
  const info = infoOf(type, level, techs);
  return (
    <Sheet kit={{ tone: 'self', art: itemArt(type, level), meta: t('base2.card.level', { level }) }} title={t(`base2.items.${type}`)} detents={['fit']} placement="page" onClose={onClose}>
      <div className="grid gap-3">
        {warning !== undefined && <Banner variant="strip" tone="warn" glyph="warn" title={warning} />}
        <div className="grid grid-cols-2 gap-2">
          {info.stats.map((s) => (
            <StatPlaque key={s.id} label={t(`base2.info.stats.${s.id}`)} value={figureOf(s.id, s.now, t)}
              {...(s.resource ? { art: ART[s.resource] } : { glyph: STAT_GLYPH[s.id] ?? 'shield' })}
              {...(s.next !== null && info.nextLevel !== null
                ? { sub: <span className="v2-info__next gk-num">{`${s.next > s.now ? '+' : ''}${full(s.next - s.now)} (${t('base2.info.next', { level: info.nextLevel })})`}</span> } : {})} />
          ))}
        </div>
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
