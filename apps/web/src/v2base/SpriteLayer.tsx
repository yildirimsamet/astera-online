import { useFrame, useLoader } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { phaseOf, type SceneItem } from './baseView.js';
import { PAINTED_SEEN } from './cameraView.js';
import { FLAT, LAYER } from './Ground.js';
import type { Motion } from './machines.js';
import type { SpriteSheet } from './spriteArt.generated.js';
import { UNIT, bySheet, lookOf, sheetOf, type Live, type Look, type MaskOf } from './spriteModel.js';
import { ScenePending } from './sceneReady.js';

/**
 * THE PAINTED BASE, DRAWN. One instanced draw for each sheet: a quad facing the camera, as deep as its
 * footprint's centre (for square footprints that never overlap, the centre's depth alone puts every
 * pair in the right order), its edge cut by the painting's own outline. Lit parts of a painting (molten
 * alloy, crystal, a muzzle) breathe while the machine works and go dark when it stops.
 */
export interface SpriteLive extends Live {
  /** Its lit parts: `on` breathe, `off` are dark, `still` as painted. */
  mode?: 'on' | 'off' | 'still';
}
interface Props {
  items: readonly SceneItem[];
  live?: ReadonlyMap<string, SpriteLive> | undefined;
  selectedId?: string | null;
  /** Held above the ground (being moved). */
  lifted?: boolean;
  motion?: ((item: SceneItem, seconds: number) => Motion | null) | undefined;
}

const artUrl = (sheet: string): string => `/assets/v2base/art/${sheet}.webp`;

/** Each sheet's alpha, an eighth as wide, read once for taps. */
const MASKS = new Map<string, { w: number; h: number; a: Uint8ClampedArray }>();
function keepMask(sheet: string, image: CanvasImageSource & { width: number; height: number }): void {
  if (MASKS.has(sheet)) return;
  const w = Math.max(1, Math.round(image.width / 4));
  const h = Math.max(1, Math.round(image.height / 4));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) return;
  g.drawImage(image, 0, 0, w, h);
  MASKS.set(sheet, { w, h, a: g.getImageData(0, 0, w, h).data });
}
export const maskAt: MaskOf = (name, frame, x, y) => {
  const mask = MASKS.get(name);
  const sheet = sheetOf(name);
  const at = sheet?.frames[frame];
  if (!mask || !sheet || !at) return 0;
  const px = Math.min(mask.w - 1, Math.floor(((at[0] + x * sheet.cell[0]) / sheet.sheet[0]) * mask.w));
  const py = Math.min(mask.h - 1, Math.floor(((at[1] + y * sheet.cell[1]) / sheet.sheet[1]) * mask.h));
  return (mask.a[(py * mask.w + px) * 4 + 3] ?? 0) / 255;
};

const VERTEX = /* glsl */`
  attribute vec3 aAt;
  attribute vec2 aFrame;
  attribute vec4 aForm; // mirrored (±1), scale, stretch, lift
  attribute vec4 aMood; // lit parts (0 as painted, 1 breathing, 2 dark), chosen, phase, hurt
  uniform vec2 uSheet, uCell, uFoot;
  uniform float uUnit;
  varying vec2 vUv;
  varying vec4 vEdge;
  varying vec4 vMood;
  void main() {
    vec2 c = position.xy + 0.5;
    vec2 px = vec2(c.x * uCell.x, (1.0 - c.y) * uCell.y);
    vUv = vec2(aFrame.x + px.x, uSheet.y - aFrame.y - px.y) / uSheet;
    vEdge = vec4(aFrame.x + 1.0, uSheet.y - aFrame.y - uCell.y + 1.0, aFrame.x + uCell.x - 1.0, uSheet.y - aFrame.y - 1.0) / uSheet.xyxy;
    vMood = aMood;
    vec2 off = vec2((px.x - uFoot.x) * aForm.x, uFoot.y - px.y) * uUnit * aForm.y;
    off.x *= mix(1.0, 1.0 / aForm.z, 0.4);
    off.y *= off.y > 0.0 ? aForm.z : 1.0;
    vec4 at = viewMatrix * vec4(aAt + vec3(0.0, aForm.w, 0.0), 1.0);
    at.xy += off;
    gl_Position = projectionMatrix * at;
  }`;

