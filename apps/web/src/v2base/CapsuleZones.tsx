import { useFrame, useLoader } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GRID, type CapsuleType } from '@astera/rules/base2d';
import type { SiegeZone } from '@astera/rules/siege2d';
import { battleZones } from './battleView.js';
import type { LiveRaid } from './liveRaid.js';

/**
 * BATTLE CAPSULE VFX (owner 2026-12-04, G7). Crisp instanced rings and particles per active `SiegeZone`,
 * ≤ 32 particles per zone (budget ≤ 200), zero soft round glow/halo.
 *
 * RAGE (Öfke) — VFX brief:
 * - In the world: a sharp red-violet power ring marks the boost radius while angled energy sparks climb through the field.
 * - Library: `capsule-rage-spark.png` (Synty POLYGON Sci-Fi Cyber City `textures--fx--sparkle.png`).
 * - Why: upward angular sparks read immediately as overdrive speed and damage without soft glowing blobs.
 *
 * MEND (Onarım Alanı) — VFX brief:
 * - In the world: a crisp green perimeter line surrounds rising diagnostic repair crosses drifting upward off ships.
 * - Library: `capsule-mend-cross.png` (Gabriel Aguiar Unique Magic Abilities Vol.2 URP `textures--t-cross01.png`).
 * - Why: unmistakable healing crosses inside a hard-edged ring tell the commander exactly who is being mended.
 *
 * PLASMA (Plazma Çarpması) — VFX brief:
 * - In the world: three vertical plasma bolts strike from orbit 0.4 s apart, each leaving a sharp ground spark burst.
 * - Library: `lightning-5x5.webp` (Gabriel Aguiar Unique AoE Magic Vol.1) and `impact-spark-3x3.webp` (Unique Projectiles Vol.1).
 * - Why: discrete sky-to-ground strikes match the three 180-damage ticks so each bolt is counted on sight.
 *
 * BLIGHT (Bozucu Bulut) — VFX brief:
 * - In the world: a sickly yellow-green line rings dense corrosive vapour churning low over defending hulls.
 * - Library: `sck-smoke-8x8.webp` (VSX Games Space Combat Kit `explosionsmokeanimated.png`).
 * - Why: low-hugging corrosive puffs distinguish an enemy debuff cloud from friendly vertical buffs at a glance.
 *
 * BREAKER (Kalkan Kırıcı) — VFX brief:
 * - In the world: an amber shock ring opens fractured crust cracks across the ground and kicks sharp amber shards upward.
 * - Library: `capsule-breaker-crack.png` (Gabriel Aguiar Unique Stylized Explosions Vol.1 `textures--groundcrack01.png`).
 * - Why: ground fracture lines immediately convey structural wall/gate damage rather than ship damage.
 */
const HALF = GRID.size / 2;
const MAX_ZONES = 16;
const RAGE_PER_ZONE = 32;
const MEND_PER_ZONE = 28;
const BLIGHT_PER_ZONE = 28;
const BREAKER_SHARDS_PER_ZONE = 24;

const RAGE_TEX = '/assets/vfx/library/capsule-rage-spark.png';
const MEND_TEX = '/assets/vfx/library/capsule-mend-cross.png';
const BLIGHT_TEX = '/assets/vfx/library/sck-smoke-8x8.webp';
const BREAKER_TEX = '/assets/vfx/library/capsule-breaker-crack.png';
const PLASMA_BOLT_TEX = '/assets/vfx/library/lightning-5x5.webp';
const PLASMA_FLASH_TEX = '/assets/vfx/library/impact-spark-3x3.webp';

const ZONE_COLOR: Readonly<Record<CapsuleType, THREE.Color>> = {
  RAGE: new THREE.Color('#e0367a'),
  MEND: new THREE.Color('#3ce67a'),
  PLASMA: new THREE.Color('#58d8ff'),
  BLIGHT: new THREE.Color('#a6d82a'),
  BREAKER: new THREE.Color('#f5a623'),
  SMOKE: new THREE.Color('#9aa7b4'),
  FIELD_MEND: new THREE.Color('#3ce67a'),
};

