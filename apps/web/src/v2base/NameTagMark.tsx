import { useCallback, useLayoutEffect, useRef, type Ref } from 'react';
import { Html } from '@react-three/drei';
import { Vector3, type Camera, type Object3D } from 'three';
import { useTranslation } from 'react-i18next';
import type { SceneItem } from './baseView.js';
import { clampTagX, type NameTag } from './nameTag.js';
import { roofOf } from './spriteModel.js';

const UNTOUCHED = { pointerEvents: 'none' } as const;
const TAG_POS = new Vector3();

/**
 * THE NAME OVER A CHOSEN BUILDING (owner 2026-12-09 S1, the way Clash of Clans draws it): the name, what it holds
 * against its room beside it ("Filo Hangarı (55/90)"), the level under it ("3. Seviye"). It is read, never pressed.
 */
export function NameTagBadge({ name, tag, badgeRef }: { name: string; tag: NameTag; badgeRef?: Ref<HTMLDivElement> }) {
  const { t } = useTranslation();
  const title = tag.count ? t('base2.card.tagCount', { name, used: tag.count.used, cap: tag.count.cap }) : name;
  return (
    <div ref={badgeRef} className="v2-nametag" aria-hidden="true">
      <p className="v2-nametag__name gk-display">{title}</p>
      {tag.level !== null && <p className="v2-nametag__level gk-display">{t('base2.card.tagLevel', { level: tag.level })}</p>}
    </div>
  );
}

/** The badge stood over the building's roof in the scene, above the action marks, clamped inside the viewport edges. */
export function NameTagMark({ item, name, tag }: { item: SceneItem; name: string; tag: NameTag }) {
  const badgeRef = useRef<HTMLDivElement>(null);
  const widthRef = useRef(0);

  useLayoutEffect(() => {
    const el = badgeRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect().width;
      widthRef.current = rect > 0 ? rect : el.offsetWidth;
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => { observer.disconnect(); };
  }, [name, tag.level, tag.count?.used, tag.count?.cap]);

  const calculatePosition = useCallback((el: Object3D, camera: Camera, size: { width: number; height: number }): [number, number] => {
    TAG_POS.setFromMatrixPosition(el.matrixWorld).project(camera);
    const halfW = size.width / 2;
    const halfH = size.height / 2;
    const rawX = TAG_POS.x * halfW + halfW;
    const rawY = -(TAG_POS.y * halfH) + halfH;
    return [clampTagX(rawX, widthRef.current, size.width), rawY];
  }, []);

  return (
    <Html pointerEvents="none" style={UNTOUCHED} position={[item.wx, roofOf(item), item.wz]} calculatePosition={calculatePosition} zIndexRange={[5, 4]}>
      <NameTagBadge name={name} tag={tag} badgeRef={badgeRef} />
    </Html>
  );
}
