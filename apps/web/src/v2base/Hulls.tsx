import { useLoader, useThree } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GRID, SHIP_TYPES, type ShipType } from '@astera/rules/base2d';
import { configureOpaqueTransparentBody } from '../galaxy/model.js';
import { spaceSkyCube } from '../galaxy/SpaceLighting.js';
import { FLEET_V2_ASSET_MANIFEST } from '../ui/fleet-v2-assets.js';
import { DROP_FROM, MOST, type FleetHandle } from './Fleet.js';
import { Banking, bakeHull, hullMatrix, smoothNormals } from './hullModel.js';
import { KIT_SHIPS } from './kitModels.js';
import { SHIP_H } from './siegeFx.js';
import { HULL_METAL, MARK_SIZE, OUTLINE_PX, TEAM_MARK, bobOf, cloakMaterial, cloakTint, flashOf, hullTint, markHeight, outlineOf, shipLook } from './shipLook.js';
import { meshopt } from './useKitMesh.js';

/** A hull drawn too small to see (its slot kept, nothing shown). */
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
/**
 * THE SHIPS AS THE GALAXY DRAWS THEM (S1, owner 2026-12-04; 2026-12-05: "galakside havada giderken göründükleri gibi
 * kaliteli ve agresif"): each hull its full 3D model, one instanced draw per hull and one for its border in its own colour, lit by the
 * base's sun and mirroring the galaxy's own sky as bare titanium. A ship turns smoothly, leans into its turns and bobs on its
 * engines. Its own paint says its type; a small mark over it says its side (owner 2026-12-08). A ship in stealth is only its
 * border, beating in its side's colour. A flying one is drawn over the painted base (its
 * buildings are pictures standing up), and over one another as solid bodies do; a parked one (`flying` false) is
 * drawn `nearer` the viewer by that much, past its own pad's painting. Their soft shadows stay `Fleet`'s.
 */
const HALF = GRID.size / 2;
const FILES = SHIP_TYPES.map((s) => FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[s]].model);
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

/**
 * THE BORDER (owner 2026-12-08: "dış çeperine, border gibi, silüet gibi", in the hull's own colour a tone off; an inverted hull in the shader, no copy
 * of the geometry): the hull's back faces pushed out across the screen along its corner normals (`smoothNormals`) by
 * the same few pixels at every zoom, and back from the viewer by most of the ship's size, so the hull itself covers it
 * everywhere inside its silhouette and only the outer edge is drawn. Back along its own line of sight: pushed straight
 * back, a ship off the middle of the screen saw its border slide towards the middle (owner 2026-12-09 M11, "kayıyor").
 */
export const OUTLINE_VERTEX = /* glsl */`
  attribute vec3 aSmooth;
  uniform vec2 uScreen;
  uniform float uPx;
  uniform float uNearer;
  varying vec3 vInk;
  void main() {
    vec4 local = instanceMatrix * vec4(position, 1.0);
    vec3 n = mat3(instanceMatrix) * aSmooth;
    float size = length(instanceMatrix[0].xyz);
    #ifdef USE_INSTANCING_COLOR
      vInk = instanceColor;
    #else
      vInk = vec3(0.0);
    #endif
    vec4 seen = modelViewMatrix * local;
    seen.xyz += normalize(seen.xyz) * ${OUTLINE_BACK.toFixed(2)} * size;
    seen.z += uNearer;
    vec4 clip = projectionMatrix * seen;
    vec2 way = (projectionMatrix * vec4(normalize(normalMatrix * n), 0.0)).xy;
    float len = length(way);
    if (len > 1e-5) clip.xy += way / len * uPx * 2.0 / uScreen * clip.w;
    gl_Position = clip;
  }`;
const OUTLINE_FRAGMENT = /* glsl */`
  varying vec3 vInk;
  void main() { gl_FragColor = vec4(vInk, 1.0); }`;

/**
 * Each side's mark over its ships (owner 2026-12-08: "tepesine ufak, çok göze batmayan mavi / kırmızı"): a small
 * downward wedge, the same size on screen at every zoom, edged dark so it reads on any ground. Not on a ship in stealth.
 */
const MARK_VERTEX = /* glsl */`
  uniform vec2 uScreen;
  uniform float uTiles;
  uniform vec2 uPx;
  varying vec2 vUv;
  varying vec3 vInk;
  void main() {
    vUv = position.xy * 2.0;
    #ifdef USE_INSTANCING_COLOR
      vInk = instanceColor;
    #else
      vInk = vec3(1.0);
    #endif
    vec4 clip = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    // As many tiles across as \`MARK_SIZE\` says, seen at this depth (device pixels a tile), kept between a dot's least and most.
    float perTile = projectionMatrix[1][1] * 0.5 * uScreen.y / clip.w;
    float px = clamp(uTiles * perTile, uPx.x, uPx.y);
    clip.xy += position.xy * px * 2.0 / uScreen * clip.w;
    gl_Position = clip;
  }`;
const MARK_FRAGMENT = /* glsl */`
  varying vec2 vUv;
  varying vec3 vInk;
  // A solid dot in the side's colour with a thin dark ring, crisp at its edge (owner 2026-12-09: the example a dot).
  void main() {
    float r = length(vUv);
    float edge = fwidth(r);
    float outer = 1.0 - smoothstep(1.0 - edge, 1.0, r);
    if (outer < 0.01) discard;
    float core = 1.0 - smoothstep(0.74 - edge, 0.74, r);
    gl_FragColor = vec4(mix(vec3(0.02, 0.03, 0.05), vInk, core), outer);
  }`;

interface Hull { body: THREE.InstancedMesh; rim: THREE.InstancedMesh; cloak: THREE.InstancedMesh }
/** The marks are one draw for every ship. */
const MARK_ORDER = ORDER + 0.5;

