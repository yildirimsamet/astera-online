import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { phaseOf, type SceneItem } from './baseView.js';
import { clipOf, idleLook, modelOf, shadowMoved } from './buildingModels.js';
import { BuildingRig } from './buildingRig.js';
import type { Motion } from './machines.js';
import type { SpriteLive } from './SpriteLayer.js';
import { outward } from './spriteModel.js';
import { studioLight } from './studioLight.js';
import { arrayTexture, isSurface, readSurfaceMeta, SURFACE_URL, surfaceMaterial } from './surfaceMaterial.js';
import { meshopt } from './useKitMesh.js';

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
}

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
/** A ruin: crushed to this much of its height, sunk a little. */
const RUIN = { squash: 0.32, sink: 0.05 } as const;

const rooms = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
/** The soft room light the base's models mirror, made once a renderer. */
export function roomLight(gl: THREE.WebGLRenderer): THREE.Texture {
  const known = rooms.get(gl);
  if (known) return known;
  const pmrem = new THREE.PMREMGenerator(gl);
  const texture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  rooms.set(gl, texture);
  return texture;
}

export function BuildingModels(props: Props) {
  const byType = useMemo(() => {
    const out = new Map<string, SceneItem[]>();
    for (const item of props.items) {
      if (!modelOf(item.type)) continue;
      const list = out.get(item.type);
      if (list) list.push(item); else out.set(item.type, [item]);
    }
    return out;
  }, [props.items]);
  return (
    <>
      {[...byType].map(([type, items]) => (
        <Suspense key={type} fallback={null}>
          <TypeModels {...props} type={type} items={items} />
        </Suspense>
      ))}
    </>
  );
}

function TypeModels({ type, items, live, selectedId = null, lifted = false, motion }: Props & { type: string }) {
  const model = modelOf(type);
  const gltf = useLoader(GLTFLoader, model?.url ?? '', meshopt);
  const gl = useThree((s) => s.gl);
  const surface = useSurface(gl);
  // Room for a few more than stand now, so placing one more does not rebuild the draws.
  const room = Math.max(4, 2 ** Math.ceil(Math.log2(Math.max(1, items.length))));
  const built = useMemo(() => {
    const rig = new BuildingRig(gltf.scene.clone(true), gltf.animations);
    const materials = new Map<THREE.Material, THREE.Material>();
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
        // A ruin's lights are out: the emissive follows the tone, gone below a third.
        m.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
            '#include <emissivemap_fragment>\n#ifdef USE_INSTANCING_COLOR\ntotalEmissiveRadiance *= smoothstep(0.4, 0.9, vColor.r);\n#endif');
        };
      }
      materials.set(source, m);
      return m;
    };
    const meshes = rig.parts.map((part) => {
      const mesh = new THREE.InstancedMesh(part.geometry, adapt(part.material), room);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      mesh.castShadow = !lifted;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.raycast = () => undefined;
      return mesh;
    });
    const group = new THREE.Group();
    group.add(...meshes);
    return { rig, meshes, group, materials: [...materials.values()], moving: rig.parts.some((p) => p.node !== null) };
  }, [gltf, gl, surface, room, lifted]);
  useLayoutEffect(() => () => {
    for (const m of built.meshes) { m.geometry.dispose(); m.dispose(); }
    for (const m of built.materials) m.dispose();
  }, [built]);

  const place = useMemo(() => ({ at: new THREE.Matrix4(), part: new THREE.Matrix4(), tone: new THREE.Color() }), []);
  const draw = (seconds: number) => {
    const { rig, meshes } = built;
    items.forEach((item, i) => {
      const l = live?.get(item.id) ?? {};
      const phase = phaseOf(item);
      const m = item.ruin ? null : motion?.(item, seconds + phase) ?? null;
      const clip = item.ruin ? null : clipOf(type, m !== null);
      rig.pose(clip, seconds + phase, { yaw: m?.heading ?? l.heading ?? outward(item) + (item.ruin ? 0 : idleLook(item, seconds)) });
      place.at.makeTranslation(item.wx, lifted ? LIFT : item.ruin ? -RUIN.sink : 0, item.wz);
      if (item.ruin) place.at.multiply(place.part.makeScale(1, RUIN.squash, 1));
      const tone = item.ruin ? TONE.ruin : lifted ? TONE.lifted : item.id === selectedId ? TONE.chosen : TONE.still;
      place.tone.setScalar(tone);
      rig.parts.forEach((part, j) => {
        const mesh = meshes[j];
        if (!mesh) return;
        mesh.setMatrixAt(i, place.part.multiplyMatrices(place.at, rig.matrixOf(part)));
        mesh.setColorAt(i, place.tone);
      });
    });
    for (const mesh of meshes) {
      mesh.count = items.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };
  const clock = useThree((s) => s.clock);
  useLayoutEffect(() => {
    draw(clock.elapsedTime);
    gl.shadowMap.needsUpdate = true;
  });
  useLayoutEffect(() => () => { gl.shadowMap.needsUpdate = true; }, [gl]);
  // A moving part's shadow is drawn again the frame it moves, not when something else next changes (M9).
  const seen = useMemo(() => built.meshes.map((m) => new Float32Array(m.instanceMatrix.array.length)), [built]);
  useFrame(({ clock: c }) => {
    if (!built.moving) return;
    draw(c.elapsedTime);
    // Every mesh is compared (each keeps its own copy), so no early stop.
    const moved = built.meshes.map((m, j) => shadowMoved(seen[j]!, m.instanceMatrix.array)).includes(true);
    if (moved) gl.shadowMap.needsUpdate = true;
  });
  return <primitive object={built.group} />;
}
