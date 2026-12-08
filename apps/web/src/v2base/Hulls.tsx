import { useLoader, useThree } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GRID, SHIP_TYPES, type ShipType } from '@astera/rules/base2d';
import { configureOpaqueTransparentBody } from '../galaxy/model.js';
import { spaceSkyCube } from '../galaxy/SpaceLighting.js';
import { FLEET_V2_ASSET_MANIFEST } from '../ui/fleet-v2-assets.js';
import { DROP_FROM, MOST, type FleetHandle } from './Fleet.js';
import { Banking, bakeHull, hullMatrix } from './hullModel.js';
import { KIT_SHIPS, rimOf } from './kitModels.js';
import { SHIP_H } from './siegeFx.js';
import { bobOf, flashOf, shipLook } from './shipLook.js';
import { meshopt } from './useKitMesh.js';

/**
 * THE SHIPS AS THE GALAXY DRAWS THEM (S1, owner 2026-12-04; 2026-12-05: "galakside havada giderken göründükleri gibi
 * kaliteli ve agresif"): each hull its full 3D model, one instanced draw per hull and one for its rim, lit by the base's
 * sun and mirroring the galaxy's own sky, so the metal reads dark and hard. A ship turns smoothly, leans into its turns and bobs on its engines; a defender's hull runs
 * warm and its rim red. A ship in stealth is only its rim, beating. A flying one is drawn over the painted base (its
 * buildings are pictures standing up), and over one another as solid bodies do; a parked one (`flying` false) is
 * drawn `nearer` the viewer by that much, past its own pad's painting. Their soft shadows stay `Fleet`'s.
 */
const HALF = GRID.size / 2;
const FILES = SHIP_TYPES.map((s) => FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[s]].model);
/** How strongly the hulls mirror the galaxy's sky (`spaceSkyCube`): dark gunmetal with cold highlights, as they fly there. */
const SKY = 1.6;
/** A defender's hull, warmer (the pictures' tint). */
const FOE_BODY = new THREE.Color(1.06, 0.86, 0.83);
const OWN_BODY = new THREE.Color(1, 1, 1);
/**
 * In a battle each side's plates wear its colour (savaş kalbi §10.4-2, StarCraft II's way, not oversaturated): what
 * happens, two fleets meet and must read apart at a glance; asset, none, the hull's own greyed paint tinted; why, the
 * team reads from the whole hull, not only its thin rim (owner 2026-12-06: the rim stays quiet).
 */
/** How much brighter a battle's hulls are than the base's: they stand on a darkened ground (§10.4-6, hull to ground ≥ 3:1). */
const BATTLE_LIFT = 1.65;
const BATTLE_OWN = new THREE.Color(0.8, 0.96, 1.2).multiplyScalar(BATTLE_LIFT);
const BATTLE_FOE = new THREE.Color(1.22, 0.8, 0.72).multiplyScalar(BATTLE_LIFT);
const BATTLE_SELF_LIT = 0.26;
/** The rim: this many device pixels outside the hull, this bright (additive, as the galaxy's). */
// Thinner and dimmer (owner 2026-12-06): it says whose ship, it does not shout over the battle.
const RIM_PX = 1.0;
const RIM_ALPHA = 0.42;
/** In battle the paint keeps this much of its colour (GF-15): the team reads from the rim, the type from the shape. */
const BATTLE_PAINT = 0.55;
export const ORDER = 5;
/** A hit hull flashes white-hot and its rim goes red, for a sixth of a second. */
const HIT_RIM = new THREE.Color('#ff4a3a');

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

