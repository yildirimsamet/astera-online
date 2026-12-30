import { useLoader, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { configureOpaqueTransparentBody } from '../galaxy/model.js';
import { MOTHER_SHIP_BELL, MOTHER_SHIP_BELLS, MOTHER_SHIP_MODEL } from '../galaxy/pirateArt.js';
import { ENGINE_FLAME_NOISE_URL, EngineFlameBatch } from '../vfx/engineFlames.js';
import { bakeLight, bakeSky } from './bakedLight.js';
import { ORDER, RIM_FRAGMENT, RIM_VERTEX } from './Hulls.js';
import { FOE_RIM } from './kitModels.js';
import { HULL_METAL } from './shipLook.js';
import { isMesh, meshopt } from './useKitMesh.js';

export interface MotherShipLook {
  /** The hull with its thin red edge and its four flames, in model units, nose along +Z. */
  ship: THREE.Group;
  /** The four engines at `throttle` (0–1). */
  burn: (throttle: number, seconds: number) => void;
}

/** Moves all she is drawn with by this much in the order things are drawn. */
export function raiseMother(ship: THREE.Object3D, by: number): void {
  ship.traverse((o) => { if (isMesh(o)) o.renderOrder += by; });
}

/** HOW THE PIRATES' MOTHER SHIP LOOKS, ONCE: over a battle (`MotherShip.tsx`) and in the galaxy (`PirateFleets.tsx`). Lit by the hulls' own sky. */
export function useMotherShipLook(): MotherShipLook {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const gltf = useLoader(GLTFLoader, MOTHER_SHIP_MODEL, meshopt);
  const noise = useLoader(THREE.TextureLoader, ENGINE_FLAME_NOISE_URL);
  const built = useMemo(() => {
    const owned: { dispose: () => void }[] = [];
    const ship = new THREE.Group();
    ship.name = 'mother-ship';
    const screen = new THREE.Vector2(1, 1);
    const rim = new THREE.ShaderMaterial({
      vertexShader: RIM_VERTEX, fragmentShader: RIM_FRAGMENT, uniforms: { uScreen: { value: screen }, uNearer: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const sky = bakeLight(gl, bakeSky);
    owned.push(rim, sky);
    const model = gltf.scene.clone(true);
    const parts: THREE.Mesh[] = [];
    model.traverse((part) => { if (isMesh(part)) parts.push(part); });
    for (const part of parts) {
      if (!(part.material instanceof THREE.MeshStandardMaterial)) throw new Error('the mother ship model is not PBR');
      const skin = part.material.clone();
      skin.envMap = sky;
      skin.envMapIntensity = HULL_METAL.sky;
      skin.metalness = HULL_METAL.metalness;
      skin.roughness = HULL_METAL.roughness;
      configureOpaqueTransparentBody(skin);
      part.material = skin;
      part.renderOrder = ORDER;
      part.frustumCulled = false;
      const edge = new THREE.InstancedMesh(part.geometry, rim, 1);
      edge.setColorAt(0, new THREE.Color(FOE_RIM));
      edge.setMatrixAt(0, new THREE.Matrix4());
      edge.frustumCulled = false;
      edge.raycast = () => undefined;
      edge.renderOrder = ORDER - 0.1;
      part.add(edge);
      owned.push(skin, edge);
    }
    ship.add(model);
    noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
    const flames = new EngineFlameBatch(noise, { capacity: MOTHER_SHIP_BELLS.length, quality: 'standard' });
    flames.mesh.renderOrder = ORDER + 0.5;
    ship.add(flames.mesh);
    // Its GPU parts only, as the cargo rocket's (`rocketLook`): a remount draws them again.
    owned.push(flames.mesh.geometry, flames.mesh.material);
    const matrix = new THREE.Matrix4();
    const burn = (throttle: number, seconds: number): void => {
      MOTHER_SHIP_BELLS.forEach(([x, y, z], i) => {
        flames.set(i, { variant: 'siege', matrix: matrix.makeTranslation(x, y, z), length: 0.12 + 0.75 * throttle, nozzleRadius: MOTHER_SHIP_BELL, throttle, seed: 11 + i });
      });
      flames.update(seconds);
    };
    return { ship, screen, burn, owned };
  }, [gl, gltf, noise]);
  useLayoutEffect(() => { built.screen.set(size.width * dpr, size.height * dpr); }, [built, size, dpr]);
  useLayoutEffect(() => () => { for (const o of built.owned) o.dispose(); }, [built]);
  return built;
}
