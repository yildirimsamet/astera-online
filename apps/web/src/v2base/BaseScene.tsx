import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { whenIdle } from '../lib/idle.js';
import { FramePace } from '../lib/FramePace.js';
import { useRenderPreset } from '../lib/quality.js';
import { useScaledDprCap } from '../lib/uiScale.js';
import { AfterOpening, SceneLoading, ScenePending, SceneShaders, useLoadingActive } from './sceneReady.js';
import { texturesOf } from './warm.js';
import { groupByNode, phaseOf, reachOf, type SceneItem } from './baseView.js';
import { BaseFx, type SpotHandle } from './BaseFx.js';
import { BuildingModels, forgetRoomLight, renewBaseLights, type OnSpot } from './BuildingModels.js';
import { GpuLossBoundary } from './GpuLossBoundary.js';
import { installImageRetry } from '../lib/imageRetry.js';
import { installModelPictures } from '../lib/modelPictures.js';
import { modelShown } from './buildingModels.js';
import { type Pose } from './cameraView.js';
import { Conduits } from './Conduits.js';
import { CameraRig, type Focus, type Hands } from './CameraRig.js';
import { CLIP } from './clip.js';
import { KIT_FX, modelNode } from './kitModels.js';
import { Footprint, HomeGrid, MARK, Reach, WallArrows } from './FlatMarks.js';
import { EdgeLamps, LAYER, SkyStars } from './Ground.js';
import { withLand, type LandHands } from './landLife.js';
import { DeckFloor, MoonLand } from './MoonLand.js';
import type { Motion } from './machines.js';
import { SpriteLayer, type SpriteLive } from './SpriteLayer.js';
import { lookOf, roofOf } from './spriteModel.js';
import { droneOrbit } from './terrain.js';
import { ATLAS, BASE_KIT, FX_KIT, isMesh, meshopt } from './useKitMesh.js';
import { WallField } from './WallField.js';
import { wallPostSpots, wallPosts, type WallArrow } from './wallModel.js';

/**
 * THE 3D BASE (owner 2026-12-02, Synty kit; a true perspective eye since 2026-12-09). The camera looks down
 * the field's diagonal at the isometric angle; what the fingers do to it is `Hands` (`CameraRig`).
 * Every kit node is one instanced draw.
 */
const SLAB = '#4a505c';

/** What is being placed or carried: where it would stand, whether it fits there, and what it left behind. */
export interface Ghost { items: readonly SceneItem[]; fits: boolean; reach?: { max: number; min: number } | null; left?: readonly SceneItem[] }
interface Props {
  items: readonly SceneItem[];
  selected?: SceneItem | null;
  ghost?: Ghost | null;
  hands?: Hands;
  /** The chosen thing can be dragged: arrows on its sides. */
  movable?: boolean;
  /** The home's grid (`HomeGrid`): shown while something is carried; left out on a battlefield. */
  grid?: boolean;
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
  /** Direction arrows on free sides of a single selected wall for quick wall-line placement. */
  wallArrows?: readonly WallArrow[];
  /** True while the camera pans/pinches: hides wall arrows until still. */
  panning?: boolean;
  /** Things in the wrong place (the layout editor's overlaps): each footprint drawn red. */
  flagged?: readonly SceneItem[];
  /** On screen: kept but not drawn while it is not. */
  awake?: boolean;
  /** The camera's angle (`raidPose`: square on to a field in a battle); isometric when not given. */
  pose?: Pose | undefined;
  /** How far out the camera may go (`FIELD_REACH` in a battle: over the battlefields). */
  reach?: number;
  /** Where the land stands (x, z): moved under a battle that has no base behind its field (`landOf`). */
  landAt?: readonly [number, number] | undefined;
  /** Told, when a turn is let go, whether the base is turned away from its first facing. */
  turned?: (away: boolean) => void;
  /** A new number turns the view back round to the base's first facing (the compass). */
  home?: number;
  /** The land round the base answers the fingers (`LandLife`); false while the player is being led through a step. */
  playful?: boolean;
  /** More of the world drawn with the base (the live raid's ships and effects). */
  children?: ReactNode;
  /** Given: the scene is not drawn until its shaders are compiled behind the arrival dust, then this is told once (`SceneShaders`). */
  onWarm?: () => void;
  /** Being filmed (`BattleClip`): it moves only when told, at the film's own size, its camera still. */
  film?: boolean;
}

installImageRetry();
installModelPictures();

const NO_HANDS: Hands = {};
const NOTHING: readonly SceneItem[] = [];

