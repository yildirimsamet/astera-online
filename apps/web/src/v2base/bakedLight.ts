import * as THREE from 'three';
import { spaceSkyCube } from '../galaxy/SpaceLighting.js';

/**
 * A REFLECTION BAKED ON THE GPU, AND BAKED AGAIN WHEN A LOST ONE COMES BACK (2026-12-22). three.js uploads pictures
 * again after a restore, but a bake was only ever on the GPU: it comes back empty and bare metal turns black.
 */
type Bake = (pmrem: THREE.PMREMGenerator) => THREE.WebGLRenderTarget;
const bakes = new WeakMap<THREE.Texture, Bake>();

export function bakeLight(gl: THREE.WebGLRenderer, bake: Bake): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(gl);
  const { texture } = bake(pmrem);
  pmrem.dispose();
  bakes.set(texture, bake);
  return texture;
}

/** Bakes every such reflection the scene's materials mirror once more and hands it to them: the lost bake to its new one. */
export function renewLights(gl: THREE.WebGLRenderer, scene: THREE.Object3D): ReadonlyMap<THREE.Texture, THREE.Texture> {
  const renewed = new Map<THREE.Texture, THREE.Texture>();
  const seen = new Set<THREE.Material>();
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const worn: unknown = o.material;
    for (const m of Array.isArray(worn) ? worn : [worn]) {
      if (!(m instanceof THREE.MeshStandardMaterial) || seen.has(m)) continue;
      seen.add(m);
      const lost = m.envMap;
      const bake = lost && bakes.get(lost);
      if (!lost || !bake) continue;
      const next = renewed.get(lost) ?? bakeLight(gl, bake);
      renewed.set(lost, next);
      m.envMap = next;
    }
  });
  return renewed;
}

/** The galaxy's own sky, as the hulls and the cargo rocket mirror it. */
export const bakeSky: Bake = (pmrem) => {
  const cube = spaceSkyCube();
  const target = pmrem.fromCubemap(cube);
  cube.dispose();
  return target;
};
