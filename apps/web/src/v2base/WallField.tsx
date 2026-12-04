import { useFrame, useLoader } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { SceneItem } from './baseView.js';
import { LAYER } from './Ground.js';
import { wallGates, wallLinks } from './wallModel.js';

/**
 * THE ELECTROMAGNETIC BARRIER (owner 2026-12-03: "uzay oyunuyuz, sur ne alaka"). VFX brief:
 * - In the world: two emitter masts hold a charged field between them, however long the line; arcs crawl through
 *   its cells and current runs along its top and bottom edges. At a gate tile, the field stops at its two edge
 *   masts; flat on the ground across the opening lies an opaque amber-striped hazard threshold plate, with one
 *   thin amber energy bar across the opening at 0.18 height.
 * - Library: Unique Shields & Barriers Vol. 1, `vfx_SciFiShield09` (two pillars and a field): its own shader
 *   rebuilt (electric noise less a hexagon grid, plus the edge, over a smoked pane), `T_Noise08` and
 *   `T_HexagonGrid02` packed in `em-barrier-rgb.webp`. Gate threshold strip and bar are plain sharp geometry
 *   with no glow.
 * - Why: what stops a ship here is power, not stone: the field's colour says how strong it is, a gate reads as
 *   a framed doorway at a glance, and a fallen post leaves a dark gap the eye finds at once.
 * Under an EMP (owner 2026-12-03, G7b): the power is cut; the rail and gate floor strip stay, the gate bar goes
 * out, and what charge is left spits out of a pane here and there and dies again.
 */
const ART = '/assets/vfx/library/em-barrier-rgb.webp';
const FIELD = { bottom: 0.06, top: 1.06, gap: 0.2 } as const;
const RAIL = { height: 0.05, width: 0.14, color: '#39414e' } as const;
const STRIP = { length: 0.9, width: 0.28, plate: '#1e242e', amber: '#ffb347' } as const;
const BAR = { y: 0.18, size: 0.055, color: '#ffb347' } as const;
/** The field's colour by strength. */
const TONES = ['#2f86ff', '#22d0ff', '#a75cff'] as const;

const VERTEX = /* glsl */`
  attribute float aTier;
  attribute float aDark;
  varying vec2 vAt;
  varying float vTier;
  varying float vDark;
  void main() {
    vec4 world = instanceMatrix * vec4(position, 1.0);
    vAt = vec2(world.x + world.z, position.y);
    vTier = aTier;
    vDark = aDark;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
const FRAGMENT = /* glsl */`
  uniform sampler2D uArt;
  uniform float uTime;
  uniform vec3 uTones[3];
  varying vec2 vAt;
  varying float vTier;
  varying float vDark;
  void main() {
    vec3 tone = vTier > 2.5 ? uTones[2] : vTier > 1.5 ? uTones[1] : uTones[0];
    float arcs = texture2D(uArt, vAt * vec2(0.21, 0.42) + uTime * vec2(0.055, 0.09)).r;
    arcs = max(arcs, texture2D(uArt, vAt * vec2(0.33, 0.6) - uTime * vec2(0.09, 0.05)).r * 0.8);
    float cells = texture2D(uArt, vAt * vec2(0.62, 1.2)).g;
    float flow = texture2D(uArt, vec2(vAt.x * 0.4 - uTime * 0.25, 0.3)).b;
    float edge = smoothstep(0.40, 0.5, abs(vAt.y));
    float rim = smoothstep(0.455, 0.475, abs(vAt.y)) * (0.75 + 0.5 * flow);
    float power = smoothstep(0.50, 0.86, arcs - cells * 0.16);
    float light = power * 0.85 + (1.0 - cells) * 0.07 + edge * 0.10 + rim * 0.8;
    vec3 c = tone * light + vec3(1.0) * smoothstep(0.7, 1.15, light) * 0.4;
    if (vDark > 0.5) {
      float beat = fract(sin(floor(uTime * 7.0) * 12.9898 + floor(vAt.x * 0.5) * 78.233) * 43758.5453);
      float spit = step(0.94, beat) * power;
      gl_FragColor = vec4(tone * spit * 0.7, spit * 0.25);
      #include <colorspace_fragment>
      return;
    }
    // Premultiplied: the light adds itself, the smoked pane darkens what is behind.
    gl_FragColor = vec4(c + tone * 0.06, 0.12 + 0.3 * clamp(light, 0.0, 1.0));
    #include <colorspace_fragment>
  }`;

const STRIP_VERTEX = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0);
  }`;
