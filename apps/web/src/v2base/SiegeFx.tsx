import { useLoader } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type Ref } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import { FX_ART, FX_SIZE } from './siegeFxArt.generated.js';
import { uploadFirst } from './instanceUpload.js';
import { toneOf } from './tones.js';
import { SIEGE_FX_SHEET, beamRoot, fireOf, seenAt, isTracer, moteAt, renumberRider, type Held, type Mote, type Rider } from './siegeFx.js';
import type { Renumbering } from './renumber.js';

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
  attribute vec4 aShape; // width, height, turn, 1 = lies on the ground, 2 = along its way, 3 = stretched from end to end, 4 = along its way, a tracer (isTracer)
  attribute vec4 aFrame;
  attribute vec4 aColor;
  attribute vec4 aKind; // glow, heat (2: a cooling fireball's ramp), how hot it still is, how much of its dim edge is eaten (fireOf)
  varying vec2 vUv;
  varying vec4 vColor;
  varying vec4 vKind;
  varying vec3 vBeam; // of a mark stretched from end to end: how far along, how far off its middle (-1 to 1), its length in heights (-1: a round in flight); else where in the picture, and 0
  void main() {
    vBeam = vec3(position.xy * 2.0, 0.0);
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
      if (aShape.w > 2.5 && aShape.w < 3.5) { size.x = len; vBeam = vec3(position.x + 0.5, position.y * 2.0, len / max(size.y, 1e-3)); }
      else if (aShape.w > 3.5) vBeam = vec3(position.x + 0.5, position.y * 2.0, -1.0);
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
    // A round in flight is a hot head drawing a tail that thins and dims behind it, whatever its picture (owner 2026-12-31:
    // a PULSE or a BOLT as drawn is a flat bar, and a volley of them read as confetti).
    float head = 1.0;
    if (vBeam.z < 0.0) {
      float w = mix(0.3, 1.0, smoothstep(0.0, 0.85, vBeam.x));
      a *= smoothstep(0.0, 0.7, vBeam.x) * (1.0 - smoothstep(w * 0.7, w, abs(vBeam.y)));
      head = smoothstep(0.45, 0.95, vBeam.x);
    }
    float lum = t.r * vKind.z;
    // A fireball is hottest in its middle: its rim has cooled already, so it never reads as a flat pale disc (owner 2026-12-31).
    if (vKind.y > 1.5 && vBeam.z == 0.0) lum *= max(0.25, 1.0 - 1.1 * dot(vBeam.xy, vBeam.xy));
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
    vec3 lit = mix(vColor.rgb * mix(0.75, 1.0, head), vec3(1.0), smoothstep(0.82, 1.0, t.a) * mix(0.15, 0.75, head) * vKind.x);
    vec3 c = mix(lit, fire, min(vKind.y, 1.0));
    if (a < 0.01) discard;
    // Light also covers what it is brighter than. Only added up, the dozen effects on one struck hull summed to plain white
    // and hid both the hull and their own colours (review 2026-12-31).
    float bright = min(1.0, max(c.r, max(c.g, c.b)));
    gl_FragColor = vec4(c * a, a * max(1.0 - vKind.x, 0.8 * bright));
    #include <colorspace_fragment>
  }`;

interface Batch { mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; at: Float32Array; way: Float32Array; shape: Float32Array; frame: Float32Array; color: Float32Array; kind: Float32Array; sent: readonly THREE.InstancedBufferAttribute[]; count: number }

function batch(sheet: THREE.Texture, ground: boolean): Batch {
  const g = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  g.setIndex(quad.getIndex());
  g.setAttribute('position', quad.getAttribute('position'));
  const sent: THREE.InstancedBufferAttribute[] = [];
  const of = (name: string, size: number): Float32Array => {
    const a = new Float32Array(MOST * size);
    const attribute = new THREE.InstancedBufferAttribute(a, size);
    attribute.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, attribute);
    sent.push(attribute);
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
  return { mesh, ...arrays, sent, count: 0 };
}

/** `step` draws the flying motes and, for this frame only, the ones `held` on ships (their states, `statusMotes`). */
export interface FxHandle {
  /** `rider`: the ship these leave, where it is now; their beams keep starting at it (`beamRoot`). */
  spawn: (motes: readonly Mote[], rider?: Rider) => void;
  /** The battle numbered its ships anew. */
  renumber: (moved: Renumbering) => void;
  step: (seconds: number, held?: readonly Held[], place?: Parameters<typeof seenAt>[1]) => void;
}
interface Flying { mote: Mote; age: number; tone: Readonly<THREE.Color>; rider: Rider | undefined }

export function SiegeFx({ ref }: { ref: Ref<FxHandle> }) {
  const sheet = useLoader(THREE.TextureLoader, SIEGE_FX_SHEET);
  const flying = useRef<Flying[]>([]);
  const batches = useMemo(() => {
    sheet.anisotropy = 2;
    return { ground: batch(sheet, true), air: batch(sheet, false) };
  }, [sheet]);
  useLayoutEffect(() => () => {
    for (const b of [batches.ground, batches.air]) { b.mesh.geometry.dispose(); b.mesh.material.dispose(); }
  }, [batches]);
  useImperativeHandle(ref, () => ({
    spawn: (motes, rider) => {
      for (const mote of motes) flying.current.push({ mote, age: -mote.delay, tone: toneOf(mote.color), rider });
      if (flying.current.length > MOST) flying.current = flying.current.slice(-MOST);
    },
    renumber: (moved) => { for (const r of new Set(flying.current.map((f) => f.rider))) if (r) renumberRider(r, moved); },
    step: (seconds, held = [], place) => {
      const { ground, air } = batches;
      ground.count = air.count = 0;
      flying.current = flying.current.filter((f) => {
        f.age += seconds;
        if (f.age >= f.mote.life) return false;
        const { rider } = f;
        if (f.age < 0) return !(rider?.ends && place && seenAt(rider, place).gone);
        write(f.mote.ground ? ground : air, f.mote, f.age, f.tone, rider && place && f.mote.reach === 'BEAM' ? beamRoot(f.mote, rider, seenAt(rider, place).at) : f.mote.from);
        return true;
      });
      for (const h of held) {
        const b = h.mote.ground ? ground : air;
        if (b.count >= MOST) continue;
        write(b, h.mote, h.age, toneOf(h.mote.color), h.mote.from);
      }
      for (const b of [ground, air]) {
        b.mesh.geometry.instanceCount = b.count;
        b.mesh.visible = b.count > 0;
        for (const a of b.sent) uploadFirst(a, b.count);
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

const SHAPE = { FACE: 0, ALONG: 2, BEAM: 3 } as const, TRACER = 4;

function put(a: Float32Array, at: number, x: number, y: number, z: number, w: number): void { a[at] = x; a[at + 1] = y; a[at + 2] = z; a[at + 3] = w; }

/** Written slot by slot: a crowded frame writes hundreds, and each array made here was thrown away the same frame. */
function write(b: Batch, m: Mote, age: number, tone: Readonly<THREE.Color>, from: Mote['from']): void {
  const t = age / m.life;
  const p = moteAt(m, t);
  // A beam's middle moves half as far as the end that rides its ship.
  if (from !== m.from) { p.x += (from[0] - m.from[0]) / 2; p.y += (from[1] - m.from[1]) / 2; p.h += (from[2] - m.from[2]) / 2; }
  const i = b.count++, i3 = i * 3, i4 = i * 4;
  b.at[i3] = p.x - HALF; b.at[i3 + 1] = p.h; b.at[i3 + 2] = p.y - HALF;
  // A lobbed thing points where it is going this instant, not at its mark.
  b.way[i3] = m.to[0] - from[0]; b.way[i3 + 1] = m.to[2] - from[2] + m.lob * 4 * (1 - 2 * t); b.way[i3 + 2] = m.to[1] - from[1];
  put(b.shape, i4, p.size * m.wide, p.size, m.turn + m.spin * age, m.ground ? 1 : isTracer(m) ? TRACER : SHAPE[m.reach]);
  const frames = FX_ART[m.art];
  const [x, y, w, h] = frames[m.play ? Math.min(frames.length - 1, Math.floor(t * frames.length)) : m.held ?? 0] ?? frames[0];
  put(b.frame, i4, x / FX_SIZE[0], 1 - (y + h) / FX_SIZE[1], w / FX_SIZE[0], h / FX_SIZE[1]);
  put(b.color, i4, tone.r, tone.g, tone.b, p.alpha);
  const fire = fireOf(m, t);
  put(b.kind, i4, m.glow, m.cool ? 2 : m.heat ? 1 : 0, fire.heat, fire.erode);
}
