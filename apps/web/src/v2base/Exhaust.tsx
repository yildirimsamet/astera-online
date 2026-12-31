import { useLoader } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import { ENGINE_FLAME_NOISE_URL } from '../vfx/engineFlames.js';
import { DROP_FROM, MOST } from './Fleet.js';
import { MOST_NOZZLES, jetsOf } from './exhaust.js';
import { ORDER, type SideSkins } from './Hulls.js';
import { uploadFirst } from './instanceUpload.js';
import { shipDress } from './shipSkin.js';
import { toneOf } from './tones.js';
import type { UnitSprite } from './siegeView.js';

/** The ships' engine flames (`exhaust.ts`), one quad a nozzle in one instanced draw under the hulls. */
const HALF = GRID.size / 2;
const SEATS = MOST * MOST_NOZZLES;
/** The quad is this many times the nozzle's width: room for the tongue to swell past its bell and wander. */
const ROOM = 2.6;

const VERTEX = /* glsl */`
  attribute vec3 aAt;
  attribute vec3 aWay; // the way it burns, its length times over
  attribute vec4 aLook; // colour, width
  attribute vec2 aBurn; // push, seed
  varying vec2 vAt; // 0 at the nozzle to 1 at the tip; -1 to 1 across
  varying vec3 vColor;
  varying vec2 vBurn;
  void main() {
    vAt = vec2(position.x + 0.5, position.y * 2.0);
    vColor = aLook.rgb;
    vBurn = aBurn;
    vec4 root = viewMatrix * vec4(aAt, 1.0);
    vec2 way = (viewMatrix * vec4(aWay, 0.0)).xy;
    float len = max(length(way), aLook.a * 0.9);
    vec2 dir = length(way) > 1e-4 ? normalize(way) : vec2(0.0, 1.0);
    root.xy += dir * vAt.x * len + vec2(-dir.y, dir.x) * position.y * aLook.a * ${ROOM.toFixed(2)};
    gl_Position = projectionMatrix * root;
  }`;
const FRAGMENT = /* glsl */`
  uniform sampler2D uNoise;
  uniform float uTime;
  varying vec2 vAt;
  varying vec3 vColor;
  varying vec2 vBurn;
  void main() {
    float s = vAt.x, push = vBurn.x;
    vec4 n = texture2D(uNoise, vec2(s * 0.3 - uTime * (0.7 + 0.7 * push), vAt.y * 0.14 + vBurn.y));
    // The tongue swells just out of the bell and draws to a point; the further out, the more the flow bends and tears it.
    float wide = mix(0.4, 0.66, smoothstep(0.0, 0.2, s)) * pow(max(0.0, 1.0 - s), 0.75);
    float e = abs(vAt.y + (n.g - 0.5) * 1.1 * s * s) / max(wide, 0.03);
    float a = 1.0 - smoothstep(0.6, 1.0, e + (n.r - 0.5) * 1.5 * s);
    if (a < 0.01) discard;
    // White-hot down the middle, further out the harder it pushes, with the knots a hard-driven jet shows.
    float reach = mix(0.35, 0.8, push);
    float hot = (1.0 - smoothstep(0.0, 0.5, e)) * (1.0 - smoothstep(reach * 0.4, reach, s));
    hot *= 1.0 - 0.3 * push * (0.5 - 0.5 * cos(s * 20.0));
    vec3 c = mix(mix(vColor, vColor * vColor, 0.25 + 0.6 * s), vec3(1.0), hot);
    // It covers what is under it a little as well as lighting it, so its colour holds over pale ground.
    a *= 1.0 - 0.35 * s;
    gl_FragColor = vec4(c * a, a * 0.55);
    #include <colorspace_fragment>
  }`;

/** A ship as its flames are drawn: what it asks of its drives (`Thrust`), and how far they leap at the order to attack. */
export type BurningSprite = UnitSprite & { pace: number; turn: number; flare: number };
export interface ExhaustHandle { draw: (units: readonly BurningSprite[], headings: { yaw: (idx: number) => number }, seconds: number, skins?: SideSkins) => void }

export function Exhaust({ ref }: { ref: Ref<ExhaustHandle> }) {
  const noise = useLoader(THREE.TextureLoader, ENGINE_FLAME_NOISE_URL);
  const jets = useMemo(() => {
    noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.setIndex(quad.getIndex());
    g.setAttribute('position', quad.getAttribute('position'));
    const of = (name: string, size: number): THREE.InstancedBufferAttribute => {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(SEATS * size), size);
      attribute.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, attribute);
      return attribute;
    };
    const at = of('aAt', 3), way = of('aWay', 3), look = of('aLook', 4), burn = of('aBurn', 2);
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, depthTest: true, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
      uniforms: { uNoise: { value: noise }, uTime: { value: 0 } },
    });
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    // Over the ground pictures, hidden only behind its own hull (the hulls write depth at ORDER).
    mesh.renderOrder = ORDER + 0.5;
    mesh.raycast = () => undefined;
    return { g, material, mesh, at, way, look, burn };
  }, [noise]);
  useLayoutEffect(() => () => { jets.g.dispose(); jets.material.dispose(); }, [jets]);
  useImperativeHandle(ref, () => ({
    draw: (units, headings, seconds, skins) => {
      let n = 0;
      for (const u of units.slice(0, MOST)) {
        // Commander Ships render their dedicated 3D volumetric Yarık EngineFlameBatch in CommanderHulls.
        if (u.commander) continue;
        const lift = (u.fall ?? 0) * DROP_FROM;
        for (const [i, j] of jetsOf(u, headings.yaw(u.idx), u.pace, seconds, shipDress(u.ship, skins?.[u.team]).skin).entries()) {
          const tone = toneOf(j.color);
          jets.at.setXYZ(n, j.x - HALF, j.h + lift, j.y - HALF);
          jets.way.setXYZ(n, j.dx * j.length, 0, j.dy * j.length);
          jets.look.setXYZW(n, tone.r, tone.g, tone.b, j.width);
          jets.burn.setXY(n, j.push, (u.idx * 0.6180339887 + i * 0.31) % 1);
          n++;
        }
      }
      jets.g.instanceCount = n;
      jets.mesh.visible = n > 0;
      jets.material.uniforms.uTime!.value = seconds % 1000;
      for (const a of [jets.at, jets.way, jets.look, jets.burn]) uploadFirst(a, n);
    },
  }), [jets]);
  return <primitive object={jets.mesh} />;
}