const M4 = new THREE.Matrix4();
const POS = new THREE.Vector3();
const QUAT = new THREE.Quaternion();
const SCALE = new THREE.Vector3();
/** Camera looks from (+1, +y, +1) toward origin: face billboards along that fixed isometric diagonal. */
/** Upright quads turned to the camera round the up axis (kept each frame: the camera turns square on to a field). */
const FACE_CAM = new THREE.Quaternion();
const FACE_YAW = new THREE.Euler();
const LOOKING = new THREE.Vector3();
const FLAT = new THREE.Quaternion();

/** Deterministic hash in [0, 1) for visual particle placement (client rendering only). */
function seed01(a: number, b: number): number {
  let x = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35);
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
  return ((x ^ (x >>> 12)) >>> 0) / 4294967296;
}

export function CapsuleZones({ live }: { live: LiveRaid }) {
  const rageMap = useLoader(THREE.TextureLoader, RAGE_TEX);
  const mendMap = useLoader(THREE.TextureLoader, MEND_TEX);
  const blightSrc = useLoader(THREE.TextureLoader, BLIGHT_TEX);
  const breakerMap = useLoader(THREE.TextureLoader, BREAKER_TEX);
  const boltSrc = useLoader(THREE.TextureLoader, PLASMA_BOLT_TEX);
  const flashSrc = useLoader(THREE.TextureLoader, PLASMA_FLASH_TEX);

  const textures = useMemo(() => {
    const blight = blightSrc.clone();
    blight.repeat.set(1 / 8, 1 / 8);
    blight.offset.set(2 / 8, 5 / 8);
    blight.needsUpdate = true;

    const bolt = boltSrc.clone();
    bolt.repeat.set(1 / 5, 1 / 5);
    bolt.offset.set(1 / 5, 3 / 5);
    bolt.needsUpdate = true;

    const flash = flashSrc.clone();
    flash.repeat.set(1 / 3, 1 / 3);
    flash.offset.set(1 / 3, 1 / 3);
    flash.needsUpdate = true;
    return { blight, bolt, flash };
  }, [blightSrc, boltSrc, flashSrc]);

  const geos = useMemo(() => ({
    ring: new THREE.RingGeometry(0.955, 1.0, 48).rotateX(-Math.PI / 2),
    groundQuad: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    particle: new THREE.PlaneGeometry(1, 1),
    shard: new THREE.OctahedronGeometry(0.14, 0),
    bolt: new THREE.PlaneGeometry(1.15, 13.5),
  }), []);

  const mats = useMemo(() => ({
    ring: new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, toneMapped: false, depthWrite: false }),
    rage: new THREE.MeshBasicMaterial({ map: rageMap, color: ZONE_COLOR.RAGE, transparent: true, alphaTest: 0.12, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    mend: new THREE.MeshBasicMaterial({ map: mendMap, color: ZONE_COLOR.MEND, transparent: true, alphaTest: 0.12, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    blight: new THREE.MeshBasicMaterial({ map: textures.blight, color: ZONE_COLOR.BLIGHT, transparent: true, opacity: 0.72, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    crack: new THREE.MeshBasicMaterial({ map: breakerMap, color: ZONE_COLOR.BREAKER, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    shard: new THREE.MeshBasicMaterial({ color: ZONE_COLOR.BREAKER, toneMapped: false }),
    bolt: new THREE.MeshBasicMaterial({ map: textures.bolt, color: ZONE_COLOR.PLASMA, transparent: true, alphaTest: 0.08, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    flash: new THREE.MeshBasicMaterial({ map: textures.flash, color: ZONE_COLOR.PLASMA, transparent: true, alphaTest: 0.08, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
  }), [rageMap, mendMap, breakerMap, textures]);

  useLayoutEffect(() => () => {
    for (const t of Object.values(textures)) t.dispose();
    for (const g of Object.values(geos)) g.dispose();
    for (const m of Object.values(mats)) m.dispose();
  }, [textures, geos, mats]);

  const ringsRef = useRef<THREE.InstancedMesh>(null);
  const rageRef = useRef<THREE.InstancedMesh>(null);
  const mendRef = useRef<THREE.InstancedMesh>(null);
  const blightRef = useRef<THREE.InstancedMesh>(null);
  const cracksRef = useRef<THREE.InstancedMesh>(null);
  const shardsRef = useRef<THREE.InstancedMesh>(null);
  const boltsRef = useRef<THREE.InstancedMesh>(null);
  const flashesRef = useRef<THREE.InstancedMesh>(null);

  useFrame(({ clock, camera }) => {
    camera.getWorldDirection(LOOKING);
    FACE_CAM.setFromEuler(FACE_YAW.set(0, Math.atan2(-LOOKING.x, -LOOKING.z), 0));
    const zones: readonly SiegeZone[] = battleZones(live);
    const tick = live.siege?.tick ?? 0;
    const t = clock.elapsedTime;

    let ringCount = 0;
    let rageCount = 0;
    let mendCount = 0;
    let blightCount = 0;
    let crackCount = 0;
    let shardCount = 0;
    let boltCount = 0;
    let flashCount = 0;

    // Cycle flipbook frames for live plasma bolt/flash textures
    const bFrame = Math.floor(t * 24) % 25;
    textures.bolt.offset.set((bFrame % 5) / 5, 1 - (Math.floor(bFrame / 5) + 1) / 5);
    const fFrame = Math.floor(t * 24) % 9;
    textures.flash.offset.set((fFrame % 3) / 3, 1 - (Math.floor(fFrame / 3) + 1) / 3);

    for (const z of zones) {
      const wx = z.x - HALF;
      const wz = z.y - HALF;

      if (ringCount < MAX_ZONES && ringsRef.current) {
        M4.compose(POS.set(wx, 0.05, wz), FLAT, SCALE.set(z.radius, 1, z.radius));
        ringsRef.current.setMatrixAt(ringCount, M4);
        ringsRef.current.setColorAt(ringCount, ZONE_COLOR[z.capsule]);
        ringCount++;
      }

      if (z.capsule === 'RAGE' && rageRef.current) {
        for (let i = 0; i < RAGE_PER_ZONE && rageCount < MAX_ZONES * RAGE_PER_ZONE; i++) {
          const ang = seed01(z.id * 97, i) * Math.PI * 2;
          const rad = Math.sqrt(seed01(z.id * 53, i + 7)) * (z.radius - 0.15);
          const phase = (t * 1.45 + seed01(z.id * 31, i + 19)) % 1;
          const sz = (0.36 + seed01(z.id * 17, i) * 0.28) * (1 - phase * 0.5);
          M4.compose(POS.set(wx + Math.cos(ang) * rad, 0.15 + phase * 2.1, wz + Math.sin(ang) * rad), FACE_CAM, SCALE.set(sz, sz * 1.3, 1));
          rageRef.current.setMatrixAt(rageCount++, M4);
        }
      } else if ((z.capsule === 'MEND' || z.capsule === 'FIELD_MEND') && mendRef.current) {
        for (let i = 0; i < MEND_PER_ZONE && mendCount < MAX_ZONES * MEND_PER_ZONE; i++) {
          const ang = seed01(z.id * 89, i) * Math.PI * 2;
          const rad = Math.sqrt(seed01(z.id * 43, i + 11)) * (z.radius - 0.2);
          const phase = (t * 0.85 + seed01(z.id * 29, i + 5)) % 1;
          const sz = (0.34 + seed01(z.id * 13, i) * 0.22) * (1 - phase * 0.35);
          M4.compose(POS.set(wx + Math.cos(ang) * rad, 0.2 + phase * 1.9, wz + Math.sin(ang) * rad), FACE_CAM, SCALE.set(sz, sz, 1));
          mendRef.current.setMatrixAt(mendCount++, M4);
        }
      } else if (z.capsule === 'BLIGHT' && blightRef.current) {
        for (let i = 0; i < BLIGHT_PER_ZONE && blightCount < MAX_ZONES * BLIGHT_PER_ZONE; i++) {
          const ang = seed01(z.id * 71, i) * Math.PI * 2 + t * 0.35;
          const rad = Math.sqrt(seed01(z.id * 37, i + 3)) * (z.radius - 0.25);
          const phase = (t * 0.55 + seed01(z.id * 23, i + 13)) % 1;
          const sz = 0.7 + phase * 0.55;
          M4.compose(POS.set(wx + Math.cos(ang) * rad, 0.12 + phase * 0.75, wz + Math.sin(ang) * rad), FACE_CAM, SCALE.set(sz, sz, 1));
          blightRef.current.setMatrixAt(blightCount++, M4);
        }
      } else if (z.capsule === 'BREAKER') {
        const age = Math.min(1, Math.max(0, (tick - z.startTick) / Math.max(1, z.endTick - z.startTick)));
        if (crackCount < MAX_ZONES && cracksRef.current) {
          const s = z.radius * 2;
          M4.compose(POS.set(wx, 0.03, wz), FLAT, SCALE.set(s, 1, s));
          cracksRef.current.setMatrixAt(crackCount++, M4);
        }
        if (shardsRef.current) {
          for (let i = 0; i < BREAKER_SHARDS_PER_ZONE && shardCount < MAX_ZONES * BREAKER_SHARDS_PER_ZONE; i++) {
            const ang = seed01(z.id * 61, i) * Math.PI * 2;
            const rad = (0.3 + seed01(z.id * 41, i + 2) * 0.7) * z.radius;
            const y = Math.max(0.06, 0.15 + age * 2.2 - age * age * 2.1);
            const sz = (0.65 + seed01(z.id * 19, i) * 0.7) * (1 - age * 0.6);
            QUAT.setFromEuler(new THREE.Euler(age * 4 + i, age * 3, 0));
            M4.compose(POS.set(wx + Math.cos(ang) * rad, y, wz + Math.sin(ang) * rad), QUAT, SCALE.set(sz, sz, sz));
            shardsRef.current.setMatrixAt(shardCount++, M4);
          }
        }
      } else if (z.capsule === 'PLASMA') {
        // Three vertical bolts 12 ticks (0.4 s) apart: each stays crisp for 8 ticks with a ground hit flash.
        for (let b = 0; b < 3; b++) {
          const boltAge = tick - (z.startTick + b * 12);
          if (boltAge < 0 || boltAge > 8) continue;
          const ox = (b - 1) * 0.35;
          const oz = (b % 2 === 0 ? -1 : 1) * 0.25;
          const fade = 1 - boltAge / 9;
          if (boltCount < MAX_ZONES * 3 && boltsRef.current) {
            M4.compose(POS.set(wx + ox, 6.75, wz + oz), FACE_CAM, SCALE.set(0.6 + fade * 0.7, 1, 1));
            boltsRef.current.setMatrixAt(boltCount++, M4);
          }
          if (flashCount < MAX_ZONES * 3 && flashesRef.current) {
            const fs = (1.6 + (1 - fade) * 1.4);
            M4.compose(POS.set(wx + ox, 0.08, wz + oz), FLAT, SCALE.set(fs, 1, fs));
            flashesRef.current.setMatrixAt(flashCount++, M4);
          }
        }
      }
    }

    const sync = (mesh: THREE.InstancedMesh | null, count: number, color = false) => {
      if (!mesh) return;
      mesh.count = count;
      mesh.visible = count > 0;
      if (count > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        if (color && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    };
    sync(ringsRef.current, ringCount, true);
    sync(rageRef.current, rageCount);
    sync(mendRef.current, mendCount);
    sync(blightRef.current, blightCount);
    sync(cracksRef.current, crackCount);
    sync(shardsRef.current, shardCount);
    sync(boltsRef.current, boltCount);
    sync(flashesRef.current, flashCount);
  });

  return (
    <>
      <instancedMesh ref={ringsRef} args={[geos.ring, mats.ring, MAX_ZONES]} count={0} renderOrder={2} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={cracksRef} args={[geos.groundQuad, mats.crack, MAX_ZONES]} count={0} renderOrder={1} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={rageRef} args={[geos.particle, mats.rage, MAX_ZONES * RAGE_PER_ZONE]} count={0} renderOrder={5} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={mendRef} args={[geos.particle, mats.mend, MAX_ZONES * MEND_PER_ZONE]} count={0} renderOrder={5} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={blightRef} args={[geos.particle, mats.blight, MAX_ZONES * BLIGHT_PER_ZONE]} count={0} renderOrder={5} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={shardsRef} args={[geos.shard, mats.shard, MAX_ZONES * BREAKER_SHARDS_PER_ZONE]} count={0} renderOrder={5} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={boltsRef} args={[geos.bolt, mats.bolt, MAX_ZONES * 3]} count={0} renderOrder={7} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={flashesRef} args={[geos.groundQuad, mats.flash, MAX_ZONES * 3]} count={0} renderOrder={6} frustumCulled={false} raycast={() => undefined} />
    </>
  );
}