export function BaseScene({ items, selected = null, alsoSelected = [], wallArrows = [], panning = false, flagged = [], ghost = null, busy, live, motion, landAt, hands = NO_HANDS, movable = false, grid, focus = null, pose, awake = true, reach, turned, home, playful = true, children, onWarm, film = false }: Props) {
  const preset = useRenderPreset();
  const dprCap = useScaledDprCap(preset.dprCap);
  const selectedReach = selected ? reachOf(selected.type) : null;
  const held = ghost?.items ?? NOTHING;
  // Read at the moment of a gesture, so the camera never re-renders for it.
  const hand = useRef(hands);
  // Out on the land the fingers play with what stands there, but not in a battle and not while something is being placed.
  const toys = useRef<LandHands>(null);
  const hold = useRef<{ taken: LandHands | null }>({ taken: null });
  const play = playful && reach === undefined && held.length === 0;
  useLayoutEffect(() => { hand.current = play ? withLand(hands, () => toys.current, hold.current) : hands; }, [hands, play]);
  useLayoutEffect(() => {
    if (play) return;
    hold.current.taken?.drop();
    hold.current.taken = null;
  }, [play]);
  // What stands as agy's 3D model (savaş kalbi §12 Z2), what is painted, and what still stands as a kit part.
  // A line of walls stands on the posts at its ends; a gate stands on two edge posts, none in the middle.
  // The working buildings' effects (owner 2026-12-15): the models say where, BaseFx draws them.
  const work = useRef<SpotHandle>(null);
  const onSpot = useCallback<OnSpot>((...spot) => { work.current?.spot(...spot); }, []);
  const [built, painted, models] = useMemo(() => {
    const shown = (i: SceneItem) => modelShown(i, live?.get(i.id));
    const posts = wallPosts(items);
    const bare = (i: SceneItem) => i.kind === 'WALL' && !i.ruin && (i.gate === true || (!posts.has(i.id) && i.id !== selected?.id));
    const gatePosts: SceneItem[] = wallPostSpots(items)
      .filter((p) => p.gate)
      .map((p) => ({
        id: p.id, kind: 'WALL', type: 'ENERGY_WALL', node: modelNode('ENERGY_WALL', p.level),
        level: p.level, x: 0, y: 0, w: 1, h: 1, span: 1, wx: p.wx, wz: p.wz, yaw: 0,
        ...(p.dark ? { dark: true } : {}),
      }));
    return [
      [...items.filter((i) => !bare(i) && shown(i)), ...gatePosts.filter(shown)],
      [...items.filter((i) => lookOf(i) && !bare(i) && !shown(i)), ...gatePosts.filter((g) => !shown(g))],
      items.filter((i) => !lookOf(i) && !shown(i)),
    ];
  }, [items, selected?.id, live]);
  const [builtHeld, lifted, modelsHeld] = useMemo(() => [
    held.filter((i) => modelShown(i)), held.filter((i) => lookOf(i) && !modelShown(i)), held.filter((i) => !lookOf(i) && !modelShown(i)),
  ], [held]);
  return (
    <Canvas frameloop={awake && !film ? 'always' : 'never'} shadows="percentage" dpr={film ? CLIP.dpr : [1, dprCap]} gl={{ antialias: true, alpha: false }} style={{ touchAction: 'none' }}>
      <SceneGuard>
      <SceneLoading covered={onWarm !== undefined}>
      <CameraRig focus={focus} hands={hand} awake={awake} still={film} {...(reach === undefined ? {} : { reach })} {...(pose === undefined ? {} : { pose })} {...(turned === undefined ? {} : { turned })} {...(home === undefined ? {} : { home })} />
      {!awake && <Warm />}
      {onWarm && <SceneShaders onWarm={onWarm} patient={film} />}
      {!film && <AfterOpening><FramePace surface={reach === undefined ? 'base' : 'battle'} active={awake} /></AfterOpening>}
      {/* A bright clear light: a warm sun from the upper left, the blue sky and the navy ground filling its shadows. */}
      <hemisphereLight args={['#d3def5', '#8f9fb8', 1.65]} />
      <Sun />
      <SkyStars />
      {/* One land for the base and its battles (owner 2026-12-25): the four grounds round the deck are where fleets land. */}
      <group position={[landAt?.[0] ?? 0, 0, landAt?.[1] ?? 0]}>
        <Suspense fallback={<ScenePending />}><MoonLand still={reach !== undefined} toys={toys} /></Suspense>
        <Suspense fallback={<ScenePending />}><DeckFloor /></Suspense>
        <EdgeLamps />
      </group>
      <Conduits items={items} live={live} />
      {grid !== undefined && <HomeGrid items={items} held={held} shown={grid} />}
      <Slabs items={models} />
      <Suspense fallback={<ScenePending />}><WallField items={items} /></Suspense>
      {ghost?.left?.map((i) => <Footprint key={`left:${i.id}`} x={i.wx} z={i.wz} w={i.w} h={i.h} color={MARK.left} fill={0.3} faint />)}
      {selected && held.length === 0 && <Footprint x={selected.wx} z={selected.wz} w={selected.w} h={selected.h} color={MARK.self} fill={0.12} arrows={movable && wallArrows.length === 0} />}
      {held.length === 0 && !panning && wallArrows.length > 0 && <WallArrows arrows={wallArrows} />}
      {held.length === 0 && alsoSelected.map((a) => <Footprint key={a.id} x={a.wx} z={a.wz} w={a.w} h={a.h} color={MARK.self} fill={0.12} />)}
      {flagged.map((a) => <Footprint key={`bad:${a.id}`} x={a.wx} z={a.wz} w={a.w} h={a.h} color={MARK.bad} fill={0.45} />)}
      {selected && held.length === 0 && selectedReach && <Reach x={selected.wx} z={selected.wz} reach={selectedReach} />}
      {held.map((i) => <Footprint key={`held:${i.id}`} x={i.wx} z={i.wz} w={i.w} h={i.h} color={ghost?.fits ? MARK.good : MARK.bad} fill={0.55} arrows={held.length === 1} />)}
      {held[0] && ghost?.reach && <Reach x={held[0].wx} z={held[0].wz} reach={ghost.reach} />}
      <BuildingModels items={built} live={live} selectedId={held.length > 0 ? null : selected?.id ?? null} motion={motion} onSpot={onSpot} />
      <AfterOpening><BaseFx ref={work} /></AfterOpening>
      <SpriteLayer items={painted} live={live} selectedId={held.length > 0 ? null : selected?.id ?? null} motion={motion} />
      {(models.length > 0 || modelsHeld.length > 0) && (
        <Suspense fallback={<ScenePending />}>
          <Kit items={models} ghost={modelsHeld} motion={motion} />
        </Suspense>
      )}
      {busy && busy.size > 0 && (
        <Suspense fallback={<ScenePending />}>
          <BusySites busy={busy} sites={items} live={live} />
        </Suspense>
      )}
      {builtHeld.length > 0 && <BuildingModels items={builtHeld} lifted />}
      {lifted.length > 0 && <SpriteLayer items={lifted} lifted />}
      {children}
      </SceneLoading>
      </SceneGuard>
    </Canvas>
  );
}

