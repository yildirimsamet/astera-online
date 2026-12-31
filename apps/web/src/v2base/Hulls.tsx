import { useLoader, useThree } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ShipCosmeticEquipment } from '@astera/rules';
import { GRID, SHIP_TYPES, type ShipType } from '@astera/rules/base2d';
import { configureOpaqueTransparentBody } from '../galaxy/model.js';
import { bakeLight, bakeSky } from './bakedLight.js';
import { paintCorners } from './cornerPaint.js';
import { DROP_FROM, MOST, type FleetHandle } from './Fleet.js';
import { battlePaint } from './battlePaint.js';
import { Banking, HullSlots, bakeHull, hullMatrix } from './hullModel.js';
import { uploadFirst } from './instanceUpload.js';
import type { ShadeSheet } from './shipShade.js';
import { shipDress, type ShipDress } from './shipSkin.js';
import { SHIP_H } from './siegeFx.js';
import { OUTLINE_FRAGMENT, outlineVertex } from './outlineShader.js';
import { BARRED, HULL_METAL, MARK_ALONG, MARK_SIZE, OUTLINE_PX, TEAM_MARK, TEAM_SHAPE, alongHull, battleOutline, bobOf, cloakMaterial, cloakTint, flashFrom, flashOf, hullDim, hullTint, knockOf, markHeight, outlineOf, shipLook } from './shipLook.js';
import { meshopt } from './useKitMesh.js';

/**
 * THE SHIPS AS THE GALAXY DRAWS THEM (S1, owner 2026-12-04; 2026-12-05: "galakside havada giderken göründükleri gibi
 * kaliteli ve agresif"): each hull its full 3D model, one instanced draw per hull and one for its border in its own colour, lit by the
 * base's sun and mirroring the galaxy's own sky as bare titanium. A ship turns smoothly, leans into its turns and bobs on its
 * engines. Its own paint says its type; a small mark over it says its side (owner 2026-12-08). In a battle (`flying`) it is
 * its light copy in its own paint (`battlePaint`, owner 2026-12-31). A ship in stealth is only its
 * border, beating in its side's colour. A flying one is drawn over the painted base (its
 * buildings are pictures standing up), and over one another as solid bodies do; a parked one (`flying` false) is
 * drawn `nearer` the viewer by that much, past its own pad's painting. Their soft shadows stay `Fleet`'s.
 */
const HALF = GRID.size / 2;
type Team = 'ATTACK' | 'DEFENSE';
const TEAMS: readonly Team[] = ['ATTACK', 'DEFENSE'];
/** Each side's ship skins (owner 2026-12-16: the opponent sees them too); none, every hull its own. */
export type SideSkins = Partial<Record<Team, ShipCosmeticEquipment>>;
/** A side's ship by name: the look it wears, and its shadow's shape (`ShadeSheet`). */
export const lookKey = (team: Team, ship: ShipType): string => `${team}|${ship}`;
/** How far behind the hull its border is pushed (× the ship's size), so it never shows inside its own silhouette. */
const OUTLINE_BACK = 0.7;
/** The rocket's rim (`rocketLook`): this many device pixels outside its hull, this bright (additive, as the galaxy's). */
const RIM_PX = 1.0;
const RIM_ALPHA = 0.42;
export const ORDER = 5;

export const RIM_VERTEX = /* glsl */`
  uniform vec2 uScreen;
  uniform float uNearer;
  varying vec3 vRim;
  void main() {
    vec4 local = vec4(position, 1.0);
    vec3 n = normal;
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
      n = mat3(instanceMatrix) * n;
    #endif
    #ifdef USE_INSTANCING_COLOR
      vRim = instanceColor;
    #else
      vRim = vec3(1.0);
    #endif
    vec4 seen = modelViewMatrix * local;
    seen.z += uNearer;
    vec4 clip = projectionMatrix * seen;
    vec2 way = (projectionMatrix * vec4(normalize(normalMatrix * n), 0.0)).xy;
    float len = length(way);
    // Pushed out across the screen by the same few pixels at every zoom: the galaxy's thin neon.
    if (len > 1e-5) clip.xy += way / len * ${RIM_PX.toFixed(2)} * 2.0 / uScreen * clip.w;
    gl_Position = clip;
  }`;
export const RIM_FRAGMENT = /* glsl */`
  varying vec3 vRim;
  void main() { gl_FragColor = vec4(vRim, ${RIM_ALPHA.toFixed(2)}); }`;

