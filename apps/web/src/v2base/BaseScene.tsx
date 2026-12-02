import { MapControls, OrthographicCamera } from '@react-three/drei';
import { Canvas, useFrame, useLoader, useThree, type ThreeEvent } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef, type ComponentRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GRID } from '@astera/rules/base2d';
import { groupByNode, reachOf, worldToTile, type SceneItem } from './baseView.js';
import { KIT_FX, envNode } from './kitModels.js';
import { TERRAIN_HALF, borderProps, viewClamp, viewHalf, zoomRange, type EnvProp } from './terrain.js';

/**
 * THE 3D BASE (owner 2026-12-02: tilted orthographic camera, Synty kit). The camera looks down
 * the field's diagonal at the isometric angle; one finger pans over the ground, two pinch.
 * Every kit node is one instanced draw. A tap (a press that barely moved) reports its tile.
 */
const KIT = '/assets/v2base/base-kit.glb';
const LAND = '/assets/v2base/env-kit.glb';
const ATLAS = { worlds: '/assets/v2base/atlas-worlds.webp', space: '/assets/v2base/atlas-space.webp' } as const;
const meshopt = (loader: GLTFLoader): void => { loader.setMeshoptDecoder(MeshoptDecoder); };
/** Isometric: 45° round, the true-isometric 35.26° down. */
const YAW = Math.PI / 4;
const PITCH = Math.atan(1 / Math.SQRT2);
const DISTANCE = 80;
const TAP_SLOP_PX = 8;
/** One land for every base for now; a base's own seed later (each its own corner of the planet). */
const LAND_SEED = 7;

/** `--gk-self`: what is yours and chosen. */
const SELF = '#2ee6c8';
/** `--gk-good` / `--gk-hostile`: fits here, or not. */
const FITS = '#7be05a';
const BLOCKED = '#ff5a5a';
/** The range circle: a pale line, as CoC draws it. */
const REACH = '#e8f1ff';

/** A thing being placed or moved: where its footprint would go and whether it fits there. */
export interface Ghost { node: string; x: number; y: number; size: number; fits: boolean; reach?: { max: number; min: number } | null }
interface Tile { tx: number; ty: number }
interface Props {
  items: readonly SceneItem[];
  selected?: SceneItem | null;
  ghost?: Ghost | null;
  onTapTile?: (tile: Tile) => void;
  /** A finger that pressed on the ghost drags it: each tile it crosses. */
  onGhostDrag?: (tile: Tile) => void;
  /** Sites a builder drone is working (upgrades, clearing): framed, with the drone above. */
  busy?: ReadonlySet<string>;
  /** More of the world drawn with the base (the live raid's ships and effects). */
  children?: ReactNode;
}

export function BaseScene({ items, selected = null, ghost = null, busy, onTapTile, onGhostDrag, children }: Props) {
  const selectedReach = selected ? reachOf(selected.type) : null;
  return (
    <Canvas dpr={[1, 2]} gl={{ antialias: true, alpha: true }} style={{ touchAction: 'none' }}>
      <Rig />
      {/* Daylight on a planet: a pale sky over green ground, a warm sun from the upper left. */}
      <hemisphereLight args={['#d8ecff', '#3d5a34', 1.25]} />
      <directionalLight position={[-18, 30, 10]} intensity={2.3} color="#fff4e0" />
      <Ground onTapTile={onTapTile} ghost={ghost} onGhostDrag={onGhostDrag} />
      {ghost && <GridLines />}
      <Suspense fallback={null}>
        <Land seed={LAND_SEED} />
      </Suspense>
      {selected && !ghost && <Selection item={selected} />}
      {selected && !ghost && selectedReach && <Reach x={selected.wx} z={selected.wz} reach={selectedReach} />}
      {ghost?.reach && <Reach x={ghost.x + ghost.size / 2 - GRID.size / 2} z={ghost.y + ghost.size / 2 - GRID.size / 2} reach={ghost.reach} />}
      <Suspense fallback={null}>
        <Kit items={items} ghost={ghost} busy={busy} />
      </Suspense>
      {children}
    </Canvas>
  );
}

