import { Canvas, useFrame, useLoader, useThree, type ThreeEvent } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { groupByNode, nearestTile, phaseOf, reachOf, worldToTile, type SceneItem } from './baseView.js';
import { CameraRig, type Focus } from './CameraRig.js';
import { KIT_FX } from './kitModels.js';
import { Footprint, MARK, Reach } from './FlatMarks.js';
import { EdgeLamps, FieldPlates, GridLines, GroundPlane, LAYER } from './Ground.js';
import type { Motion } from './machines.js';
import { SpriteLayer, maskAt, type SpriteLive } from './SpriteLayer.js';
import { lookOf, pickItem, roofOf } from './spriteModel.js';
import { borderRocks, rockQuads } from './terrain.js';
import { ATLAS, BASE_KIT, isMesh, meshopt } from './useKitMesh.js';
import { WallField } from './WallField.js';

/**
 * THE 3D BASE (owner 2026-12-02: tilted orthographic camera, Synty kit). The camera looks down
 * the field's diagonal at the isometric angle; one finger pans over the ground, two pinch.
 * Every kit node is one instanced draw. A tap (a press that barely moved) reports its tile.
 */
const ROCKS = '/assets/v2base/art/LAND.webp';
const TAP_SLOP_PX = 8;
/** One land for every base for now; a base's own seed later (each its own corner of the planet). */
const LAND_SEED = 7;

const SLAB = '#4a505c';

/** A thing being placed or moved: where its footprint would go and whether it fits there. */
export interface Ghost { item: SceneItem; fits: boolean; reach?: { max: number; min: number } | null }
interface Tile { tx: number; ty: number }
interface Point { wx: number; wz: number }
interface Props {
  items: readonly SceneItem[];
  selected?: SceneItem | null;
  ghost?: Ghost | null;
  onTapTile?: (tile: Tile, at: Point) => void;
  /** A tap past the field counts on the nearest edge tile (dropping ships), instead of nowhere. */
  edgeTaps?: boolean;
  /** A finger that pressed on the ghost drags it: each tile it crosses. */
  onGhostDrag?: (tile: Tile) => void;
  /** The chosen thing, dragged by a finger that pressed on it: it is picked up from that moment. */
  onGrab?: (() => void) | undefined;
  /** What each thing's picture shows of its work (`SpriteLive`). */
  live?: ReadonlyMap<string, SpriteLive> | undefined;
  /** Sites a builder drone is working (upgrades, clearing): framed, with the drone above. */
  busy?: ReadonlySet<string>;
  /** How a thing moves by itself this instant (its work, its aim); null while it stands still. */
  motion?: (item: SceneItem, seconds: number) => Motion | null;
  /** Where the camera glides to (a new object, a new glide). */
  focus?: Focus | null;
  /** More things chosen with the selected one (a row of walls): each footprint drawn. */
  alsoSelected?: readonly SceneItem[];
  /** The layout is being edited: the tiles are ruled, the land dimmed. */
  editing?: boolean;
  /** Things in the wrong place (the layout editor's overlaps): each footprint drawn red. */
  flagged?: readonly SceneItem[];
  /** More of the world drawn with the base (the live raid's ships and effects). */
  children?: ReactNode;
}

export function BaseScene({ items, selected = null, alsoSelected = [], flagged = [], ghost = null, busy, live, motion, onTapTile, edgeTaps = false, editing = false, onGhostDrag, onGrab, focus = null, children }: Props) {
  const selectedReach = selected ? reachOf(selected.type) : null;
  const held = ghost?.item ?? null;
  // What is painted, and what still stands as a model until its painting is made.
  const [painted, models] = useMemo(() => [items.filter((i) => lookOf(i)), items.filter((i) => !lookOf(i))], [items]);
  const lifted = useMemo(() => (held && lookOf(held) ? [held] : []), [held]);
  return (
    <Canvas shadows="percentage" dpr={[1, 2]} gl={{ antialias: true, alpha: false }} style={{ touchAction: 'none' }}>
      <CameraRig focus={focus} />
      {/* An airless moon: a hard sun from the upper left, the dust's own light coming back up. */}
      <hemisphereLight args={['#d3def5', '#9aa0ab', 1.35]} />
      <Sun />
      <Suspense fallback={null}><Ground onTapTile={onTapTile} edgeTaps={edgeTaps} ghost={ghost} selected={selected} onGhostDrag={onGhostDrag} onGrab={onGrab} /></Suspense>
      <FieldPlates />
      <EdgeLamps />
      {(held !== null || editing) && <GridLines />}
      <Suspense fallback={null}>
        <Land seed={LAND_SEED} />
      </Suspense>
      <Slabs items={models} />
      <Suspense fallback={null}><WallField items={items} /></Suspense>
      {selected && !held && <Footprint x={selected.wx} z={selected.wz} size={selected.size} color={MARK.self} fill={0.22} arrows={onGrab !== undefined} />}
      {!held && alsoSelected.map((a) => <Footprint key={a.id} x={a.wx} z={a.wz} size={a.size} color={MARK.self} fill={0.22} />)}
      {flagged.map((a) => <Footprint key={`bad:${a.id}`} x={a.wx} z={a.wz} size={a.size} color={MARK.bad} fill={0.45} />)}
      {selected && !held && selectedReach && <Reach x={selected.wx} z={selected.wz} reach={selectedReach} />}
      {held && <Footprint x={held.wx} z={held.wz} size={held.size} color={ghost?.fits ? MARK.good : MARK.bad} fill={0.55} arrows />}
      {held && ghost?.reach && <Reach x={held.wx} z={held.wz} reach={ghost.reach} />}
      <SpriteLayer items={painted} live={live} selectedId={held ? null : selected?.id ?? null} motion={motion} />
      <Suspense fallback={null}>
        <Kit items={models} ghost={held && lifted.length === 0 ? held : null} busy={busy} sites={items} motion={motion} />
      </Suspense>
      {held && lifted.length > 0 && <SpriteLayer items={lifted} lifted />}
      {children}
    </Canvas>
  );
}

