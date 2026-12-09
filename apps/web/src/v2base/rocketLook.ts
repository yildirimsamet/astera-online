import { useLoader, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { configureOpaqueTransparentBody } from '../galaxy/model.js';
import { spaceSkyCube } from '../galaxy/SpaceLighting.js';
import { REFLECTION, roomLight } from './BuildingModels.js';
import { ORDER, RIM_FRAGMENT, RIM_VERTEX } from './Hulls.js';
import { rimOf } from './kitModels.js';
import { FLAME_TOP, ROCKET_MODEL, rocketFrom, setLegs, shadowAt, shadowRadius, type Rocket } from './rocket.js';
import { meshopt } from './useKitMesh.js';

/**
 * HOW THE CARGO ROCKET LOOKS, ONCE (owner 2026-12-05; agy's model since 2026-12-09): the model lit by the hulls' sky, its
 * cyan rim, flame and contact shadow. The raid (`Rocket.tsx`), the base (`PadRocket.tsx`) and a flight in the galaxy
 * (`CargoRocket.tsx`) all draw it through here.
 */
export const FLAME_VERTEX = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FLAME_FRAGMENT = /* glsl */`
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    float along = 1.0 - vUv.y;
    vec3 hot = vec3(1.0, 0.957, 0.847);
    vec3 warm = vec3(1.0, 0.478, 0.172);
    vec3 col = mix(hot, warm, smoothstep(0.0, 0.55, along));
    float alpha = pow(1.0 - along, 1.6);
    gl_FragColor = vec4(col, alpha * (0.88 + 0.12 * sin(uTime * 47.0)));
  }`;

/** The edge of a contact shadow, as a GLSL expression of `vUv`: a hard ellipse, a little lighter at its rim. The ships' shadows use it too. */
export const SHADOW_DISC = 'step(length(vUv - 0.5) * 2.0, 1.0) * (1.0 - 0.35 * length(vUv - 0.5) * 2.0)';

/** The cyan of the rocket's neon rings. */
export const NEON = '#4fe3ff';

export interface RocketLook {
  rocket: Rocket;
  /** The rocket, its flame and its shadow: add anything else that moves with them here. */
  group: THREE.Group;
  screen: THREE.Vector2;
  flameMaterial: THREE.ShaderMaterial;
  shadow: THREE.Mesh;
  shadowMaterial: THREE.ShaderMaterial;
  /** The hulls' sky as a lighting map, and the cyan of the rocket's rings (`NEON`): the loot is lit by the one and flashes the other. */
  sky: THREE.Texture;
  neon: { color: THREE.Color };
  owned: { dispose: () => void }[];
}

/** Builds the rocket drawn `scale` times its model's size. Everything is disposed on unmount. */
export function useRocketLook(scale: number): RocketLook {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const gltf = useLoader(GLTFLoader, ROCKET_MODEL, meshopt);
  const built = useMemo(() => {
    const owned: { dispose: () => void }[] = [];
    const rocket = rocketFrom(gltf.scene);
    const pmrem = new THREE.PMREMGenerator(gl);
    const cube = spaceSkyCube();
    const sky = pmrem.fromCubemap(cube).texture;
    cube.dispose();
    pmrem.dispose();
    owned.push(sky);
    // agy's baked skin, mirroring the soft room light the base's buildings mirror (it lands among them); its glow map
    // is only where the rings shine, coloured by `emissive` (NEON at rest, the loot's vein when it flashes).
    if (!(rocket.hull.material instanceof THREE.MeshStandardMaterial)) throw new Error('the cargo rocket model is not PBR');
    const skin = rocket.hull.material.clone();
    skin.envMap = roomLight(gl);
    skin.envMapIntensity = REFLECTION;
    skin.emissive = new THREE.Color(NEON);
    skin.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#ifdef USE_EMISSIVEMAP
        vec4 glow = texture2D(emissiveMap, vEmissiveMapUv);
        totalEmissiveRadiance *= max(glow.r, max(glow.g, glow.b));
      #endif`);
    };
    skin.customProgramCacheKey = () => 'cargo-rocket-skin';
    const neon = { color: skin.emissive };
    // As the hulls: a solid body kept late in the transparent queue, so the rim and the depth clear order around it.
    configureOpaqueTransparentBody(skin);
    const screen = new THREE.Vector2(1, 1);
    const rimMaterial = new THREE.ShaderMaterial({
      vertexShader: RIM_VERTEX, fragmentShader: RIM_FRAGMENT, uniforms: { uScreen: { value: screen }, uNearer: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const flameMaterial = new THREE.ShaderMaterial({
      vertexShader: FLAME_VERTEX, fragmentShader: FLAME_FRAGMENT, uniforms: { uTime: { value: 0 } },
      transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    owned.push(skin, rimMaterial, flameMaterial, rocket.flame.geometry);

    // Every part wears the skin; the hull also wears the hulls' rim, drawn just before it.
    rocket.root.traverse((part) => { if (part instanceof THREE.Mesh) { part.material = skin; part.renderOrder = ORDER; part.raycast = () => undefined; } });
    const rim = new THREE.InstancedMesh(rocket.hull.geometry, rimMaterial, 1);
    rim.setColorAt(0, new THREE.Color(rimOf('SHIELD', 'ATTACK')));
    rim.setMatrixAt(0, new THREE.Matrix4());
    rim.frustumCulled = false;
    rim.raycast = () => undefined;
    rocket.hull.add(rim);
    owned.push(rim);
    rim.renderOrder = ORDER - 0.1;
    rocket.root.scale.setScalar(scale);
    rocket.root.visible = false;
    rocket.flame.material = flameMaterial;
    rocket.flame.frustumCulled = false;
    rocket.flame.renderOrder = ORDER + 0.5;

    // A hard-edged dark ellipse on the ground, so it stands on something and shows where it will land.
    const shadowMaterial = new THREE.ShaderMaterial({
      vertexShader: FLAME_VERTEX, uniforms: { uAlpha: { value: 0 } }, transparent: true, depthWrite: false, toneMapped: false,
      fragmentShader: /* glsl */`
        uniform float uAlpha;
        varying vec2 vUv;
        void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, uAlpha * ${SHADOW_DISC}); }`,
    });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMaterial);
    shadow.renderOrder = 1;
    shadow.frustumCulled = false;
    shadow.visible = false;
    owned.push(shadowMaterial, shadow.geometry);
    const group = new THREE.Group();
    group.add(rocket.root, rocket.flame, shadow);
    return { rocket, group, screen, flameMaterial, shadow, shadowMaterial, sky, neon, owned };
  }, [gl, gltf, scale]);
  useLayoutEffect(() => { built.screen.set(size.width * dpr, size.height * dpr); }, [built, size, dpr]);
  useLayoutEffect(() => () => { for (const o of built.owned) o.dispose(); }, [built]);
  return built;
}

/** Hides the whole rocket: hull, flame, shadow. */
export function hideRocket(look: RocketLook): void {
  look.rocket.root.visible = false;
  look.rocket.flame.visible = false;
  look.shadow.visible = false;
}

/** Puts the rocket at world `(x, z)`, `base` above the ground and `h` above that, with its legs, flame and shadow to match. */
export function poseRocket(
  look: RocketLook, scale: number, at: { x: number; z: number }, base: number,
  pose: { h: number; legs: number; burn: boolean }, flameLength: number, seconds: number,
): void {
  const { rocket, shadow } = look;
  rocket.root.visible = true;
  setLegs(rocket, pose.legs);
  rocket.root.position.set(at.x, base + pose.h, at.z);
  const ground = shadowAt(pose.h);
  shadow.visible = true;
  shadow.position.set(at.x, base + 0.06, at.z);
  shadow.scale.setScalar(2 * shadowRadius(scale) * ground.scale);
  look.shadowMaterial.uniforms.uAlpha!.value = ground.alpha;
  rocket.flame.visible = pose.burn;
  if (pose.burn) {
    rocket.flame.position.set(at.x, base + pose.h + FLAME_TOP * scale, at.z);
    rocket.flame.scale.set(scale, flameLength * scale * (0.88 + 0.12 * Math.sin(seconds * 47)), scale);
    look.flameMaterial.uniforms.uTime!.value = seconds;
  }
}
