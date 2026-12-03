import { useTranslation } from 'react-i18next';
import type { ShipType } from '@astera/rules/base2d';
import { StatPlaque } from '../game-ui/index.js';
import { full, upTo } from '../lib/format.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { shipArt } from './kitModels.js';
import { shipStats, shipTraits } from './shipInfo.js';

/** A SHIP'S INFORMATION (owner 2026-12-04, K4): what it is for, its figures with what the next level makes of them, what sets it apart. */
export function ShipInfoSheet({ ship, level, onClose }: { ship: ShipType; level: number; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet kit={{ tone: 'self', art: shipArt(ship), meta: t('base2.card.level', { level }) }} title={t(`base2.ships.${ship}`)} detents={['fit']} placement="page" onClose={onClose}>
      <div className="grid gap-3">
        <p>{t(`base2.shipInfo.role.${ship}`)}</p>
        <div className="grid grid-cols-2 gap-2">
          {shipStats(ship, level).map((s) => (
            <StatPlaque key={s.id} label={t(`base2.shipInfo.stats.${s.id}`)} glyph={s.glyph}
              value={s.id === 'range' || s.id === 'splash' ? t('base2.info.tiles', { n: upTo(s.now, 1) }) : s.id === 'speed' ? t('base2.shipInfo.perSecond', { n: upTo(s.now, 1) }) : full(s.now)}
              {...(s.next !== null ? { sub: <span className="v2-info__next gk-num">{`+${full(s.next - s.now)} (${t('base2.info.next', { level: level + 1 })})`}</span> } : {})} />
          ))}
        </div>
        <div className="grid gap-1">
          {shipTraits(ship, level).map((x) => <p key={x.key} className="gk-sub">{t(`base2.shipInfo.traits.${x.key}`, { n: x.n ?? 0 })}</p>)}
        </div>
      </div>
    </Sheet>
  );
}