const STRIP_FRAGMENT = /* glsl */`
  uniform vec3 uPlate;
  uniform vec3 uAmber;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * vec2(0.9, 0.28);
    float phase = (p.x + p.y) * 4.5;
    float w = max(fwidth(phase), 0.02);
    float stripe = 1.0 - smoothstep(0.25 - w, 0.25 + w, abs(fract(phase) - 0.5));
    float rim = step(0.415, abs(p.x)) + step(0.115, abs(p.y));
    vec3 c = rim > 0.5 ? uPlate : mix(uPlate, uAmber, stripe);
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

export function WallField({ items }: { items: readonly SceneItem[] }) {
  const links = useMemo(() => wallLinks(items), [items]);
  const gates = useMemo(() => wallGates(items), [items]);
  const litGates = useMemo(() => gates.filter((g) => !g.dark), [gates]);
  const art = useLoader(THREE.TextureLoader, ART);
  const rails = useRef<THREE.InstancedMesh>(null);
  const fields = useRef<THREE.InstancedMesh>(null);
  const strips = useRef<THREE.InstancedMesh>(null);
  const bars = useRef<THREE.InstancedMesh>(null);
  const rail = useMemo(() => new THREE.BoxGeometry(1, RAIL.height, RAIL.width), []);
  const stripGeo = useMemo(() => new THREE.PlaneGeometry(STRIP.length, STRIP.width).rotateX(-Math.PI / 2), []);
  const barGeo = useMemo(() => new THREE.BoxGeometry(1 - FIELD.gap * 2, BAR.size, BAR.size), []);
  const pane = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.setAttribute('aTier', new THREE.InstancedBufferAttribute(new Float32Array(links.map((l) => l.tier)), 1));
    g.setAttribute('aDark', new THREE.InstancedBufferAttribute(new Float32Array(links.map((l) => (l.dark ? 1 : 0))), 1));
    return g;
  }, [links]);
  const material = useMemo(() => {
    const map = art.clone();
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.needsUpdate = true;
    return new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uArt: { value: map }, uTime: { value: 0 }, uTones: { value: TONES.map((t) => new THREE.Color(t)) } },
    });
  }, [art]);
  const stripMaterial = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: STRIP_VERTEX, fragmentShader: STRIP_FRAGMENT, transparent: false, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { uPlate: { value: new THREE.Color(STRIP.plate) }, uAmber: { value: new THREE.Color(STRIP.amber) } },
  }), []);
  useLayoutEffect(() => () => { rail.dispose(); stripGeo.dispose(); barGeo.dispose(); }, [rail, stripGeo, barGeo]);
  useLayoutEffect(() => () => { pane.dispose(); }, [pane]);
  useLayoutEffect(() => () => { material.dispose(); stripMaterial.dispose(); }, [material, stripMaterial]);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const turn = new THREE.Matrix4();
    const size = new THREE.Vector3();
    const fullH = FIELD.top - FIELD.bottom;
    links.forEach((l, i) => {
      turn.makeRotationY(l.along === 'x' ? 0 : -Math.PI / 2);
      rails.current?.setMatrixAt(i, m.makeTranslation(l.wx, RAIL.height / 2, l.wz).multiply(turn).scale(size.set(l.span, 1, 1)));
      // Cut back only where a post stands; between them the field runs on without a seam.
      const a = l.postA ? FIELD.gap : 0;
      const b = l.postB ? FIELD.gap : 0;
      const shift = (a - b) / 2;
      size.set(Math.max(0, l.span - a - b), fullH, 1);
      m.makeTranslation(l.wx + (l.along === 'x' ? shift : 0), FIELD.bottom + fullH / 2, l.wz + (l.along === 'z' ? shift : 0));
      fields.current?.setMatrixAt(i, m.multiply(turn).scale(size));
    });
    gates.forEach((g, i) => {
      turn.makeRotationY(g.along === 'x' ? 0 : -Math.PI / 2);
      strips.current?.setMatrixAt(i, m.makeTranslation(g.wx, 0, g.wz).multiply(turn));
    });
    litGates.forEach((g, i) => {
      turn.makeRotationY(g.along === 'x' ? 0 : -Math.PI / 2);
      bars.current?.setMatrixAt(i, m.makeTranslation(g.wx, BAR.y, g.wz).multiply(turn));
    });
    for (const mesh of [rails.current, fields.current, strips.current, bars.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [links, gates, litGates]);
  useFrame(({ clock }) => { material.uniforms.uTime!.value = clock.elapsedTime; });
  if (links.length === 0 && gates.length === 0) return null;
  return (
    <>
      {links.length > 0 && (
        <>
          <instancedMesh key={`r${String(links.length)}`} ref={rails} args={[rail, undefined, links.length]} receiveShadow raycast={() => undefined}>
            <meshStandardMaterial color={RAIL.color} roughness={0.45} metalness={0.6} />
          </instancedMesh>
          <instancedMesh key={`f${String(links.length)}`} ref={fields} args={[pane, material, links.length]} raycast={() => undefined} />
        </>
      )}
      {gates.length > 0 && (
        <instancedMesh key={`s${String(gates.length)}`} ref={strips} args={[stripGeo, stripMaterial, gates.length]} renderOrder={LAYER.slab} raycast={() => undefined} />
      )}
      {litGates.length > 0 && (
        <instancedMesh key={`b${String(litGates.length)}`} ref={bars} args={[barGeo, undefined, litGates.length]} raycast={() => undefined}>
          <meshBasicMaterial color={BAR.color} toneMapped={false} />
        </instancedMesh>
      )}
    </>
  );
}
