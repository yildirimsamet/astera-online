import { Canvas, useFrame } from '@react-three/fiber';
import { Suspense, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { COC_TRAPS, type BaseItemType, type CommanderHull } from '@astera/rules/base2d';
import type { SceneItem } from './baseView.js';
import { BuildingModels } from './BuildingModels.js';
import { ShipOnRunway } from './CommanderFigure.js';
import { FIGURE_EYE, figureFrame, modelOf } from './buildingModels.js';

/**
 * THE BUILDING ON ITS STAGE AS ITS 3D MODEL (owner 2026-12-11, T-01: "Modelleri koyalım, aynı gemilerdeki gibi showcase
 * gibi"): the very model the base stands, drawn by the base's own renderer (its paint, neon, border and idle turn), framed
 * to fill the stage and turning slowly, lit as `ShipFigure` lights a hull.
 */
export function BuildingFigure({ type, level, commander }: { type: BaseItemType; level: number; commander?: CommanderHull | undefined }) {
  return (
    <Canvas className="gk-unitstage__model" camera={{ position: FIGURE_EYE.position, fov: FIGURE_EYE.fov }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}
      onCreated={({ camera }) => { camera.lookAt(0, FIGURE_EYE.target, 0); }}>
      <ambientLight intensity={0.9} />
      <directionalLight position={[2, 3, 2.5]} intensity={3} />
      <directionalLight position={[-2.5, 1, -2]} intensity={1.6} color="#7cc8ff" />
      <Suspense fallback={null}><Turning type={type} level={level} commander={commander} /></Suspense>
    </Canvas>
  );
}

/** The turn, in radians a second: the ships' pace. */
const SPIN = 0.45;

function Turning({ type, level, commander }: { type: BaseItemType; level: number; commander: CommanderHull | undefined }) {
  const turn = useRef<THREE.Group>(null);
  const model = modelOf(type, level);
  const item = useMemo((): SceneItem => ({
    id: 'stage', kind: Object.hasOwn(COC_TRAPS, type) ? 'TRAP' : 'BUILDING', type, node: '', level,
    x: 0, y: 0, w: 1, h: 1, span: 1, wx: 0, wz: 0, yaw: 0,
  }), [type, level]);
  useFrame((_, dt) => { if (turn.current) turn.current.rotation.y += dt * SPIN; });
  if (!model) return null;
  const frame = figureFrame(model);
  // The runway is flat and long: from the stage's low eye only its rim showed, not the ship on it.
  const tip = type === 'COMMAND_PAD' ? { rotation: [0.55, 0, 0] as const, position: [0, 0.3, 0] as const, scale: 1.05 } : {};
  return (
    <group {...tip}><group ref={turn} rotation={[0, -0.7, 0]} position={[0, frame.lift, 0]} scale={frame.scale}>
      <BuildingModels items={[item]} />
      {commander && <ShipOnRunway hull={commander} />}
    </group></group>
  );
}
