import { useFrame, useLoader } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import { FOE_RIM } from './kitModels.js';
import type { TauntRing } from './battleView.js';
import { SHIP_H } from './siegeFx.js';

/**
 * A SHIELD'S LURE ON THE GROUND (meydan plan 2026-12-06; owner 2026-12-08: "neden effect yerine çizgi ile gösteriyoruz"). VFX
 * brief:
 * - What happens: each Kalkan throws a decoy field round itself; enemy fire aimed at a ship inside it bends onto the Kalkan.
 *   On the deck: a field of faint hex cells, edged by a segmented emitter ring that turns while it works.
 * - Library: cells from `em-barrier-rgb.webp` (Gabriel Aguiar `T_HexagonGrid02`, the base walls' own tech), edge from
 *   `gate-ring-scifi.webp`. Hard cells and hard segments; nothing glows round or grows.
 * - Why: the player sees which of his ships a Kalkan covers, and the enemy's, before and while the fleets fight.
 */
const HALF = GRID.size / 2;
const MOST = 48;
const OURS = new THREE.Color('#5fd0ff');
const THEIRS = new THREE.Color(FOE_RIM);
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
const M = new THREE.Matrix4();
const AT = new THREE.Vector3();
const TURN = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const SIZE = new THREE.Vector3();
const TINT = new THREE.Color();
const CELLS_ART = '/assets/vfx/library/em-barrier-rgb.webp';
const RING_ART = '/assets/vfx/library/gate-ring-scifi.webp';

export interface TauntRingsHandle { draw: (rings: readonly TauntRing[], at: (idx: number) => { x: number; y: number; h: number } | undefined) => void }

/**
 * A SHIELD'S BARRIER FRONT (K1b / X4, owner 2026-12-07; owner 2026-12-08: an effect, not a line). VFX brief:
 * - What happens: the Kalkan's energy wall stands on its 200° front just past its hull, at the hull's own flying height,
 *   turned to its mark: a curved pane of hex cells with arcs crawling through it; worn, it dims; broken, gone.
 * - Library: `em-barrier-rgb.webp` (Gabriel Aguiar `T_HexagonGrid02` + arcs), the same pane the base's energy walls use.
 *   Chosen over `t-hexagongrid02` (soft), `aegis-weave` (a fresnel bubble: a round glow) and the shield pack's curved frame
 *   (its textures are not in the library).
 * - Why: a player sees which way the wall faces and how much it has left — where to send the flankers, when to focus it.
 */
const FRONT = (200 / 180) * Math.PI;
export const WALL_HIGH = 1.3;
/** Where the pane's foot stands for a Shield flying at `h`: centred on its hull (owner 2026-12-15: not on the deck). */
export const barrierFoot = (h: number): number => h - WALL_HIGH / 2;

export const TAUNT_VERTEX = /* glsl */`
  varying vec2 vUv;
  varying vec3 vInk;
  void main() {
    vUv = uv;
    #ifdef USE_INSTANCING_COLOR
      vInk = instanceColor;
    #else
      vInk = vec3(1.0);
    #endif
    vec4 local = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * local;
  }`;
const WALL_FRAGMENT = /* glsl */`
  uniform sampler2D uArt;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vInk;
  void main() {
    float cells = texture2D(uArt, vUv * vec2(3.2, 0.9)).g;
    float arcs = texture2D(uArt, vUv * vec2(1.4, 0.7) + uTime * vec2(0.05, 0.12)).r;
    // In the air the pane has no deck to meet: full at the hull's height, thinning to nothing above and below it.
    float rise = 1.0 - abs(vUv.y - 0.5) * 2.0;
    float ends = step(0.015, vUv.x) * step(vUv.x, 0.985);
    float power = smoothstep(0.55, 0.9, arcs - cells * 0.15);
    float light = ((1.0 - cells) * 0.5 + power * 1.3) * rise * ends;
    gl_FragColor = vec4(vInk * light, 1.0);
    #include <colorspace_fragment>
  }`;
