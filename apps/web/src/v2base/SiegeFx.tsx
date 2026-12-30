import { useLoader } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type Ref } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import { FX_ART, FX_SIZE } from './siegeFxArt.generated.js';
import { SIEGE_FX_SHEET, fireOf, moteAt, type Held, type Mote } from './siegeFx.js';

/**
 * THE BATTLE'S EFFECTS, DRAWN: every mote of `siegeFx` in two instanced draws (those on the ground under the ships,
 * the rest over everything), all from one sheet (`tools/v2-siege-fx.py`).
 */
const HALF = GRID.size / 2;
/** More than a full battle ever shows at once; past it the oldest go first. */
const MOST = 1024;

const VERTEX = /* glsl */`
  attribute vec3 aAt;
  attribute vec3 aWay;
  attribute vec4 aShape; // width, height, turn, 1 = lies on the ground, 2 = along its way, 3 = stretched from end to end
  attribute vec4 aFrame;
  attribute vec4 aColor;
  attribute vec4 aKind; // glow, heat (2: a cooling fireball's ramp), how hot it still is, how much of its dim edge is eaten (fireOf)
  varying vec2 vUv;
  varying vec4 vColor;
  varying vec4 vKind;
  varying vec3 vBeam; // of a mark stretched from end to end: how far along, how far off its middle (-1 to 1), its length in heights; else 0
  void main() {
    vBeam = vec3(0.0);
    vUv = aFrame.xy + (position.xy + 0.5) * aFrame.zw;
    vColor = aColor;
    vKind = aKind;
    vec2 size = aShape.xy;
    vec2 p = position.xy;
    float c = cos(aShape.z), s = sin(aShape.z);
    if (aShape.w > 0.5 && aShape.w < 1.5) {
      p *= size;
      p = mat2(c, s, -s, c) * p;
      gl_Position = projectionMatrix * viewMatrix * vec4(aAt + vec3(p.x, 0.0, -p.y), 1.0);
      return;
    }
    vec4 at = viewMatrix * vec4(aAt, 1.0);
    if (aShape.w > 1.5) {
      vec2 way = (viewMatrix * vec4(aWay, 0.0)).xy;
      float len = length(way);
      vec2 dir = len > 1e-4 ? way / len : vec2(1.0, 0.0);
      if (aShape.w > 2.5) { size.x = len; vBeam = vec3(position.x + 0.5, position.y * 2.0, len / max(size.y, 1e-3)); }
      p *= size;
      at.xy += dir * p.x + vec2(-dir.y, dir.x) * p.y;
    } else {
      p *= size;
      at.xy += mat2(c, s, -s, c) * p;
    }
    gl_Position = projectionMatrix * at;
  }`;
const FRAGMENT = /* glsl */`
  uniform sampler2D uSheet;
  varying vec2 vUv;
  varying vec4 vColor;
  varying vec4 vKind;
  varying vec3 vBeam;
  void main() {
    vec4 t = texture2D(uSheet, vUv);
    // A cooling fireball (fireOf): its dim edge eats away first, then the rest dims through the ramp to soot.
    float a = t.a * vColor.a * (vKind.w > 0.0 ? smoothstep(vKind.w, vKind.w + 0.12, t.r) : 1.0);
    // A beam comes to a point at both ends; cut straight by its sheet, a wide one read as a box (owner 2026-12-29).
    if (vBeam.z > 0.0) {
      float end = clamp(1.0 - min(vBeam.x, 1.0 - vBeam.x) * vBeam.z / 0.6, 0.0, 1.0);
      a *= 1.0 - smoothstep(0.75, 1.0, end * (1.0 + abs(vBeam.y)));
    }
    float lum = t.r * vKind.z;
    vec3 fire = lum < 0.55 ? mix(vec3(0.05, 0.045, 0.045), vColor.rgb, lum / 0.55) : mix(vColor.rgb, vec3(1.0, 0.96, 0.86), (lum - 0.55) / 0.45);
    if (vKind.y > 1.5) {
      // A fireball's own ramp: soot, deep red, its colour, yellow, white-hot (a blackbody's order, so it reads as heat).
      float k = lum * lum * (3.0 - 2.0 * lum);
      fire = k < 0.25 ? mix(vec3(0.03, 0.02, 0.02), vec3(0.4, 0.05, 0.02), k / 0.25)
        : k < 0.5 ? mix(vec3(0.4, 0.05, 0.02), vColor.rgb, (k - 0.25) / 0.25)
        : k < 0.78 ? mix(vColor.rgb, vec3(1.0, 0.8, 0.32), (k - 0.5) / 0.28)
        : mix(vec3(1.0, 0.8, 0.32), vec3(1.0, 0.98, 0.9), (k - 0.78) / 0.22);
    }
    // A lit mark's core is white-hot; its edge keeps its colour.
    vec3 lit = mix(vColor.rgb, vec3(1.0), smoothstep(0.82, 1.0, t.a) * 0.55 * vKind.x);
    vec3 c = mix(lit, fire, min(vKind.y, 1.0));
    if (a < 0.01) discard;
    gl_FragColor = vec4(c * a, a * (1.0 - vKind.x));
    #include <colorspace_fragment>
  }`;

