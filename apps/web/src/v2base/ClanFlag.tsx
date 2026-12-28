import { Suspense, useLayoutEffect, useMemo, type RefObject } from 'react';
import * as THREE from 'three';
import { CosmeticFlag } from '../galaxy/CosmeticEffects.js';
import { SkinAssetBoundary } from '../galaxy/SkinAssetBoundary.js';
import { ORDER } from './Hulls.js';
import { FLAG } from './flagLook.js';

/**
 * THE CLAN FLAG, DRAWN (the brief and the numbers are `flagLook.ts`): a dark metal pole lit by the rocket's sky and the
 * clan's standard `id` on it, the galaxy's own cloth. The rocket stands it and raises it through `group`.
 */
/** The galaxy's cloth is this wide, hung on its own middle. */
const CLOTH = { w: 1.6, h: 1.03 };
const SCALE = FLAG.clothW / CLOTH.w;
const CLOTH_AT: [number, number, number] = [0.06 + FLAG.clothW / 2, FLAG.poleH - 0.12 - (CLOTH.h * SCALE) / 2, 0];

export function ClanFlag({ id, sky, group }: { id: string; sky: THREE.Texture; group: RefObject<THREE.Group | null> }) {
  const pole = useMemo(() => ({
    metal: new THREE.MeshStandardMaterial({ color: '#1c2229', metalness: 0.65, roughness: 0.4, envMap: sky, envMapIntensity: 1.2 }),
    mast: new THREE.BoxGeometry(0.13, FLAG.poleH, 0.13).translate(0, FLAG.poleH / 2, 0),
    foot: new THREE.CylinderGeometry(0.22, 0.28, 0.16, 8).translate(0, 0.08, 0),
  }), [sky]);
  useLayoutEffect(() => () => { for (const o of Object.values(pole)) o.dispose(); }, [pole]);
  return (
    <group ref={group} visible={false} renderOrder={ORDER}>
      <mesh geometry={pole.mast} material={pole.metal} />
      <mesh geometry={pole.foot} material={pole.metal} />
      <SkinAssetBoundary key={id} fallback={null}>
        <Suspense fallback={null}><group position={CLOTH_AT} scale={SCALE}><CosmeticFlag id={id} pole={false} /></group></Suspense>
      </SkinAssetBoundary>
    </group>
  );
}
