import { useFrame, useLoader } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GRID } from '@astera/rules/base2d';
import { uploadFirst } from './instanceUpload.js';
import { MOST_TAUNTS } from './Fleet.js';
import { FOE_RIM } from './kitModels.js';
import type { TauntRing } from './battleView.js';
import { DOME_HIT_S, domeStrike, type DomeHit } from './domeHits.js';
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
const DOME_ART = '/assets/vfx/guardian-dome.glb';

export interface TauntRingsHandle { /** A shot stops on a dome at this place (base tiles) in `after` s. */ hit: (x: number, y: number, after: number) => void; draw: (rings: readonly TauntRing[], at: (idx: number) => { x: number; y: number; h: number } | undefined) => void }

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

/**
 * A GUARDIAN'S DOME (owner K2, docs/savas-zekasi-plani-2026-12-16.md §6 G3). VFX brief:
 * - What happens: the Guardian's generator holds a dome of hard hex plates round it, over the ships beside it; foe fire
 *   from outside stops on it: the plates struck light, and the blow runs over the shell from there. Its lowest row is its
 *   charge, a ring of plates that empties round the circle as it wears; the last ones stutter; broken, it bursts off
 *   (`domeShatterOf`) and nothing is left; back up, the ring fills again.
 * - One look whatever happens (owner 2026-12-31): it came up as a whole dome and turned into a bare ring half a second
 *   later, and nobody could tell which meant what. Now the shell is always there, faint, and only the ring says how much.
 * - Library: `assets/source/battle-fx/guardian-dome/guardian-dome-raw.glb` (91 plates with gaps, each vertex carrying its
 *   plate's id and centre), tinted as the Shield's front. No texture: the plates and their rims are the cells.
 * - Why: the player sees which ships the dome covers, how much it has left, and when it falls — the moment to dive in.
 */
const DOME_VERTEX = /* glsl */`
  attribute float _cell_id;
  attribute vec3 _cell_centre;
  attribute float aLeft;
  attribute float aRise;
  attribute vec3 aHit;
  varying vec3 vHit;
  varying vec3 vInk;
  varying vec3 vLocal;
  varying vec3 vCentre;
  varying float vCorner;
  varying float vCell;
  varying float vLeft;
  varying float vRise;
  void main() {
    #ifdef USE_INSTANCING_COLOR
      vInk = instanceColor;
    #else
      vInk = vec3(1.0);
    #endif
    vLocal = position;
    vCentre = _cell_centre;
    vCorner = length(position - _cell_centre); // every vertex is a plate's corner
    vCell = _cell_id;
    vLeft = aLeft;
    vRise = aRise;
    vHit = aHit;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }`;
const DOME_FRAGMENT = /* glsl */`
  uniform float uTime;
  varying vec3 vInk;
  varying vec3 vLocal;
  varying vec3 vCentre;
  varying float vCorner;
  varying float vCell;
  varying float vLeft;
  varying float vRise;
  varying vec3 vHit;
  float hash(float n) { return fract(sin(n * 12.9898 + 1.7) * 43758.5453); }
  void main() {
    float h = hash(vCell);
    // the ring's plates, counted round the circle: those within its charge are lit, the spent ones only outlined
    float round = atan(vCentre.x, vCentre.z) / 6.2831853 + 0.5;
    float ring = step(vCentre.y, 0.3);
    float lit = step(round, vLeft * vRise + 0.001);
    // nearly spent, the lit ones stutter: hard on and off, each plate in its own time
    lit *= mix(1.0, step(0.35, fract(h * 5.0 + uTime * 3.5)), step(vLeft, 0.3));
    float d = length(vLocal - vCentre) / max(vCorner, 1e-4);
    float rim = smoothstep(0.72, 0.9, d);
    // a charge steps from plate to plate: a hard on/off, nothing that swells
    float charge = step(0.9, fract(h * 7.0 + uTime * 0.3));
    // the shell over the ships is a trace: they, and those under the next dome, must read through it (owner 2026-12-09
    // "Effect'e boğmamalıyız"; 2026-12-22 GF-15)
    float shell = (1.0 - ring) * rim * 0.016;
    float gauge = ring * (rim * 0.06 + lit * (0.05 + rim * 0.26 + charge * 0.06));
    // the plates round the stop light, each plate whole, and go out; the blow runs over the shell from there
    float toward = dot(normalize(vCentre), normalize(vec3(vHit.x, 0.35, vHit.y)));
    float struck = vHit.z * smoothstep(0.86, 0.97, toward);
    float gone = acos(clamp(toward, -1.0, 1.0)) / 3.1415927;
    float wave = vHit.z * step(abs(gone - (1.0 - vHit.z) * 0.9), 0.09);
    gl_FragColor = vec4(vInk * (shell + gauge + struck * (0.12 + rim * 0.6) + wave * (0.01 + rim * 0.12)), 1.0);
    #include <colorspace_fragment>
  }`;
/** The dome's height over its reach: it stands over the ships flying in it (`SHIP_H`), not as high as it is wide. */
const DOME_RISE = 0.75;
/** Seconds a dome's ring takes to fill when it comes up. */
const DOME_RAISE_S = 0.5;

