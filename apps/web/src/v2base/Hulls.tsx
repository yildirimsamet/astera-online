import { useLoader, useThree } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GRID, SHIP_TYPES, type ShipType } from '@astera/rules/base2d';
import { configureOpaqueTransparentBody } from '../galaxy/model.js';
import { FLEET_V2_ASSET_MANIFEST } from '../ui/fleet-v2-assets.js';
import { SHIP_BODY } from './crowd.js';
import { DROP_FROM, MOST, type FleetHandle } from './Fleet.js';
import { Banking, bakeHull, hullMatrix } from './hullModel.js';
import { KIT_SHIPS, rimOf } from './kitModels.js';
import { SHIP_H } from './siegeFx.js';
import { meshopt } from './useKitMesh.js';

/**
 * THE RAID'S SHIPS AS THE GALAXY DRAWS THEM (S1, owner 2026-12-04): each hull its own 3D model (the galaxy's light
 * version), one instanced draw per hull and one for its rim, lit by the base's sun and a studio they mirror, as
 * their baked pictures were. A ship turns smoothly, leans into its turns and bobs on its engines; a defender's hull runs
 * warm and its rim red. A ship in stealth is only its rim, beating. Drawn over the painted base (its buildings are
 * pictures standing up), and over one another as solid bodies do. Their soft shadows stay `Fleet`'s.
 */
const HALF = GRID.size / 2;
const FILES = SHIP_TYPES.map((s) => FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[s]].lodModel);
/** How much of its own texture a hull gives back as light, so it never reads dim (`VesselBody`'s). */
const SELF_LIGHT = 0.24;
/**
 * A studio round the hulls to mirror (three's `RoomEnvironment`, filtered once): the soft key, fill and edge light
 * their baked pictures had, for no light paid per frame. Only the hulls wear it.
 */
const STUDIO = 1.1;
/** A defender's hull, warmer (the pictures' tint). */
const FOE_BODY = new THREE.Color(1.06, 0.86, 0.83);
const OWN_BODY = new THREE.Color(1, 1, 1);
/** The rim: this many device pixels outside the hull, this bright (additive, as the galaxy's). */
const RIM_PX = 1.4;
const RIM_ALPHA = 0.45;
const ORDER = 5;

const RIM_VERTEX = /* glsl */`
  uniform vec2 uScreen;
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
    vec4 clip = projectionMatrix * modelViewMatrix * local;
    vec2 way = (projectionMatrix * vec4(normalize(normalMatrix * n), 0.0)).xy;
    float len = length(way);
    // Pushed out across the screen by the same few pixels at every zoom: the galaxy's thin neon.
    if (len > 1e-5) clip.xy += way / len * ${RIM_PX.toFixed(2)} * 2.0 / uScreen * clip.w;
    gl_Position = clip;
  }`;
const RIM_FRAGMENT = /* glsl */`
  varying vec3 vRim;
  void main() { gl_FragColor = vec4(vRim, ${RIM_ALPHA.toFixed(2)}); }`;

interface Hull { body: THREE.InstancedMesh; rim: THREE.InstancedMesh }

export function Hulls({ ref }: { ref: Ref<FleetHandle> }) {
  const gltfs = useLoader(GLTFLoader, FILES, meshopt);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const dpr = useThree((s) => s.viewport.dpr);
  const built = useMemo(() => {
    const root = new THREE.Group();
    const owned: { dispose: () => void }[] = [];
    // Everything under the ships was drawn first; from here on depth is the hulls' own.
    const clear = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ transparent: true }));
    clear.frustumCulled = false;
    clear.renderOrder = ORDER - 0.2;
    clear.onBeforeRender = (renderer) => { renderer.clearDepth(); };
    root.add(clear);
    owned.push(clear.geometry, clear.material);
    const screen = new THREE.Vector2(1, 1);
    const rimMaterial = new THREE.ShaderMaterial({
      vertexShader: RIM_VERTEX, fragmentShader: RIM_FRAGMENT, uniforms: { uScreen: { value: screen } },
      transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    owned.push(rimMaterial);
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const studio = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();
    owned.push(studio);
    const hulls = new Map<ShipType, Hull>();
    SHIP_TYPES.forEach((ship, i) => {
      const asset = FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[ship]];
      const gltf = gltfs[i];
      if (!gltf) return;
      const { geometry, material } = bakeHull(gltf.scene, asset.facing, asset.pose);
      const skin = material.clone();
      if (skin instanceof THREE.MeshStandardMaterial) {
        skin.emissiveMap = skin.map;
        skin.emissive = new THREE.Color(SELF_LIGHT, SELF_LIGHT, SELF_LIGHT);
        skin.roughness = Math.max(0.38, Math.min(0.86, skin.roughness));
        skin.envMap = studio;
        skin.envMapIntensity = STUDIO;
      }
      configureOpaqueTransparentBody(skin);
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
  }, [gltfs, gl]);
  useLayoutEffect(() => { built.screen.set(size.width * dpr, size.height * dpr); }, [built, size, dpr]);
  useLayoutEffect(() => () => { for (const o of built.owned) o.dispose(); }, [built]);
  const banking = useMemo(() => new Banking(), []);
  const state = useMemo(() => ({ last: Number.NaN, matrix: new THREE.Matrix4(), rim: new THREE.Color(), counts: new Map<ShipType, number>() }), []);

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
        const yaw = headings.yaw(u.idx);
        const lean = banking.lean(u.idx, yaw, dt);
        const bob = Math.sin(seconds * 1.9 + u.idx * 1.7) * 0.1 + Math.sin(seconds * 3.1 + u.idx * 4.3) * 0.04;
        const height = SHIP_H + bob + (u.fall ?? 0) * DROP_FROM;
        hullMatrix(state.matrix, u.x - HALF, height, u.y - HALF, yaw, lean, SHIP_BODY[u.ship] * 2);
        hull.body.setMatrixAt(i, state.matrix);
        hull.rim.setMatrixAt(i, state.matrix);
        hull.body.setColorAt(i, u.team === 'DEFENSE' ? FOE_BODY : OWN_BODY);
        state.rim.set(rimOf(u.ship, u.team));
        // In stealth only the rim shows, beating; the hull itself is drawn too small to see.
        if (u.faded) {
          state.rim.multiplyScalar(0.55 + 0.35 * Math.sin(seconds * 6));
          hull.body.setMatrixAt(i, state.matrix.makeScale(0, 0, 0));
        }
        hull.rim.setColorAt(i, state.rim);
      }
      banking.keep(alive);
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
  }), [built, banking, state]);
  return <primitive object={built.root} />;
}
