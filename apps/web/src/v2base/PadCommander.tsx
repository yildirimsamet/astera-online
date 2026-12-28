import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GRID, type CommanderHull } from '@astera/rules/base2d';
import { playSound } from '../lib/sound.js';
import { ENGINE_FLAME_NOISE_URL, EngineFlameBatch, type EngineFlameVariant } from '../vfx/engineFlames.js';
import { REFLECTION, roomLight } from './BuildingModels.js';
import { ORDER } from './Hulls.js';
import type { SceneItem } from './baseView.js';
import {
  RUNWAY_DECK_Y,
  landingAt,
  parkedPose,
  runwayShadowAt,
  runwayWorldPose,
  takeoffAt,
  type RunwayPose,
} from './commanderRunway.js';
import { FLAME_VERTEX, SHADOW_DISC } from './rocketLook.js';
import { AfterOpening } from './sceneReady.js';
import { SiegeFx, type FxHandle } from './SiegeFx.js';
import { rocketMotes } from './siegeFx.js';
import { meshopt } from './useKitMesh.js';

const HALF = GRID.size / 2;
/** Ship display scale on the 6×3 armored runway strip. */
const SHIP_SCALE = 0.96;
/** Slight landing-strut clearance above the armored deck plate. */
const GEAR_CLEARANCE = 0.06;

const COMMANDER_MODEL: Readonly<Record<CommanderHull, string>> = {
  AKINCI: '/assets/v2base/commander/commander_akinci.glb',
  HISAR: '/assets/v2base/commander/commander_hisar.glb',
  KILAVUZ: '/assets/v2base/commander/commander_kilavuz.glb',
};

const HULL_FLAME: Readonly<Record<CommanderHull, { variant: EngineFlameVariant; radius: number; seed: number }>> = {
  AKINCI: { variant: 'solar', radius: 0.22, seed: 11 },
  HISAR: { variant: 'cryo', radius: 0.30, seed: 23 },
  KILAVUZ: { variant: 'vacuum', radius: 0.24, seed: 37 },
};

interface Move {
  kind: 'TAKEOFF' | 'LANDING';
  start: number;
}

interface CommanderRig {
  group: THREE.Group;
  ship: THREE.Group;
  flames: EngineFlameBatch;
  flameMatrix: THREE.Matrix4;
  shadow: THREE.Mesh;
  shadowMaterial: THREE.ShaderMaterial;
  deckLift: number;
  shadowSpan: number;
  owned: { dispose: () => void }[];
}

function useCommanderRig(hull: CommanderHull): CommanderRig {
  const gl = useThree((s) => s.gl);
  const gltf = useLoader(GLTFLoader, COMMANDER_MODEL[hull], meshopt);
  const noise = useLoader(THREE.TextureLoader, ENGINE_FLAME_NOISE_URL);
  const built = useMemo<CommanderRig>(() => {
    const owned: { dispose: () => void }[] = [];
    const env = roomLight(gl);
    const model = gltf.scene.clone(true);
    model.scale.setScalar(SHIP_SCALE);
    model.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      part.raycast = () => undefined;
      part.renderOrder = ORDER;
      const mat: unknown = part.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        const cloned = mat.clone();
        cloned.envMap = env;
        cloned.envMapIntensity = REFLECTION;
        part.material = cloned;
        owned.push(cloned);
      }
    });
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const deckLift = -box.min.y + GEAR_CLEARANCE;
    const shadowSpan = Math.max(size.x, size.z) * 1.05;
    const tailY = (box.min.y + box.max.y) * 0.48;
    const tailZ = box.max.z - 0.08;

    noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
    const flames = new EngineFlameBatch(noise, { capacity: 1, quality: 'standard' });
    flames.mesh.renderOrder = ORDER + 0.5;
    flames.mesh.visible = false;
    owned.push(flames.mesh.geometry, flames.mesh.material);

    // Ship GLB has nose along -Z and tail along +Z; rotate nozzle 180° around Y so exhaust fires behind tail (+Z).
    const flameMatrix = new THREE.Matrix4()
      .makeTranslation(0, tailY, tailZ)
      .multiply(new THREE.Matrix4().makeRotationY(Math.PI));

    const ship = new THREE.Group();
    ship.rotation.order = 'YXZ';
    ship.add(model, flames.mesh);
    ship.visible = false;

    const shadowMaterial = new THREE.ShaderMaterial({
      vertexShader: FLAME_VERTEX,
      uniforms: { uAlpha: { value: 0 } },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      fragmentShader: /* glsl */`
        uniform float uAlpha;
        varying vec2 vUv;
        void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, uAlpha * ${SHADOW_DISC}); }`,
    });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMaterial);
    shadow.renderOrder = 1;
    shadow.frustumCulled = false;
    shadow.visible = false;
    owned.push(shadowMaterial, shadow.geometry);

    const group = new THREE.Group();
    group.add(ship, shadow);
    return { group, ship, flames, flameMatrix, shadow, shadowMaterial, deckLift, shadowSpan, owned };
  }, [gl, gltf, noise]);

  useLayoutEffect(() => () => {
    for (const o of built.owned) o.dispose();
  }, [built]);

  return built;
}

