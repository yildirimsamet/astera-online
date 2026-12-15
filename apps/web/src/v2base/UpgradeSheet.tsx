import { useTranslation } from 'react-i18next';
import type { BaseItemType, StoredResource, TreeLevels } from '@astera/rules/base2d';
import { CostLine, GameButton, Glyph, LevelBadge, SectionTag, UnitStage } from '../game-ui/index.js';
import { countdown } from '../lib/time.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { itemArt } from './art.js';
import { BuildingFigure } from './BuildingFigure.js';
import type { Card } from './cardModel.js';
import { costOf } from './cost.js';
import { infoOf } from './infoModel.js';
import { refusalKey } from './names.js';
import { StatBlock } from './StatBlock.js';
import { buildingView } from './statView.js';

/**
 * RAISING A BUILDING (owner 2026-12-03, item 10; CoC's upgrade screen). The next level's picture, what each number
 * gains on a bar, what a Command Center level brings, and one press with the price and the time on it. A level the
 * rules refuse says why on the press.
 */

export function UpgradeSheet({ type, card, tree, held, gems, onConfirm, onBuild, onClose }: {
  type: BaseItemType;
  card: Card;
  tree?: TreeLevels;
  held: Record<StoredResource, number>;
  gems: number;
  onConfirm: (pay?: StoredResource) => void;
  /** A building the Command Center waits for was tapped: open the shop at it. */
  onBuild?: (type: BaseItemType) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const info = infoOf(type, card.level, tree);
  const next = card.next;
  if (!next) return null;
  // What changes; what no level changes belongs to Information.
  const view = buildingView(type, card.level, tree, t, { ahead: true });
  const gains = view.bars.filter((b) => b.next !== null);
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
    <Sheet kit={{ tone: 'self', meta: t('base2.builder.to', { from: card.level, to: next.level }) }}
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
        <UnitStage art={itemArt(type, next.level)} label={t(`base2.items.${type}`)} {...(type === 'ENERGY_WALL' ? {} : { figure: <BuildingFigure type={type} level={next.level} /> })}><LevelBadge level={next.level} /></UnitStage>
        {next.blockers && (
          <>
            {/* The Command Center rises only over a built base (owner 2026-12-15): what is missing, a tap to build it. */}
            <SectionTag aside={<span className="gk-num">{String(next.blockers.reduce((n, b) => n + b.missing, 0))}</span>}>{t('base2.info.buildFirst')}</SectionTag>
            <div className="grid grid-cols-4 gap-2">
              {next.blockers.map((b) => (
                <button key={b.type} type="button" className="v2-info__new" onClick={() => { onBuild?.(b.type); }}>
                  <img src={itemArt(b.type, 1)} alt="" draggable={false} />
                  <span className="gk-label">{t(`base2.items.${b.type}`)}</span><span className="gk-num">{`×${String(b.missing)}`}</span>
                </button>
              ))}
            </div>
          </>
        )}
        <StatBlock view={view} bars={gains} />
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