const FRAGMENT = /* glsl */`
  uniform sampler2D uMap;
  uniform vec2 uSheet;
  uniform float uTime;
  uniform vec3 uChosen;
  uniform float uSeen;
  varying vec2 vUv;
  varying vec4 vEdge;
  varying vec4 vMood;
  float solid(vec2 uv) { return texture2D(uMap, clamp(uv, vEdge.xy, vEdge.zw)).a; }
  void main() {
    vec4 t = texture2D(uMap, vUv);
    float a = clamp((t.a - 0.5) / max(fwidth(t.a), 1e-4) + 0.5, 0.0, 1.0);
    // The painting's cut edge keeps a pale fringe of what it was cut from: the edge is dark, as the ships' is.
    vec3 c = t.rgb * smoothstep(0.45, 0.97, t.a);
    float hi = max(c.r, max(c.g, c.b));
    float lo = min(c.r, min(c.g, c.b));
    float lit = smoothstep(0.62, 0.9, (hi - lo) / max(hi, 1e-3)) * smoothstep(0.30, 0.62, hi);
    if (vMood.x > 1.5) { c *= mix(0.86, 0.16, lit); }
    else if (vMood.x > 0.5) { c *= 1.0 + lit * (0.22 + 0.34 * sin(uTime * 3.4 + vMood.z)); }
    // Polished steel: the sky's light lies in bands across the screen, so a metal face gleams as the base pans under it.
    float steel = (1.0 - smoothstep(0.16, 0.45, (hi - lo) / max(hi, 1e-3))) * smoothstep(0.06, 0.34, hi);
    float band = max(0.0, sin((gl_FragCoord.x + gl_FragCoord.y * 0.55) * 0.0115));
    c += steel * band * band * band * band * band * band * 0.10;
    c = mix(c, c * vec3(0.42, 0.36, 0.36), vMood.w);
    if (vMood.y > 0.5) {
      float breathe = 0.5 + 0.5 * sin(uTime * 4.0);
      c *= 1.06 + 0.14 * breathe;
      if (a < 0.5) {
        vec2 r = 3.2 / uSheet;
        float near = max(max(max(solid(vUv + vec2(r.x, 0.0)), solid(vUv - vec2(r.x, 0.0))), max(solid(vUv + vec2(0.0, r.y)), solid(vUv - vec2(0.0, r.y)))),
          max(max(solid(vUv + r * 0.7), solid(vUv - r * 0.7)), max(solid(vUv + vec2(r.x, -r.y) * 0.7), solid(vUv + vec2(-r.x, r.y) * 0.7))));
        if (near > 0.5) { c = uChosen; a = 1.0; }
      }
    }
    // Turned away from the angle it was painted for (a field's tactical view), the base darkens and goes.
    c *= mix(0.25, 1.0, uSeen);
    a *= uSeen;
    if (a < 0.04) discard;
    gl_FragColor = vec4(c, a);
    #include <colorspace_fragment>
  }`;

/** `--gk-self`: the chosen thing's outline. */
const CHOSEN = '#e9fffb';

/**
 * One sheet's paint. Both faces: a gun facing right is its left-facing painting mirrored, and a mirrored
 * quad's corners run the other way round, so dropping back faces would drop every right-facing gun.
 */
export function sheetMaterial(map: THREE.Texture, spec: SpriteSheet | null | undefined, time: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, alphaToCoverage: true, side: THREE.DoubleSide,
    uniforms: {
      uMap: { value: map }, uTime: time, uUnit: { value: UNIT }, uChosen: { value: new THREE.Color(CHOSEN) }, uSeen: PAINTED_SEEN,
      uSheet: { value: new THREE.Vector2(...(spec?.sheet ?? [1, 1])) }, uCell: { value: new THREE.Vector2(...(spec?.cell ?? [1, 1])) }, uFoot: { value: new THREE.Vector2(...(spec?.foot ?? [0, 0])) },
    },
  });
}
const MODE = { still: 0, on: 1, off: 2 } as const;

export function SpriteLayer({ items, ...rest }: Props) {
  // Regroup only when the things or a site's stage change, not on every new map of live states.
  const sites = items.map((i) => rest.live?.get(i.id)?.site ?? '').join();
  const sheets = useMemo(() => {
    const stage = sites.split(',');
    return bySheet(items, new Map(items.flatMap((item, n): [string, Live][] => {
      const site = stage[n];
      return site === 'START' || site === 'FRAME' ? [[item.id, { site }]] : [];
    })));
  }, [items, sites]);
  return (
    <>
      <Shades items={items} lifted={rest.lifted ?? false} />
      {[...sheets].map(([sheet, list]) => (
        <Suspense key={`${sheet}:${String(list.length)}`} fallback={<ScenePending />}><Sheet name={sheet} items={list} {...rest} /></Suspense>
      ))}
    </>
  );
}