interface Hull { body: THREE.InstancedMesh; rim: THREE.InstancedMesh }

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
    const rimMaterial = new THREE.ShaderMaterial({
      vertexShader: RIM_VERTEX, fragmentShader: RIM_FRAGMENT, uniforms: { uScreen: { value: screen }, uNearer: { value: nearer } },
      transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    owned.push(rimMaterial);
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
      const skin = material.clone();
      if (skin instanceof THREE.MeshStandardMaterial) {
        skin.roughness = Math.max(0.38, Math.min(0.86, skin.roughness));
        // Brighter than the galaxy's: the paint and panels read from above (owner 2026-12-05).
        skin.metalness = Math.min(skin.metalness, 0.5);
        skin.envMap = sky;
        skin.envMapIntensity = SKY;
        skin.emissiveMap = skin.map;
        // In a battle the plates light more against the darkened ground (savaş kalbi §10.4-6: hull to ground ≥ 3:1).
        skin.emissive = new THREE.Color().setScalar(flying ? BATTLE_SELF_LIT : 0.14);
      }
      configureOpaqueTransparentBody(skin);
      if (nearer !== 0 || flying) {
        skin.onBeforeCompile = (shader) => {
          if (nearer !== 0) {
            shader.uniforms.uNearer = { value: nearer };
            shader.vertexShader = `uniform float uNearer;\n${shader.vertexShader}`.replace('#include <project_vertex>',
              '#include <project_vertex>\nmvPosition.z += uNearer;\ngl_Position = projectionMatrix * mvPosition;');
          }
          if (flying) {
            const grey = (v: string) => `${v} = mix(vec3(dot(${v}, vec3(0.299, 0.587, 0.114))), ${v}, ${BATTLE_PAINT.toFixed(2)});`;
            shader.fragmentShader = shader.fragmentShader
              .replace('#include <map_fragment>', `#include <map_fragment>\n${grey('diffuseColor.rgb')}`)
              .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${grey('totalEmissiveRadiance')}`);
          }
        };
      }
      const make = (m: THREE.Material, order: number) => {
        const mesh = new THREE.InstancedMesh(geometry, m, MOST);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        // Made now, so the shader is built with it.
        mesh.setColorAt(0, OWN_BODY);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.renderOrder = order;
        mesh.raycast = () => undefined;
        root.add(mesh);
        return mesh;
      };
      hulls.set(ship, { rim: make(rimMaterial, ORDER - 0.1), body: make(skin, ORDER) });
      owned.push(geometry, skin);
    });
    return { root, hulls, owned, screen, rimMaterial };
  }, [gltfs, gl, flying, nearer]);
  useLayoutEffect(() => { built.screen.set(size.width * dpr, size.height * dpr); }, [built, size, dpr]);
  useLayoutEffect(() => () => { for (const o of built.owned) o.dispose(); }, [built]);
  const banking = useMemo(() => new Banking(), []);
  const state = useMemo(() => ({ last: Number.NaN, matrix: new THREE.Matrix4(), rim: new THREE.Color(), counts: new Map<ShipType, number>(), health: new Map<number, number>(), hitAt: new Map<number, number>(), body: new THREE.Color() }), []);

  useImperativeHandle(ref, () => ({
    draw: (units, headings, seconds) => {
      const dt = Number.isNaN(state.last) ? 0 : Math.max(0, Math.min(0.25, seconds - state.last));
      state.last = seconds;
      state.counts.clear();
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
        hull.body.setMatrixAt(i, state.matrix);
        hull.rim.setMatrixAt(i, state.matrix);
        const paint = flying ? (u.team === 'DEFENSE' ? BATTLE_FOE : BATTLE_OWN) : (u.team === 'DEFENSE' ? FOE_BODY : OWN_BODY);
        hull.body.setColorAt(i, state.body.copy(paint).multiplyScalar(1 + 1.6 * flash));
        state.rim.set(rimOf(u.ship, u.team, flying)).lerp(HIT_RIM, flash);
        // In stealth only the rim shows, beating; the hull itself is drawn too small to see.
        if (u.faded) {
          state.rim.multiplyScalar(0.55 + 0.35 * Math.sin(seconds * 6));
          hull.body.setMatrixAt(i, state.matrix.makeScale(0, 0, 0));
        }
        hull.rim.setColorAt(i, state.rim);
      }
      banking.keep(alive);
      for (const idx of state.health.keys()) if (!alive.has(idx)) { state.health.delete(idx); state.hitAt.delete(idx); }
      for (const [ship, hull] of built.hulls) {
        const n = state.counts.get(ship) ?? 0;
        for (const mesh of [hull.body, hull.rim]) {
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
