import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { whenIdle } from '../lib/idle.js';
import { QUALITY_PRESETS, useRenderQuality } from '../lib/quality.js';
import { useScaledDprCap } from '../lib/uiScale.js';
import { AfterOpening, SceneLoading, ScenePending, SceneShaders, useLoadingActive } from './sceneReady.js';
import { downgradePhysical, texturesOf } from './warm.js';
import { groupByNode, phaseOf, reachOf, type SceneItem } from './baseView.js';
import { BaseFx, type SpotHandle } from './BaseFx.js';
import { BuildingModels, forgetRoomLight, renewBaseLights, type OnSpot } from './BuildingModels.js';
import { GpuLossBoundary } from './GpuLossBoundary.js';
import { installImageRetry } from '../lib/imageRetry.js';
import { installModelPictures } from '../lib/modelPictures.js';
import { modelShown } from './buildingModels.js';
import { type Pose } from './cameraView.js';
import { CameraRig, type Focus, type Hands } from './CameraRig.js';
import { KIT_FX, modelNode } from './kitModels.js';
import { Footprint, HomeGrid, MARK, Reach, WallArrows } from './FlatMarks.js';
import { EdgeLamps, GroundPlane, LAYER, SkyStars } from './Ground.js';
import type { Motion } from './machines.js';
import { SpriteLayer, type SpriteLive } from './SpriteLayer.js';
import { lookOf, roofOf } from './spriteModel.js';
import { NEAR_FADE, borderRocks, droneOrbit, rockPiece, rockTint } from './terrain.js';
import { ATLAS, BASE_KIT, FX_KIT, isMesh, meshopt } from './useKitMesh.js';
import { WallField } from './WallField.js';
import { wallPostSpots, wallPosts, type WallArrow } from './wallModel.js';

/**
 * THE 3D BASE (owner 2026-12-02, Synty kit; a true perspective eye since 2026-12-09). The camera looks down
 * the field's diagonal at the isometric angle; what the fingers do to it is `Hands` (`CameraRig`).
 * Every kit node is one instanced draw.
 */
/** agy's land kit (`tools/v2-land.mjs`): one node a piece. */
const LAND_KIT = '/assets/v2base/land/land_kit.glb';
/** One land for every base for now; a base's own seed later (each its own corner of the planet). */
const LAND_SEED = 7;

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
  /** Told, when a turn is let go, whether the base is turned away from its first facing. */
  turned?: (away: boolean) => void;
  /** A new number turns the view back round to the base's first facing (the compass). */
  home?: number;
  /** More of the world drawn with the base (the live raid's ships and effects). */
  children?: ReactNode;
  /** Given: the scene is not drawn until its shaders are compiled behind the arrival dust, then this is told once (`SceneShaders`). */
  onWarm?: () => void;
}

installImageRetry();
installModelPictures();

const NO_HANDS: Hands = {};
const NOTHING: readonly SceneItem[] = [];

