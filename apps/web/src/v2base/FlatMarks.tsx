import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { FLAT, LAYER } from './Ground.js';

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

/** `--gk-self`, `--gk-good`, `--gk-hostile`: yours and chosen, fits here, does not. */
export const MARK = { self: '#2ee6c8', good: '#7bff4a', bad: '#ff4d5e', reach: '#ffd23c' } as const;
const RIM = '#060b16';

const FOOT_FRAGMENT = /* glsl */`
  uniform float uSide, uFill, uArrows, uTime;
  uniform vec3 uColor, uRim;
  varying vec2 vAt;
  float box(vec2 p, float h) { vec2 q = abs(p) - h; return max(q.x, q.y); }
  // A chevron pointing out along +y from the edge.
  float chevron(vec2 p, float shift) {
    p.y -= shift;
    float tri = max(abs(p.x) + p.y - 0.42, -p.y);
    return tri;
  }
  void main() {
    float h = uSide * 0.5;
    float d = box(vAt, h);
    float w = fwidth(d) * 1.2;
    float breathe = 0.5 + 0.5 * sin(uTime * 4.0);
    vec4 c = vec4(uColor, 0.0);
    if (d < 0.0) {
      vec2 cell = abs(fract(vAt + h) - 0.5);
      float lines = smoothstep(0.5 - 0.045, 0.5 - 0.015, max(cell.x, cell.y));
      c.a = uFill * (0.75 + 0.25 * breathe) + lines * uFill * 0.7;
    }
    float edge = 1.0 - smoothstep(0.10, 0.10 + w, abs(d));
    float rim = 1.0 - smoothstep(0.19, 0.19 + w, abs(d));
    c = mix(c, vec4(uRim, 0.75), rim * (1.0 - edge));
    c = mix(c, vec4(uColor, 1.0), edge);
    if (uArrows > 0.5) {
      float shift = h + 0.32 + breathe * 0.14;
      float a = min(min(chevron(vAt, shift), chevron(-vAt, shift)), min(chevron(vec2(vAt.y, vAt.x), shift), chevron(vec2(vAt.y, -vAt.x), shift)));
      float body = 1.0 - smoothstep(0.0, w, a);
      float shade = 1.0 - smoothstep(0.09, 0.09 + w, a);
      c = mix(c, vec4(uRim, 0.8), shade * (1.0 - body));
      c = mix(c, vec4(uColor, 1.0), body);
    }
    if (c.a < 0.01) discard;
    gl_FragColor = c;
    #include <colorspace_fragment>
  }`;

/** The tiles a thing takes: filled, ruled and framed; arrows on its four sides when it can be dragged. */
export function Footprint({ x, z, size, color, fill = 0.34, arrows = false }: {
  x: number; z: number; size: number; color: string; fill?: number; arrows?: boolean;
}) {
  const time = useRef({ value: 0 });
  const material = useMemo(() => new THREE.ShaderMaterial({
    ...FLAT, vertexShader: VERTEX, fragmentShader: FOOT_FRAGMENT,
    uniforms: {
      uHalf: { value: 1 }, uSide: { value: 1 }, uFill: { value: 0 }, uArrows: { value: 0 }, uTime: time.current,
      uColor: { value: new THREE.Color() }, uRim: { value: new THREE.Color(RIM) },
    },
  }), []);
  const span = size + 2.8;
  material.uniforms.uHalf!.value = span / 2;
  material.uniforms.uSide!.value = size;
  material.uniforms.uFill!.value = fill;
  material.uniforms.uArrows!.value = arrows ? 1 : 0;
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