/** The moon round the field: painted rocks, craters and mountains, all in one draw (`terrain.ts`). */
function Land({ seed }: { seed: number }) {
  const atlas = useLoader(THREE.TextureLoader, ROCKS);
  const geometry = useMemo(() => {
    const quads = rockQuads(borderRocks(seed));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(quads.position, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(quads.uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(quads.color, 3));
    g.setIndex(new THREE.BufferAttribute(quads.index, 1));
    return g;
  }, [seed]);
  useLayoutEffect(() => { atlas.colorSpace = THREE.SRGBColorSpace; atlas.needsUpdate = true; }, [atlas]);
  useLayoutEffect(() => () => { geometry.dispose(); }, [geometry]);
  return (
    <mesh geometry={geometry} frustumCulled={false} raycast={() => undefined}>
      <meshBasicMaterial map={atlas} vertexColors transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** Under every building a dark landing slab: it tells the machine from the pale dust, and shows the tiles it holds. */
function Slabs({ items }: { items: readonly SceneItem[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const list = useMemo(() => items.filter((i) => i.kind === 'BUILDING'), [items]);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    const m = new THREE.Matrix4();
    list.forEach((item, i) => { im.setMatrixAt(i, m.makeScale(item.size * 0.96, 1, item.size * 0.96).setPosition(item.wx, 0.02, item.wz)); });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
  }, [list]);
  return (
    <instancedMesh key={list.length} ref={ref} renderOrder={LAYER.slab} args={[undefined, undefined, list.length]} receiveShadow raycast={() => undefined}>
      <boxGeometry args={[1, 0.05, 1]} />
      <meshLambertMaterial color={SLAB} depthWrite={false} depthTest={false} />
    </instancedMesh>
  );
}

/** The sun, low from the upper left. Its shadows are drawn again only when something standing changes (`NodeInstances`). */
function Sun() {
  const gl = useThree((s) => s.gl);
  useLayoutEffect(() => { gl.shadowMap.autoUpdate = false; gl.shadowMap.needsUpdate = true; }, [gl]);
  return (
    <directionalLight position={[-16, 34, 24]} intensity={2.6} color="#fff6e8" castShadow
      shadow-mapSize={[2048, 2048]} shadow-bias={-0.0006} shadow-normalBias={0.04}>
      <orthographicCamera attach="shadow-camera" args={[-32, 32, 32, -32, 1, 110]} />
    </directionalLight>
  );
}

function Ground({ onTapTile, edgeTaps, ghost, selected, onGhostDrag, onGrab }: Pick<Props, 'onTapTile' | 'edgeTaps' | 'ghost' | 'selected' | 'onGhostDrag' | 'onGrab'>) {
  const down = useRef<{ x: number; y: number } | null>(null);
  /** The finger pressed on the chosen thing: its first move picks it up. */
  const grip = useRef(false);
  const dragging = useRef(false);
  const controls = useThree((state) => state.controls);
  const hold = (on: boolean) => {
    dragging.current = on;
    if (controls && 'enabled' in controls) controls.enabled = !on;
    // Let go over the HUD, or lost to the system, the canvas never hears it: the window does.
    if (!on) return;
    const free = () => {
      window.removeEventListener('pointerup', free);
      window.removeEventListener('pointercancel', free);
      hold(false);
    };
    window.addEventListener('pointerup', free);
    window.addEventListener('pointercancel', free);
  };
  const press = (e: ThreeEvent<PointerEvent>) => {
    down.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY };
    const on = (item: SceneItem | null | undefined): boolean => Boolean(item && pickItem([item], e.point.x, e.point.z, maskAt));
    if (ghost && on(ghost.item)) hold(true);
    grip.current = !ghost && onGrab !== undefined && on(selected);
    // The camera holds still under a finger that may be about to drag the thing.
    if (grip.current) hold(true);
  };
  const move = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging.current) return;
    if (grip.current && down.current && Math.hypot(e.nativeEvent.clientX - down.current.x, e.nativeEvent.clientY - down.current.y) > TAP_SLOP_PX) {
      grip.current = false;
      onGrab?.();
    }
    const tile = ghost && onGhostDrag ? worldToTile(e.point.x, e.point.z) : null;
    if (tile) onGhostDrag?.(tile);
  };
  const up = (e: ThreeEvent<PointerEvent>) => {
    const start = down.current;
    const dragged = dragging.current && !grip.current;
    down.current = null;
    grip.current = false;
    hold(false);
    if (dragged || !start || !onTapTile) return;
    if (Math.hypot(e.nativeEvent.clientX - start.x, e.nativeEvent.clientY - start.y) > TAP_SLOP_PX) return;
    const tile = edgeTaps ? nearestTile(e.point.x, e.point.z) : worldToTile(e.point.x, e.point.z);
    if (tile) onTapTile(tile, { wx: e.point.x, wz: e.point.z });
  };
  return (
    <GroundPlane dim={Boolean(ghost)} onPointerDown={press} onPointerMove={move} onPointerUp={up} onPointerLeave={() => { hold(false); }} />
  );
}