/** The border (outlineShader.ts): pushed back by most of the ship's size. */
export const OUTLINE_VERTEX = outlineVertex(`${OUTLINE_BACK.toFixed(2)} * size`);

/**
 * Each side's mark over its ships (owner 2026-12-08: "tepesine ufak, çok göze batmayan mavi / kırmızı"): a small
 * downward wedge, the same size on screen at every zoom, edged dark so it reads on any ground. Not on a ship in stealth.
 * Theirs is a diamond of the same area (`TEAM_SHAPE`, savaş okunabilirliği R7), mine a dot: a side reads by shape too.
 */
const MARK_VERTEX = /* glsl */`
  uniform vec2 uScreen;
  uniform float uTiles;
  uniform vec2 uPx;
  attribute float aReach;
  varying vec2 vUv;
  varying vec3 vInk;
  varying float vDiamond;
  void main() {
    vUv = position.xy * 2.0;
    vDiamond = step(1.001, aReach);
    #ifdef USE_INSTANCING_COLOR
      vInk = instanceColor;
    #else
      vInk = vec3(1.0);
    #endif
    vec4 clip = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    // As many tiles across as \`MARK_SIZE\` says, seen at this depth (device pixels a tile), kept between a dot's least and most.
    float perTile = projectionMatrix[1][1] * 0.5 * uScreen.y / clip.w;
    float px = clamp(uTiles * perTile, uPx.x, uPx.y);
    clip.xy += position.xy * px * aReach * 2.0 / uScreen * clip.w;
    gl_Position = clip;
  }`;
const MARK_FRAGMENT = /* glsl */`
  varying vec2 vUv;
  varying vec3 vInk;
  varying float vDiamond;
  // A solid dot (or diamond) in the side's colour with a thin dark ring, crisp at its edge (owner 2026-12-09: the example a dot).
  void main() {
    float r = mix(length(vUv), abs(vUv.x) + abs(vUv.y), vDiamond);
    float edge = fwidth(r);
    float outer = 1.0 - smoothstep(1.0 - edge, 1.0, r);
    if (outer < 0.01) discard;
    float core = 1.0 - smoothstep(0.74 - edge, 0.74, r);
    gl_FragColor = vec4(mix(vec3(0.02, 0.03, 0.05), vInk, core), outer);
  }`;

interface Hull { body: THREE.InstancedMesh; rim: THREE.InstancedMesh; cloak: THREE.InstancedMesh }
/** The marks are one draw for every ship. */
const MARK_ORDER = ORDER + 0.5;