interface Batch { mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; at: Float32Array; way: Float32Array; shape: Float32Array; frame: Float32Array; color: Float32Array; kind: Float32Array; count: number }

function batch(sheet: THREE.Texture, ground: boolean): Batch {
  const g = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  g.setIndex(quad.getIndex());
  g.setAttribute('position', quad.getAttribute('position'));
  const of = (name: string, size: number): Float32Array => {
    const a = new Float32Array(MOST * size);
    const attribute = new THREE.InstancedBufferAttribute(a, size);
    attribute.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, attribute);
    return a;
  };
  const arrays = { at: of('aAt', 3), way: of('aWay', 3), shape: of('aShape', 4), frame: of('aFrame', 4), color: of('aColor', 4), kind: of('aKind', 4) };
  g.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, depthTest: ground, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uSheet: { value: sheet } }, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = ground ? 1 : 6;
  mesh.raycast = () => undefined;
  return { mesh, ...arrays, count: 0 };
}

/** `step` draws the flying motes and, for this frame only, the ones `held` on ships (their states, `statusMotes`). */
export interface FxHandle { spawn: (motes: readonly Mote[]) => void; step: (seconds: number, held?: readonly Held[]) => void }
interface Flying { mote: Mote; age: number; tone: THREE.Color }

export function SiegeFx({ ref }: { ref: Ref<FxHandle> }) {
  const sheet = useLoader(THREE.TextureLoader, SIEGE_FX_SHEET);
  const flying = useRef<Flying[]>([]);
  const tones = useRef(new Map<string, THREE.Color>());
  const batches = useMemo(() => {
    sheet.anisotropy = 2;
    return { ground: batch(sheet, true), air: batch(sheet, false) };
  }, [sheet]);
  useLayoutEffect(() => () => {
    for (const b of [batches.ground, batches.air]) { b.mesh.geometry.dispose(); b.mesh.material.dispose(); }
  }, [batches]);
  useImperativeHandle(ref, () => ({
    spawn: (motes) => {
      for (const mote of motes) flying.current.push({ mote, age: -mote.delay, tone: new THREE.Color(mote.color) });
      if (flying.current.length > MOST) flying.current = flying.current.slice(-MOST);
    },
    step: (seconds, held = []) => {
      const { ground, air } = batches;
      ground.count = air.count = 0;
      flying.current = flying.current.filter((f) => {
        f.age += seconds;
        if (f.age >= f.mote.life) return false;
        if (f.age >= 0) write(f.mote.ground ? ground : air, f);
        return true;
      });
      for (const h of held) {
        const b = h.mote.ground ? ground : air;
        if (b.count >= MOST) break;
        let tone = tones.current.get(h.mote.color);
        if (!tone) { tone = new THREE.Color(h.mote.color); tones.current.set(h.mote.color, tone); }
        write(b, { mote: h.mote, age: h.age, tone });
      }
      for (const b of [ground, air]) {
        b.mesh.geometry.instanceCount = b.count;
        b.mesh.visible = b.count > 0;
        if (b.count > 0) for (const name of ['aAt', 'aWay', 'aShape', 'aFrame', 'aColor', 'aKind']) b.mesh.geometry.getAttribute(name).needsUpdate = true;
      }
    },
  }), [batches]);
  return (
    <>
      <primitive object={batches.ground.mesh} />
      <primitive object={batches.air.mesh} />
    </>
  );
}

const SHAPE = { FACE: 0, ALONG: 2, BEAM: 3 } as const;

function write(b: Batch, { mote: m, age, tone }: Flying): void {
  const t = age / m.life;
  const p = moteAt(m, t);
  const i = b.count++;
  b.at.set([p.x - HALF, p.h, p.y - HALF], i * 3);
  // A lobbed thing points where it is going this instant, not at its mark.
  b.way.set([m.to[0] - m.from[0], m.to[2] - m.from[2] + m.lob * 4 * (1 - 2 * t), m.to[1] - m.from[1]], i * 3);
  b.shape.set([p.size * m.wide, p.size, m.turn + m.spin * age, m.ground ? 1 : SHAPE[m.reach]], i * 4);
  const frames = FX_ART[m.art];
  const [x, y, w, h] = frames[m.play ? Math.min(frames.length - 1, Math.floor(t * frames.length)) : 0] ?? frames[0];
  b.frame.set([x / FX_SIZE[0], 1 - (y + h) / FX_SIZE[1], w / FX_SIZE[0], h / FX_SIZE[1]], i * 4);
  b.color.set([tone.r, tone.g, tone.b, p.alpha], i * 4);
  const fire = fireOf(m, t);
  b.kind.set([m.glow, m.cool ? 2 : m.heat ? 1 : 0, fire.heat, fire.erode], i * 4);
}