export function TauntRings({ ref }: { ref: Ref<TauntRingsHandle> }) {
  const [cellsArt, ringArt] = useLoader(THREE.TextureLoader, [CELLS_ART, RING_ART]);
  const domeArt = useLoader(GLTFLoader, DOME_ART);
  const time = useMemo(() => ({ value: 0 }), []);
  const domes = useMemo(() => {
    let source: THREE.BufferGeometry | undefined;
    domeArt.scene.traverse((o) => {
      if (source || !(o instanceof THREE.Mesh)) return;
      const geometry: unknown = o.geometry;
      if (geometry instanceof THREE.BufferGeometry) source = geometry;
    });
    const geometry = (source ?? new THREE.BufferGeometry()).clone();
    const left = new THREE.InstancedBufferAttribute(new Float32Array(MOST_TAUNTS), 1);
    const rise = new THREE.InstancedBufferAttribute(new Float32Array(MOST_TAUNTS), 1);
    geometry.setAttribute('aLeft', left);
    geometry.setAttribute('aRise', rise);
    const hit = new THREE.InstancedBufferAttribute(new Float32Array(MOST_TAUNTS * 3), 3);
    geometry.setAttribute('aHit', hit);
    const material = new THREE.ShaderMaterial({
      vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT, uniforms: { uTime: time },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    });
    const m = new THREE.InstancedMesh(geometry, material, MOST_TAUNTS);
    m.setColorAt(0, OURS);
    m.count = 0;
    m.frustumCulled = false;
    m.renderOrder = 1;
    return { mesh: m, geometry, material, left, rise, hit, hits: [] as DomeHit[], raisedAt: new Map<number, number>() };
  }, [domeArt, time]);
  useLayoutEffect(() => () => { domes.geometry.dispose(); domes.material.dispose(); }, [domes]);
  const fronts = useMemo(() => {
    // An open curved pane, 200° of a unit circle, standing on the deck; its middle faces +x, like the old flat front.
    const geometry = new THREE.CylinderGeometry(1, 1, WALL_HIGH, 40, 1, true, Math.PI / 2 - FRONT / 2, FRONT).translate(0, WALL_HIGH / 2, 0);
    for (const art of [cellsArt!, ringArt!]) { art.wrapS = art.wrapT = THREE.RepeatWrapping; }
    const material = new THREE.ShaderMaterial({
      vertexShader: TAUNT_VERTEX, fragmentShader: WALL_FRAGMENT, uniforms: { uArt: { value: cellsArt }, uTime: time },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    });
    const m = new THREE.InstancedMesh(geometry, material, MOST_TAUNTS);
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
    const m = new THREE.InstancedMesh(geometry, material, MOST_TAUNTS);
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
    hit: (x, y, after) => { domes.hits.push({ x, y, at: clock.t + after }); },
    draw: (rings, at) => {
      let n = 0, f = 0, d = 0;
      domes.hits = domes.hits.filter((h) => clock.t < h.at + DOME_HIT_S);
      const standing = new Set<number>();
      for (const r of rings.slice(0, MOST_TAUNTS)) {
        const p = at(r.idx) ?? { ...r, h: SHIP_H };
        if (r.lure) {
          // The dashes creep round, slowly: it is working.
          TURN.setFromAxisAngle(UP, clock.t * (r.team === 'ATTACK' ? 0.35 : -0.35)).multiply(FLAT);
          M.compose(AT.set(p.x - HALF, 0.07, p.y - HALF), TURN, SIZE.set(r.radius, r.radius, r.radius));
          mesh.setMatrixAt(n, M);
          mesh.setColorAt(n, TINT.copy(r.team === 'ATTACK' ? OURS : THEIRS).multiplyScalar(0.4));
          n++;
        }
        if (r.dome > 0) {
          // The dome: on the deck under the Guardian, round it; what is left of it is how much of its ring is lit.
          if (r.guard <= 0) { domes.raisedAt.delete(r.idx); continue; }
          const since = domes.raisedAt.get(r.idx) ?? clock.t;
          standing.add(r.idx);
          domes.raisedAt.set(r.idx, since);
          M.compose(AT.set(p.x - HALF, 0.05, p.y - HALF), TURN.identity(), SIZE.set(r.dome, r.dome * DOME_RISE, r.dome));
          domes.mesh.setMatrixAt(d, M);
          domes.mesh.setColorAt(d, TINT.copy(r.team === 'ATTACK' ? OURS : THEIRS));
          domes.left.setX(d, r.guard);
          domes.rise.setX(d, Math.min(1, (clock.t - since) / DOME_RAISE_S));
          const struck = domeStrike(domes.hits, { x: p.x, y: p.y, dome: r.dome }, clock.t);
          domes.hit.setXYZ(d, struck?.x ?? 1, struck?.z ?? 0, struck?.power ?? 0);
          d++;
          continue;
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
      for (const idx of domes.raisedAt.keys()) if (!standing.has(idx)) domes.raisedAt.delete(idx);
      domes.mesh.count = d;
      uploadFirst(domes.mesh.instanceMatrix, d);
      if (domes.mesh.instanceColor) uploadFirst(domes.mesh.instanceColor, d);
      uploadFirst(domes.left, d);
      uploadFirst(domes.rise, d);
      uploadFirst(domes.hit, d);
      fronts.mesh.count = f;
      uploadFirst(fronts.mesh.instanceMatrix, f);
      if (fronts.mesh.instanceColor) uploadFirst(fronts.mesh.instanceColor, f);
      mesh.count = n;
      uploadFirst(mesh.instanceMatrix, n);
      if (mesh.instanceColor) uploadFirst(mesh.instanceColor, n);
    },
  }), [mesh, clock, fronts, domes, time]);
  return <><primitive object={mesh} /><primitive object={fronts.mesh} /><primitive object={domes.mesh} /></>;
}
