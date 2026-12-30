import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CommanderHull } from '@astera/rules/base2d';
import { SkinAssetBoundary } from '../galaxy/SkinAssetBoundary.js';
import { REFLECTION, roomLight } from './BuildingModels.js';
import { COMMANDER_LIGHT_MODEL, COMMANDER_MODEL, COMMANDER_PORTRAIT, GEAR_CLEARANCE, PARK_LOCAL_X, RUNWAY_DECK_Y, shipScaleOnDeck } from './commanderRunway.js';
import { meshopt } from './useKitMesh.js';

/** The hull in the room's light, its belly at y 0. Its own materials: the base and the galaxy share the file. */
function useHull(url: string): { scene: THREE.Object3D; size: THREE.Vector3 } {
  const gl = useThree((s) => s.gl);
  const gltf = useLoader(GLTFLoader, url, meshopt);
  const built = useMemo(() => {
    const scene = gltf.scene.clone(true), skins: THREE.Material[] = [];
    scene.traverse((part) => {
      if (!(part instanceof THREE.Mesh) || !(part.material instanceof THREE.MeshStandardMaterial)) return;
      const skin = part.material.clone();
      skin.envMap = roomLight(gl);
      skin.envMapIntensity = REFLECTION;
      part.material = skin;
      skins.push(skin);
    });
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    scene.position.y -= box.min.y;
    return { scene, size: box.getSize(new THREE.Vector3()), skins };
  }, [gltf, gl]);
  useLayoutEffect(() => () => { for (const s of built.skins) s.dispose(); }, [built]);
  return built;
}

/** The ships' turn on a stage, in radians a second. */
const SPIN = 0.45;
/** How long the widest hull is on the stage, so all three keep their own sizes next to each other. */
const STAGE_SCALE = 0.58;

/** How long the chosen ship takes from the dark behind the bay to the plinth, and how its weight settles after. */
const LAND_S = 0.95;
const SETTLE_S = 0.42;
const PARKED = -2.5;

/** The way in, `u` 0…1: fast and high at first, a hover over the plinth, then its weight goes down. */
function inbound(group: THREE.Group, body: THREE.Group, u: number): void {
  const left = (1 - u) ** 3, hover = u < 0.8 ? 0.17 : 0.17 * (1 - ((u - 0.8) / 0.2) ** 2);
  group.position.set(-1.1 * left, 0.5 * left + hover, -5 * left);
  group.rotation.y = PARKED - 1.1 * left;
  body.rotation.set(-0.2 * Math.sin(Math.PI * Math.min(1, u * 1.1)), 0, 0.55 * left);
}

function Turning({ hull, arriving, struck, onLanded }: { hull: CommanderHull; arriving: boolean; struck: boolean; onLanded: (() => void) | undefined }) {
  const turn = useRef<THREE.Group>(null), body = useRef<THREE.Group>(null);
  /** Seconds into the landing; null: it stands, and only turns. */
  const flight = useRef<number | null>(arriving ? 0 : null);
  const { scene } = useHull(COMMANDER_MODEL[hull]);
  // A blow on its plinth: it takes the weight's settling alone.
  useLayoutEffect(() => { if (struck) flight.current = LAND_S; }, [struck]);
  useFrame((_, dt) => {
    const group = turn.current, hullBody = body.current;
    if (!group || !hullBody) return;
    if (flight.current === null) { group.rotation.y += dt * SPIN; return; }
    const before = flight.current;
    // Skipped: straight to the end. A slow first frame does not swallow the way in.
    const at = !arriving && before < LAND_S ? LAND_S + SETTLE_S : before + Math.min(dt, 0.1);
    flight.current = at;
    if (before < LAND_S) inbound(group, hullBody, Math.min(1, at / LAND_S));
    if (at < LAND_S) return;
    if (before < LAND_S) onLanded?.();
    const s = Math.min(1, (at - LAND_S) / SETTLE_S);
    group.position.y = -0.035 * Math.sin(Math.PI * 2 * s) * (1 - s);
    if (s === 1) flight.current = null;
  });
  return (
    <group position={[0, -0.03, 0]} scale={STAGE_SCALE}>
      <group ref={turn} rotation={[0, PARKED, 0]}><group ref={body}><primitive object={scene} /></group></group>
    </group>
  );
}

/**
 * THE COMMANDER SHIP ON THE HANGAR'S STAGE (owner 2026-12-29): its full model, turning slowly over the plinth, lit as
 * `ShipFigure` lights a hull. `arriving`: it comes in and lands first (`CommanderWon`), and says when it is down.
 * `struck`: its plinth has just taken a blow (`CommanderRise`). If the model does not come its picture stands there, and the
 * landing counts as done.
 */
export function CommanderFigure({ hull, arriving = false, struck = false, onLanded }: { hull: CommanderHull; arriving?: boolean; struck?: boolean; onLanded?: () => void }) {
  return (
    <SkinAssetBoundary key={hull} onError={() => { onLanded?.(); }} fallback={<img className="gk-unitstage__still" src={COMMANDER_PORTRAIT[hull]} alt="" draggable={false} />}>
      <Canvas className="gk-unitstage__model" camera={{ position: [0, 0.85, 1.75], fov: 34 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}
        onCreated={({ camera }) => { camera.lookAt(0, 0.06, 0); }}>
        <ambientLight intensity={0.5} />
        <directionalLight position={[2, 3, 2.5]} intensity={2.4} />
        <directionalLight position={[-2.5, 1, -2]} intensity={1.6} color="#7cc8ff" />
        <Suspense fallback={null}><Turning hull={hull} arriving={arriving} struck={struck} onLanded={onLanded} /></Suspense>
      </Canvas>
    </SkinAssetBoundary>
  );
}

function OnRunway({ hull }: { hull: CommanderHull }) {
  const { scene, size } = useHull(COMMANDER_LIGHT_MODEL[hull]);
  const scale = shipScaleOnDeck({ width: size.x, length: size.z });
  return <group position={[PARK_LOCAL_X, RUNWAY_DECK_Y + GEAR_CLEARANCE, 0]} rotation={[0, -Math.PI / 2, 0]} scale={scale}><primitive object={scene} /></group>;
}

/** The ship where it stands on the runway's own model, in that model's measures: the runway's sheet shows both. */
export const ShipOnRunway = ({ hull }: { hull: CommanderHull }) => <SkinAssetBoundary key={hull} fallback={null}><OnRunway hull={hull} /></SkinAssetBoundary>;