const LURE_FRAGMENT = /* glsl */`
  uniform sampler2D uArt;
  uniform sampler2D uRing;
  varying vec2 vUv;
  varying vec3 vInk;
  void main() {
    vec2 c = vUv * 2.0 - 1.0;
    float r = length(c);
    if (r > 1.0) discard;
    float cells = 1.0 - texture2D(uArt, vUv * 2.6).g;
    // Faint: two Shields side by side must not pile into one bright patch (owner 2026-12-09 M1); lining up, three rings
    // side by side still read as one blue blanket (owner 2026-12-09 R2), so the cells only touch the rim's inside and
    // the rim itself is a thin trace: the reach, not a carpet.
    float field = step(0.55, cells) * 0.03 * smoothstep(0.7, 0.95, r);
    float edge = texture2D(uRing, vUv).a * step(0.86, r);
    gl_FragColor = vec4(vInk * (field + edge * 0.3), 1.0);
    #include <colorspace_fragment>
  }`;

export function TauntRings({ ref }: { ref: Ref<TauntRingsHandle> }) {
  const [cellsArt, ringArt] = useLoader(THREE.TextureLoader, [CELLS_ART, RING_ART]);
  const time = useMemo(() => ({ value: 0 }), []);
  const fronts = useMemo(() => {
    // An open curved pane, 200° of a unit circle, standing on the deck; its middle faces +x, like the old flat front.
    const geometry = new THREE.CylinderGeometry(1, 1, WALL_HIGH, 40, 1, true, Math.PI / 2 - FRONT / 2, FRONT).translate(0, WALL_HIGH / 2, 0);
    for (const art of [cellsArt!, ringArt!]) { art.wrapS = art.wrapT = THREE.RepeatWrapping; }
    const material = new THREE.ShaderMaterial({
      vertexShader: TAUNT_VERTEX, fragmentShader: WALL_FRAGMENT, uniforms: { uArt: { value: cellsArt }, uTime: time },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    });
    const m = new THREE.InstancedMesh(geometry, material, MOST);
    m.setColorAt(0, OURS);
    m.count = 0;
    m.frustumCulled = false;
    m.renderOrder = 1;
    return { mesh: m, geometry, material };
  }, [cellsArt, ringArt, time]);
  useLayoutEffect(() => () => { fronts.geometry.dispose(); fronts.material.dispose(); }, [fronts]);
  const { mesh, geometry, material } = useMemo(() => {
    // A unit disc lying flat: the decoy field and its emitter ring.
    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      vertexShader: TAUNT_VERTEX, fragmentShader: LURE_FRAGMENT, uniforms: { uArt: { value: cellsArt }, uRing: { value: ringArt } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const m = new THREE.InstancedMesh(geometry, material, MOST);
    m.setColorAt(0, OURS);
    m.count = 0;
    m.frustumCulled = false;
    m.renderOrder = 1;
    return { mesh: m, geometry, material };
  }, [cellsArt, ringArt]);
  useLayoutEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  const clock = useMemo(() => ({ t: 0 }), []);
  useFrame((_, delta) => { clock.t += delta; time.value = clock.t; });
  useImperativeHandle(ref, () => ({
    draw: (rings, at) => {
      let n = 0, f = 0;
      for (const r of rings.slice(0, MOST)) {
        const p = at(r.idx) ?? { ...r, h: SHIP_H };
        if (r.lure) {
          // The dashes creep round, slowly: it is working.
          TURN.setFromAxisAngle(UP, clock.t * (r.team === 'ATTACK' ? 0.35 : -0.35)).multiply(FLAT);
          M.compose(AT.set(p.x - HALF, 0.07, p.y - HALF), TURN, SIZE.set(r.radius, r.radius, r.radius));
          mesh.setMatrixAt(n, M);
          mesh.setColorAt(n, TINT.copy(r.team === 'ATTACK' ? OURS : THEIRS).multiplyScalar(0.4));
          n++;
        }
        if (r.guard > 0) {
          // The barrier: its width is what is left of it; it does not creep, it faces.
          TURN.setFromAxisAngle(UP, r.face);
          const reach = 1.45, thick = 0.35 + 0.65 * r.guard;
          M.compose(AT.set(p.x - HALF, barrierFoot(p.h), p.y - HALF), TURN, SIZE.set(reach, 1, reach));
          fronts.mesh.setMatrixAt(f, M);
          fronts.mesh.setColorAt(f, TINT.copy(r.team === 'ATTACK' ? OURS : THEIRS).multiplyScalar(thick));
          f++;
        }
      }
      fronts.mesh.count = f;
      fronts.mesh.instanceMatrix.needsUpdate = true;
      if (fronts.mesh.instanceColor) fronts.mesh.instanceColor.needsUpdate = true;
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  }), [mesh, clock, fronts, time]);
  return <><primitive object={mesh} /><primitive object={fronts.mesh} /></>;
}