export function Hulls({ ref, lift = SHIP_H, scale = 1, largest = Infinity, nearer = 0, flying = true }: {
  ref: Ref<FleetHandle>; lift?: number; scale?: number; largest?: number; nearer?: number; flying?: boolean;
}) {
  const gltfs = useLoader(GLTFLoader, FILES, meshopt);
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
    const marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), markMaterial, MOST * SHIP_TYPES.length);
    marks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    marks.setColorAt(0, new THREE.Color(TEAM_MARK.ATTACK));
    marks.count = 0;
    marks.frustumCulled = false;
    marks.renderOrder = MARK_ORDER;
    marks.raycast = () => undefined;
    marks.visible = flying;
    root.add(marks);
    owned.push(rimMaterial, markMaterial, cloak, marks.geometry);
    const pmrem = new THREE.PMREMGenerator(gl);
    const cube = spaceSkyCube();
    const sky = pmrem.fromCubemap(cube).texture;
    cube.dispose();
    pmrem.dispose();
    owned.push(sky);
    const hulls = new Map<ShipType, Hull>();
    SHIP_TYPES.forEach((ship, i) => {
      const asset = FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[ship]];
      const gltf = gltfs[i];
      if (!gltf) return;
      const { geometry, material } = bakeHull(gltf.scene, asset.facing, asset.pose);
      geometry.setAttribute('aSmooth', new THREE.BufferAttribute(smoothNormals(geometry), 3));
      const skin = material.clone();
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
      hulls.set(ship, { rim: make(rimMaterial, ORDER - 0.1), body: make(skin, ORDER), cloak: make(cloak, ORDER + 0.1) });
      owned.push(geometry, skin);
    });
    return { root, hulls, owned, screen, px, markPx, marks, cloakTime };
  }, [gltfs, gl, flying, nearer]);
  useLayoutEffect(() => {
    built.screen.set(size.width * dpr, size.height * dpr);
    built.px.value = OUTLINE_PX * dpr;
    built.markPx.value.set(MARK_SIZE.min * dpr, MARK_SIZE.max * dpr);
  }, [built, size, dpr]);
  useLayoutEffect(() => () => { for (const o of built.owned) o.dispose(); }, [built]);
  const banking = useMemo(() => new Banking(), []);
  const state = useMemo(() => ({ last: Number.NaN, matrix: new THREE.Matrix4(), mark: new THREE.Matrix4(), counts: new Map<ShipType, number>(), health: new Map<number, number>(), hitAt: new Map<number, number>(), tone: { ATTACK: new THREE.Color(TEAM_MARK.ATTACK), DEFENSE: new THREE.Color(TEAM_MARK.DEFENSE) } }), []);

  useImperativeHandle(ref, () => ({
    draw: (units, headings, seconds) => {
      const dt = Number.isNaN(state.last) ? 0 : Math.max(0, Math.min(0.25, seconds - state.last));
      state.last = seconds;
      built.cloakTime.value = seconds;
      state.counts.clear();
      let marked = 0;
      const alive = new Set<number>();
      for (const u of units) {
        const hull = built.hulls.get(u.ship);
        if (!hull) continue;
        const i = state.counts.get(u.ship) ?? 0;
        if (i >= MOST) continue;
        state.counts.set(u.ship, i + 1);
        alive.add(u.idx);
        const yaw = headings.yaw(u.idx) + (u.spin ?? 0);
        const lean = banking.lean(u.idx, yaw, dt);
        const height = (u.h ?? lift + bobOf(u.idx, seconds) * scale) + (u.fall ?? 0) * DROP_FROM;
        hullMatrix(state.matrix, u.x - HALF, height, u.y - HALF, yaw, lean, Math.min(shipLook(u.ship) * scale, largest), u.pitch ?? 0);
        const before = state.health.get(u.idx);
        if (before !== undefined && u.health < before - 1e-6) state.hitAt.set(u.idx, seconds);
        state.health.set(u.idx, u.health);
        const flash = flashOf(seconds - (state.hitAt.get(u.idx) ?? -1));
        // In stealth only the cloak's shimmering edges are drawn (shipLook `cloakMaterial`), with no border and no mark.
        hull.cloak.setMatrixAt(i, u.faded ? state.matrix : HIDDEN);
        hull.cloak.setColorAt(i, cloakTint(u.team));
        hull.body.setMatrixAt(i, u.faded ? HIDDEN : state.matrix);
        hull.rim.setMatrixAt(i, u.faded ? HIDDEN : state.matrix);
        hull.body.setColorAt(i, hullTint(u.team, flash));
        hull.rim.setColorAt(i, outlineOf(u.ship));
        if (!u.faded && flying && marked < built.marks.instanceMatrix.count) {
          built.marks.setMatrixAt(marked, state.mark.makeTranslation(u.x - HALF, markHeight(height, u.ship), u.y - HALF));
          built.marks.setColorAt(marked, state.tone[u.team]);
          marked++;
        }
      }
      built.marks.count = marked;
      built.marks.instanceMatrix.needsUpdate = true;
      if (built.marks.instanceColor) built.marks.instanceColor.needsUpdate = true;
      banking.keep(alive);
      for (const idx of state.health.keys()) if (!alive.has(idx)) { state.health.delete(idx); state.hitAt.delete(idx); }
      for (const [ship, hull] of built.hulls) {
        const n = state.counts.get(ship) ?? 0;
        for (const mesh of [hull.body, hull.rim, hull.cloak]) {
          mesh.count = n;
          mesh.visible = n > 0;
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        }
      }
    },
  }), [built, banking, state, lift, scale, largest, flying]);
  return <primitive object={built.root} />;
}
