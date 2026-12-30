import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { NUKE_SMOKE } from './NukeBlast.js';
import { atlasBatch } from './StrategicBlast.jsx';
import { puffState } from './vesselBurn.js';

const PUFFS = 9;
/** The dead engine it leaks from, in the ship's own frame: nose along +Z, about half a unit long. */
const FROM = new THREE.Vector3(-0.07, 0.02, -0.2);
const REACH = 0.95;

/**
 * A COMMANDER SHIP THAT FELL FLIES HOME (owner 2026-12-29, VFX brief). What happens: one engine is out and burning oil
 * leaks from it, so dirty smoke (grey: black is lost on space) stays behind the ship along its way. Asset: the smoke sheet the wrecked ship's bays burn
 * with (`NUKE_SMOKE`, Space Combat Kit). Why: a trail behind one moving ship says "hurt" from afar.
 */
export function HurtSmoke() {
  const map = useTexture(NUKE_SMOKE);
  const smoke = useMemo(() => atlasBatch(map, PUFFS, false, 8, 8, true), [map]);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const { place, facing } = useMemo(() => ({ place: new THREE.Object3D(), facing: new THREE.Quaternion() }), []);
  useFrame(({ camera, clock }) => {
    const puffs = mesh.current;
    if (!puffs) return;
    puffs.getWorldQuaternion(facing).invert().multiply(camera.quaternion);
    for (let i = 0; i < PUFFS; i++) {
      const { age, drift, size, frame, alpha } = puffState(0, i % 7, clock.elapsedTime + (i >= 7 ? 0.9 : 0));
      place.position.copy(FROM).add({ x: 0.06 * age * drift, y: 0.05 * age, z: -REACH * age });
      place.quaternion.copy(facing);
      place.rotateZ(drift * 0.6 + age * drift);
      place.scale.setScalar((0.14 + 0.4 * age) * size);
      place.updateMatrix();
      puffs.setMatrixAt(i, place.matrix);
      smoke.frames.setX(i, Math.min(63, frame + age * 34));
      smoke.alpha.setX(i, alpha);
      smoke.colours.setXYZ(i, 0.62, 0.58, 0.55);
    }
    puffs.instanceMatrix.needsUpdate = true;
    smoke.frames.needsUpdate = smoke.alpha.needsUpdate = smoke.colours.needsUpdate = true;
  });
  return <instancedMesh name="hurt-smoke" ref={mesh} args={[smoke.geometry, smoke.material, PUFFS]} frustumCulled={false} renderOrder={4} raycast={() => null} />;
}
