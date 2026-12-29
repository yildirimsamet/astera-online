import { useLoader, useThree } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GRID, type CommanderHull } from '@astera/rules/base2d';
import { configureOpaqueTransparentBody } from '../galaxy/model.js';
import { ENGINE_FLAME_NOISE_URL, EngineFlameBatch, type EngineFlameVariant } from '../vfx/engineFlames.js';
import { bakeLight, bakeSky } from './bakedLight.js';
import { DROP_FROM, type FleetHandle } from './Fleet.js';
import { Banking, bakeHull, hullMatrix } from './hullModel.js';
import { ORDER, OUTLINE_VERTEX } from './Hulls.js';
import { uploadFirst } from './instanceUpload.js';
import { OUTLINE_FRAGMENT } from './outlineShader.js';
import { SHIP_H } from './siegeFx.js';
import {
  BARRED,
  COMMANDER_LOOK,
  COMMANDER_OUTLINE,
  HULL_METAL,
  MARK_SIZE,
  OUTLINE_PX,
  TEAM_MARK,
  TEAM_SHAPE,
  bobOf,
  cloakMaterial,
  cloakTint,
  flashOf,
  hullTint,
  knockOf,
} from './shipLook.js';
import { meshopt } from './useKitMesh.js';

const HALF = GRID.size / 2;
/** At most 2 Commanders per hull in one battle (attacker + defender). */
const MAX_PER_HULL = 4;
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const MARK_ORDER = ORDER + 0.55;

const COMMANDER_BATTLE_MODEL: Readonly<Record<CommanderHull, string>> = {
  AKINCI: '/assets/v2base/commander/commander_akinci.glb',
  HISAR: '/assets/v2base/commander/commander_hisar.glb',
  KILAVUZ: '/assets/v2base/commander/commander_kilavuz.glb',
};

/** Distinct premium Yarık volumetric EngineFlameBatch recipe + normalized stern nozzles per Commander hull (Cargo Rocket owns 'cryo'). */
const COMMANDER_BATTLE_FLAME: Readonly<Record<CommanderHull, {
  variant: EngineFlameVariant;
  nozzlesX: readonly number[];
  back: number;
  radius: number;
  length: number;
  seed: number;
}>> = {
  AKINCI: { variant: 'solar', nozzlesX: [-0.14, 0.14], back: 0.44, radius: 0.056, length: 0.46, seed: 11 },
  HISAR: { variant: 'siege', nozzlesX: [-0.21, -0.075, 0.075, 0.21], back: 0.46, radius: 0.048, length: 0.42, seed: 23 },
  KILAVUZ: { variant: 'vacuum', nozzlesX: [-0.15, 0, 0.15], back: 0.45, radius: 0.052, length: 0.44, seed: 37 },
};

const MAX_BATTLE_FLAMES = MAX_PER_HULL * 3 * 4;

const HERO_RING_VERTEX = /* glsl */`
  varying vec2 vP;
  varying vec3 vInk;
  void main() {
    vP = position.xz;
    #ifdef USE_INSTANCING_COLOR
      vInk = instanceColor;
    #else
      vInk = vec3(1.0);
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }`;

const HERO_RING_FRAGMENT = /* glsl */`
  uniform float uTime;
  varying vec2 vP;
  varying vec3 vInk;
  void main() {
    float r = length(vP);
    float a = atan(vP.y, vP.x) + uTime * 0.65;
    float w = max(fwidth(r), 0.012);
    // Crisp segmented 3-arc Hero command reticle + 4 outer tactical brackets (zero soft bloom/blur)
    float outer = (1.0 - smoothstep(0.026 - w, 0.026 + w, abs(r - 0.45))) * step(0.16, mod(a / 2.0943951 + 8.0, 1.0));
    float inner = (1.0 - smoothstep(0.014 - w, 0.014 + w, abs(r - 0.36))) * step(0.50, mod((-a * 1.3) / 1.0471975 + 12.0, 1.0));
    float ticks = (1.0 - smoothstep(0.045 - w, 0.045 + w, abs(r - 0.48))) * step(0.94, abs(cos(a * 2.0)));
    float mask = max(max(outer, inner * 0.7), ticks);
    if (mask < 0.04) discard;
    gl_FragColor = vec4(vInk * 1.15, mask * 0.92);
  }`;

