import { useTranslation } from 'react-i18next';
import { levelsOf, nextDockPrice, type BaseItemType } from '@astera/rules/base2d';
import { ContextCard, CostLine, GameButton } from '../game-ui/index.js';
import { costOf } from './cost.js';
import { itemKey } from './names.js';

/**
 * PLACING OR MOVING A THING (notebook §10.7, step 4.4c). Its name, how to place it, its price on
 * the confirm press; the press says why when the ghost does not fit (red footprint on the base).
 */
export function PlacementBar({ type, moving, fits, held, docks = 0, onConfirm, onCancel }: {
  type: BaseItemType;
  moving: boolean;
  fits: boolean;
  held: { alloy: number; crystal: number; deuterium: number; gem: number };
  /** Builder docks already owned: the next one's gem price. */
  docks?: number;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const first = levelsOf(type)[0];
  const price = moving ? null
    : type === 'BUILDER_DOCK' ? costOf('GEMS', nextDockPrice(docks) ?? 0)
      : first ? costOf(first.resource, first.cost) : null;
  return (
    <ContextCard tone="self" glyph="move" eyebrow={t(`base2.items.${itemKey(type)}`)} title={t('base2.place.hint')}
      onDismiss={onCancel} dismissLabel={t('base2.place.cancel')}
      actions={(
        <>
          <GameButton tone="ghost" onPress={onCancel}>{t('base2.place.cancel')}</GameButton>
          <GameButton tone="action" heavy onPress={onConfirm} disabledReason={fits ? null : t('base2.refuse.BAD_PLACE')}
            {...(price ? { cost: <CostLine cost={price} held={held} /> } : {})}>
            {moving ? t('base2.place.move') : t('base2.place.confirm')}
          </GameButton>
        </>
      )} />
  );
}
