import { useLoader } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import { SHIP_BODY } from './crowd.js';
import { FLEET_SHEET, FLEET_SHEET_SHIPS, FLEET_SHIP_TINT, headingFrame, sheetRowOf } from './kitModels.js';
import { SHIP_H } from './siegeFx.js';
import type { UnitSprite } from './siegeView.js';

/**
 * EVERY SHIP IN SIGHT, DRAWN AS A PICTURE (`tools/v2-base-fleet.mjs`): one instanced draw of quads facing the camera,
 * each showing its hull at its heading, and one of their shadows: the same hull dark and soft on the ground under it.
 * A ship is as long as the room the crowd keeps for it, so no two are drawn in one another. A thin dark edge keeps it
 * off the ground; a defender's is red.
 */
const SHEET = '/assets/v2base/fleet-sheet.webp';
const HALF = GRID.size / 2;
/** A dropped ship starts this high over its place. */
export const DROP_FROM = 9;
/** More than a full army's bodies (a Swarm is five drones). */
export const MOST = 420;
const CELLS = new THREE.Vector2(FLEET_SHEET.across, (FLEET_SHEET_SHIPS.length * FLEET_SHEET.turns) / FLEET_SHEET.across);
const FOE_EDGE = '#ff3d2e';
const EDGE = '#05080f';
/** How dark a shadow is, and how far it falls to the lower right for each unit the ship hovers. */
const SHADE = { dark: 0.5, cast: 0.34 } as const;

const VERTEX = /* glsl */`
  attribute vec3 aAt;
  attribute vec3 aFrame; // column, row, size in world units
  attribute vec3 aLook; // faded, a defender, height over the ground
  attribute vec3 aTint; // rgb multiplier for reused hulls until custom art lands
  uniform vec2 uCells;
  uniform float uNearer;
  varying vec2 vUv;
  varying vec4 vCell;
  varying vec3 vLook;
  varying vec3 vTint;
  void main() {
    vec2 c = position.xy + 0.5;
    vec2 cell = vec2(aFrame.x, uCells.y - 1.0 - aFrame.y);
    vUv = (cell + c) / uCells;
    vCell = vec4(cell + 0.01, cell + 0.99) / uCells.xyxy;
    vLook = aLook;
    vTint = aTint;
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
  varying vec3 vTint;
  float solid(vec2 uv) { return texture2D(uSheet, clamp(uv, vCell.xy, vCell.zw)).a; }
  void main() {
    vec4 t = texture2D(uSheet, vUv);
    vec3 c = t.rgb * vTint;
    c = mix(c, c * vec3(1.12, 0.72, 0.66) + vec3(0.06, 0.0, 0.0), vLook.y);
    // About one and a half screen pixels of edge, whatever the zoom.
    vec2 r = vec2(length(dFdx(vUv)), length(dFdy(vUv))) * 1.6;
    float near = max(max(max(solid(vUv + vec2(r.x, 0.0)), solid(vUv - vec2(r.x, 0.0))), max(solid(vUv + vec2(0.0, r.y)), solid(vUv - vec2(0.0, r.y)))),
      max(max(solid(vUv + r * 0.7), solid(vUv - r * 0.7)), max(solid(vUv + vec2(r.x, -r.y) * 0.7), solid(vUv + vec2(-r.x, r.y) * 0.7))));
    vec3 edge = mix(uEdge, uFoe, vLook.y);
    float a = max(t.a, near);
    c = mix(edge, c, t.a / max(a, 1e-3));
    a *= mix(1.0, 0.4 + 0.12 * sin(uTime * 6.0), vLook.x);
    if (a < 0.02) discard;
    gl_FragColor = vec4(c, a);
    #include <colorspace_fragment>
  }`;

/** On the ground, as the camera sees the hull: across as it is, away from the viewer as far as the slope asks. */
const SHADE_VERTEX = /* glsl */`
  attribute vec3 aAt;
  attribute vec3 aFrame;
  attribute vec3 aLook;
  uniform vec2 uCells;
  uniform float uCast, uNearer;
  varying vec2 vUv;
  varying float vDark;
  void main() {
    vec2 c = position.xy + 0.5;
    vUv = (vec2(aFrame.x, uCells.y - 1.0 - aFrame.y) + c) / uCells;
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 away = cross(vec3(0.0, 1.0, 0.0), right);
    float slope = viewMatrix[1][2];
    // Wider and fainter the higher it is, as light spreads.
    float spread = 1.0 + aLook.z * 0.06;
    vec2 q = position.xy * aFrame.z * spread;
    vec3 at = vec3(aAt.x, 0.07, aAt.z) + right * (q.x + aLook.z * uCast) + away * (q.y / slope);
    vDark = 1.0 / (1.0 + aLook.z * 0.25);
    vec4 seen = viewMatrix * vec4(at, 1.0);
    seen.z += uNearer;
    gl_Position = projectionMatrix * seen;
  }`;
