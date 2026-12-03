import { useLoader } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type Ref } from 'react';
import * as THREE from 'three';
import { GRID, SHIP_TYPES } from '@astera/rules/base2d';
import { SHIP_BODY } from './crowd.js';
import { FLEET_SHEET, headingFrame } from './kitModels.js';
import type { UnitSprite } from './siegeView.js';

/**
 * EVERY SHIP IN SIGHT, DRAWN AS A PICTURE (`tools/v2-base-fleet.mjs`): one instanced draw of quads facing the camera,
 * each showing its hull at its heading, and one of their shadows. A ship is as long as the room the crowd keeps for
 * it, so no two are drawn in one another. A thin dark edge keeps it off the ground; a defender's is red.
 */
const SHEET = '/assets/v2base/fleet-sheet.webp';
const HALF = GRID.size / 2;
export const SHIP_Y = 1.5;
/** A dropped ship starts this high over its place. */
const DROP_FROM = 9;
/** More than a full army's bodies (a Swarm is five drones). */
const MOST = 420;
const ROW = new Map(SHIP_TYPES.map((s, i) => [s, i] as const));
const FOE_EDGE = '#ff3d2e';
const EDGE = '#05080f';
/** A ship's shadow: the darker of itself and the ground, so shadows on one spot never pile up into a hole. */
const SHADE = { color: '#262a33', transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation } as const;

const VERTEX = /* glsl */`
  attribute vec3 aAt;
  attribute vec3 aFrame; // column, row, size in world units
  attribute vec3 aLook; // flash, faded, a defender
  uniform vec2 uCells;
  uniform float uNearer;
  varying vec2 vUv;
  varying vec4 vCell;
  varying vec3 vLook;
  void main() {
    vec2 c = position.xy + 0.5;
    vec2 cell = vec2(aFrame.x, uCells.y - 1.0 - aFrame.y);
    vUv = (cell + c) / uCells;
    vCell = vec4(cell + 0.01, cell + 0.99) / uCells.xyxy;
    vLook = aLook;
    vec4 at = viewMatrix * vec4(aAt, 1.0);
    at.xy += position.xy * aFrame.z;
    at.z += uNearer;
    gl_Position = projectionMatrix * at;
  }`;
const FRAGMENT = /* glsl */`
  uniform sampler2D uSheet;
  uniform vec3 uEdge, uFoe;
  uniform float uTime;
  varying vec2 vUv;
  varying vec4 vCell;
  varying vec3 vLook;
  float solid(vec2 uv) { return texture2D(uSheet, clamp(uv, vCell.xy, vCell.zw)).a; }
  void main() {
    vec4 t = texture2D(uSheet, vUv);
    vec3 c = t.rgb;
    c = mix(c, c * vec3(1.12, 0.72, 0.66) + vec3(0.06, 0.0, 0.0), vLook.z);
    c = mix(c, vec3(1.0), vLook.x * 0.45);
    // About one and a half screen pixels of edge, whatever the zoom.
    vec2 r = vec2(length(dFdx(vUv)), length(dFdy(vUv))) * 1.6;
    float near = max(max(max(solid(vUv + vec2(r.x, 0.0)), solid(vUv - vec2(r.x, 0.0))), max(solid(vUv + vec2(0.0, r.y)), solid(vUv - vec2(0.0, r.y)))),
      max(max(solid(vUv + r * 0.7), solid(vUv - r * 0.7)), max(solid(vUv + vec2(r.x, -r.y) * 0.7), solid(vUv + vec2(-r.x, r.y) * 0.7))));
    vec3 edge = mix(uEdge, uFoe, vLook.z);
    float a = max(t.a, near);
    c = mix(edge, c, t.a / max(a, 1e-3));
    a *= mix(1.0, 0.4 + 0.12 * sin(uTime * 6.0), vLook.y);
    if (a < 0.02) discard;
    gl_FragColor = vec4(c, a);
    #include <colorspace_fragment>
  }`;

export interface FleetHandle { draw: (units: readonly UnitSprite[], headings: { yaw: (idx: number) => number }, seconds: number) => void }