function Kit({ items, ghost, busy, sites, motion }: { items: readonly SceneItem[]; ghost: SceneItem | null; sites: readonly SceneItem[]; busy: ReadonlySet<string> | undefined; motion: Props['motion'] }) {
  const gltf = useLoader(GLTFLoader, BASE_KIT, meshopt);
  const [worlds, space] = useLoader(THREE.TextureLoader, [ATLAS.worlds, ATLAS.space]);
  const materials = useMemo(() => {
    const make = (map: THREE.Texture | undefined) => {
      if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; }
      return new THREE.MeshStandardMaterial({ map: map ?? null, roughness: 0.72, metalness: 0.25 });
    };
    return { worlds: make(worlds), space: make(space) };
  }, [worlds, space]);
  const meshes = useMemo(() => {
    const out = new Map<string, THREE.Mesh>();
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (isMesh(o)) out.set(o.name, o); });
    return out;
  }, [gltf]);
  const groups = useMemo(() => groupByNode(items), [items]);
  const ghostMesh = ghost ? meshes.get(ghost.node) : undefined;
  const frame = meshes.get(KIT_FX.FRAME.node);
  const drone = meshes.get(KIT_FX.DRONE.node);
  return (
    <>
      {[...groups].map(([node, list]) => {
        const mesh = meshes.get(node);
        if (!mesh) return null;
        const material = materialName(mesh) === 'space' ? materials.space : materials.worlds;
        return <NodeInstances key={`${node}:${String(list.length)}`} mesh={mesh} material={material} items={list} motion={motion} />;
      })}
      {ghost && ghostMesh && <GhostModel ghost={ghost} mesh={ghostMesh} map={materialName(ghostMesh) === 'space' ? space : worlds} />}
      {frame && drone && busy && sites.filter((i) => busy.has(i.id)).map((i) => (
        <Construction key={i.id} item={i} frame={frame} drone={drone}
          frameMaterial={materialName(frame) === 'space' ? materials.space : materials.worlds}
          droneMaterial={materialName(drone) === 'space' ? materials.space : materials.worlds} />
      ))}
    </>
  );
}

const materialName = (mesh: THREE.Mesh): string => (Array.isArray(mesh.material) ? '' : mesh.material.name);

const MOVE = new THREE.Matrix4();
const STRETCH = new THREE.Vector3();

