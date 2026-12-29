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
/** Hero flagship display scale on the 6×3 armored runway strip. */
const SHIP_SCALE = 1.14;
/** Landing-strut clearance above the armored deck plate. */
const GEAR_CLEARANCE = 0.14;

const COMMANDER_MODEL: Readonly<Record<CommanderHull, string>> = {
  AKINCI: '/assets/v2base/commander/commander_akinci.glb',
  HISAR: '/assets/v2base/commander/commander_hisar.glb',
  KILAVUZ: '/assets/v2base/commander/commander_kilavuz.glb',
};

/** Distinct premium Yarık volumetric flame recipe + multi-nozzle layout + hero deck accent per Commander hull (Cargo Rocket owns 'cryo'). */
const HULL_FLAME: Readonly<Record<CommanderHull, {
  variant: EngineFlameVariant;
  nozzlesX: readonly number[];
  radius: number;
  seed: number;
  accent: string;
}>> = {
  AKINCI: { variant: 'solar', nozzlesX: [-0.26, 0.26], radius: 0.16, seed: 11, accent: '#f5a623' },
  HISAR: { variant: 'siege', nozzlesX: [-0.42, -0.15, 0.15, 0.42], radius: 0.14, seed: 23, accent: '#38bdf8' },
  KILAVUZ: { variant: 'vacuum', nozzlesX: [-0.28, 0, 0.28], radius: 0.15, seed: 37, accent: '#a855f7' },
};

interface Move {
  kind: 'TAKEOFF' | 'LANDING';
  start: number;
}

interface CommanderRig {
  group: THREE.Group;
  ship: THREE.Group;
  flames: EngineFlameBatch;
  flameMatrices: THREE.Matrix4[];
  heroRing: THREE.Mesh;
  heroRingMaterial: THREE.ShaderMaterial;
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

    const spec = HULL_FLAME[hull];
    noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
    const flames = new EngineFlameBatch(noise, { capacity: spec.nozzlesX.length, quality: 'standard' });
    flames.mesh.renderOrder = ORDER + 0.5;
    flames.mesh.visible = false;
    owned.push(flames.mesh.geometry, flames.mesh.material);

    // Ship GLB has nose along -Z and tail along +Z; rotate each nozzle 180° around Y so exhaust fires behind tail (+Z).
    const flipY = new THREE.Matrix4().makeRotationY(Math.PI);
    const flameMatrices = spec.nozzlesX.map((nx) =>
      new THREE.Matrix4().makeTranslation(nx, tailY, tailZ).multiply(flipY),
    );

    const ship = new THREE.Group();
    ship.rotation.order = 'YXZ';
    ship.add(model, flames.mesh);
    ship.visible = false;

    // Crisp hard-edged rotating Hero docking holo-ring on the runway deck around the parked flagship.
    const heroRingMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(spec.accent) },
        uTime: { value: 0 },
        uAlpha: { value: 1 },
      },
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      vertexShader: /* glsl */`
        varying vec2 vP;
        void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor;
        uniform float uTime;
        uniform float uAlpha;
        varying vec2 vP;
        void main() {
          float r = length(vP);
          float a = atan(vP.y, vP.x) + uTime * 0.55;
          float w = max(fwidth(r), 0.01);
          float outer = 1.0 - smoothstep(0.022 - w, 0.022 + w, abs(r - 0.45));
          float arcs = step(0.16, mod(a / 1.5707963 + 8.0, 1.0));
          float inner = (1.0 - smoothstep(0.012 - w, 0.012 + w, abs(r - 0.37))) * step(0.55, mod((-a * 1.4) / 1.0471975 + 12.0, 1.0));
          float ticks = (1.0 - smoothstep(0.04 - w, 0.04 + w, abs(r - 0.48))) * step(0.95, abs(cos(a * 2.0)));
          float mask = max(max(outer * arcs, inner * 0.65), ticks);
          float alpha = mask * uAlpha * 0.9;
          if (alpha < 0.02) discard;
          gl_FragColor = vec4(uColor * 1.2, alpha);
        }`,
    });
    const heroRing = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), heroRingMaterial);
    heroRing.renderOrder = 2;
    heroRing.frustumCulled = false;
    heroRing.visible = false;
    owned.push(heroRingMaterial, heroRing.geometry);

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
    group.add(ship, heroRing, shadow);
    return { group, ship, flames, flameMatrices, heroRing, heroRingMaterial, shadow, shadowMaterial, deckLift, shadowSpan, owned };
  }, [gl, gltf, noise, hull]);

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

  // Show crisp Hero docking ring cleanly above the armored runway deck while grounded/parked, fading as the ship climbs out.
  const ringAlpha = pose.gone ? 0 : Math.max(0, 1 - pose.y / 2.2);
  rig.heroRing.visible = ringAlpha > 0.02;
  if (rig.heroRing.visible) {
    rig.heroRing.position.set(world.x, RUNWAY_DECK_Y + 0.26, world.z);
    rig.heroRing.scale.setScalar(rig.shadowSpan * 0.92);
    rig.heroRingMaterial.uniforms.uTime!.value = seconds;
    rig.heroRingMaterial.uniforms.uAlpha!.value = ringAlpha;
  }

  // Keep volumetric Yarık engines softly idling while parked so the Hero flagship reads alive and fueled.
  const idleThrottle = pose.landed ? 0.48 + 0.08 * Math.sin(seconds * 2.8) : 0;
  const effectiveThrottle = Math.max(idleThrottle, pose.reverseBurn ? Math.max(0.6, pose.throttle) : pose.throttle);
  const burn = !pose.gone && effectiveThrottle > 0.04;
  rig.flames.mesh.visible = burn;
  if (burn) {
    const spec = HULL_FLAME[hull];
    rig.flameMatrices.forEach((matrix, i) => {
      rig.flames.set(i, {
        variant: pose.reverseBurn ? 'cryo' : spec.variant,
        matrix,
        length: pose.landed ? 0.56 + 0.18 * effectiveThrottle : 0.72 + 1.55 * effectiveThrottle,
        nozzleRadius: spec.radius,
        throttle: effectiveThrottle,
        seed: spec.seed + i * 19,
      });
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
        rig.heroRing.visible = false;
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
        rig.heroRing.visible = false;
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
