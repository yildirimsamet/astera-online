import { MapControls, OrthographicCamera } from '@react-three/drei';
import { Canvas, useFrame, useLoader, useThree, type ThreeEvent } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef, type ComponentRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GRID } from '@astera/rules/base2d';
import { clampTarget, groupByNode, reachOf, worldToTile, zoomLimits, type SceneItem } from './baseView.js';
import { KIT_FX } from './kitModels.js';

/**
 * THE 3D BASE (owner 2026-12-02: tilted orthographic camera, Synty kit). The camera looks down
 * the field's diagonal at the isometric angle; one finger pans over the ground, two pinch.
 * Every kit node is one instanced draw. A tap (a press that barely moved) reports its tile.
 */
const KIT = '/assets/v2base/base-kit.glb';
const ATLAS = { worlds: '/assets/v2base/atlas-worlds.webp', space: '/assets/v2base/atlas-space.webp' } as const;
const meshopt = (loader: GLTFLoader): void => { loader.setMeshoptDecoder(MeshoptDecoder); };
/** Isometric: 45° round, the true-isometric 35.26° down. */
const YAW = Math.PI / 4;
const PITCH = Math.atan(1 / Math.SQRT2);
const DISTANCE = 80;
const TAP_SLOP_PX = 8;

const SPACE = '#070d18';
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
    <Canvas dpr={[1, 2]} gl={{ antialias: true }} style={{ touchAction: 'none' }}>
      <color attach="background" args={[SPACE]} />
      <Rig />
      <hemisphereLight args={['#cfe2ff', '#1b2233', 1.4]} />
      <directionalLight position={[-18, 30, 10]} intensity={2.1} />
      <Ground onTapTile={onTapTile} ghost={ghost} onGhostDrag={onGhostDrag} />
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
  const width = useThree((s) => s.size.width);
  const zoom = zoomLimits(width);
  const controls = useRef<ComponentRef<typeof MapControls>>(null);
  const offset = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH)).multiplyScalar(DISTANCE);
  return (
    <>
      <OrthographicCamera makeDefault position={offset} zoom={zoom.start} near={1} far={400} />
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
          const c = controls.current;
          if (!c) return;
          const { x, z } = clampTarget(c.target.x, c.target.z);
          if (x === c.target.x && z === c.target.z) return;
          c.object.position.x += x - c.target.x;
          c.object.position.z += z - c.target.z;
          c.target.set(x, 0, z);
        }}
      />
    </>
  );
}

/** The deck: a plated build area inside a darker deploy strip, one line per tile. */
function deckTexture(): THREE.CanvasTexture {
  const px = 48;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GRID.size * px;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = '#121b29';
    g.fillRect(0, 0, canvas.width, canvas.height);
    const inner = GRID.buildMin * px;
    const span = (GRID.buildMax - GRID.buildMin + 1) * px;
    g.fillStyle = '#223046';
    g.fillRect(inner, inner, span, span);
    g.strokeStyle = 'rgba(160, 190, 230, 0.10)';
    g.lineWidth = 2;
    for (let i = 0; i <= GRID.size; i++) {
      g.beginPath(); g.moveTo(i * px, 0); g.lineTo(i * px, canvas.height); g.stroke();
      g.beginPath(); g.moveTo(0, i * px); g.lineTo(canvas.width, i * px); g.stroke();
    }
    g.strokeStyle = 'rgba(160, 190, 230, 0.35)';
    g.lineWidth = 3;
    g.strokeRect(inner, inner, span, span);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function Ground({ onTapTile, ghost, onGhostDrag }: Pick<Props, 'onTapTile' | 'ghost' | 'onGhostDrag'>) {
  const texture = useMemo(deckTexture, []);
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
    <mesh rotation-x={-Math.PI / 2} onPointerDown={press} onPointerMove={move} onPointerUp={up} onPointerLeave={() => { hold(false); }}>
      <planeGeometry args={[GRID.size, GRID.size]} />
      <meshStandardMaterial map={texture} roughness={0.9} metalness={0.15} />
    </mesh>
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
