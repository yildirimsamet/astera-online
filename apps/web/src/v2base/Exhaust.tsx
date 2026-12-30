import { useLoader } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type Ref } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import { DROP_FROM, MOST } from './Fleet.js';
import { MOST_NOZZLES, forwardPace, jetsOf } from './exhaust.js';
import { ORDER, type SideSkins } from './Hulls.js';
import { shipDress } from './shipSkin.js';
import { SIEGE_FX_SHEET } from './siegeFx.js';
import { FX_ART, FX_SIZE } from './siegeFxArt.generated.js';
import type { UnitSprite } from './siegeView.js';

/** The ships' engine flames (`exhaust.ts`), in one instanced draw under the hulls: the coloured tongue, and its hot root. */
const HALF = GRID.size / 2;
const SEATS = MOST * MOST_NOZZLES * 2;
const [TX, TY, TW, TH] = FX_ART.TEAR[0];
/** The hot root: how long and wide of the tongue it is. */
const ROOT = { long: 0.52, wide: 0.62 } as const;

const VERTEX = /* glsl */`
  attribute vec3 aAt;
  attribute vec3 aWay; // the way it burns, its length times over
  attribute vec4 aLook; // colour, width
  varying vec2 vUv;
  varying vec3 vColor;
  void main() {
    // The picture's bulb is its right end: the nozzle.
    vUv = vec2(1.0 - (position.x + 0.5), position.y + 0.5);
    vUv = vec2(${(TX / FX_SIZE[0]).toFixed(6)}, ${(1 - (TY + TH) / FX_SIZE[1]).toFixed(6)}) + vUv * vec2(${(TW / FX_SIZE[0]).toFixed(6)}, ${(TH / FX_SIZE[1]).toFixed(6)});
    vColor = aLook.rgb;
    vec4 root = viewMatrix * vec4(aAt, 1.0);
    vec2 way = (viewMatrix * vec4(aWay, 0.0)).xy;
    float len = max(length(way), aLook.a * 0.9);
    vec2 dir = length(way) > 1e-4 ? normalize(way) : vec2(0.0, 1.0);
    root.xy += dir * (position.x + 0.5) * len + vec2(-dir.y, dir.x) * position.y * aLook.a;
    gl_Position = projectionMatrix * root;
  }`;
const FRAGMENT = /* glsl */`
  uniform sampler2D uSheet;
  varying vec2 vUv;
  varying vec3 vColor;
  void main() {
    float a = texture2D(uSheet, vUv).a;
    if (a < 0.01) discard;
    gl_FragColor = vec4(mix(vColor, vec3(1.0), smoothstep(0.75, 1.0, a) * 0.5) * a, 0.0);
    #include <colorspace_fragment>
  }`;

export interface ExhaustHandle { draw: (units: readonly UnitSprite[], headings: { yaw: (idx: number) => number }, seconds: number, delta: number, skins?: SideSkins) => void }

export function Exhaust({ ref }: { ref: Ref<ExhaustHandle> }) {
  const sheet = useLoader(THREE.TextureLoader, SIEGE_FX_SHEET);
  const was = useRef(new Map<number, { x: number; y: number; pace: number }>());
  const jets = useMemo(() => {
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
    const at = of('aAt', 3), way = of('aWay', 3), look = of('aLook', 4);
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, depthTest: true, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
      uniforms: { uSheet: { value: sheet } },
    });
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    // Over the ground pictures, hidden only behind its own hull (the hulls write depth at ORDER).
    mesh.renderOrder = ORDER + 0.5;
    mesh.raycast = () => undefined;
    return { g, material, mesh, at, way, look };
  }, [sheet]);
  useLayoutEffect(() => () => { jets.g.dispose(); jets.material.dispose(); }, [jets]);
  useImperativeHandle(ref, () => ({
    draw: (units, headings, seconds, delta, skins) => {
      let n = 0;
      const seen = new Set<number>();
      for (const u of units.slice(0, MOST)) {
        // Commander Ships render their dedicated 3D volumetric Yarık EngineFlameBatch in CommanderHulls.
        if (u.commander) continue;
        seen.add(u.idx);
        const before = was.current.get(u.idx) ?? { x: u.x, y: u.y, pace: 0 };
        const yaw = headings.yaw(u.idx);
        const now = forwardPace(u.x - before.x, u.y - before.y, yaw, delta);
        // Coming down it burns hard; otherwise its pace, evened out over a tenth of a second.
        const pace = (u.fall ?? 0) > 0 ? 3 : before.pace + (now - before.pace) * (1 - Math.exp(-delta * 10));
        was.current.set(u.idx, { x: u.x, y: u.y, pace });
        const lift = (u.fall ?? 0) * DROP_FROM;
        for (const j of jetsOf(u, yaw, pace, seconds, shipDress(u.ship, skins?.[u.team]).skin)) {
          TONE.set(j.color);
          for (const hot of [false, true]) {
            const long = j.length * (hot ? ROOT.long : 1);
            jets.at.setXYZ(n, j.x - HALF, j.h + lift, j.y - HALF);
            jets.way.setXYZ(n, j.dx * long, 0, j.dy * long);
            jets.look.setXYZW(n, hot ? 0.9 : TONE.r, hot ? 0.95 : TONE.g, hot ? 1 : TONE.b, j.width * (hot ? ROOT.wide : 1));
            n++;
          }
        }
      }
      for (const idx of was.current.keys()) if (!seen.has(idx)) was.current.delete(idx);
      jets.g.instanceCount = n;
      jets.mesh.visible = n > 0;
      for (const a of [jets.at, jets.way, jets.look]) a.needsUpdate = true;
    },
  }), [jets]);
  return <primitive object={jets.mesh} />;
}

const TONE = new THREE.Color();
