import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GRID, deployMask, isBaseItemType } from '@astera/rules/base2d';
import type { SceneItem } from './baseView.js';
import { FLAT, LAYER } from './Ground.js';
import { placedOf } from './shopModel.js';
import type { WallArrow } from './wallModel.js';

/**
 * THE MARKS ON THE GROUND: a footprint and a defense's reach. Each is one flat quad whose shader draws
 * crisp lines at any zoom, with a dark rim so it reads on pale dust and dark basalt alike.
 */
const VERTEX = /* glsl */`
  uniform float uHalf;
  varying vec2 vAt;
  void main() {
    vAt = position.xy * uHalf * 2.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/** `--gk-self`, `--gk-good`, `--gk-hostile`, `--gk-action`: yours and chosen, fits here, does not, extend wall; `left`: where it stood before. */
export const MARK = { self: '#2ee6c8', good: '#7bff4a', bad: '#ff4d5e', reach: '#ffd23c', amber: '#ffb43c', left: '#0a0d14' } as const;
const RIM = '#060b16';

const FOOT_FRAGMENT = /* glsl */`
  uniform vec2 uSide;
  uniform float uFill, uArrows, uFaint, uTime;
  uniform vec3 uColor, uRim;
  varying vec2 vAt;
  float box(vec2 p, vec2 h) { vec2 q = abs(p) - h; return max(q.x, q.y); }
  // A chevron pointing out along +y from the edge.
  float chevron(vec2 p, float shift) {
    p.y -= shift;
    float tri = max(abs(p.x) * 0.8 + p.y - 0.62, -p.y);
    return tri;
  }
  void main() {
    vec2 h = uSide * 0.5;
    float d = box(vAt, h);
    float w = fwidth(d) * 1.2;
    float breathe = 0.5 + 0.5 * sin(uTime * 4.0);
    vec4 c = vec4(uColor, 0.0);
    if (d < 0.0) {
      vec2 cell = abs(fract(vAt + h) - 0.5);
      float lines = smoothstep(0.5 - 0.045, 0.5 - 0.015, max(cell.x, cell.y));
      c.a = uFill * (0.75 + 0.25 * breathe) + lines * uFill * 0.7;
    }
    // The painted pad hides its own tiles: what it says shows round it too.
    if (d > 0.0 && d < 0.4 && uFill > 0.4) c.a = uFill * 0.9 * (1.0 - d / 0.4);
    float edge = (1.0 - smoothstep(0.05, 0.05 + w, abs(d))) * (1.0 - uFaint);
    float rim = (1.0 - smoothstep(0.11, 0.11 + w, abs(d))) * (1.0 - uFaint);
    c = mix(c, vec4(uRim, 0.6), rim * (1.0 - edge));
    c = mix(c, vec4(uColor, 1.0), edge);
    if (uArrows > 0.5) {
      vec2 shift = h + 0.5 + breathe * 0.16;
      float a = min(min(chevron(vAt, shift.y), chevron(-vAt, shift.y)), min(chevron(vec2(vAt.y, vAt.x), shift.x), chevron(vec2(vAt.y, -vAt.x), shift.x)));
      float body = 1.0 - smoothstep(0.0, w, a);
      float shade = 1.0 - smoothstep(0.09, 0.09 + w, a);
      c = mix(c, vec4(uRim, 0.8), shade * (1.0 - body));
      c = mix(c, vec4(uColor, 1.0), body);
    }
    if (c.a < 0.01) discard;
    gl_FragColor = c;
    #include <colorspace_fragment>
  }`;

/** The tiles a thing takes (`w` along x, `h` along z): filled, ruled and framed; arrows on its four sides when it can be dragged. */
export function Footprint({ x, z, w, h, color, fill = 0.34, arrows = false, faint = false }: {
  x: number; z: number; w: number; h: number; color: string; fill?: number; arrows?: boolean;
  /** Only its tiles, no frame. */
  faint?: boolean;
}) {
  const time = useRef({ value: 0 });
  const material = useMemo(() => new THREE.ShaderMaterial({
    ...FLAT, vertexShader: VERTEX, fragmentShader: FOOT_FRAGMENT,
    uniforms: {
      uHalf: { value: 1 }, uSide: { value: new THREE.Vector2(1, 1) }, uFill: { value: 0 }, uArrows: { value: 0 }, uFaint: { value: 0 }, uTime: time.current,
      uColor: { value: new THREE.Color() }, uRim: { value: new THREE.Color(RIM) },
    },
  }), []);
  const span = Math.max(w, h) + 3.4;
  material.uniforms.uHalf!.value = span / 2;
  (material.uniforms.uSide!.value as THREE.Vector2).set(w, h);
  material.uniforms.uFill!.value = fill;
  material.uniforms.uArrows!.value = arrows ? 1 : 0;
  material.uniforms.uFaint!.value = faint ? 1 : 0;
  (material.uniforms.uColor!.value as THREE.Color).set(color);
  useFrame(({ clock }) => { time.current.value = clock.elapsedTime; });
  return (
    <mesh position={[x, 0, z]} rotation-x={-Math.PI / 2} scale={span} renderOrder={LAYER.foot} material={material} raycast={() => undefined}>
      <planeGeometry />
    </mesh>
  );
}

const REACH_FRAGMENT = /* glsl */`
  uniform float uMax, uMin, uTime;
  uniform vec3 uColor, uBad, uRim;
  varying vec2 vAt;
  float band(float d, float half_, float w) { return 1.0 - smoothstep(half_, half_ + w, abs(d)); }
  void main() {
    float r = length(vAt);
    float w = fwidth(r) * 1.2;
    float turn = atan(vAt.y, vAt.x) / 6.2831853;
    float count = floor(uMax * 4.0);
    float dash = smoothstep(0.30, 0.34, abs(fract(turn * count + uTime * 0.35) - 0.5) + 0.18);
    vec4 c = vec4(uColor, r < uMax && r > uMin ? 0.13 : 0.0);
    if (r < uMin) c = vec4(uBad, 0.16 + 0.10 * step(0.5, fract((vAt.x + vAt.y) * 0.9)));
    c = mix(c, vec4(uRim, 0.7), band(r - uMax, 0.20, w));
    c = mix(c, vec4(uColor, 1.0), band(r - uMax, 0.11, w) * dash);
    if (uMin > 0.0) {
      c = mix(c, vec4(uRim, 0.7), band(r - uMin, 0.16, w));
      c = mix(c, vec4(uBad, 1.0), band(r - uMin, 0.08, w));
    }
    if (c.a < 0.01) discard;
    gl_FragColor = c;
    #include <colorspace_fragment>
  }`;

/** How far a defense shoots, dashes running round its edge; inside, in red, what stands too close for it. */
export function Reach({ x, z, reach }: { x: number; z: number; reach: { max: number; min: number } }) {
  const time = useRef({ value: 0 });
  const material = useMemo(() => new THREE.ShaderMaterial({
    ...FLAT, vertexShader: VERTEX, fragmentShader: REACH_FRAGMENT,
    uniforms: {
      uHalf: { value: 1 }, uMax: { value: 1 }, uMin: { value: 0 }, uTime: time.current,
      uColor: { value: new THREE.Color(MARK.reach) }, uBad: { value: new THREE.Color(MARK.bad) }, uRim: { value: new THREE.Color(RIM) },
    },
  }), []);
  const span = reach.max * 2 + 1;
  material.uniforms.uHalf!.value = span / 2;
  material.uniforms.uMax!.value = reach.max;
  material.uniforms.uMin!.value = reach.min;
  useFrame(({ clock }) => { time.current.value = clock.elapsedTime; });
  return (
    <mesh position={[x, 0, z]} rotation-x={-Math.PI / 2} scale={span} renderOrder={LAYER.reach} material={material} raycast={() => undefined}>
      <planeGeometry />
    </mesh>
  );
}

const ZONE_VERTEX = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
/** `at` in tiles; `on(tile)` whether the zone holds it; `edge` how far inside it the point is from its border. */
const ZONE_READ = /* glsl */`
  uniform sampler2D uMask;
  varying vec2 vUv;
  float on(vec2 tile) { return texture2D(uMask, (tile + 0.5) / ${GRID.size.toFixed(1)}).a; }
  float inside(vec2 at, vec2 tile) {
    vec2 f = at - tile;
    float edge = 1.0;
    if (on(tile + vec2(1.0, 0.0)) < 0.5) edge = min(edge, 1.0 - f.x);
    if (on(tile - vec2(1.0, 0.0)) < 0.5) edge = min(edge, f.x);
    if (on(tile + vec2(0.0, 1.0)) < 0.5) edge = min(edge, 1.0 - f.y);
    if (on(tile - vec2(0.0, 1.0)) < 0.5) edge = min(edge, f.y);
    return edge;
  }`;
const RED_FRAGMENT = /* glsl */`
  uniform vec3 uColor;
  ${ZONE_READ}
  void main() {
    vec2 at = vUv * ${GRID.size.toFixed(1)};
    vec2 tile = floor(at);
    if (on(tile) < 0.5) discard;
    float w = fwidth(at.x) + fwidth(at.y);
    float line = 1.0 - smoothstep(0.08, 0.08 + w, inside(at, tile));
    gl_FragColor = vec4(uColor, mix(0.10, 0.9, line));
    #include <colorspace_fragment>
  }`;
const HOME_FRAGMENT = /* glsl */`
  uniform float uShown;
  ${ZONE_READ}
  void main() {
    vec2 at = vUv * ${GRID.size.toFixed(1)};
    vec2 tile = floor(at);
    vec2 w = fwidth(at);
    bool land = min(tile.x, tile.y) >= ${GRID.buildMin.toFixed(1)} && max(tile.x, tile.y) <= ${GRID.buildMax.toFixed(1)};
    float a = land ? 0.055 * mod(tile.x + tile.y, 2.0) : 0.0;
    if (on(tile) > 0.5) {
      float line = 1.0 - smoothstep(0.05, 0.05 + w.x + w.y, inside(at, tile));
      a = max(a + 0.02, 0.5 * line);
    }
    a *= uShown;
    if (a < 0.004) discard;
    gl_FragColor = vec4(1.0, 1.0, 1.0, a);
    #include <colorspace_fragment>
  }`;

/** A deploy mask as a picture the shaders read, one texel a tile. */
function useMask(mask: Uint8Array): THREE.DataTexture {
  const texture = useMemo(() => {
    const data = new Uint8Array(GRID.size * GRID.size * 4);
    for (let i = 0; i < mask.length; i++) if (mask[i]) data.set([255, 255, 255, 255], i * 4);
    const t = new THREE.DataTexture(data, GRID.size, GRID.size);
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.flipY = false;
    t.needsUpdate = true;
    return t;
  }, [mask]);
  useLayoutEffect(() => () => { texture.dispose(); }, [texture]);
  return texture;
}

/** Where a ship may not land: red on the ground under every tile next to a building or wall, its border drawn. */
export function RedZone({ mask }: { mask: Uint8Array }) {
  const texture = useMask(mask);
  const uniforms = useMemo(() => ({ uMask: { value: texture }, uColor: { value: new THREE.Color(MARK.bad) } }), [texture]);
  return (
    <mesh rotation-x={-Math.PI / 2} scale={[1, -1, 1]} renderOrder={LAYER.reach} raycast={() => undefined}>
      <planeGeometry args={[GRID.size, GRID.size]} />
      <shaderMaterial {...FLAT} vertexShader={ZONE_VERTEX} fragmentShader={RED_FRAGMENT} uniforms={uniforms} />
    </mesh>
  );
}

/** Seconds the lines stay after a thing is let go, and take to fade. */
const STAY_S = 1.6;
const FADE_S = 1.2;

/**
 * THE HOME'S GRID (owner's reference, 2026-12-03): nothing most of the time. While a thing is carried, a faint
 * checker over the land that can be built on and a thin line round what stands (where no one may land); let go,
 * it stays a moment and fades.
 */
export function HomeGrid({ items, held, shown }: { items: readonly SceneItem[]; held: readonly SceneItem[]; shown: boolean }) {
  const mask = useMemo(() => deployMask([...items, ...held].flatMap((i) => (isBaseItemType(i.type) ? [placedOf(i.id, i.type, i.x, i.y)] : []))), [items, held]);
  const texture = useMask(mask);
  const material = useMemo(() => new THREE.ShaderMaterial({
    ...FLAT, vertexShader: ZONE_VERTEX, fragmentShader: HOME_FRAGMENT, uniforms: { uMask: { value: null }, uShown: { value: 0 } },
  }), []);
  useLayoutEffect(() => () => { material.dispose(); }, [material]);
  useLayoutEffect(() => { material.uniforms.uMask!.value = texture; }, [material, texture]);
  const mesh = useRef<THREE.Mesh>(null);
  const level = useRef(0);
  const rest = useRef(0);
  useFrame((_, dt) => {
    rest.current = shown ? STAY_S : Math.max(0, rest.current - dt);
    const step = shown ? dt / 0.15 : rest.current > 0 ? 0 : -dt / FADE_S;
    level.current = Math.min(1, Math.max(0, level.current + step));
    material.uniforms.uShown!.value = level.current;
    if (mesh.current) mesh.current.visible = level.current > 0;
  });
  return (
    <mesh ref={mesh} rotation-x={-Math.PI / 2} scale={[1, -1, 1]} renderOrder={LAYER.grid} material={material} raycast={() => undefined}>
      <planeGeometry args={[GRID.size, GRID.size]} />
    </mesh>
  );
}

const ARROW_VERTEX = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const ARROW_FRAGMENT = /* glsl */`
  uniform float uTime;
  uniform vec3 uColor, uRim;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 0.9;
    float pulse = 0.5 + 0.5 * sin(uTime * 3.6);
    vec2 q = vec2(p.x - 0.045 * pulse, abs(p.y));
    float slope = q.x + q.y * 0.85;
    float d = max(max((slope - 0.24) / 1.31, (0.05 - slope) / 1.31), q.y - 0.30);
    float w = fwidth(d) * 1.2;
    float body = 1.0 - smoothstep(0.0, w, d);
    float rim = 1.0 - smoothstep(0.042, 0.042 + w, d);
    vec4 c = vec4(0.0);
    c = mix(c, vec4(uRim, 0.85), rim * (1.0 - body));
    c = mix(c, vec4(uColor * (0.90 + 0.12 * pulse), 0.96), body);
    if (c.a < 0.01) discard;
    gl_FragColor = c;
    #include <colorspace_fragment>
  }`;

/**
 * QUICK WALL-LINE ARROWS (U4, owner 2026-12-04). VFX brief:
 * - In the world: amber floor chevrons on each free buildable tile beside a selected single wall piece,
 *   showing where the barrier line can extend next with a light outward pulse.
 * - Library: procedural sharp SDF chevron on the ground plane (`--gk-action` amber + dark rim, no glow or halo).
 * - Why: a crisp floor chevron reads as a direct tap-or-drag handle at mobile zoom without cluttering the mast.
 */
export function WallArrows({ arrows }: { arrows: readonly WallArrow[] }) {
  const time = useRef({ value: 0 });
  const geometry = useMemo(() => new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), []);
  const material = useMemo(() => new THREE.ShaderMaterial({
    ...FLAT, vertexShader: ARROW_VERTEX, fragmentShader: ARROW_FRAGMENT,
    uniforms: { uTime: time.current, uColor: { value: new THREE.Color(MARK.amber) }, uRim: { value: new THREE.Color(RIM) } },
  }), []);
  useLayoutEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  useFrame(({ clock }) => { time.current.value = clock.elapsedTime; });
  return (
    <>
      {arrows.map((a) => (
        <mesh key={a.dir} position={[a.wx, 0, a.wz]} rotation-y={Math.atan2(-a.dy, a.dx)}
          geometry={geometry} material={material} renderOrder={LAYER.foot + 1} raycast={() => undefined} />
      ))}
    </>
  );
}
