import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { PLANET_SKIN_FULL_ANGULAR_RADIUS } from '../planetSkinAttachments.js';
import { initialHomeCameraPosition } from '../follow.js';
import { handsAt } from './chronos.js';
import type { RingLook } from './legendRingLooks.js';
import { RING_LEAN } from './ringShader.js';

/** A still picture of the clock shows ten past ten, as every watch in a shop window does. */
const SHOWN = new Date(2026, 0, 1, 10, 8, 37, 500);
const middle = new THREE.Vector3(), size = new THREE.Vector3();

/** From where the shop looks at a ring (`CosmeticPreview`), and the turn that lays a level view along that line. */
const SHOP_VIEW = new THREE.Matrix4().lookAt(new THREE.Vector3(0, 2.2, 4.6), new THREE.Vector3(), THREE.Object3D.DEFAULT_UP);
/**
 * How a ring stands round a world at `position`: the camera that comes home to it (`initialHomeCameraPosition`) sees it as the
 * shop shows it. Laid flat in the galaxy it would be edge-on from most homes.
 */
export function ringStance(position: readonly [number, number, number]): THREE.Quaternion {
  const home = new THREE.Matrix4().lookAt(new THREE.Vector3(...initialHomeCameraPosition(...position)), new THREE.Vector3(...position), THREE.Object3D.DEFAULT_UP);
  return new THREE.Quaternion().setFromRotationMatrix(home.multiply(SHOP_VIEW.clone().transpose()));
}

/** One legendary ring round a world of radius 1. Its shapes are shared by every world that wears it; the clock moves it. */
export function LegendRing({ look, still = false }: { look: RingLook; still?: boolean }) {
  const pictures = useLoader(THREE.TextureLoader, [...look.pictures]);
  const models = useGLTF([...look.models], false);
  const parts = useMemo(() => look.build(pictures, models.map(({ scene }) => scene)), [look, pictures, models]);
  const group = useRef<THREE.Group>(null);
  useEffect(() => () => { for (const part of parts) part.material.dispose(); }, [parts]);
  useFrame(({ camera, clock }) => {
    if (!group.current) return;
    const near = group.current.getWorldScale(size).x >= camera.position.distanceTo(group.current.getWorldPosition(middle)) * PLANET_SKIN_FULL_ANGULAR_RADIUS;
    parts.forEach(({ shape, material: { uniforms } }, i) => {
      uniforms.uTime!.value = still ? look.pose : look.pose + clock.elapsedTime;
      if (uniforms.uHands) (uniforms.uHands.value as THREE.Vector3).set(...handsAt(still ? SHOWN : new Date()));
      const mesh = group.current?.children[i];
      if (mesh instanceof THREE.Mesh) mesh.geometry = near ? shape.full : shape.low;
    });
  });
  return <group ref={group} rotation={[...RING_LEAN]}>
    {parts.map(part => <mesh key={part.name} name={part.name} geometry={part.shape.low} material={part.material} renderOrder={part.over ? 1 : 0} />)}
  </group>;
}