function Rig() {
  const size = useThree((s) => s.size);
  const zoom = zoomRange(size.width, size.height);
  const controls = useRef<ComponentRef<typeof MapControls>>(null);
  const offset = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH)).multiplyScalar(DISTANCE);
  return (
    <>
      <OrthographicCamera makeDefault position={offset} zoom={zoom.start} near={1} far={600} />
      <MapControls
        ref={controls}
        makeDefault
        enableRotate={false}
        screenSpacePanning={false}
        minZoom={zoom.min}
        maxZoom={zoom.max}
        enableDamping
        dampingFactor={0.12}
        onChange={() => {
          // CoC: the camera roams over the base, and what it shows never leaves the land.
          const c = controls.current;
          if (!c || !(c.object instanceof THREE.OrthographicCamera)) return;
          const { x, z } = viewClamp(c.target.x, c.target.z, viewHalf(size.width, size.height, c.object.zoom));
          if (x === c.target.x && z === c.target.z) return;
          c.object.position.x += x - c.target.x;
          c.object.position.z += z - c.target.z;
          c.target.set(x, 0, z);
        }}
      />
    </>
  );
}

/** Smooth value noise in [0, 1] from a hashed lattice: the planet ground's patches. */
function noise2(x: number, y: number): number {
  const hash = (i: number, j: number) => {
    const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return h - Math.floor(h);
  };
  const i = Math.floor(x), j = Math.floor(y);
  const fx = x - i, fy = y - j;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/**
 * THE PLANET'S GROUND, painted once (CoC's meadow, on an alien world): mossy green with darker
 * and drier patches, the field a touch lighter where it is kept trimmed, darker toward the far land.
 */
function groundTexture(): THREE.CanvasTexture {
  const px = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  const g = canvas.getContext('2d');
  if (g) {
    const img = g.createImageData(px, px);
    const span = TERRAIN_HALF * 2;
    const field = GRID.size / 2;
    for (let py = 0; py < px; py++) {
      for (let pxx = 0; pxx < px; pxx++) {
        const x = (pxx / px) * span - TERRAIN_HALF;
        const z = (py / px) * span - TERRAIN_HALF;
        const n = noise2(x / 14, z / 14) * 0.6 + noise2(x / 5, z / 5) * 0.3 + noise2(x / 1.7, z / 1.7) * 0.1;
        const dry = Math.max(0, noise2(x / 22 + 40, z / 22 + 40) - 0.62) * 2.6;
        const edge = Math.max(Math.abs(x), Math.abs(z));
        const trimmed = Math.min(1, Math.max(0, (field + 2 - edge) / 3));
        const far = Math.min(1, Math.max(0, (edge - field - 20) / 70));
        let r = 70 + n * 38, gr = 112 + n * 42, b = 62 + n * 22;
        r += dry * 46; gr += dry * 18; b += dry * 4;
        r += trimmed * 10; gr += trimmed * 14; b += trimmed * 6;
        r *= 1 - far * 0.28; gr *= 1 - far * 0.22; b *= 1 - far * 0.18;
        const o = (py * px + pxx) * 4;
        img.data[o] = r; img.data[o + 1] = gr; img.data[o + 2] = b; img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Close-up grain over the ground: light and dark flecks, tiled. */
function grainTexture(): THREE.CanvasTexture {
  const px = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = px;
  const g = canvas.getContext('2d');
  if (g) {
    let seed = 11;
    const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 900; i++) {
      const light = rand() < 0.45;
      g.fillStyle = light ? `rgba(220, 240, 190, ${String(0.10 + rand() * 0.12)})` : `rgba(20, 40, 20, ${String(0.10 + rand() * 0.16)})`;
      const w = 1 + rand() * 3;
      g.fillRect(rand() * px, rand() * px, w, w * (0.4 + rand()));
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(TERRAIN_HALF / 2, TERRAIN_HALF / 2);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** The tile grid, shown only while placing or moving (CoC). */
function gridTexture(): THREE.CanvasTexture {
  const px = 32;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GRID.size * px;
  const g = canvas.getContext('2d');
  if (g) {
    g.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    g.lineWidth = 2;
    for (let i = 0; i <= GRID.size; i++) {
      g.beginPath(); g.moveTo(i * px, 0); g.lineTo(i * px, canvas.height); g.stroke();
      g.beginPath(); g.moveTo(0, i * px); g.lineTo(canvas.width, i * px); g.stroke();
    }
    const inner = GRID.buildMin * px;
    const span = (GRID.buildMax - GRID.buildMin + 1) * px;
    g.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    g.lineWidth = 3;
    g.strokeRect(inner, inner, span, span);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function GridLines() {
  const texture = useMemo(gridTexture, []);
  useLayoutEffect(() => () => { texture.dispose(); }, [texture]);
  return (
    <mesh position-y={0.012} rotation-x={-Math.PI / 2} raycast={() => undefined}>
      <planeGeometry args={[GRID.size, GRID.size]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}

/** What grows round the field: each kind's variant one instanced draw, scaled to its footprint. */
function Land({ seed }: { seed: number }) {
  const gltf = useLoader(GLTFLoader, LAND, meshopt);
  const atlas = useLoader(THREE.TextureLoader, ATLAS.worlds);
  const material = useMemo(() => {
    atlas.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.85, metalness: 0.05 });
  }, [atlas]);
  const groups = useMemo(() => {
    const meshes = new Map<string, THREE.Mesh>();
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (isMesh(o)) meshes.set(o.name, o); });
    const byNode = new Map<string, EnvProp[]>();
    for (const p of borderProps(seed)) {
      const node = envNode(p.kind, p.variant);
      byNode.set(node, [...(byNode.get(node) ?? []), p]);
    }
    return [...byNode].flatMap(([node, props]) => { const mesh = meshes.get(node); return mesh ? [{ node, mesh, props }] : []; });
  }, [gltf, seed]);
  useLayoutEffect(() => () => { material.dispose(); }, [material]);
  return <>{groups.map((g) => <LandInstances key={g.node} mesh={g.mesh} material={material} props={g.props} />)}</>;
}

function LandInstances({ mesh, material, props }: { mesh: THREE.Mesh; material: THREE.Material; props: readonly EnvProp[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    props.forEach((p, i) => {
      const k = p.radius * 2;
      m.compose(new THREE.Vector3(p.x, 0, p.z), q.setFromAxisAngle(up, p.yaw), new THREE.Vector3(k, k, k));
      im.setMatrixAt(i, m.multiply(mesh.matrixWorld));
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
  }, [mesh, props]);
  return <instancedMesh ref={ref} args={[mesh.geometry, material, props.length]} raycast={() => undefined} />;
}

function Ground({ onTapTile, ghost, onGhostDrag }: Pick<Props, 'onTapTile' | 'ghost' | 'onGhostDrag'>) {
  const texture = useMemo(groundTexture, []);
  const grain = useMemo(grainTexture, []);
  useLayoutEffect(() => () => { grain.dispose(); }, [grain]);
  const down = useRef<{ x: number; y: number } | null>(null);
  const dragging = useRef(false);
  const controls = useThree((state) => state.controls);
  useLayoutEffect(() => () => { texture.dispose(); }, [texture]);
  const hold = (on: boolean) => {
    dragging.current = on;
    if (controls && 'enabled' in controls) controls.enabled = !on;
  };
  const press = (e: ThreeEvent<PointerEvent>) => {
    down.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY };
    const tile = worldToTile(e.point.x, e.point.z);
    if (ghost && tile && tile.tx >= ghost.x && tile.tx < ghost.x + ghost.size && tile.ty >= ghost.y && tile.ty < ghost.y + ghost.size) hold(true);
  };
  const move = (e: ThreeEvent<PointerEvent>) => {
    if (!dragging.current || !onGhostDrag) return;
    const tile = worldToTile(e.point.x, e.point.z);
    if (tile) onGhostDrag(tile);
  };
  const up = (e: ThreeEvent<PointerEvent>) => {
    const start = down.current;
    const dragged = dragging.current;
    down.current = null;
    hold(false);
    if (dragged || !start || !onTapTile) return;
    if (Math.hypot(e.nativeEvent.clientX - start.x, e.nativeEvent.clientY - start.y) > TAP_SLOP_PX) return;
    const tile = worldToTile(e.point.x, e.point.z);
    if (tile) onTapTile(tile);
  };
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} onPointerDown={press} onPointerMove={move} onPointerUp={up} onPointerLeave={() => { hold(false); }}>
        <planeGeometry args={[TERRAIN_HALF * 2, TERRAIN_HALF * 2]} />
        <meshStandardMaterial map={texture} roughness={0.95} metalness={0} />
      </mesh>
      <mesh position-y={0.006} rotation-x={-Math.PI / 2} raycast={() => undefined}>
        <planeGeometry args={[TERRAIN_HALF * 2, TERRAIN_HALF * 2]} />
        <meshBasicMaterial map={grain} transparent depthWrite={false} />
      </mesh>
    </>
  );
}

function Kit({ items, ghost, busy }: { items: readonly SceneItem[]; ghost: Ghost | null; busy: ReadonlySet<string> | undefined }) {
  const gltf = useLoader(GLTFLoader, KIT, meshopt);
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
        return <NodeInstances key={`${node}:${String(list.length)}`} mesh={mesh} material={material} items={list} />;
      })}
      {ghost && ghostMesh && <GhostModel ghost={ghost} mesh={ghostMesh} map={materialName(ghostMesh) === 'space' ? space : worlds} />}
      {frame && drone && busy && items.filter((i) => busy.has(i.id)).map((i) => (
        <Construction key={i.id} item={i} frame={frame} drone={drone}
          frameMaterial={materialName(frame) === 'space' ? materials.space : materials.worlds}
          droneMaterial={materialName(drone) === 'space' ? materials.space : materials.worlds} />
      ))}
    </>
  );
}

const isMesh = (o: THREE.Object3D): o is THREE.Mesh => o instanceof THREE.Mesh;
const materialName = (mesh: THREE.Mesh): string => (Array.isArray(mesh.material) ? '' : mesh.material.name);

function NodeInstances({ mesh, material, items }: { mesh: THREE.Mesh; material: THREE.Material; items: readonly SceneItem[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const instanced = ref.current;
    if (!instanced) return;
    const place = new THREE.Matrix4();
    const turn = new THREE.Matrix4();
    items.forEach((item, i) => {
      place.makeTranslation(item.wx, 0, item.wz).multiply(turn.makeRotationY(item.yaw)).multiply(mesh.matrixWorld);
      instanced.setMatrixAt(i, place);
    });
    instanced.instanceMatrix.needsUpdate = true;
    instanced.computeBoundingSphere();
  }, [items, mesh]);
  return <instancedMesh ref={ref} args={[mesh.geometry, material, items.length]} />;
}

/**
 * The chosen thing's footprint: a thin square frame on the deck in the "yours" colour. A ring of
 * four segments turned 45° is that square; it lies flat, so it never glows or hides the model.
 */
function Selection({ item }: { item: SceneItem }) {
  const half = item.size / 2;
  const edge = 0.09;
  return (
    <mesh position={[item.wx, 0.03, item.wz]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
      <ringGeometry args={[half * Math.SQRT2, (half + edge) * Math.SQRT2, 4, 1]} />
      <meshBasicMaterial color={SELF} transparent opacity={0.9} depthWrite={false} />
    </mesh>
  );
}

/** Where a defense reaches (CoC's range circle): a faint disc with an edge, and the Mortar's blind ring inside. */
function Reach({ x, z, reach }: { x: number; z: number; reach: { max: number; min: number } }) {
  const line = 0.08;
  return (
    <group position={[x, 0.035, z]} rotation-x={-Math.PI / 2}>
      <mesh>
        <circleGeometry args={[reach.max, 64]} />
        <meshBasicMaterial color={REACH} transparent opacity={0.08} depthWrite={false} />
      </mesh>
      <mesh>
        <ringGeometry args={[reach.max - line, reach.max, 96]} />
        <meshBasicMaterial color={REACH} transparent opacity={0.7} depthWrite={false} />
      </mesh>
      {reach.min > 0 && (
        <mesh>
          <ringGeometry args={[reach.min - line, reach.min, 64]} />
          <meshBasicMaterial color={BLOCKED} transparent opacity={0.6} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/** The thing being placed: its model, a little see-through, over its footprint in green (fits) or red. */
function GhostModel({ ghost, mesh, map }: { ghost: Ghost; mesh: THREE.Mesh; map: THREE.Texture | undefined }) {
  const material = useMemo(() => new THREE.MeshStandardMaterial({ map: map ?? null, roughness: 0.72, metalness: 0.25, transparent: true, opacity: 0.8 }), [map]);
  useLayoutEffect(() => () => { material.dispose(); }, [material]);
  const wx = ghost.x + ghost.size / 2 - GRID.size / 2;
  const wz = ghost.y + ghost.size / 2 - GRID.size / 2;
  return (
    <group position={[wx, 0, wz]}>
      <mesh position={[0, 0.025, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[ghost.size, ghost.size]} />
        <meshBasicMaterial color={ghost.fits ? FITS : BLOCKED} transparent opacity={0.4} depthWrite={false} />
      </mesh>
      <mesh geometry={mesh.geometry} material={material} matrixAutoUpdate={false} matrix={mesh.matrixWorld} />
    </group>
  );
}

/**
 * A SITE AT WORK (VFX brief, notebook 4.13): a frame around the building — Synty
 * `SM_Bld_Crate_Building_Frame_01` — and a builder drone — `SM_Veh_Drone_Repair_01` — hovering
 * over it, bobbing and turning slowly. It says which buildings are busy and that a drone is spent
 * there (CoC's builder at work). No glow, no sparks.
 */
function Construction({ item, frame, drone, frameMaterial, droneMaterial }: {
  item: SceneItem; frame: THREE.Mesh; drone: THREE.Mesh; frameMaterial: THREE.Material; droneMaterial: THREE.Material;
}) {
  const hover = useRef<THREE.Group>(null);
  const span = item.size * 1.04;
  const tall = Math.min(item.size, 2.2);
  // Above the tallest a model may stand (1.5 footprints, the kit's rule).
  const top = item.size * 1.5 + 1.1;
  const phase = (item.wx * 7 + item.wz * 13) % (Math.PI * 2);
  useFrame(({ clock }) => {
    const g = hover.current;
    if (!g) return;
    const t = clock.elapsedTime + phase;
    g.position.y = top + Math.sin(t * 2.1) * 0.18;
    g.rotation.y = t * 0.6;
  });
  return (
    <group position={[item.wx, 0, item.wz]}>
      <group scale={[span, tall, span]}>
        <mesh geometry={frame.geometry} material={frameMaterial} matrixAutoUpdate={false} matrix={frame.matrixWorld} />
      </group>
      <group ref={hover} position-y={top} scale={1.8}>
        <mesh geometry={drone.geometry} material={droneMaterial} matrixAutoUpdate={false} matrix={drone.matrixWorld} />
      </group>
    </group>
  );
}