const SHADE_FRAGMENT = /* glsl */`
  uniform sampler2D uSheet;
  uniform float uDark;
  varying vec2 vUv;
  varying float vDark;
  void main() {
    float a = texture2D(uSheet, vUv, 2.4).a * uDark * vDark;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vec3(0.0), a);
  }`;

export interface FleetHandle { draw: (units: readonly UnitSprite[], headings: { yaw: (idx: number) => number }, seconds: number) => void }

/**
 * `lift` is how high they hover, `scale` their size against a flying ship's (parked ships sit low and small),
 * `largest` the most tiles any one may span (a parked ship fits its circle), `nearer` how far they are drawn
 * towards the camera: a painting stands up as one plane through its footprint's middle, so a ship on the back half
 * of its hangar's pad would be hidden by the pad. Flying ships are over everything.
 */
export function Fleet({ ref, lift = SHIP_H, scale = 1, largest = Infinity, nearer = 0, flying = true }: {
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
    const at = of('aAt'), frame = of('aFrame'), look = of('aLook'), tint = of('aTint');
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, depthTest: !flying, toneMapped: false,
      uniforms: {
        uSheet: { value: sheet }, uCells: { value: CELLS }, uNearer: { value: nearer },
        uEdge: { value: new THREE.Color(EDGE) }, uFoe: { value: new THREE.Color(FOE_EDGE) }, uTime: { value: 0 },
      },
    });
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = flying ? 5 : 0;
    mesh.raycast = () => undefined;
    const dark = new THREE.ShaderMaterial({
      vertexShader: SHADE_VERTEX, fragmentShader: SHADE_FRAGMENT, transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { uSheet: { value: sheet }, uCells: { value: CELLS }, uCast: { value: SHADE.cast }, uNearer: { value: nearer }, uDark: { value: SHADE.dark } },
    });
    const shade = new THREE.Mesh(g, dark);
    shade.frustumCulled = false;
    shade.raycast = () => undefined;
    return { mesh, shade, g, material, dark, at, frame, look, tint };
  }, [sheet, nearer, flying]);
  useLayoutEffect(() => () => { ships.g.dispose(); ships.material.dispose(); ships.dark.dispose(); }, [ships]);
  useImperativeHandle(ref, () => ({
    draw: (units, headings, seconds) => {
      // Back to front: the one nearer the viewer lies over the other.
      const list = [...units].sort((a, b) => a.x + a.y - b.x - b.y).slice(0, MOST);
      list.forEach((u, i) => {
        const size = Math.min(SHIP_BODY[u.ship] * 2 * scale, largest);
        const bob = (Math.sin(seconds * 1.9 + u.idx * 1.7) * 0.1 + Math.sin(seconds * 3.1 + u.idx * 4.3) * 0.04) * scale;
        const fall = u.fall ?? 0;
        const height = lift + bob + fall * DROP_FROM;
        const at = sheetRowOf(u.ship) * FLEET_SHEET.turns + headingFrame(headings.yaw(u.idx));
        const tint = FLEET_SHIP_TINT[u.ship] ?? [1, 1, 1];
        ships.at.setXYZ(i, u.x - HALF, height, u.y - HALF);
        ships.frame.setXYZ(i, at % FLEET_SHEET.across, Math.floor(at / FLEET_SHEET.across), size / FLEET_SHEET.body);
        ships.look.setXYZ(i, u.faded ? 1 : 0, u.team === 'DEFENSE' ? 1 : 0, height);
        ships.tint.setXYZ(i, tint[0], tint[1], tint[2]);
      });
      ships.g.instanceCount = list.length;
      ships.mesh.visible = ships.shade.visible = list.length > 0;
      ships.material.uniforms.uTime!.value = seconds;
      for (const a of [ships.at, ships.frame, ships.look, ships.tint]) a.needsUpdate = true;
    },
  }), [ships, lift, scale, largest]);
  return (
    <>
      <primitive object={ships.shade} />
      <primitive object={ships.mesh} />
    </>
  );
}
