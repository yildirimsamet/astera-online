import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { MODULE_MAX_LEVEL, type ModuleId } from '@astera/rules/base2d';
import { Dialog, GameButton, type PartSlotView } from '../game-ui/index.js';
import { partEffect, type PartSlot } from './armyModel.js';
import { PART_ART, PART_TINT } from './art.js';

/**
 * A PART ON A SHIP (owner 2026-12-15, "attachment sistemi gibi"): the words a part slot speaks, and the dialog a worn
 * part opens: its picture, its level, what it does now and at the next level.
 */
export function usePartViews() {
  const { t } = useTranslation();
  const name = useCallback((id: ModuleId) => t(`base2.modules.items.${id}.name`), [t]);
  /** A ship type's slots as the kit draws them; `part` opens a worn part, `empty` (if given) fits one into slot i. */
  const views = useCallback((slots: readonly PartSlot[], part: (id: ModuleId, level: number, slot: number) => void, empty?: (slot: number) => void): PartSlotView[] =>
    slots.map((s, i): PartSlotView => {
      if (s.kind === 'LOCKED') return { kind: 'locked', label: t('base2.modules.slotLocked', { level: s.opensAt }) };
      if (s.kind === 'EMPTY') return { kind: 'empty', label: t('base2.modules.slotEmpty'), text: t('base2.modules.fitPart'), ...(empty ? { onPress: () => { empty(i); } } : {}) };
      return {
        kind: 'part', art: PART_ART[s.module], level: s.level, tint: PART_TINT[s.module], text: name(s.module),
        label: t('base2.modules.slotPart', { name: name(s.module), level: s.level }), onPress: () => { part(s.module, s.level, i); },
      };
    }), [name, t]);
  return { views, name };
}

/** What a part does at its level, and at the next one. */
export function PartDialog({ module, level, onClose }: { module: ModuleId; level: number; onClose: () => void }) {
  const { t } = useTranslation();
  const now = Math.max(1, level);
  const effect = (lv: number) => t(`base2.modules.items.${module}.effect`, { value: partEffect(module, lv) });
  return (
    <Dialog ribbon={t(`base2.modules.items.${module}.name`)} onBack={onClose}
      actions={<GameButton tone="ghost" wide onPress={onClose}>{t('base2.army.close')}</GameButton>}>
      <div className="grid justify-items-center gap-2">
        <img className="h-16 w-16 object-contain" src={PART_ART[module]} alt="" draggable={false} />
        <p className="m-0 text-center">{effect(now)}</p>
        {level > 0 && level < MODULE_MAX_LEVEL && <p className="gk-sub m-0 text-center">{`${t('base2.army.levelShort', { level: level + 1 })}: ${effect(level + 1)}`}</p>}
      </div>
    </Dialog>
  );
}
