import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GRID, type CommanderHull } from '@astera/rules/base2d';
import { SkinAssetBoundary } from '../galaxy/SkinAssetBoundary.js';
import { playSound } from '../lib/sound.js';
import { ENGINE_FLAME_NOISE_URL, EngineFlameBatch, type EngineFlameVariant } from '../vfx/engineFlames.js';
import { REFLECTION, roomLight } from './BuildingModels.js';
import { ORDER, OUTLINE_VERTEX } from './Hulls.js';
import type { SceneItem } from './baseView.js';
import { bakeHull } from './hullModel.js';
import { OUTLINE_FRAGMENT } from './outlineShader.js';
import { OUTLINE_PX, TEAM_MARK } from './shipLook.js';
import {
  RUNWAY_DECK_Y,
  COMMANDER_LIGHT_MODEL,
  GEAR_CLEARANCE,
  landingAt,
  parkedPose,
  runwayShadowAt,
  runwayWorldPose,
  shipScaleOnDeck,
  takeoffAt,
  type RunwayPose,
} from './commanderRunway.js';
import { FLAME_VERTEX, SHADOW_DISC } from './rocketLook.js';
import { scorchable } from './hullScorch.js';
import { AfterOpening } from './sceneReady.js';
import { SiegeFx, type FxHandle } from './SiegeFx.js';
import { hurtMotes, rocketMotes } from './siegeFx.js';
import { meshopt } from './useKitMesh.js';

const HALF = GRID.size / 2;
/** A ship that fell in its battle smokes and wears its burns this long on the deck, till it is patched up. */
const PATCH_S = 7;
const SMOKE_EVERY_S = 0.13;
/** `HULL_FLAME` was measured on hulls drawn this large. */
const FLAME_SCALE = 1.14;

/** Sleek twin Yarık volumetric flame nozzles (1 left, 1 right; ~16:1 taper avoids boxy artifacts; Cargo Rocket owns 'cryo'). */
const HULL_FLAME: Readonly<Record<CommanderHull, {
  variant: EngineFlameVariant;
  nozzlesX: readonly number[];
  radius: number;
  seed: number;
}>> = {
  AKINCI: { variant: 'solar', nozzlesX: [-0.27, 0.27], radius: 0.068, seed: 11 },
  HISAR: { variant: 'siege', nozzlesX: [-0.32, 0.32], radius: 0.076, seed: 23 },
  KILAVUZ: { variant: 'vacuum', nozzlesX: [-0.28, 0.28], radius: 0.070, seed: 37 },
};

interface Move {
  kind: 'TAKEOFF' | 'LANDING';
  start: number;
}

/** Times a warship's border: parked it is drawn smaller than in the fight (`CommanderHulls`). */
const PARKED_BORDER = 1.35;
/**
 * My ship's border on my pad (design audit A2): its own paint far lighter, as every warship is bordered in a tone of its
 * own; in the paint's own tone the border and the wings ran into one blot. As the shader writes it, so sRGB.
 */
const PAINT: Readonly<Record<CommanderHull, string>> = { AKINCI: '#ffb48a', HISAR: '#b4d8f5', KILAVUZ: '#d2b6ff' };
const borderOf = (hull: CommanderHull, foe: boolean): THREE.Color =>
  foe ? new THREE.Color(TEAM_MARK.DEFENSE) : new THREE.Color().setStyle(PAINT[hull], THREE.LinearSRGBColorSpace);

interface CommanderRig {
  group: THREE.Group;
  ship: THREE.Group;
  flames: EngineFlameBatch;
  flameMatrices: THREE.Matrix4[];
  flameScale: number;
  /** How burnt the hull looks, 0 (whole) to 1. */
  scorch: { value: number };
  shadow: THREE.Mesh;
  shadowMaterial: THREE.ShaderMaterial;
  deckLift: number;
  shadowSpan: number;
  owned: { dispose: () => void }[];
}