/** The phone may take the GPU back mid-build (Sentry WEB-N): the scene waits for it instead of crashing the app. */
function SceneGuard({ children }: { children: ReactNode }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  // A scene that did not throw stands through the loss: only what it mirrors was on the lost GPU.
  useEffect(() => {
    const canvas = gl.domElement;
    const renew = (): void => { renewBaseLights(gl, scene); };
    canvas.addEventListener('webglcontextrestored', renew);
    return () => { canvas.removeEventListener('webglcontextrestored', renew); };
  }, [gl, scene]);
  return <GpuLossBoundary canvas={gl.domElement} onRestored={() => { forgetRoomLight(gl); }}>{children}</GpuLossBoundary>;
}

/** Kept ready unseen: whenever something new stands in it, it is drawn once, so nothing is left to load or compile when it is shown. */
function Warm() {
  const get = useThree((s) => s.get);
  const active = useLoadingActive();
  useEffect(() => {
    if (active) return;
    let cancelled = false;
    let timer = 0;
    let left: () => void = () => undefined;
    const { gl, scene, camera } = get();
    const waiting = texturesOf(scene);
    // One picture at a time, so the galaxy in front never misses a frame for it.
    const next = (): void => {
      if (cancelled) return;
      const texture = waiting.pop();
      if (texture) { gl.initTexture(texture); left = whenIdle(next); return; }
      gl.compileAsync(scene, camera).then(() => {
        if (cancelled) return;
        timer = requestAnimationFrame(() => {
          if (cancelled) return;
          const s = get();
          s.advance(s.clock.elapsedTime);
        });
      }, () => undefined);
    };
    left = whenIdle(next);
    return () => { cancelled = true; left(); cancelAnimationFrame(timer); };
  }, [active, get]);
  return null;
}