function applyCommanderPose(
  rig: CommanderRig,
  hull: CommanderHull,
  pad: SceneItem,
  pose: RunwayPose,
  seconds: number,
): void {
  const turned = Math.abs(pad.yaw) > 0.1;
  const world = runwayWorldPose({ wx: pad.wx, wz: pad.wz, turned }, pose);
  rig.ship.visible = !pose.gone;
  rig.ship.position.set(world.x, world.y + rig.deckLift, world.z);
  // Ship GLB nose points -Z; subtracting π/2 aligns -Z with runway +X (and -Z when pad is turned +π/2).
  rig.ship.rotation.set(world.rotX, world.rotY - Math.PI / 2, 0);

  const ground = runwayShadowAt(pose.y);
  rig.shadow.visible = !pose.gone && ground.alpha > 0.01;
  rig.shadow.position.set(world.x, RUNWAY_DECK_Y + 0.04, world.z);
  rig.shadow.scale.setScalar(rig.shadowSpan * ground.scale);
  rig.shadowMaterial.uniforms.uAlpha!.value = ground.alpha;

  const burn = !pose.gone && (pose.throttle > 0.04 || pose.reverseBurn);
  rig.flames.mesh.visible = burn;
  if (burn) {
    const spec = HULL_FLAME[hull];
    const throttle = pose.reverseBurn ? Math.max(0.55, pose.throttle) : pose.throttle;
    rig.flames.set(0, {
      variant: pose.reverseBurn ? 'cryo' : spec.variant,
      matrix: rig.flameMatrix,
      length: 0.6 + 1.5 * throttle,
      nozzleRadius: spec.radius,
      throttle,
      seed: spec.seed,
    });
    rig.flames.update(seconds);
  }
}

function CommanderOnPad({ pad, hull, away }: { pad: SceneItem; hull: CommanderHull; away: boolean }) {
  const rig = useCommanderRig(hull);
  const fx = useRef<FxHandle>(null);
  const st = useRef<{ seenAway: boolean | null; clock: number; move: Move | null; touched: boolean; burned: boolean }>({
    seenAway: null,
    clock: 0,
    move: null,
    touched: false,
    burned: false,
  });

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const s = st.current;
    s.clock += dt;
    fx.current?.step(dt);

    if (s.seenAway === null) {
      s.seenAway = away;
    } else if (away !== s.seenAway) {
      if (away) {
        s.move = { kind: 'TAKEOFF', start: s.clock };
        playSound('rocketBurn', { seconds: 3.4 });
        fx.current?.spawn(rocketMotes('LIFTOFF', pad.wx + HALF, pad.wz + HALF));
      } else {
        s.move = { kind: 'LANDING', start: s.clock };
        s.touched = false;
        s.burned = false;
      }
      s.seenAway = away;
    }

    const m = s.move;
    if (m === null) {
      if (away) {
        rig.ship.visible = false;
        rig.shadow.visible = false;
        rig.flames.mesh.visible = false;
      } else {
        applyCommanderPose(rig, hull, pad, parkedPose(), clock.elapsedTime);
      }
      return;
    }

    const elapsed = s.clock - m.start;
    if (m.kind === 'TAKEOFF') {
      const sample = takeoffAt(elapsed);
      if (sample.gone) {
        s.move = null;
        rig.ship.visible = false;
        rig.shadow.visible = false;
        rig.flames.mesh.visible = false;
        return;
      }
      applyCommanderPose(rig, hull, pad, sample, clock.elapsedTime);
    } else {
      const sample = landingAt(elapsed);
      if (sample.phase === 'APPROACH' && !s.burned && elapsed > 0.4) {
        s.burned = true;
        playSound('rocketBurn', { seconds: 2.0 });
      }
      if (sample.touched && !s.touched) {
        s.touched = true;
        playSound('crunch', { gain: 0.75 });
        fx.current?.spawn(rocketMotes('TOUCHDOWN', pad.wx + HALF, pad.wz + HALF));
      }
      applyCommanderPose(rig, hull, pad, sample, clock.elapsedTime);
      if (sample.landed) s.move = null;
    }
  });

  return (
    <>
      <primitive object={rig.group} />
      <AfterOpening><SiegeFx ref={fx} /></AfterOpening>
    </>
  );
}

/**
 * THE COMMANDER SHIP ON ITS 6×3 RUNWAY PAD (owner 2026-12-28):
 * stands parked on `COMMAND_PAD` while home, rolls down the runway and climbs out on raid departure,
 * and glides back down, touches down, decelerates, and pivots on the turntable when the fleet returns.
 */
export function PadCommander({ pad, hull, away }: { pad: SceneItem | null; hull: CommanderHull | null; away: boolean }) {
  if (!pad || !hull) return null;
  return <CommanderOnPad pad={pad} hull={hull} away={away} />;
}
