import { useLoader } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const BASE_KIT = '/assets/v2base/base-kit.glb';
/** V-06: lightweight kit with only FX_FRAME, FX_DRONE and OB_DEBRIS (~51 KB vs 3.8 MB base-kit.glb). */
export const FX_KIT = '/assets/v2base/fx-kit.glb';
export const ATLAS = { worlds: '/assets/v2base/atlas-worlds.webp', space: '/assets/v2base/atlas-space.webp' } as const;
export const meshopt = (loader: GLTFLoader): void => { loader.setMeshoptDecoder(MeshoptDecoder); };
export const isMesh = (o: THREE.Object3D): o is THREE.Mesh => o instanceof THREE.Mesh;

const shared = new Map<string, THREE.MeshStandardMaterial>();
/** One material per atlas for every loose part on the base. */
function materialFor(name: string, map: THREE.Texture): THREE.MeshStandardMaterial {
  const known = shared.get(name);
  if (known) return known;
  map.colorSpace = THREE.SRGBColorSpace;
  const made = new THREE.MeshStandardMaterial({ map, roughness: 0.72, metalness: 0.25 });
  shared.set(name, made);
  return made;
}

/** A kit node and the material it wears; undefined when the kit has no such node. */
export function useKitMesh(node: string, kit: string = BASE_KIT): { mesh: THREE.Mesh; material: THREE.Material } | undefined {
  const gltf = useLoader(GLTFLoader, kit, meshopt);
  const worlds = useLoader(THREE.TextureLoader, ATLAS.worlds);
  const space = useLoader(THREE.TextureLoader, ATLAS.space);
  return useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    const found = gltf.scene.getObjectByName(node);
    if (!found || !isMesh(found)) return undefined;
    const name = !Array.isArray(found.material) && found.material.name === 'space' ? 'space' : 'worlds';
    return { mesh: found, material: materialFor(name, name === 'space' ? space : worlds) };
  }, [gltf, worlds, space, node]);
}
