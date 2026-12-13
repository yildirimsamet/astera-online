import { useLoader, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { StoredResource } from '@astera/rules/base2d';
import { ORDER } from './Hulls.js';
import { CHUNK_LOOK, CHUNK_POOL, Cargo, ICON_ART, ICON_TILES, ringFlash, type Landing } from './lootCargo.js';
import { NEON, type RocketLook } from './rocketLook.js';

const KINDS: readonly StoredResource[] = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'];

/**
 * THE LOOT ICONS, DRAWN (`lootCargo.ts` is the motion and the brief): per resource one instanced square of its cargo icon, turned
 * to face the eye every frame, so it never stretches whatever the camera does; drawn over the base so a roof never hides it. They
 * live in the rocket's group, so they hide with it. `update` moves them to `now` and hands back what has landed so the caller can
 * sound it; the hatch ring flashes the resource's colour.
 */
export function useLootChunks(look: RocketLook): { cargo: Cargo; update: (now: number, landed: (landing: Landing) => void) => void } {
  const camera = useThree((s) => s.camera);
  const icons = useLoader(THREE.TextureLoader, KINDS.map((k) => ICON_ART[k]));
  const built = useMemo(() => {
    const owned: { dispose: () => void }[] = [];
    const quad = new THREE.PlaneGeometry(1, 1);
    owned.push(quad);
    const drawn = new Map<StoredResource, THREE.InstancedMesh>();
    KINDS.forEach((kind, i) => {
      const map = icons[i]!;
      map.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.02, depthTest: false, depthWrite: false, toneMapped: false });
      const mesh = new THREE.InstancedMesh(quad, material, CHUNK_POOL);
      mesh.count = 0; mesh.frustumCulled = false; mesh.raycast = () => undefined; mesh.renderOrder = ORDER + 0.2;
      look.group.add(mesh);
      owned.push(material, mesh);
      drawn.set(kind, mesh);
    });
    const flash: { at: number; kind: StoredResource } = { at: -10, kind: 'ALLOY' };
    return { drawn, owned, cargo: new Cargo(), flash, face: new THREE.Quaternion(), at: new THREE.Vector3(), size: new THREE.Vector3(), matrix: new THREE.Matrix4() };
  }, [look, icons]);
  // Disposing only frees the GPU copies (they upload again on the next draw), so a development double-mount is harmless; the meshes stay in the rocket's group, which goes with the rocket.
  useLayoutEffect(() => () => {
    for (const o of built.owned) o.dispose();
  }, [built]);

  const update = (now: number, landed: (landing: Landing) => void): void => {
    const { cargo, drawn, flash, face, at, size, matrix } = built;
    const step = cargo.step(now);
    for (const l of step.landed) { flash.at = now; flash.kind = l.kind; landed(l); }
    // Face the eye from inside the rocket's group: the camera's turn, less the group's own.
    look.group.getWorldQuaternion(face).invert().multiply(camera.quaternion);
    for (const kind of KINDS) {
      const mesh = drawn.get(kind)!;
      let n = 0;
      for (const p of step.posed) {
        if (p.kind !== kind || n >= CHUNK_POOL) continue;
        mesh.setMatrixAt(n++, matrix.compose(at.set(p.pose.x, p.pose.h, p.pose.z), face, size.setScalar(ICON_TILES * p.pose.scale)));
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
    look.neon.color.set(NEON).lerp(new THREE.Color(CHUNK_LOOK.vein[flash.kind]), ringFlash(now - flash.at));
  };

  return { cargo: built.cargo, update };
}
