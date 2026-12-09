import { Html } from '@react-three/drei';
import { useTranslation } from 'react-i18next';
import type { SceneItem } from './baseView.js';
import type { NameTag } from './nameTag.js';
import { roofOf } from './spriteModel.js';

const UNTOUCHED = { pointerEvents: 'none' } as const;

/**
 * THE NAME OVER A CHOSEN BUILDING (owner 2026-12-09 S1, the way Clash of Clans draws it): the name, what it holds
 * against its room beside it ("Filo Hangarı (55/90)"), the level under it ("3. Seviye"). It is read, never pressed.
 */
export function NameTagBadge({ name, tag }: { name: string; tag: NameTag }) {
  const { t } = useTranslation();
  const title = tag.count ? t('base2.card.tagCount', { name, used: tag.count.used, cap: tag.count.cap }) : name;
  return (
    <div className="v2-nametag" aria-hidden="true">
      <p className="v2-nametag__name gk-display">{title}</p>
      {tag.level !== null && <p className="v2-nametag__level gk-display">{t('base2.card.tagLevel', { level: tag.level })}</p>}
    </div>
  );
}

/** The badge stood over the building's roof in the scene, above the action marks. */
export function NameTagMark({ item, name, tag }: { item: SceneItem; name: string; tag: NameTag }) {
  return (
    <Html pointerEvents="none" style={UNTOUCHED} position={[item.wx, roofOf(item), item.wz]} zIndexRange={[5, 4]}>
      <NameTagBadge name={name} tag={tag} />
    </Html>
  );
}
