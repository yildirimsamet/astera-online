import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bakeLight, renewLights } from './bakedLight.js';
import { phaseOf, type SceneItem } from './baseView.js';
import { clipOf, coverInstances, defenseEdgeYaw, idleLook, modelKey, modelOf, modelTurn, shadowDue, shadowMoved, siteScaleOf, type SiteStage } from './buildingModels.js';
import { BUILDING_OUTLINE, BUILDING_OUTLINE_FRAGMENT, BUILDING_OUTLINE_VERTEX, MATT_PAD, VIVID_PAINT, buildingRim } from './buildingOutline.js';
import { BuildingRig } from './buildingRig.js';
import { spotKind, type SpotKind } from './siegeFx.js';
import { smoothNormals } from './hullModel.js';
import type { Motion } from './machines.js';
import type { SpriteLive } from './SpriteLayer.js';
import { outward } from './spriteModel.js';
import { studioLight } from './studioLight.js';
import { arrayTexture, isSurface, readSurfaceMeta, SURFACE_URL, surfaceMaterial } from './surfaceMaterial.js';
import { meshopt } from './useKitMesh.js';
import { ScenePending } from './sceneReady.js';

/**
 * THE BASE IN 3D, DRAWN (savaş kalbi §12 Z2; owner 2026-12-08). Each building type is agy's Blender model, drawn as
 * one instanced mesh per part (`BuildingRig`): its still parts in one draw, each moving part in another, every copy
 * posed on its own clock (its work loop while it works, else its idle loop) and a gun turned to its heading. Lit by
 * the sun and a soft room reflection so the bare metal reads as metal. A ruin is crushed, dark and unlit; a chosen
 * building is lifted a little in tone; one being moved floats over the ground.
 */
interface Props {
  items: readonly SceneItem[];
  live?: ReadonlyMap<string, SpriteLive> | undefined;
  selectedId?: string | null;
  /** Held above the ground (being moved). */
  lifted?: boolean;
  motion?: ((item: SceneItem, seconds: number) => Motion | null) | undefined;
  /** Told, every frame a building works, where each of its effect spots stands in the world (owner 2026-12-15). */
  onSpot?: OnSpot | undefined;
}
export type OnSpot = (key: string, kind: SpotKind, at: THREE.Vector3, seconds: number, seed: number) => void;
/** A building's lights while it is stopped or has nothing to do (spriteLive `off`), or struck until its power went (`powerCut`): out, all but a glimmer. */
const LIGHTS_OFF = 0.2;

/**
 * How strongly the metal mirrors the soft room light. Owner 2026-12-09: under the base's sun and sky the PASS 6 graphite
 * read white, its colours and neon gone; at 0.2 mirror and 0.6 paint the metal went black instead. This middle keeps
 * both the old light-plated models and the realistic B2i command centre near agy's Blender look.
 */
export const REFLECTION = 0.4;
/** The paint under the base's bright sun: this much of the colour map, so light plates stay off white. */
const PAINT = 0.85;
/** The neon lines this much stronger than modelled, so 1–2 cm strips read in daylight. */
const NEON = 3;
type SurfaceFor = (bake: THREE.Texture | null) => THREE.MeshStandardMaterial;
const surfaces = new WeakMap<THREE.WebGLRenderer, SurfaceFor>();

/**
 * The pipeline buildings' material (surfaceMaterial.ts), made once a renderer; suspends to load. One shared material
 * without a bake; a baked building (its glb's normal texture is its bake) gets its own, kept while its texture lives.
 */