export function BaseScene({ items, selected = null, alsoSelected = [], wallArrows = [], panning = false, flagged = [], ghost = null, busy, live, motion, hands = NO_HANDS, movable = false, grid, focus = null, pose, awake = true, reach, turned, home, children, onWarm }: Props) {
  const quality = useRenderQuality();
  const preset = QUALITY_PRESETS[quality];
  const dprCap = useScaledDprCap(preset.dprCap);
  const selectedReach = selected ? reachOf(selected.type) : null;
  const held = ghost?.items ?? NOTHING;
  // Read at the moment of a gesture, so the camera never re-renders for it.
  const hand = useRef(hands);
  useLayoutEffect(() => { hand.current = hands; }, [hands]);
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
    <Canvas frameloop={awake ? 'always' : 'never'} shadows="percentage" dpr={[1, dprCap]} gl={{ antialias: true, alpha: false }} style={{ touchAction: 'none' }}>
      <SceneGuard>
      <SceneLoading covered={onWarm !== undefined}>
      <CameraRig focus={focus} hands={hand} awake={awake} {...(reach === undefined ? {} : { reach })} {...(pose === undefined ? {} : { pose })} {...(turned === undefined ? {} : { turned })} {...(home === undefined ? {} : { home })} />
      {!awake && <Warm />}
      {onWarm && <SceneShaders onWarm={onWarm} />}
      {/* An airless moon: a hard sun from the upper left, the dust's own light coming back up. */}
      <hemisphereLight args={['#d3def5', '#9aa0ab', 1.35]} />
      <Sun />
      <SkyStars />
      <Suspense fallback={<ScenePending />}><GroundPlane /></Suspense>
      <EdgeLamps />
      {grid !== undefined && <HomeGrid items={items} held={held} shown={grid} />}
      <Suspense fallback={<ScenePending />}>
        <Land seed={LAND_SEED} />
      </Suspense>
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

/**
 * The moon round the field: agy's 3D rocks, spires, craters and mountains (`terrain.ts`), solid from every side the eye
 * turns or tilts to (owner 2026-12-09). Each piece of the kit is one instanced draw of every rock it stands for, each
 * turned its own way and tinted by the minerals under it.
 */
function Land({ seed }: { seed: number }) {
  const gltf = useLoader(GLTFLoader, LAND_KIT, meshopt);
  const camera = useThree((s) => s.camera);
  const reach = useMemo(() => ({ value: 100 }), []);
  const draws = useMemo(() => {
    const byNode = new Map<string, ReturnType<typeof borderRocks>>();
    for (const r of borderRocks(seed)) {
      const { node } = rockPiece(r);
      byNode.set(node, [...(byNode.get(node) ?? []), r]);
    }
    const out: THREE.InstancedMesh[] = [];
    const owned: THREE.Material[] = [];
    const converted = new Map<THREE.Material, THREE.Material>();
    const adapt = (m: THREE.Material): THREE.Material => {
      const known = converted.get(m);
      if (known) return known;
      const next = downgradePhysical(m);
      thinNear(next, reach);
      converted.set(m, next);
      if (next !== m) owned.push(next);
      return next;
    };
    const place = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3(), tint = new THREE.Color();
    for (const [node, rocks] of byNode) {
      const piece = gltf.scene.getObjectByName(node);
      if (!piece) continue;
      gltf.scene.updateMatrixWorld(true);
      piece.traverse((part) => {
        if (!isMesh(part)) return;
        // The part as the kit holds it (every piece stands at the origin; its own node carries the meshopt
        // quantisation's scale and offset, so it is kept), then put down where the rock stands.
        const local = part.matrixWorld;
        const mat = Array.isArray(part.material) ? part.material.map(adapt) : adapt(part.material);
        const im = new THREE.InstancedMesh(part.geometry, mat, rocks.length);
        rocks.forEach((r, k) => {
          const s = rockPiece(r).scale;
          place.compose(at.set(r.x, 0, r.z), turn.setFromAxisAngle(up, r.yaw), size.set(s, s, s)).multiply(local);
          im.setMatrixAt(k, place);
          const [cr, cg, cb] = rockTint(r);
          im.setColorAt(k, tint.setRGB(cr, cg, cb));
        });
        im.castShadow = false;
        im.receiveShadow = true;
        im.raycast = () => undefined;
        im.computeBoundingSphere();
        out.push(im);
      });
    }
    return { draws: out, owned };
  }, [gltf, seed, reach]);
  useLayoutEffect(() => () => { for (const im of draws.draws) im.dispose(); for (const m of draws.owned) m.dispose(); }, [draws]);
  // How far the eye is from the ground it looks at: the near rocks thin within a share of that.
  useFrame(() => {
    const down = -FORWARD.set(0, 0, -1).applyQuaternion(camera.quaternion).y;
    reach.value = camera.position.y / Math.max(1e-3, down);
  });
  return <>{draws.draws.map((im) => <primitive key={im.uuid} object={im} />)}</>;
}

const FORWARD = new THREE.Vector3();
/** Ordered 4×4 thresholds: a thinning rock drops whole pixels in a fine even pattern, no blending, no sorting. */
const BAYER = '0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.';

/** A land material that leaves out the pixels of a rock close in front of the eye (`nearFade`, screen-door dither). */
function thinNear(material: THREE.Material, reach: { value: number }): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uReach = reach;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNearAt;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 nearAt = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          nearAt = instanceMatrix * nearAt;
        #endif
        vNearAt = (modelMatrix * nearAt).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uReach;\nvarying vec3 vNearAt;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float nearT = clamp((distance(vNearAt, cameraPosition) / uReach - ${NEAR_FADE.from.toFixed(2)}) / ${(NEAR_FADE.to - NEAR_FADE.from).toFixed(2)}, 0.0, 1.0);
        float nearK = nearT * nearT * (3.0 - 2.0 * nearT);
        if (nearK < 1.0) {
          const float BAYER[16] = float[16](${BAYER});
          ivec2 q = ivec2(mod(gl_FragCoord.xy, 4.0));
          if (nearK < (BAYER[q.x + q.y * 4] + 0.5) / 16.0) discard;
        }`);
  };
  material.customProgramCacheKey = () => 'land-thin-near';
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