export function Hulls({ ref, lift = SHIP_H, scale = 1, largest = Infinity, nearer = 0, flying = true, skins, shade }: {
  ref: Ref<FleetHandle>; lift?: number; scale?: number; largest?: number; nearer?: number; flying?: boolean; skins?: SideSkins;
  /** Where the hulls' shapes are cut for their shadows. */
  shade?: ShadeSheet;
}) {
  // One drawn hull for each model in play: a type's own, and each skin a side wears on it.
  const looks = useMemo(() => {
    const byKey = new Map<string, ShipDress>();
    for (const team of TEAMS) for (const ship of SHIP_TYPES) byKey.set(lookKey(team, ship), shipDress(ship, skins?.[team]));
    const models = new Map<string, ShipDress>();
    for (const dress of byKey.values()) models.set(dress.model, dress);
    return { byKey, models: [...models.values()] };
  }, [skins]);
  const gltfs = useLoader(GLTFLoader, looks.models.map((d) => (flying ? d.lod : d.model)), meshopt);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const dpr = useThree((s) => s.viewport.dpr);
  const built = useMemo(() => {
    const root = new THREE.Group();
    const owned: { dispose: () => void }[] = [];
    if (flying) {
      // Everything under the ships was drawn first; from here on depth is the hulls' own.
      const clear = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true }));
      clear.frustumCulled = false;
      clear.renderOrder = ORDER - 0.2;
      clear.onBeforeRender = (renderer) => { renderer.clearDepth(); };
      root.add(clear);
      owned.push(clear.geometry, clear.material);
    }
    const screen = new THREE.Vector2(1, 1);
    const px = { value: OUTLINE_PX };
    const markPx = { value: new THREE.Vector2(MARK_SIZE.min, MARK_SIZE.max) };
    // Transparent only so it is drawn in order: after the depth clear, before the hulls; it is solid ink.
    const rimMaterial = new THREE.ShaderMaterial({
      vertexShader: OUTLINE_VERTEX, fragmentShader: OUTLINE_FRAGMENT, uniforms: { uScreen: { value: screen }, uPx: px, uNearer: { value: nearer } },
      transparent: true, depthWrite: true, side: THREE.BackSide, toneMapped: false,
    });
    const cloakTime = { value: 0 };
    const cloak = cloakMaterial(cloakTime);
    const markMaterial = new THREE.ShaderMaterial({
      vertexShader: MARK_VERTEX, fragmentShader: MARK_FRAGMENT, uniforms: { uScreen: { value: screen }, uTiles: { value: MARK_SIZE.tiles }, uPx: markPx },
      transparent: true, depthWrite: false, depthTest: false, toneMapped: false,
    });
    const markGeometry = new THREE.PlaneGeometry(1, 1);
    const reach = new THREE.InstancedBufferAttribute(new Float32Array(MOST * SHIP_TYPES.length).fill(1), 1).setUsage(THREE.DynamicDrawUsage);
    markGeometry.setAttribute('aReach', reach);
    const marks = new THREE.InstancedMesh(markGeometry, markMaterial, MOST * SHIP_TYPES.length);
    marks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    marks.setColorAt(0, new THREE.Color(TEAM_MARK.ATTACK));
    marks.count = 0;
    marks.frustumCulled = false;
    marks.renderOrder = MARK_ORDER;
    marks.raycast = () => undefined;
    marks.visible = flying;
    root.add(marks);
    owned.push(rimMaterial, markMaterial, cloak, marks.geometry);
    const sky = flying ? null : bakeLight(gl, bakeSky);
    if (sky) owned.push(sky);
    const hulls = new Map<string, Hull>();
    looks.models.forEach((asset, i) => {
      const gltf = gltfs[i];
      if (!gltf) return;
      const { geometry, material } = bakeHull(gltf.scene, asset.facing, asset.pose);
      shade?.add(asset.model, geometry, [...looks.byKey].filter(([, d]) => d.model === asset.model).map(([key]) => key));
      const skin = flying ? battlePaint(material, paintCorners(geometry, material)) : material.clone();
      if (skin instanceof THREE.MeshStandardMaterial) {
        // Bare titanium (owner 2026-12-08): the hull's own paint, shiny metal catching the galaxy's sky, barely self-lit.
        skin.roughness = HULL_METAL.roughness;
        skin.metalness = HULL_METAL.metalness;
        skin.envMap = sky;
        skin.envMapIntensity = HULL_METAL.sky;
        skin.emissiveMap = skin.map;
        skin.emissive = new THREE.Color().setScalar(HULL_METAL.selfLit);
      }
      configureOpaqueTransparentBody(skin);
      if (nearer !== 0) {
        skin.onBeforeCompile = (shader) => {
          shader.uniforms.uNearer = { value: nearer };
          shader.vertexShader = `uniform float uNearer;\n${shader.vertexShader}`.replace('#include <project_vertex>',
            '#include <project_vertex>\nmvPosition.z += uNearer;\ngl_Position = projectionMatrix * mvPosition;');
        };
      }
      const make = (m: THREE.Material, order: number) => {
        const mesh = new THREE.InstancedMesh(geometry, m, MOST);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        // Made now, so the shader is built with it.
        mesh.setColorAt(0, new THREE.Color(1, 1, 1));
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.renderOrder = order;
        mesh.raycast = () => undefined;
        root.add(mesh);
        return mesh;
      };
      hulls.set(asset.model, { rim: make(rimMaterial, ORDER - 0.1), body: make(skin, ORDER), cloak: make(cloak, ORDER + 0.1) });
      owned.push(geometry, skin);
    });
    return { root, hulls, owned, screen, px, markPx, marks, reach, cloakTime };
  }, [gltfs, gl, flying, nearer, looks, shade]);
  useLayoutEffect(() => {
    built.screen.set(size.width * dpr, size.height * dpr);
    built.px.value = OUTLINE_PX * dpr;
    built.markPx.value.set(MARK_SIZE.min * dpr, MARK_SIZE.max * dpr);
  }, [built, size, dpr]);
  useLayoutEffect(() => () => { for (const o of built.owned) o.dispose(); }, [built]);
  const banking = useMemo(() => new Banking(), []);
  const state = useMemo(() => ({ last: Number.NaN, matrix: new THREE.Matrix4(), mark: new THREE.Matrix4(), slots: new HullSlots(), health: new Map<number, number>(), hitAt: new Map<number, number>(), tone: { ATTACK: new THREE.Color(TEAM_MARK.ATTACK), DEFENSE: new THREE.Color(TEAM_MARK.DEFENSE) } }), []);

  useImperativeHandle(ref, () => ({
    draw: (units, headings, seconds) => {
      const dt = Number.isNaN(state.last) ? 0 : Math.max(0, Math.min(0.25, seconds - state.last));
      state.last = seconds;
      built.cloakTime.value = seconds;
      state.slots.clear();
      let marked = 0;
      const alive = new Set<number>();
      for (const u of units) {
        if (flying && u.commander !== undefined) continue;
        const model = looks.byKey.get(lookKey(u.team, u.ship))?.model;
        const hull = model === undefined ? undefined : built.hulls.get(model);
        if (!model || !hull) continue;
        const i = state.slots.take(model, u.faded, MOST);
        if (i === null) continue;
        alive.add(u.idx);
        // The lean follows where the ship is going, not a hull's own spin (the Vortex, the EMP), which would tilt it for good.
        const lean = banking.lean(u.idx, headings.yaw(u.idx), dt);
        const yaw = headings.yaw(u.idx) + (u.spin ?? 0);
        const height = (u.h ?? lift + bobOf(u.idx, seconds) * scale) + (u.fall ?? 0) * DROP_FROM;
        const before = state.health.get(u.idx);
        if (before !== undefined && u.health < before - 1e-6) state.hitAt.set(u.idx, flashFrom(state.hitAt.get(u.idx) ?? -1, seconds));
        state.health.set(u.idx, u.health);
        const since = seconds - (state.hitAt.get(u.idx) ?? -1);
        const flash = flashOf(since);
        // The jolt runs across its nose: the hull's nose is -z turned by yaw about the up axis, so across is +x turned.
        const knock = knockOf(since) * scale;
        hullMatrix(state.matrix, u.x - HALF + Math.cos(yaw) * knock, height, u.y - HALF - Math.sin(yaw) * knock, yaw, Math.min(shipLook(u.ship) * scale, largest), u.pitch ?? 0, lean);
        // In stealth only the cloak's shimmering edges are drawn (shipLook `cloakMaterial`), with no border and no mark.
        if (u.faded) {
          hull.cloak.setMatrixAt(i, state.matrix);
          hull.cloak.setColorAt(i, cloakTint(u.team));
          continue;
        }
        hull.body.setMatrixAt(i, state.matrix);
        hull.rim.setMatrixAt(i, state.matrix);
        hull.body.setColorAt(i, u.barred ? BARRED.hull : hullTint(u.team, flash, hullDim(u.ship, flying)));
        hull.rim.setColorAt(i, u.barred ? BARRED.rim : flying ? battleOutline(u.ship) : outlineOf(u.ship));
        if (flying && marked < built.marks.instanceMatrix.count) {
          // Behind the middle, so the nose and the cockpit stay clear (owner 2026-12-31).
          const on = alongHull(u.x, u.y, yaw, shipLook(u.ship), MARK_ALONG);
          built.marks.setMatrixAt(marked, state.mark.makeTranslation(on.x - HALF, markHeight(height, u.ship), on.y - HALF));
          built.marks.setColorAt(marked, state.tone[u.team]);
          built.reach.setX(marked, TEAM_SHAPE[u.team].reach);
          marked++;
        }
      }
      built.marks.count = marked;
      // Only the slots drawn this frame go to the GPU (optimisation 2026-12-18: all 420 of each went, ~1.7 MB a frame).
      uploadFirst(built.reach, marked);
      uploadFirst(built.marks.instanceMatrix, marked);
      if (built.marks.instanceColor) uploadFirst(built.marks.instanceColor, marked);
      banking.keep(alive);
      for (const idx of state.health.keys()) if (!alive.has(idx)) { state.health.delete(idx); state.hitAt.delete(idx); }
      for (const [model, hull] of built.hulls) {
        for (const mesh of [hull.body, hull.rim, hull.cloak]) {
          const n = state.slots.taken(model, mesh === hull.cloak);
          mesh.count = n;
          mesh.visible = n > 0;
          uploadFirst(mesh.instanceMatrix, n);
          if (mesh.instanceColor) uploadFirst(mesh.instanceColor, n);
        }
      }
    },
  }), [built, banking, state, lift, scale, largest, flying, looks]);
  return <primitive object={built.root} />;
}