/** Under every building a dark landing slab: it tells the machine from the pale dust, and shows the tiles it holds. */
function Slabs({ items }: { items: readonly SceneItem[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const list = useMemo(() => items.filter((i) => i.kind === 'BUILDING'), [items]);
  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    const m = new THREE.Matrix4();
    list.forEach((item, i) => { im.setMatrixAt(i, m.makeScale(item.w * 0.96, 1, item.h * 0.96).setPosition(item.wx, 0.02, item.wz)); });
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


function useKitAtlas() {
  const [worlds, space] = useLoader(THREE.TextureLoader, [ATLAS.worlds, ATLAS.space]);
  const materials = useMemo(() => {
    const make = (map: THREE.Texture | undefined) => {
      if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; }
      return new THREE.MeshStandardMaterial({ map: map ?? null, roughness: 0.72, metalness: 0.25 });
    };
    return { worlds: make(worlds), space: make(space) };
  }, [worlds, space]);
  useLayoutEffect(() => () => { materials.worlds.dispose(); materials.space.dispose(); }, [materials]);
  return { worlds, space, materials };
}

function BusySites({ busy, sites, live }: { busy: ReadonlySet<string>; sites: readonly SceneItem[]; live?: ReadonlyMap<string, SpriteLive> | undefined }) {
  const gltf = useLoader(GLTFLoader, FX_KIT, meshopt);
  const { materials } = useKitAtlas();
  const meshes = useMemo(() => {
    const out = new Map<string, THREE.Mesh>();
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (isMesh(o)) out.set(o.name, o); });
    return out;
  }, [gltf]);
  const frame = meshes.get(KIT_FX.FRAME.node);
  const drone = meshes.get(KIT_FX.DRONE.node);
  if (!frame || !drone) return null;
  return (
    <>
      {sites.filter((i) => busy.has(i.id)).map((i) => (
        <Construction key={i.id} item={i} itemLive={live?.get(i.id)} frame={frame} drone={drone}
          frameMaterial={materialName(frame) === 'space' ? materials.space : materials.worlds}
          droneMaterial={materialName(drone) === 'space' ? materials.space : materials.worlds} />
      ))}
    </>
  );
}

function Kit({ items, ghost, motion }: { items: readonly SceneItem[]; ghost: readonly SceneItem[]; motion: Props['motion'] }) {
  const gltf = useLoader(GLTFLoader, BASE_KIT, meshopt);
  const { worlds, space, materials } = useKitAtlas();
  const meshes = useMemo(() => {
    const out = new Map<string, THREE.Mesh>();
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => { if (isMesh(o)) out.set(o.name, o); });
    return out;
  }, [gltf]);
  const groups = useMemo(() => groupByNode(items), [items]);
  return (
    <>
      {[...groups].map(([node, list]) => {
        const mesh = meshes.get(node);
        if (!mesh) return null;
        const material = materialName(mesh) === 'space' ? materials.space : materials.worlds;
        return <NodeInstances key={`${node}:${String(list.length)}`} mesh={mesh} material={material} items={list} motion={motion} />;
      })}
      {ghost.map((g) => {
        const mesh = meshes.get(g.node);
        return mesh && <GhostModel key={g.id} ghost={g} mesh={mesh} map={materialName(mesh) === 'space' ? space : worlds} />;
      })}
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

function Construction({ item, itemLive, frame, drone, frameMaterial, droneMaterial }: {
  item: SceneItem; itemLive?: SpriteLive | undefined; frame: THREE.Mesh; drone: THREE.Mesh; frameMaterial: THREE.Material; droneMaterial: THREE.Material;
}) {
  const hover = useRef<THREE.Group>(null);
  const spark = useRef<THREE.Sprite>(null);
  const source = useLoader(THREE.TextureLoader, SPARK);
  const texture = useMemo(() => { const t = source.clone(); t.repeat.set(1 / 3, 1 / 3); t.needsUpdate = true; return t; }, [source]);
  useLayoutEffect(() => () => { texture.dispose(); }, [texture]);
  const painted = lookOf(item) !== null || modelShown(item, itemLive);
  const tall = Math.min(item.span, 2.2);
  const roof = roofOf(item, itemLive);
  // T-09: clear of the 3D model's footprint and above its roof so the drone never clips inside the walls.
  const { front, top, sway } = droneOrbit(item, roof);
  const phase = phaseOf(item);
  useFrame(({ clock }) => {
    const g = hover.current;
    const s = spark.current;
    const t = clock.elapsedTime + phase;
    if (g) {
      const along = Math.sin(t * 0.7) * sway;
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
        <group scale={[item.w * 1.04, tall, item.h * 1.04]}>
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