function Sheet({ name, items, live, selectedId = null, lifted = false, motion }: Props & { name: string }) {
  const map = useLoader(THREE.TextureLoader, artUrl(name));
  const spec = sheetOf(name);
  const time = useRef({ value: 0 });
  const moved = useRef(new Set<number>());
  const { geometry, material, frame, form, mood } = useMemo(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 1;
    const g = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry();
    g.setIndex(plane.index);
    g.setAttribute('position', plane.getAttribute('position'));
    const attr = (n: string, size: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(items.length * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(n, a);
      return a;
    };
    const at = attr('aAt', 3);
    items.forEach((item, i) => { at.setXYZ(i, item.wx, 0, item.wz); });
    g.instanceCount = items.length;
    return { geometry: g, material: sheetMaterial(map, spec, time.current), frame: attr('aFrame', 2), form: attr('aForm', 4), mood: attr('aMood', 4) };
  }, [items, map, spec]);
  useLayoutEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useLayoutEffect(() => { const image: unknown = map.image; if (image instanceof HTMLImageElement || image instanceof ImageBitmap) keepMask(name, image); }, [map, name]);

  const put = (i: number, look: Look, stretch: number) => {
    const at = spec?.frames[look.frame];
    if (at) frame.setXY(i, at[0], at[1]);
    form.setXYZW(i, look.flip ? -1 : 1, look.scale, stretch, lifted ? 0.45 : 0);
  };
  useLayoutEffect(() => {
    items.forEach((item, i) => {
      const l = live?.get(item.id) ?? {};
      const look = lookOf(item, l);
      if (look) put(i, look, 1);
      mood.setXYZW(i, MODE[l.mode ?? 'still'], item.id === selectedId || lifted ? 1 : 0, phaseOf(item), 0);
    });
    frame.needsUpdate = form.needsUpdate = mood.needsUpdate = true;
  });
  useFrame(({ clock }) => {
    time.current.value = clock.elapsedTime;
    if (!motion) return;
    let changed = false;
    for (const [i, item] of items.entries()) {
      const m = motion(item, clock.elapsedTime + phaseOf(item));
      if (!m && !moved.current.delete(i)) continue;
      if (m) moved.current.add(i);
      const l = live?.get(item.id) ?? {};
      const look = lookOf(item, m?.heading === undefined ? l : { ...l, heading: m.heading });
      if (look) put(i, look, m?.stretch ?? 1);
      changed = true;
    }
    if (changed) frame.needsUpdate = form.needsUpdate = true;
  });
  return <mesh geometry={geometry} material={material} frustumCulled={false} raycast={() => undefined} />;
}

/**
 * What stands on the ground marks it: a wide patch of worn, darker dust round everything (it ties a base
 * together), and close under each thing its shade, away from the sun.
 */
const SHADE_FRAGMENT = /* glsl */`
  uniform float uSoft, uAlpha, uSeen;
  uniform vec3 uInk;
  varying vec2 vAt;
  varying float vSide;
  void main() {
    vec2 q = abs(vAt) - (vSide * 0.5 - 0.15);
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    float a = (1.0 - smoothstep(-0.1, uSoft, d)) * uAlpha * uSeen;
    if (a < 0.01) discard;
    gl_FragColor = vec4(uInk, a);
  }`;
const SHADE_VERTEX = /* glsl */`
  attribute vec3 aAt;
  uniform float uSoft;
  uniform vec2 uShift;
  varying vec2 vAt;
  varying float vSide;
  void main() {
    vSide = aAt.z;
    vAt = position.xy * (aAt.z + uSoft * 2.0 + 0.6);
    gl_Position = projectionMatrix * viewMatrix * vec4(aAt.x + vAt.x + uShift.x, 0.0, aAt.y - vAt.y + uShift.y, 1.0);
  }`;

function Shades({ items, lifted }: { items: readonly SceneItem[]; lifted: boolean }) {
  const list = useMemo(() => items.filter((i) => lookOf(i) && i.kind !== 'TRAP'), [items]);
  const geometry = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry();
    g.setIndex(plane.index);
    g.setAttribute('position', plane.getAttribute('position'));
    const at = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3);
    list.forEach((i, k) => { at.setXYZ(k, i.wx, i.wz, i.span * (i.kind === 'OBSTACLE' ? 0.7 : 0.96) + (lifted ? 0.3 : 0)); });
    g.setAttribute('aAt', at);
    g.instanceCount = list.length;
    return g;
  }, [list, lifted]);
  const [shade, worn] = useMemo(() => {
    const make = (soft: number, alpha: number, ink: string, shift: [number, number]) => new THREE.ShaderMaterial({
      ...FLAT, vertexShader: SHADE_VERTEX, fragmentShader: SHADE_FRAGMENT,
      uniforms: { uSoft: { value: soft }, uAlpha: { value: alpha }, uSeen: PAINTED_SEEN, uInk: { value: new THREE.Color(ink) }, uShift: { value: new THREE.Vector2(...shift) } },
    });
    return [make(0.5, 0.5, '#0d1120', [0.24, 0.06]), make(2.4, 0.17, '#1a1512', [0, 0])];
  }, []);
  useLayoutEffect(() => () => { geometry.dispose(); }, [geometry]);
  useLayoutEffect(() => () => { shade.dispose(); worn.dispose(); }, [shade, worn]);
  return (
    <>
      {!lifted && <mesh geometry={geometry} material={worn} renderOrder={LAYER.worn} frustumCulled={false} raycast={() => undefined} />}
      <mesh geometry={geometry} material={shade} renderOrder={LAYER.shade} frustumCulled={false} raycast={() => undefined} />
    </>
  );
}
