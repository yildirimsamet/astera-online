import { Html } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import { RoundButton } from '../game-ui/index.js';
import type { SceneItem } from './baseView.js';
import { roofOf } from './spriteModel.js';

/** A NEW BUILDING WAITING TO BE PUT DOWN: its no, its turn (a rectangle) and its yes stand over it and go with it as it is dragged. */
const UNTOUCHED = { pointerEvents: 'none' } as const;

export function PlaceMarks({ item, fits, guideLock = false, onConfirm, onCancel, onTurn }: { item: SceneItem; fits: boolean; guideLock?: boolean; onConfirm: () => void; onCancel: () => void; onTurn?: () => void }) {
  const { t } = useTranslation();
  return (
    <Html pointerEvents="none" style={UNTOUCHED} position={[item.wx, roofOf(item), item.wz]} zIndexRange={[4, 3]}>
      <div className="v2-place">
        {!guideLock && <span data-scene-tap=""><RoundButton glyph="close" tone="danger" label={t('base2.place.cancel')} onPress={onCancel} /></span>}
        {onTurn && <span data-scene-tap=""><RoundButton glyph="refresh" tone="steel" label={t('base2.place.turn')} onPress={onTurn} /></span>}
        <span data-scene-tap="" {...(guideLock && fits ? { 'data-tutorial-target': 'active' } : {})}><RoundButton glyph="check" tone={fits ? 'good' : 'steel'} label={fits ? t('base2.place.confirm') : t('base2.refuse.BAD_PLACE')} onPress={onConfirm} /></span>
      </div>
    </Html>
  );
}
