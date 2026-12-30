import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CommanderHull } from '@astera/rules/base2d';
import { REFLECTION, roomLight } from './BuildingModels.js';
import { COMMANDER_LIGHT_MODEL, COMMANDER_MODEL, GEAR_CLEARANCE, PARK_LOCAL_X, RUNWAY_DECK_Y, shipScaleOnDeck } from './commanderRunway.js';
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

function Turning({ hull }: { hull: CommanderHull }) {
  const turn = useRef<THREE.Group>(null);
  const { scene } = useHull(COMMANDER_MODEL[hull]);
  useFrame((_, dt) => { if (turn.current) turn.current.rotation.y += dt * SPIN; });
  return <group ref={turn} rotation={[0, -2.5, 0]} position={[0, -0.03, 0]} scale={STAGE_SCALE}><primitive object={scene} /></group>;
}

/**
 * THE COMMANDER SHIP ON THE HANGAR'S STAGE (owner 2026-12-29): its full model, turning slowly over the plinth, lit as
 * `ShipFigure` lights a hull.
 */
export function CommanderFigure({ hull }: { hull: CommanderHull }) {
  return (
    <Canvas className="gk-unitstage__model" camera={{ position: [0, 0.85, 1.75], fov: 34 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}
      onCreated={({ camera }) => { camera.lookAt(0, 0.06, 0); }}>
      <ambientLight intensity={0.5} />
      <directionalLight position={[2, 3, 2.5]} intensity={2.4} />
      <directionalLight position={[-2.5, 1, -2]} intensity={1.6} color="#7cc8ff" />
      <Suspense fallback={null}><Turning hull={hull} /></Suspense>
    </Canvas>
  );
}

/** The ship where it stands on the runway's own model, in that model's measures: the runway's sheet shows both. */
export function ShipOnRunway({ hull }: { hull: CommanderHull }) {
  const { scene, size } = useHull(COMMANDER_LIGHT_MODEL[hull]);
  const scale = shipScaleOnDeck({ width: size.x, length: size.z });
  return <group position={[PARK_LOCAL_X, RUNWAY_DECK_Y + GEAR_CLEARANCE, 0]} rotation={[0, -Math.PI / 2, 0]} scale={scale}><primitive object={scene} /></group>;
}