/**
 * The border round a ship on its pad (phase 14 D2, design audit A2): without one it was not found. Red round a rival's, as
 * in the fight; the ship's own paint round mine. The same inverted hull as in the fight, laid over the parked model's `box`.
 */
function parkedBorder(scene: THREE.Object3D, box: THREE.Box3, colour: THREE.Color): THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const { geometry } = bakeHull(scene, '-z');
  const material = new THREE.ShaderMaterial({
    vertexShader: OUTLINE_VERTEX, fragmentShader: OUTLINE_FRAGMENT, side: THREE.BackSide, toneMapped: false,
    // Over the pad and under the hull by the order they are drawn in: by depth the deck cuts it.
    depthTest: false, depthWrite: false,
    uniforms: { uScreen: { value: new THREE.Vector2(1, 1) }, uPx: { value: 1 }, uNearer: { value: 0 } },
  });
  const border = new THREE.InstancedMesh(geometry, material, 1);
  geometry.computeBoundingBox();
  const own = geometry.boundingBox!, length = own.max.z - own.min.z, scale = (box.max.z - box.min.z) / length;
  // The baked hull looks down +Z, the model down -Z.
  const middle = own.getCenter(new THREE.Vector3()).multiply(new THREE.Vector3(-1, 1, -1)).multiplyScalar(scale);
  border.setMatrixAt(0, new THREE.Matrix4().compose(
    box.getCenter(new THREE.Vector3()).sub(middle), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), new THREE.Vector3(scale, scale, scale),
  ));
  border.setColorAt(0, colour);
  border.onBeforeRender = (gl) => {
    const dpr = gl.getPixelRatio();
    gl.getDrawingBufferSize(material.uniforms.uScreen!.value as THREE.Vector2);
    material.uniforms.uPx!.value = OUTLINE_PX * PARKED_BORDER * dpr;
  };
  border.frustumCulled = false;
  border.renderOrder = ORDER - 0.08;
  border.raycast = () => undefined;
  return border;
}

function useCommanderRig(hull: CommanderHull, foe: boolean): CommanderRig {
  const gl = useThree((s) => s.gl);
  const gltf = useLoader(GLTFLoader, COMMANDER_LIGHT_MODEL[hull], meshopt);
  const noise = useLoader(THREE.TextureLoader, ENGINE_FLAME_NOISE_URL);
  const built = useMemo<CommanderRig>(() => {
    const owned: { dispose: () => void }[] = [];
    const env = roomLight(gl);
    const scorch = { value: 0 };
    const model = gltf.scene.clone(true);
    model.updateMatrixWorld(true);
    const natural = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    const scale = shipScaleOnDeck({ width: natural.x, length: natural.z }), flameScale = scale / FLAME_SCALE;
    model.scale.multiplyScalar(scale);
    model.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      part.raycast = () => undefined;
      part.renderOrder = ORDER;
      const mat: unknown = part.material;
      if (mat instanceof THREE.MeshStandardMaterial) {
        const cloned = mat.clone();
        cloned.envMap = env;
        cloned.envMapIntensity = REFLECTION;
        scorchable(cloned, scorch);
        part.material = cloned;
        owned.push(cloned);
      }
    });
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const border = parkedBorder(gltf.scene, box, borderOf(hull, foe));
    owned.push(border.geometry, border.material);
    const size = new THREE.Vector3();
    box.getSize(size);
    const deckLift = -box.min.y + GEAR_CLEARANCE;
    const shadowSpan = Math.max(size.x, size.z) * 0.8;
    const tailY = (box.min.y + box.max.y) * 0.48;
    const tailZ = box.max.z + 0.02;

    const spec = HULL_FLAME[hull];
    noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
    const flames = new EngineFlameBatch(noise, { capacity: spec.nozzlesX.length, quality: 'standard' });
    flames.mesh.renderOrder = ORDER + 0.5;
    flames.mesh.visible = false;
    owned.push(flames.mesh.geometry, flames.mesh.material);

    // Ship GLB has nose along -Z and tail along +Z; rotate each nozzle 180° around Y so exhaust fires behind tail (+Z).
    const flipY = new THREE.Matrix4().makeRotationY(Math.PI);
    const flameMatrices = spec.nozzlesX.map((nx) =>
      new THREE.Matrix4().makeTranslation(nx * flameScale, tailY, tailZ).multiply(flipY),
    );

    const ship = new THREE.Group();
    ship.rotation.order = 'YXZ';
    ship.add(model, flames.mesh, border);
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
    return { group, ship, flames, flameMatrices, flameScale, scorch, shadow, shadowMaterial, deckLift, shadowSpan, owned };
  }, [gl, gltf, noise, hull, foe]);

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

  // A parked ship's engines are off: they burn only to roll, climb and brake.
  const effectiveThrottle = pose.reverseBurn ? Math.max(0.65, pose.throttle) : pose.throttle;
  const burn = !pose.gone && effectiveThrottle > 0.04;
  rig.flames.mesh.visible = burn;
  if (burn) {
    const spec = HULL_FLAME[hull];
    rig.flameMatrices.forEach((matrix, i) => {
      // A hurt ship comes in on what is left of its engines.
      if (i === 0 && rig.scorch.value > 0) return;
      rig.flames.set(i, {
        variant: pose.reverseBurn ? 'cryo' : spec.variant,
        matrix,
        length: (1.15 + 0.85 * effectiveThrottle) * rig.flameScale,
        nozzleRadius: spec.radius * rig.flameScale,
        throttle: effectiveThrottle,
        seed: spec.seed + i * 19,
      });
    });
    rig.flames.update(seconds);
  }
}