const MARK_VERTEX = /* glsl */`
  uniform vec2 uScreen;
  uniform float uTiles;
  uniform vec2 uPx;
  attribute float aReach;
  varying vec2 vUv;
  varying vec3 vInk;
  varying float vDiamond;
  void main() {
    vUv = position.xy * 2.0;
    vDiamond = step(1.001, aReach);
    #ifdef USE_INSTANCING_COLOR
      vInk = instanceColor;
    #else
      vInk = vec3(1.0);
    #endif
    vec4 clip = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    float perTile = projectionMatrix[1][1] * 0.5 * uScreen.y / clip.w;
    float px = clamp(uTiles * perTile, uPx.x, uPx.y);
    clip.xy += position.xy * px * aReach * 2.0 / uScreen * clip.w;
    gl_Position = clip;
  }`;

/** Crisp 4-point Hero Command Star crest floating over each Commander Flagship. */
const MARK_FRAGMENT = /* glsl */`
  varying vec2 vUv;
  varying vec3 vInk;
  varying float vDiamond;
  void main() {
    vec2 p = abs(vUv);
    // Crisp 4-point star silhouette (attacker: golden-edged star, defender: rotated crimson-gold diamond star)
    float star = pow(p.x, 0.62) + pow(p.y, 0.62);
    float shape = mix(star, p.x + p.y, vDiamond * 0.35);
    float edge = max(fwidth(shape), 0.04);
    float outer = 1.0 - smoothstep(0.98 - edge, 0.98, shape);
    if (outer < 0.02) discard;
    float core = 1.0 - smoothstep(0.68 - edge, 0.68, shape);
    vec3 rim = vec3(0.04, 0.05, 0.08);
    gl_FragColor = vec4(mix(rim, vInk, core), outer);
  }`;

interface HullSlot {
  body: THREE.InstancedMesh;
  rim: THREE.InstancedMesh;
  cloak: THREE.InstancedMesh;
}

