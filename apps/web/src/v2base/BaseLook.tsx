import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { isBaseItemType } from '@astera/rules/base2d';
import { CutPlate, Glyph, InfoPeek, RoundButton } from '../game-ui/index.js';
import { useNativeBack } from '../platform/nativeBack.js';
import { BaseScene } from './BaseScene.js';
import type { SceneItem } from './baseView.js';
import type { Hands } from './CameraRig.js';
import { sightOf } from './cameraView.js';
import { InfoSheet } from './InfoSheet.js';
import { maskAt } from './SpriteLayer.js';
import { pickItem } from './spriteModel.js';

/**
 * SOMEBODY ELSE'S BASE, WALKED ROUND LIKE ONE'S OWN: a rival's as a probe or a raid saw it (`ScoutScreen`), a clan mate's as
 * it stands now (`VisitScreen`). Whose it is and how fresh the look is stand in a calm bar (owner 2026-12-16), what it does not show behind its
 * "?"; a tap on a building opens its information. Nothing here takes an order.
 */
export function BaseLook({ items, title, stamp, rule, stores, ships, onClose, onBack = onClose, children }: {
  items: readonly SceneItem[];
  title: string;
  /** How fresh the look is. */
  stamp: string;
  /** What it leaves out. */
  rule: ReactNode;
  /** A second line of the bar: what the base holds. */
  stores?: ReactNode;
  /** What stands on the field besides the buildings. */
  ships?: ReactNode;
  onClose: () => void;
  /** Android's Back, where a page lies over the look. */
  onBack?: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  useNativeBack(root, onBack);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = items.find((i) => i.id === picked) ?? null;
  const hands = useMemo<Hands>(() => ({
    tap: (at) => { setPicked(pickItem(items, at.wx, at.wz, maskAt, sightOf(at))?.id ?? null); },
  }), [items]);
  const putDown = useCallback(() => { setPicked(null); }, []);
  return (
    <div ref={root} className="v2-base" role="dialog" aria-label={title} data-scout="">
      <BaseScene items={items} selected={selected} hands={hands}>{ships}</BaseScene>
      <CutPlate className="v2-scout__bar">
        <RoundButton glyph="back" label={t('base2.scout.close')} onPress={onClose} />
        <div className="v2-scout__words">
          <p className="v2-scout__title">{title}</p>
          <InfoPeek lead={<Glyph id="eye" />} fact={<span className="v2-scout__stamp">{stamp}</span>} rule={rule} />
        </div>
        {stores}
      </CutPlate>
      {children}
      {selected && isBaseItemType(selected.type) && <InfoSheet type={selected.type} level={selected.level} onClose={putDown} />}
    </div>
  );
}

/** The look cannot be shown: why, and the way back. */
export function LookShut({ why, onClose, children }: { why: string; onClose: () => void; children?: ReactNode }) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  useNativeBack(root, onClose);
  return (
    <div ref={root} className="v2-base v2-base--message" role="dialog" aria-label={why}>
      <div className="grid justify-items-center gap-2">
        <p className="gk-sub">{why}</p>
        {children}
        <RoundButton glyph="back" label={t('base2.scout.close')} onPress={onClose} />
      </div>
    </div>
  );
}