function useSurface(gl: THREE.WebGLRenderer): SurfaceFor {
  const [detail, normal] = useLoader(THREE.ImageLoader, [`${SURFACE_URL}detail.webp`, `${SURFACE_URL}normal.webp`]);
  const raw = useLoader(THREE.FileLoader, `${SURFACE_URL}surfaces.json`);
  const known = surfaces.get(gl);
  if (known) return known;
  if (!detail || !normal || typeof raw !== 'string') throw new Error('surfaces: missing');
  const parsed: unknown = JSON.parse(raw);
  const meta = readSurfaceMeta(parsed);
  const arrays = [arrayTexture(detail, meta, 1), arrayTexture(normal, meta, 2)] as const;
  const plain = surfaceMaterial(arrays[0], arrays[1], meta, studioLight(gl), 1);
  const baked = new WeakMap<THREE.Texture, THREE.MeshStandardMaterial>();
  const made: SurfaceFor = (bake) => {
    if (!bake) return plain;
    const known = baked.get(bake);
    if (known) return known;
    const m = surfaceMaterial(arrays[0], arrays[1], meta, studioLight(gl), 1, bake);
    baked.set(bake, m);
    return m;
  };
  surfaces.set(gl, made);
  return made;
}
const LIFT = 0.45;
const TONE = { still: 1, chosen: 1.22, lifted: 1.12, ruin: 0.32 } as const;
/**
 * MOLTEN ALLOY (owner 2026-12-10, "alaşım rafineriye lav akma"). VFX brief: the refinery's furnace and crucible hold
 * molten alloy whose heat churns, brighter veins crawling slowly over the melt; no library asset fits (the library
 * has no molten texture), so it is the model's own melt texels (its emissive map, `melt` in assets/pipeline/takes.py)
 * with two slow crossing waves of brightness in their uv; it tells the player this is where ore becomes alloy.
 */
const MELT = /* glsl */`
#ifdef MELT
  vec2 q = vEmissiveMapUv * 160.0;
  float vein = sin(q.x + uMelt * 1.3 + 2.0 * sin(q.y * 0.7 - uMelt * 0.9)) * 0.5 + 0.5;
  totalEmissiveRadiance *= 0.55 + 0.8 * vein * vein;
#endif`;
/** A ruin: crushed to this much of its height, sunk a little. */
const RUIN = { squash: 0.32, sink: 0.05 } as const;

const rooms = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
/** Shared per-renderer timestamp so multiple animated building types share one shadow-pass rate limit (V-02). */
const lastShadowAt = new WeakMap<THREE.WebGLRenderer, number>();
/** The soft room light the base's models mirror, made once a renderer. */
export function roomLight(gl: THREE.WebGLRenderer): THREE.Texture {
  const known = rooms.get(gl);
  if (known) return known;
  const texture = bakeLight(gl, (pmrem) => pmrem.fromScene(new RoomEnvironment(), 0.04));
  rooms.set(gl, texture);
  return texture;
}
/** A restored context is a new one: the room light baked on the old one is gone with it. */
export function forgetRoomLight(gl: THREE.WebGLRenderer): void {
  rooms.delete(gl);
}
/** The same for a scene that still stands: what it mirrors is baked again on the new context, and its shadows drawn. */
export function renewBaseLights(gl: THREE.WebGLRenderer, scene: THREE.Object3D): void {
  const renewed = renewLights(gl, scene);
  const room = rooms.get(gl);
  const next = room && renewed.get(room);
  if (next) rooms.set(gl, next);
  else forgetRoomLight(gl);
  gl.shadowMap.needsUpdate = true;
}

export function BuildingModels(props: Props) {
  // Regroup only when items or a construction site's stage change, not on every live tick.
  const siteSig = props.items.map((i) => props.live?.get(i.id)?.site ?? '').join(',');
  const byModel = useMemo(() => {
    const stages = siteSig.split(',');
    const out = new Map<string, { type: string; level: number; site?: SiteStage; items: SceneItem[] }>();
    props.items.forEach((item, idx) => {
      const rawSite = stages[idx];
      const site: SiteStage | undefined = rawSite === 'START' || rawSite === 'FRAME' ? rawSite : undefined;
      if (!modelOf(item.type, item.level, site)) return;
      const key = modelKey(item.type, item.level, site);
      const bucket = out.get(key);
      if (bucket) bucket.items.push(item);
      else out.set(key, { type: item.type, level: item.level, ...(site ? { site } : {}), items: [item] });
    });
    return out;
  }, [props.items, siteSig]);
  return (
    <>
      {[...byModel].map(([key, bucket]) => (
        <Suspense key={key} fallback={<ScenePending />}>
          <TypeModels {...props} type={bucket.type} level={bucket.level} site={bucket.site} items={bucket.items} />
        </Suspense>
      ))}
    </>
  );
}