function CommanderOnPad({ pad, hull, away, hurt, foe }: { pad: SceneItem; hull: CommanderHull; away: boolean; hurt: boolean; foe: boolean }) {
  const rig = useCommanderRig(hull, foe);
  const fx = useRef<FxHandle>(null);
  const st = useRef<{ seenAway: boolean | null; clock: number; move: Move | null; touched: boolean; burned: boolean; hurt: boolean; smokeAt: number; landedAt: number }>({
    seenAway: null,
    clock: 0,
    move: null,
    touched: false,
    burned: false,
    hurt: false,
    smokeAt: 0,
    landedAt: 0,
  });

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const s = st.current;
    s.clock += dt;
    fx.current?.step(dt);
    // The server calls it whole as it lands: it comes down as it flew, and is patched up on the deck.
    if (away) s.hurt = hurt;
    const burnt = !s.hurt ? 0 : s.landedAt === 0 ? 1 : Math.max(0, 1 - (s.clock - s.landedAt) / PATCH_S);
    if (s.landedAt > 0 && burnt === 0) s.hurt = false;
    rig.scorch.value = burnt;
    if (burnt > 0.25 && rig.ship.visible && s.clock >= s.smokeAt) {
      s.smokeAt = s.clock + SMOKE_EVERY_S;
      const p = rig.ship.position;
      fx.current?.spawn(hurtMotes(p.x + HALF, p.z + HALF, p.y + 0.1, s.landedAt > 0));
    }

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
        s.landedAt = 0;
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
      if (sample.landed) { s.move = null; s.landedAt = s.clock; }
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
 * and glides back down, touches down, decelerates, and pivots on the turntable when the fleet returns. One that fell in
 * its battle (`hurt`) comes down burnt and smoking (owner 2026-12-29). If its model does not come, the pad stands empty.
 */
export function PadCommander({ pad, hull, away, hurt, foe = false }: { pad: SceneItem | null; hull: CommanderHull | null; away: boolean; hurt: boolean; foe?: boolean }) {
  if (!pad || !hull) return null;
  return <SkinAssetBoundary key={hull} fallback={null}><CommanderOnPad pad={pad} hull={hull} away={away} hurt={hurt} foe={foe} /></SkinAssetBoundary>;
}