function CommanderHullsLoaded({ ref, commanders, lift, scale, largest }: {
  ref: Ref<FleetHandle>;
  commanders: readonly CommanderHull[];
  lift: number;
  scale: number;
  largest: number;
}) {
  const urls = useMemo(() => commanders.map((h) => COMMANDER_BATTLE_MODEL[h]), [commanders]);
  const gltfs = useLoader(GLTFLoader, urls, meshopt);
  const noise = useLoader(THREE.TextureLoader, ENGINE_FLAME_NOISE_URL);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const dpr = useThree((s) => s.viewport.dpr);

  const built = useMemo(() => {
    const root = new THREE.Group();
    const owned: { dispose: () => void }[] = [];
    const screen = new THREE.Vector2(1, 1);
    const px = { value: OUTLINE_PX * 1.45 };
    const markPx = { value: new THREE.Vector2(MARK_SIZE.min * 2.1, MARK_SIZE.max * 1.85) };

    const rimMaterial = new THREE.ShaderMaterial({
      vertexShader: OUTLINE_VERTEX,
      fragmentShader: OUTLINE_FRAGMENT,
      uniforms: { uScreen: { value: screen }, uPx: px, uNearer: { value: 0 } },
      transparent: true,
      depthWrite: true,
      side: THREE.BackSide,
      toneMapped: false,
    });
    const cloakTime = { value: 0 };
    const cloak = cloakMaterial(cloakTime);
    const ringTime = { value: 0 };
    const ringMaterial = new THREE.ShaderMaterial({
      vertexShader: HERO_RING_VERTEX,
      fragmentShader: HERO_RING_FRAGMENT,
      uniforms: { uTime: ringTime },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const markMaterial = new THREE.ShaderMaterial({
      vertexShader: MARK_VERTEX,
      fragmentShader: MARK_FRAGMENT,
      uniforms: { uScreen: { value: screen }, uTiles: { value: MARK_SIZE.tiles * 1.9 }, uPx: markPx },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    });

    const maxMarks = MAX_PER_HULL * commanders.length;
    const ringGeometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const rings = new THREE.InstancedMesh(ringGeometry, ringMaterial, maxMarks);
    rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    rings.setColorAt(0, new THREE.Color('#ffbe55'));
    rings.count = 0;
    rings.frustumCulled = false;
    rings.renderOrder = 2;
    rings.raycast = () => undefined;
    root.add(rings);

    const markGeometry = new THREE.PlaneGeometry(1, 1);
    const reach = new THREE.InstancedBufferAttribute(new Float32Array(maxMarks).fill(1), 1).setUsage(THREE.DynamicDrawUsage);
    markGeometry.setAttribute('aReach', reach);
    const marks = new THREE.InstancedMesh(markGeometry, markMaterial, maxMarks);
    marks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    marks.setColorAt(0, new THREE.Color(TEAM_MARK.ATTACK));
    marks.count = 0;
    marks.frustumCulled = false;
    marks.renderOrder = MARK_ORDER;
    marks.raycast = () => undefined;
    root.add(marks);

    noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
    const flames = new EngineFlameBatch(noise, { capacity: MAX_BATTLE_FLAMES, quality: 'standard' });
    flames.mesh.renderOrder = ORDER + 0.55;
    flames.mesh.visible = false;
    root.add(flames.mesh);

    owned.push(rimMaterial, ringMaterial, ringGeometry, markMaterial, cloak, marks.geometry, flames.mesh.geometry, flames.mesh.material);

    const sky = bakeLight(gl, bakeSky);
    owned.push(sky);

    const hulls = new Map<CommanderHull, HullSlot>();
    commanders.forEach((hull, i) => {
      const gltf = gltfs[i];
      if (!gltf) return;
      // Polished Commander Ship GLBs face -Z with +Y up; facing '-z' aligns nose onto canonical +Z.
      const { geometry, material } = bakeHull(gltf.scene, '-z');
      const skin = material.clone();
      if (skin instanceof THREE.MeshStandardMaterial) {
        skin.envMap = sky;
        skin.envMapIntensity = HULL_METAL.sky * 0.78;
        if (skin.emissiveMap) {
          skin.emissive = new THREE.Color('#ffffff');
          skin.emissiveIntensity = 1.65;
        } else {
          skin.emissiveMap = skin.map;
          skin.emissive = new THREE.Color().setScalar(HULL_METAL.selfLit * 1.2);
        }
      }
      configureOpaqueTransparentBody(skin);
      const make = (m: THREE.Material, order: number) => {
        const mesh = new THREE.InstancedMesh(geometry, m, MAX_PER_HULL);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.setColorAt(0, new THREE.Color(1, 1, 1));
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.renderOrder = order;
        mesh.raycast = () => undefined;
        root.add(mesh);
        return mesh;
      };
      hulls.set(hull, {
        rim: make(rimMaterial, ORDER - 0.08),
        body: make(skin, ORDER + 0.02),
        cloak: make(cloak, ORDER + 0.12),
      });
      owned.push(geometry, skin);
    });

    return { root, hulls, owned, screen, px, markPx, rings, ringTime, marks, reach, cloakTime, flames };
  }, [gltfs, gl, commanders, noise]);

  useLayoutEffect(() => {
    built.screen.set(size.width * dpr, size.height * dpr);
    built.px.value = OUTLINE_PX * 1.45 * dpr;
    built.markPx.value.set(MARK_SIZE.min * 2.1 * dpr, MARK_SIZE.max * 1.85 * dpr);
  }, [built, size, dpr]);

  useLayoutEffect(() => () => {
    for (const o of built.owned) o.dispose();
  }, [built]);

  const banking = useMemo(() => new Banking(), []);
  const state = useMemo(() => ({
    last: Number.NaN,
    matrix: new THREE.Matrix4(),
    mark: new THREE.Matrix4(),
    ring: new THREE.Matrix4(),
    nozzle: new THREE.Matrix4(),
    nozzlePos: new THREE.Vector3(),
    nozzleRot: new THREE.Quaternion(),
    nozzleScale: new THREE.Vector3(1, 1, 1),
    upAxis: new THREE.Vector3(0, 1, 0),
    counts: new Map<CommanderHull, number>(),
    health: new Map<number, number>(),
    hitAt: new Map<number, number>(),
    tone: { ATTACK: new THREE.Color('#ffd166'), DEFENSE: new THREE.Color(TEAM_MARK.DEFENSE) },
    ringTone: {
      ATTACK: {
        AKINCI: new THREE.Color('#ffbe55'),
        HISAR: new THREE.Color('#56d8ff'),
        KILAVUZ: new THREE.Color('#c084fc'),
      },
      DEFENSE: new THREE.Color('#ff6b81'),
    },
    outline: {
      AKINCI: new THREE.Color(COMMANDER_OUTLINE.AKINCI),
      HISAR: new THREE.Color(COMMANDER_OUTLINE.HISAR),
      KILAVUZ: new THREE.Color(COMMANDER_OUTLINE.KILAVUZ),
    },
  }), []);

  useImperativeHandle(ref, () => ({
    draw: (units, headings, seconds) => {
      const dt = Number.isNaN(state.last) ? 0 : Math.max(0, Math.min(0.25, seconds - state.last));
      state.last = seconds;
      built.cloakTime.value = seconds;
      built.ringTime.value = seconds;
      state.counts.clear();
      let marked = 0;
      let ringed = 0;
      let flameIdx = 0;
      const alive = new Set<number>();

      for (const u of units) {
        const hullId = u.commander;
        if (!hullId) continue;
        const slot = built.hulls.get(hullId);
        if (!slot) continue;
        const i = state.counts.get(hullId) ?? 0;
        if (i >= MAX_PER_HULL) continue;
        state.counts.set(hullId, i + 1);
        alive.add(u.idx);

        const lean = banking.lean(u.idx, headings.yaw(u.idx), dt);
        const yaw = headings.yaw(u.idx) + (u.spin ?? 0);
        const height = (u.h ?? lift + bobOf(u.idx, seconds) * scale) + (u.fall ?? 0) * DROP_FROM;
        const before = state.health.get(u.idx);
        if (before !== undefined && u.health < before - 1e-6) state.hitAt.set(u.idx, seconds);
        state.health.set(u.idx, u.health);
        const since = seconds - (state.hitAt.get(u.idx) ?? -1);
        const flash = flashOf(since);
        const knock = knockOf(since) * scale;
        const span = Math.min(COMMANDER_LOOK[hullId] * scale, largest);

        hullMatrix(
          state.matrix,
          u.x - HALF + Math.cos(yaw) * knock,
          height,
          u.y - HALF - Math.sin(yaw) * knock,
          yaw,
          span,
          u.pitch ?? 0,
          lean,
        );
        slot.cloak.setMatrixAt(i, u.faded ? state.matrix : HIDDEN);
        slot.cloak.setColorAt(i, cloakTint(u.team));
        slot.body.setMatrixAt(i, u.faded ? HIDDEN : state.matrix);
        slot.rim.setMatrixAt(i, u.faded ? HIDDEN : state.matrix);
        slot.body.setColorAt(i, u.barred ? BARRED.hull : hullTint(u.team, flash, 1));
        slot.rim.setColorAt(i, u.barred ? BARRED.rim : state.outline[hullId]);

        if (!u.faded && ringed < built.rings.instanceMatrix.count) {
          const ringRadius = span * 0.88;
          state.ring.makeScale(ringRadius, 1, ringRadius).setPosition(u.x - HALF, Math.max(0.08, height - 0.55), u.y - HALF);
          built.rings.setMatrixAt(ringed, state.ring);
          built.rings.setColorAt(ringed, u.team === 'ATTACK' ? state.ringTone.ATTACK[hullId] : state.ringTone.DEFENSE);
          ringed++;
        }

        if (!u.faded && marked < built.marks.instanceMatrix.count) {
          built.marks.setMatrixAt(marked, state.mark.makeTranslation(u.x - HALF, height + span * 0.52, u.y - HALF));
          built.marks.setColorAt(marked, state.tone[u.team]);
          built.reach.setX(marked, TEAM_SHAPE[u.team].reach);
          marked++;
        }

        // Volumetric Yarık EngineFlameBatch plumes straight from the flagship's multi-nozzle stern
        if (!u.faded) {
          const fSpec = COMMANDER_BATTLE_FLAME[hullId];
          const fx = Math.sin(yaw);
          const fy = Math.cos(yaw);
          state.nozzleRot.setFromAxisAngle(state.upAxis, yaw);
          for (let ni = 0; ni < fSpec.nozzlesX.length && flameIdx < MAX_BATTLE_FLAMES; ni++) {
            const side = fSpec.nozzlesX[ni]!;
            state.nozzlePos.set(
              u.x - HALF - fx * fSpec.back * span + fy * side * span,
              height - 0.04 * span,
              u.y - HALF - fy * fSpec.back * span - fx * side * span,
            );
            state.nozzle.compose(state.nozzlePos, state.nozzleRot, state.nozzleScale);
            const throttle = u.charged ? 1.0 : 0.82 + 0.08 * Math.sin(seconds * 5.0 + ni * 1.9);
            built.flames.set(flameIdx, {
              variant: fSpec.variant,
              matrix: state.nozzle,
              length: fSpec.length * span * (u.charged ? 1.35 : 1),
              nozzleRadius: fSpec.radius * span,
              throttle,
              seed: fSpec.seed + u.idx * 7 + ni * 17,
            });
            flameIdx++;
          }
        }
      }

      built.flames.mesh.count = flameIdx;
      built.flames.mesh.visible = flameIdx > 0;
      if (flameIdx > 0) built.flames.update(seconds);

      built.rings.count = ringed;
      built.rings.visible = ringed > 0;
      uploadFirst(built.rings.instanceMatrix, ringed);
      if (built.rings.instanceColor) uploadFirst(built.rings.instanceColor, ringed);

      built.marks.count = marked;
      uploadFirst(built.reach, marked);
      uploadFirst(built.marks.instanceMatrix, marked);
      if (built.marks.instanceColor) uploadFirst(built.marks.instanceColor, marked);
      banking.keep(alive);
      for (const idx of state.health.keys()) {
        if (!alive.has(idx)) {
          state.health.delete(idx);
          state.hitAt.delete(idx);
        }
      }
      for (const [hullId, slot] of built.hulls) {
        const n = state.counts.get(hullId) ?? 0;
        for (const mesh of [slot.body, slot.rim, slot.cloak]) {
          mesh.count = n;
          mesh.visible = n > 0;
          uploadFirst(mesh.instanceMatrix, n);
          if (mesh.instanceColor) uploadFirst(mesh.instanceColor, n);
        }
      }
    },
  }), [built, banking, state, lift, scale, largest]);

  return <primitive object={built.root} />;
}

/**
 * LIVE BATTLE 3D COMMANDER SHIPS (owner 2026-12-28):
 * Renders Akıncı, Hisar, and Kılavuz with their dedicated polished 3D GLBs in Meydan & Kuşatma.
 * Downloads zero bytes in battles without Commanders (KM 1–3).
 */
export function CommanderHulls({ ref, commanders, lift = SHIP_H, scale = 1, largest = Infinity }: {
  ref: Ref<FleetHandle>;
  commanders: readonly CommanderHull[];
  lift?: number;
  scale?: number;
  largest?: number;
}) {
  if (commanders.length === 0) return null;
  return <CommanderHullsLoaded ref={ref} commanders={commanders} lift={lift} scale={scale} largest={largest} />;
}