function TypeModels({ type, level, site, items, live, selectedId = null, lifted = false, motion, onSpot }: Props & { type: string; level: number; site?: SiteStage | undefined }) {
  const model = modelOf(type, level, site);
  const gltf = useLoader(GLTFLoader, model?.url ?? '', meshopt);
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const surface = useSurface(gl);
  // Room for a few more than stand now, so placing one more does not rebuild the draws.
  const room = Math.max(4, 2 ** Math.ceil(Math.log2(Math.max(1, items.length))));
  const built = useMemo(() => {
    const rig = new BuildingRig(gltf.scene.clone(true), gltf.animations);
    const materials = new Map<THREE.Material, THREE.Material>();
    const melting = { value: 0 };
    const ink = buildingRim(type, level, site);
    const adapt = (source: THREE.Material): THREE.Material => {
      if (isSurface(source.name)) return surface(source instanceof THREE.MeshStandardMaterial ? source.normalMap : null);
      const known = materials.get(source);
      if (known) return known;
      const m = source.clone();
      if (m instanceof THREE.MeshStandardMaterial) {
        m.envMap = roomLight(gl);
        m.envMapIntensity = REFLECTION;
        m.color.multiplyScalar(PAINT);
        m.emissiveIntensity *= NEON;
        const melt: unknown = source.userData.melt;
        if (melt === true && m.emissiveMap) m.defines = { ...m.defines, MELT: '' };
        // Buildings only: debris and traps (no ink) keep their colours, so they do not compete with them.
        if (ink) m.defines = { ...m.defines, VIVID: '' };
        // A ruin's lights are out: the emissive follows the tone, gone below a third. A stopped building's too (aLit).
        m.onBeforeCompile = (shader) => {
          shader.uniforms.uMelt = melting;
          shader.vertexShader = `attribute float aLit;\nvarying float vLit, vFoot;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit;\nvFoot = (instanceMatrix * vec4(position, 1.0)).y;');
          shader.fragmentShader = `uniform float uMelt;\nvarying float vLit, vFoot;\n${shader.fragmentShader}`.replace('#include <map_fragment>', `#include <map_fragment>${VIVID_PAINT}`).replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>${MATT_PAD}`).replace('#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>${MELT}\n#ifdef USE_INSTANCING_COLOR\ntotalEmissiveRadiance *= smoothstep(0.4, 0.9, vColor.r);\n#endif\ntotalEmissiveRadiance *= vLit;`);
        };
      }
      materials.set(source, m);
      return m;
    };
    const lights = rig.parts.map((part) => {
      const lit = new THREE.InstancedBufferAttribute(new Float32Array(room).fill(1), 1);
      part.geometry.setAttribute('aLit', lit);
      return lit;
    });
    const meshes = rig.parts.map((part) => {
      const mesh = new THREE.InstancedMesh(part.geometry, adapt(part.material), room);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      mesh.castShadow = !lifted;
      mesh.receiveShadow = true;
      mesh.raycast = () => undefined;
      return mesh;
    });
    // Its border (buildingOutline.ts): each part drawn again from behind, pushed out to a thin line in its own paint.
    const screen = new THREE.Vector2(1, 1);
    const rimMaterial = ink ? new THREE.ShaderMaterial({
      vertexShader: BUILDING_OUTLINE_VERTEX, fragmentShader: BUILDING_OUTLINE_FRAGMENT,
      uniforms: { uScreen: { value: screen }, uPx: { value: BUILDING_OUTLINE.devicePx }, uNearer: { value: 0 } }, side: THREE.BackSide, toneMapped: false,
    }) : null;
    const rims = rig.parts.map((part) => {
      if (!ink || !rimMaterial) return null;
      part.geometry.setAttribute('aSmooth', new THREE.BufferAttribute(smoothNormals(part.geometry), 3));
      const rim = new THREE.InstancedMesh(part.geometry, rimMaterial, room);
      rim.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      rim.setColorAt(0, ink);
      rim.raycast = () => undefined;
      return rim;
    });
    const group = new THREE.Group();
    group.add(...meshes, ...rims.filter((r) => r !== null));
    const all = [...materials.values(), ...(rimMaterial ? [rimMaterial] : [])];
    const spots = rig.spots.flatMap((spot) => { const kind = spotKind(spot.name); return kind ? [{ spot, kind }] : []; });
    return { rig, meshes, rims, lights, spots, ink, screen, group, materials: all, melting, moving: rig.parts.some((p) => p.node !== null) };
  }, [gltf, gl, surface, room, lifted, type, level, site]);
  useLayoutEffect(() => {
    built.screen.set(size.width * dpr, size.height * dpr);
  }, [built, size, dpr]);
  useLayoutEffect(() => () => {
    for (const m of built.meshes) { m.geometry.dispose(); m.dispose(); }
    for (const r of built.rims) r?.dispose();
    for (const m of built.materials) m.dispose();
  }, [built]);

  const place = useMemo(() => ({ at: new THREE.Matrix4(), part: new THREE.Matrix4(), tone: new THREE.Color(), rim: new THREE.Color(), spot: new THREE.Vector3() }), []);
  const draw = (seconds: number) => {
    const { rig, meshes, rims, lights, spots, ink } = built;
    items.forEach((item, i) => {
      const l = live?.get(item.id) ?? {};
      const phase = phaseOf(item);
      const m = item.ruin || site ? null : motion?.(item, seconds + phase) ?? null;
      const clip = item.ruin || site ? null : clipOf(type, m !== null);
      rig.pose(clip, seconds + phase, { yaw: m?.heading ?? l.heading ?? outward(item) + (item.ruin ? 0 : idleLook(item, seconds)), recoil: m?.recoil });
      if (site) {
        const { sx, sy, sz } = siteScaleOf(item);
        place.at.makeScale(sx, sy, sz).setPosition(item.wx, lifted ? LIFT : 0, item.wz);
      } else {
        const baseTurn = modelTurn(item) + (built.moving ? 0 : defenseEdgeYaw(item));
        place.at.makeRotationY(baseTurn).setPosition(item.wx, lifted ? LIFT : item.ruin ? -RUIN.sink : 0, item.wz);
        if (item.ruin) place.at.multiply(place.part.makeScale(1, RUIN.squash, 1));
      }
      if (onSpot && m !== null) {
        for (const { spot, kind } of spots) onSpot(`${item.id}:${spot.name}`, kind, rig.spotAt(spot, place.spot).applyMatrix4(place.at), seconds, (phase / (Math.PI * 2) + spot.name.length * 0.137) % 1);
      }
      const tone = item.ruin ? TONE.ruin : lifted ? TONE.lifted : item.id === selectedId ? TONE.chosen : TONE.still;
      const lit = site ? 1 : (l.mode === 'off' || l.dark === true) && !lifted ? LIGHTS_OFF : 1;
      place.tone.setScalar(tone);
      if (ink) place.rim.copy(ink).multiplyScalar(tone);
      rig.parts.forEach((part, j) => {
        const mesh = meshes[j];
        if (!mesh) return;
        mesh.setMatrixAt(i, place.part.multiplyMatrices(place.at, rig.matrixOf(part)));
        mesh.setColorAt(i, place.tone);
        lights[j]?.setX(i, lit);
        const rim = rims[j];
        if (rim) {
          rim.setMatrixAt(i, place.part);
          rim.setColorAt(i, place.rim);
        }
      });
    });
    for (const mesh of [...meshes, ...rims.filter((r) => r !== null)]) {
      mesh.count = items.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    for (const lit of lights) lit.needsUpdate = true;
  };
  const clock = useThree((s) => s.clock);
  useLayoutEffect(() => {
    draw(clock.elapsedTime);
    for (const mesh of [...built.meshes, ...built.rims]) if (mesh) coverInstances(mesh);
  }, [built, items, live, selectedId, lifted, motion, onSpot, clock]);
  useLayoutEffect(() => {
    gl.shadowMap.needsUpdate = true;
    lastShadowAt.set(gl, clock.elapsedTime);
  }, [built, items, lifted, gl, clock]);
  useLayoutEffect(() => () => { gl.shadowMap.needsUpdate = true; }, [gl]);
  // A moving part's shadow is drawn again when it moves (M9), throttled across the renderer (V-02) to avoid 60/s shadow passes.
  const seen = useMemo(() => built.meshes.map((m) => new Float32Array(m.instanceMatrix.array.length)), [built]);
  useFrame(({ clock: c }) => {
    built.melting.value = c.elapsedTime;
    // A model moves, or gives off its work from where it stands (a refinery's stacks).
    if (!built.moving && !(onSpot && built.spots.length > 0)) return;
    draw(c.elapsedTime);
    if (!shadowDue(lastShadowAt.get(gl) ?? Number.NEGATIVE_INFINITY, c.elapsedTime)) return;
    // Every mesh is compared (each keeps its own copy), so no early stop.
    const moved = built.meshes.map((m, j) => shadowMoved(seen[j]!, m.instanceMatrix.array)).includes(true);
    if (moved) {
      lastShadowAt.set(gl, c.elapsedTime);
      gl.shadowMap.needsUpdate = true;
    }
  });
  return <primitive object={built.group} />;
}