/**
 * `lift` is how high they hover, `scale` their size against a flying ship's (parked ships sit low and small),
 * `largest` the most tiles any one may span (a parked ship fits its circle), `nearer` how far they are drawn
 * towards the camera: a painting stands up as one plane through its footprint's middle, so a ship on the back half
 * of its hangar's pad would be hidden by the pad. Flying ships are over everything.
 */
export function Fleet({ ref, lift = SHIP_Y, scale = 1, largest = Infinity, nearer = 0, flying = true }: {
  ref: Ref<FleetHandle>; lift?: number; scale?: number; largest?: number; nearer?: number; flying?: boolean;
}) {
  const sheet = useLoader(THREE.TextureLoader, SHEET);
  const ships = useMemo(() => {
    sheet.colorSpace = THREE.SRGBColorSpace;
    sheet.anisotropy = 4;
    sheet.needsUpdate = true;
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.setIndex(quad.getIndex());
    g.setAttribute('position', quad.getAttribute('position'));
    const of = (name: string): THREE.InstancedBufferAttribute => {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
      attribute.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, attribute);
      return attribute;
    };
    const at = of('aAt'), frame = of('aFrame'), look = of('aLook');
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, depthTest: !flying, toneMapped: false,
      uniforms: {
        uSheet: { value: sheet }, uCells: { value: new THREE.Vector2(FLEET_SHEET.turns, SHIP_TYPES.length) }, uNearer: { value: nearer },
        uEdge: { value: new THREE.Color(EDGE) }, uFoe: { value: new THREE.Color(FOE_EDGE) }, uTime: { value: 0 },
      },
    });
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = flying ? 5 : 0;
    mesh.raycast = () => undefined;
    return { mesh, g, material, at, frame, look };
  }, [sheet, nearer, flying]);
  const shade = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => () => { ships.g.dispose(); ships.material.dispose(); }, [ships]);
  useImperativeHandle(ref, () => ({
    draw: (units, headings, seconds) => {
      // Back to front: the one nearer the viewer lies over the other.
      const list = [...units].sort((a, b) => a.x + a.y - b.x - b.y).slice(0, MOST);
      list.forEach((u, i) => {
        const size = Math.min(SHIP_BODY[u.ship] * 2 * scale, largest);
        const bob = Math.sin(seconds * 2.4 + u.idx * 1.7) * 0.08 * scale;
        const fall = u.fall ?? 0;
        ships.at.setXYZ(i, u.x - HALF, lift + bob + fall * DROP_FROM, u.y - HALF);
        ships.frame.setXYZ(i, headingFrame(headings.yaw(u.idx)), ROW.get(u.ship) ?? 0, size / FLEET_SHEET.body);
        ships.look.setXYZ(i, u.flash ?? 0, u.faded ? 1 : 0, u.team === 'DEFENSE' ? 1 : 0);
        if (shade.current) {
          // The shadow gathers under it as it comes down.
          const shadow = size * 0.36 * (1 - fall * 0.7);
          PLACE.makeRotationX(-Math.PI / 2).scale(SIZE.set(shadow, shadow, 1)).setPosition(u.x - HALF + lift / 3, 0.06, u.y - HALF - lift / 3.75);
          shade.current.setMatrixAt(i, PLACE);
        }
      });
      ships.g.instanceCount = list.length;
      ships.mesh.visible = list.length > 0;
      ships.material.uniforms.uTime!.value = seconds;
      for (const a of [ships.at, ships.frame, ships.look]) a.needsUpdate = true;
      if (shade.current) { shade.current.count = list.length; shade.current.instanceMatrix.needsUpdate = true; }
    },
  }), [ships, lift, scale, largest]);
  return (
    <>
      <primitive object={ships.mesh} />
      <instancedMesh ref={shade} args={[undefined, undefined, MOST]} count={0} frustumCulled={false} raycast={() => undefined}>
        <circleGeometry args={[1, 18]} />
        <meshBasicMaterial {...SHADE} />
      </instancedMesh>
    </>
  );
}

const PLACE = new THREE.Matrix4();
const SIZE = new THREE.Vector3();
