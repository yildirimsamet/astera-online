import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { configureOpaqueTransparentBody } from '../galaxy/model.js';
import { spaceSkyCube } from '../galaxy/SpaceLighting.js';
import { ORDER, RIM_FRAGMENT, RIM_VERTEX } from './Hulls.js';
import { rimOf } from './kitModels.js';
import { FLAME_TOP, buildRocket, hullTexture, setLegs, shadowAt, shadowRadius, type Rocket } from './rocket.js';

/**
 * HOW THE CARGO ROCKET LOOKS, ONCE (owner 2026-12-05): the model, its sky-lit materials, painted skin, cyan rim, flame and
 * contact shadow. The raid (`Rocket.tsx`) and the base (`PadRocket.tsx`) both draw it through here.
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
  neon: THREE.MeshBasicMaterial;
  owned: { dispose: () => void }[];
}

/** Builds the rocket drawn `scale` times its model's size. Everything is disposed on unmount. */
export function useRocketLook(scale: number): RocketLook {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const built = useMemo(() => {
    const owned: { dispose: () => void }[] = [];
    const rocket = buildRocket();
    const pmrem = new THREE.PMREMGenerator(gl);
    const cube = spaceSkyCube();
    const sky = pmrem.fromCubemap(cube).texture;
    cube.dispose();
    pmrem.dispose();
    owned.push(sky);
    const lit = (color: string, metalness: number, roughness: number, envMapIntensity: number) =>
      new THREE.MeshStandardMaterial({ color, metalness, roughness, envMap: sky, envMapIntensity });
    // The skin is painted (`hullTexture`); where there is no canvas the hull is a plain steel.
    const skin = hullTexture();
    const gunmetal = lit(skin ? '#ffffff' : '#6f7a88', 0.45, 0.5, 1.6);
    gunmetal.emissive = new THREE.Color('#0c1118');
    if (skin) { gunmetal.map = skin; owned.push(skin); }
    const black = lit('#0d0f12', 0.6, 0.6, 0.9);
    const neon = new THREE.MeshBasicMaterial({ color: NEON, toneMapped: false });
    // As the hulls: a solid body kept late in the transparent queue, so the rim and the depth clear order around it.
    for (const m of [gunmetal, black, neon]) configureOpaqueTransparentBody(m);
    const screen = new THREE.Vector2(1, 1);
    const rimMaterial = new THREE.ShaderMaterial({
      vertexShader: RIM_VERTEX, fragmentShader: RIM_FRAGMENT, uniforms: { uScreen: { value: screen }, uNearer: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const flameMaterial = new THREE.ShaderMaterial({
      vertexShader: FLAME_VERTEX, fragmentShader: FLAME_FRAGMENT, uniforms: { uTime: { value: 0 } },
      transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    owned.push(gunmetal, black, neon, rimMaterial, flameMaterial, rocket.body, rocket.flame.geometry);

    // The placeholder hull gives way to the drawn one; the legs wear the black.
    rocket.root.remove(rocket.root.children[0]!);
    for (const leg of rocket.legs) for (const part of leg.children) if (part instanceof THREE.Mesh) { part.material = black; part.renderOrder = ORDER; owned.push(part.geometry as THREE.BufferGeometry); }
    const body = new THREE.InstancedMesh(rocket.body, [gunmetal, black, neon], 1);
    const rim = new THREE.InstancedMesh(rocket.body, rimMaterial, 1);
    rim.setColorAt(0, new THREE.Color(rimOf('SHIELD', 'ATTACK')));
    for (const mesh of [rim, body]) {
      mesh.setMatrixAt(0, new THREE.Matrix4());
      mesh.frustumCulled = false;
      mesh.raycast = () => undefined;
      rocket.root.add(mesh);
    }
    rim.renderOrder = ORDER - 0.1;
    body.renderOrder = ORDER;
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
  }, [gl, scale]);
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
