import { useTranslation } from 'react-i18next';
import type { BaseItemType, StoredResource, TechId } from '@astera/rules/base2d';
import { CostLine, GainStat, GameButton, Glyph, SectionTag } from '../game-ui/index.js';
import { countdown } from '../lib/time.js';
import { RESOURCE_ART } from '../ui/assets.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { itemArt } from './art.js';
import type { Card } from './cardModel.js';
import { costOf } from './cost.js';
import { STAT_GLYPH, figureOf, infoOf } from './infoModel.js';
import { refusalKey } from './names.js';

/**
 * RAISING A BUILDING (owner 2026-12-03, item 10; CoC's upgrade screen). The next level's picture, what each number
 * gains on a bar, what a Command Center level brings, and one press with the price and the time on it. A level the
 * rules refuse says why on the press.
 */
const ART: Record<StoredResource, string> = { ALLOY: RESOURCE_ART.alloy, CRYSTAL: RESOURCE_ART.crystal, DEUTERIUM: RESOURCE_ART.deuterium };

export function UpgradeSheet({ type, card, techs, held, gems, onConfirm, onClose }: {
  type: BaseItemType;
  card: Card;
  techs?: readonly TechId[];
  held: Record<StoredResource, number>;
  gems: number;
  onConfirm: (pay?: StoredResource) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const info = infoOf(type, card.level, techs);
  const next = card.next;
  if (!next) return null;
  // What changes first; what no level changes belongs to Information.
  const gains = info.stats.filter((s) => s.next !== null);
  const refusal = next.refusal === null || next.refusal === 'NOT_ENOUGH' ? null : t(`base2.refuse.${refusalKey(next.refusal)}`, { km: next.km });
  const have = { alloy: held.ALLOY, crystal: held.CRYSTAL, deuterium: held.DEUTERIUM, gem: gems };
  const time = next.seconds > 0
    ? <span className="gk-cost__time"><Glyph id="clock" /><span className="gk-num">{countdown(next.seconds * 1000)}</span></span>
    : undefined;
  const priceLine = (resource: string) => <CostLine cost={costOf(resource, next.cost)} held={have} {...(time ? { time } : {})} />;
  const primaryPay: StoredResource | undefined = next.resource === 'ALLOY' || next.resource === 'CRYSTAL' || next.resource === 'DEUTERIUM' ? next.resource : undefined;
  const payLabel = (resource: string) => t(resource === 'CRYSTAL' ? 'base2.card.payCrystal' : 'base2.card.payAlloy');
  const alt = next.altResource;
  return (
    <Sheet kit={{ tone: 'self', art: itemArt(type, card.level), meta: t('base2.builder.to', { from: card.level, to: next.level }) }}
      title={t(`base2.items.${type}`)} detents={['fit']} placement="page" onClose={onClose}
      footer={alt && refusal === null ? (
        <div className="grid gap-2">
          <GameButton tone="action" size="lg" wide heavy onPress={() => { onConfirm(primaryPay); }} cost={priceLine(next.resource)}>{payLabel(next.resource)}</GameButton>
          <GameButton tone="self" size="lg" wide heavy onPress={() => { onConfirm(alt); }} cost={priceLine(alt)}>{payLabel(alt)}</GameButton>
        </div>
      ) : (
        <GameButton tone="action" size="lg" wide heavy onPress={() => { onConfirm(); }} disabledReason={refusal} cost={priceLine(next.resource)}>{t('base2.card.upgrade')}</GameButton>
      )}>
      <div className="grid gap-3">
        <div className="v2-up__hero"><img src={itemArt(type, next.level)} alt="" draggable={false} /></div>
        <div className="grid grid-cols-2 gap-2">
          {gains.map((s) => (
            <GainStat key={s.id} label={t(`base2.info.stats.${s.id}`)} now={figureOf(s.id, s.now, t)} gain={`+${figureOf(s.id, (s.next ?? s.now) - s.now, t)}`}
              from={s.now / s.max} to={(s.next ?? s.now) / s.max} {...(s.resource ? { art: ART[s.resource] } : { glyph: STAT_GLYPH[s.id] ?? 'shield' })} />
          ))}
        </div>
        {info.unlocks.length > 0 && (
          <>
            <SectionTag>{t('base2.info.unlocks', { level: next.level })}</SectionTag>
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