function NodeInstances({ mesh, material, items, motion }: { mesh: THREE.Mesh; material: THREE.Material; items: readonly SceneItem[]; motion: Props['motion'] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const gl = useThree((s) => s.gl);
  useLayoutEffect(() => () => { gl.shadowMap.needsUpdate = true; }, [gl]);
  useLayoutEffect(() => {
    const instanced = ref.current;
    if (!instanced) return;
    const place = new THREE.Matrix4();
    const turn = new THREE.Matrix4();
    items.forEach((item, i) => {
      const k = item.scale ?? 1;
      place.makeTranslation(item.wx, 0, item.wz).multiply(turn.makeRotationY(item.yaw)).scale(STRETCH.set(k, k, k)).multiply(mesh.matrixWorld);
      instanced.setMatrixAt(i, place);
    });
    instanced.instanceMatrix.needsUpdate = true;
    instanced.computeBoundingSphere();
    gl.shadowMap.needsUpdate = true;
  }, [gl, items, mesh]);
  /** Which instances moved last frame: one that stops is put back where it stands. */
  const moved = useRef(new Set<number>());
  useFrame(({ clock }) => {
    const im = ref.current;
    if (!im || !motion) return;
    let changed = false;
    for (const [i, item] of items.entries()) {
      const m = motion(item, clock.elapsedTime + phaseOf(item));
      if (!m && !moved.current.delete(i)) continue;
      if (m) moved.current.add(i);
      MOVE.makeRotationY(m?.heading ?? item.yaw).scale(STRETCH.set(1, m?.stretch ?? 1, 1)).setPosition(item.wx, 0, item.wz).multiply(mesh.matrixWorld);
      im.setMatrixAt(i, MOVE);
      changed = true;
    }
    if (changed) im.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[mesh.geometry, material, items.length]} castShadow receiveShadow />;
}

/** The thing being placed: its model, a little see-through, over its footprint in green (fits) or red. */
function GhostModel({ ghost, mesh, map }: { ghost: SceneItem; mesh: THREE.Mesh; map: THREE.Texture | undefined }) {
  const material = useMemo(() => new THREE.MeshStandardMaterial({ map: map ?? null, roughness: 0.72, metalness: 0.25, transparent: true, opacity: 0.8 }), [map]);
  useLayoutEffect(() => () => { material.dispose(); }, [material]);
  return (
    <group position={[ghost.wx, 0.3, ghost.wz]}>
      <mesh geometry={mesh.geometry} material={material} matrixAutoUpdate={false} matrix={mesh.matrixWorld} />
    </group>
  );
}

/**
 * A SITE AT WORK (VFX brief, notebook 4.13; 5.8): a builder drone — Synty `SM_Veh_Drone_Repair_01` —
 * hovers at the building's front, high on it, bobbing and drifting along it, and welds: a small burst of
 * sparks where its tool meets the wall every 0.8 s (Unique Projectiles `t-impact02` 3×3, warm white). It says which buildings
 * are busy and that a drone is spent there. A model also wears a site frame round it; a painting will wear
 * its painted scaffold.
 */
const SPARK = '/assets/vfx/library/impact-spark-3x3.webp';
const SPARK_EVERY = 0.8;
const SPARK_FOR = 0.32;

function Construction({ item, frame, drone, frameMaterial, droneMaterial }: {
  item: SceneItem; frame: THREE.Mesh; drone: THREE.Mesh; frameMaterial: THREE.Material; droneMaterial: THREE.Material;
}) {
  const hover = useRef<THREE.Group>(null);
  const spark = useRef<THREE.Sprite>(null);
  const source = useLoader(THREE.TextureLoader, SPARK);
  const texture = useMemo(() => { const t = source.clone(); t.repeat.set(1 / 3, 1 / 3); t.needsUpdate = true; return t; }, [source]);
  useLayoutEffect(() => () => { texture.dispose(); }, [texture]);
  const painted = lookOf(item) !== null;
  const span = item.size * 1.04;
  const tall = Math.min(item.size, 2.2);
  const roof = roofOf(item);
  // In front of the building (towards the camera), two thirds up it: seen on it, not floating behind it.
  const front = item.size * 0.42;
  const top = Math.max(1.2, roof * 0.62);
  const phase = phaseOf(item);
  useFrame(({ clock }) => {
    const g = hover.current;
    const s = spark.current;
    const t = clock.elapsedTime + phase;
    if (g) {
      const along = Math.sin(t * 0.7) * item.size * 0.2;
      g.position.set(front + along, top + Math.sin(t * 2.1) * 0.12, front - along);
      g.rotation.y = Math.PI * 1.25 + Math.sin(t * 0.5) * 0.4;
    }
    if (s) {
      const age = (t % SPARK_EVERY) / SPARK_FOR;
      s.visible = age < 1;
      if (age < 1) {
        const f = Math.min(8, Math.floor(age * 9));
        texture.offset.set((f % 3) / 3, 1 - (Math.floor(f / 3) + 1) / 3);
        s.position.set((g?.position.x ?? 0) - 0.35, top - 0.35, (g?.position.z ?? 0) - 0.35);
      }
    }
  });
  return (
    <group position={[item.wx, 0, item.wz]}>
      {!painted && (
        <group scale={[span, tall, span]}>
          <mesh geometry={frame.geometry} material={frameMaterial} matrixAutoUpdate={false} matrix={frame.matrixWorld} />
        </group>
      )}
      <group ref={hover} position={[front, top, front]} scale={1.9}>
        <mesh geometry={drone.geometry} material={droneMaterial} matrixAutoUpdate={false} matrix={drone.matrixWorld} />
      </group>
      <sprite ref={spark} scale={1.1} raycast={() => undefined}>
        <spriteMaterial map={texture} color="#ffd9a6" blending={THREE.AdditiveBlending} transparent depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}
