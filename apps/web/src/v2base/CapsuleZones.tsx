import { useFrame, useLoader } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GRID, type CapsuleType } from '@astera/rules/base2d';
import type { SiegeZone } from '@astera/rules/siege2d';
import { FIELD_ZONE_ID, battleSprites, battleZones, zoneBites, zoneLeft, type GunSpot } from './battleView.js';
import { DROP_S, SHIP_H } from './siegeFx.js';
import type { LiveRaid } from './liveRaid.js';

/**
 * BATTLE CAPSULE VFX (owner 2026-12-04, G7). Crisp instanced rings and particles per active `SiegeZone`,
 * ≤ 32 particles per zone, two per bitten hull or gun (≤ 64 drawn), zero soft round glow/halo.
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
 *
 * Faz 5 step 5.8b (owner 2026-12-16: "Oyuncuya geçen his sıfır"): the throw and the landing are `siegeFx` `dropOf`; here
 * every zone waits for its canister to land, opens, and counts its time down in ticks round its edge (they blink in the
 * last quarter: decision support, when to throw the next). The bite sits on what it touches (`zoneBites`): Rage's sparks
 * and the mends' crosses climb off my hulls inside, Blight's vapour clings to the enemy hulls and guns it slows.
 *
 * SMOKE (Duman) — VFX brief:
 * - In the world: thick grey smoke banks fill the zone low over the deck and churn slowly; what is inside is hard to see.
 * - Library: `synty-fog-cloud.webp` (Synty POLYGON fog card), covering, not added light; picked over `sck-smoke-8x8`
 *   (too thin at 350 px) and realistic-fire `smoke` (a soft blob).
 * - Why: the rule is "no sight across its edge"; a wall of matter says it before any text.
 */
const HALF = GRID.size / 2;
const MAX_ZONES = 16;
const RAGE_PER_ZONE = 16;
const MEND_PER_ZONE = 14;
const BLIGHT_PER_ZONE = 28;
const BREAKER_SHARDS_PER_ZONE = 24;
const SMOKE_PER_ZONE = 16;
/** Ticks round a zone's edge: its time left. */
const TICKS = 32;
/** Hulls and guns a zone can bite at once, drawn. */
const MAX_BITES = 64;
const TICK_RATE = 30;

const RAGE_TEX = '/assets/vfx/library/capsule-rage-spark.png';
const MEND_TEX = '/assets/vfx/library/capsule-mend-cross.png';
const BLIGHT_TEX = '/assets/vfx/library/sck-smoke-8x8.webp';
const BREAKER_TEX = '/assets/vfx/library/capsule-breaker-crack.png';
const PLASMA_BOLT_TEX = '/assets/vfx/library/lightning-5x5.webp';
const PLASMA_FLASH_TEX = '/assets/vfx/library/impact-spark-3x3.webp';
const SMOKE_TEX = '/assets/vfx/library/synty-fog-cloud.webp';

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
const TURN = new THREE.Euler();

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
  const smokeMap = useLoader(THREE.TextureLoader, SMOKE_TEX);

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
    tick: new THREE.PlaneGeometry(0.13, 0.4).rotateX(-Math.PI / 2),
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
    smoke: new THREE.MeshBasicMaterial({ map: smokeMap, color: '#8a929c', transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide }),
    tick: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, depthWrite: false }),
  }), [rageMap, mendMap, breakerMap, smokeMap, textures]);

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
  const smokeRef = useRef<THREE.InstancedMesh>(null);
  const ticksRef = useRef<THREE.InstancedMesh>(null);

  useFrame(({ clock, camera }) => {
    camera.getWorldDirection(LOOKING);
    FACE_CAM.setFromEuler(FACE_YAW.set(0, Math.atan2(-LOOKING.x, -LOOKING.z), 0));
    const b = live.battle;
    const zones: readonly SiegeZone[] = battleZones(live);
    // A field zone counts the field's ticks, a siege zone the siege's.
    const tickOf = (z: SiegeZone): number => (z.id >= FIELD_ZONE_ID ? b?.field.tick ?? 0 : b?.siege.tick ?? 0);
    const t = clock.elapsedTime;

    let ringCount = 0;
    let tickCount = 0;
    let rageCount = 0;
    let mendCount = 0;
    let blightCount = 0;
    let crackCount = 0;
    let shardCount = 0;
    let boltCount = 0;
    let flashCount = 0;
    let smokeCount = 0;

    // Cycle flipbook frames for live plasma bolt/flash textures
    const bFrame = Math.floor(t * 24) % 25;
    textures.bolt.offset.set((bFrame % 5) / 5, 1 - (Math.floor(bFrame / 5) + 1) / 5);
    const fFrame = Math.floor(t * 24) % 9;
    textures.flash.offset.set((fFrame % 3) / 3, 1 - (Math.floor(fFrame / 3) + 1) / 3);

    const open: SiegeZone[] = [];
    for (const z of zones) {
      const tick = tickOf(z);
      // Seconds since the canister landed (Plasma has none: its first bolt strikes on the throw).
      const landed = (tick - z.startTick) / TICK_RATE - (z.capsule === 'PLASMA' ? 0 : DROP_S);
      if (landed < 0) continue;
      open.push(z);
      const wx = z.x - HALF;
      const wz = z.y - HALF;
      const opening = Math.min(1, 0.45 + (landed / 0.18) * 0.55);
      const left = zoneLeft(z, tick);
      const lasting = z.endTick - z.startTick >= 2 * TICK_RATE;

      if (ringCount < MAX_ZONES && ringsRef.current) {
        const r = z.radius * opening;
        M4.compose(POS.set(wx, 0.05, wz), FLAT, SCALE.set(r, 1, r));
        ringsRef.current.setMatrixAt(ringCount, M4);
        ringsRef.current.setColorAt(ringCount, ZONE_COLOR[z.capsule]);
        ringCount++;
      }
      // Its time left, in ticks round the edge, spent clockwise from the top; the last quarter blinks.
      if (lasting && ticksRef.current && !(left < 0.25 && Math.floor(t * 4) % 2 === 1)) {
        const lit = Math.ceil(left * TICKS);
        const r = z.radius * opening + 0.28;
        for (let i = 0; i < lit && tickCount < MAX_ZONES * TICKS; i++) {
          const a = -Math.PI / 2 + (i / TICKS) * Math.PI * 2;
          QUAT.setFromEuler(TURN.set(0, Math.PI / 2 - a, 0));
          M4.compose(POS.set(wx + Math.cos(a) * r, 0.06, wz + Math.sin(a) * r), QUAT, SCALE.set(1, 1, 1));
          ticksRef.current.setMatrixAt(tickCount, M4);
          ticksRef.current.setColorAt(tickCount, ZONE_COLOR[z.capsule]);
          tickCount++;
        }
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
      } else if (z.capsule === 'SMOKE' && smokeRef.current) {
        // Banks that roll in over the first half second and thin out over the last.
        const grow = Math.min(1, 0.35 + landed / 0.5) * Math.min(1, 0.3 + left * 8);
        for (let i = 0; i < SMOKE_PER_ZONE && smokeCount < MAX_ZONES * SMOKE_PER_ZONE; i++) {
          const ang = seed01(z.id * 67, i) * Math.PI * 2 + t * (0.08 + seed01(z.id, i) * 0.06);
          const rad = Math.sqrt(seed01(z.id * 47, i + 5)) * (z.radius - 0.6) * grow;
          const sz = (1.9 + seed01(z.id * 11, i) * 1.1) * grow;
          const h = 0.5 + seed01(z.id * 7, i) * 1.1 + Math.sin(t * 0.7 + i) * 0.12;
          M4.compose(POS.set(wx + Math.cos(ang) * rad, h, wz + Math.sin(ang) * rad), FACE_CAM, SCALE.set(sz, sz * 0.8, 1));
          smokeRef.current.setMatrixAt(smokeCount++, M4);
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
            QUAT.setFromEuler(TURN.set(age * 4 + i, age * 3, 0));
            M4.compose(POS.set(wx + Math.cos(ang) * rad, y, wz + Math.sin(ang) * rad), QUAT, SCALE.set(sz, sz, sz));
            shardsRef.current.setMatrixAt(shardCount++, M4);
          }
        }
      } else if (z.capsule === 'PLASMA') {
        // Three vertical bolts 12 ticks (0.4 s) apart: each stays crisp for 8 ticks with a ground hit flash.
        for (let k = 0; k < 3; k++) {
          const boltAge = tick - (z.startTick + k * 12);
          if (boltAge < 0 || boltAge > 8) continue;
          const ox = (k - 1) * 0.35;
          const oz = (k % 2 === 0 ? -1 : 1) * 0.25;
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

    // The bite, on what each zone touches: sparks and crosses climb off my hulls, vapour clings to theirs and to the guns.
    const guns: GunSpot[] = b?.phase === 'SIEGE' ? b.siege.buildings.filter((g) => g.alive && g.isDefense) : [];
    const bites = open.length > 0 ? zoneBites(open, battleSprites(live), guns).slice(0, MAX_BITES) : [];
    bites.forEach((bite, n) => {
      const bx = bite.x - HALF, bz = bite.y - HALF;
      const base = bite.idx === undefined ? 1.2 : SHIP_H - 0.2;
      for (let k = 0; k < 2; k++) {
        const phase = (t * (bite.capsule === 'BLIGHT' ? 0.7 : 1.3) + k * 0.5 + seed01(n, k) * 0.3) % 1;
        const side = (k === 0 ? -1 : 1) * 0.35;
        if (bite.capsule === 'RAGE' && rageRef.current) {
          M4.compose(POS.set(bx + side, base + phase * 1.3, bz - side), FACE_CAM, SCALE.set(0.42 * (1 - phase * 0.4), 0.55 * (1 - phase * 0.4), 1));
          rageRef.current.setMatrixAt(rageCount++, M4);
        } else if ((bite.capsule === 'MEND' || bite.capsule === 'FIELD_MEND') && mendRef.current && k === 0) {
          M4.compose(POS.set(bx, base + phase * 1.2, bz), FACE_CAM, SCALE.set(0.42, 0.42, 1));
          mendRef.current.setMatrixAt(mendCount++, M4);
        } else if (bite.capsule === 'BLIGHT' && blightRef.current) {
          const sz = 0.55 + phase * 0.4;
          M4.compose(POS.set(bx + side, base + phase * 0.35, bz + side * 0.5), FACE_CAM, SCALE.set(sz, sz, 1));
          blightRef.current.setMatrixAt(blightCount++, M4);
        }
      }
    });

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
    sync(ticksRef.current, tickCount, true);
    sync(rageRef.current, rageCount);
    sync(mendRef.current, mendCount);
    sync(blightRef.current, blightCount);
    sync(smokeRef.current, smokeCount);
    sync(cracksRef.current, crackCount);
    sync(shardsRef.current, shardCount);
    sync(boltsRef.current, boltCount);
    sync(flashesRef.current, flashCount);
  });

  const BITES = MAX_BITES * 2;
  return (
    <>
      <instancedMesh ref={ringsRef} args={[geos.ring, mats.ring, MAX_ZONES]} count={0} renderOrder={2} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={ticksRef} args={[geos.tick, mats.tick, MAX_ZONES * TICKS]} count={0} renderOrder={2} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={cracksRef} args={[geos.groundQuad, mats.crack, MAX_ZONES]} count={0} renderOrder={1} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={rageRef} args={[geos.particle, mats.rage, MAX_ZONES * RAGE_PER_ZONE + BITES]} count={0} renderOrder={5} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={mendRef} args={[geos.particle, mats.mend, MAX_ZONES * MEND_PER_ZONE + BITES]} count={0} renderOrder={5} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={blightRef} args={[geos.particle, mats.blight, MAX_ZONES * BLIGHT_PER_ZONE + BITES]} count={0} renderOrder={5} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={smokeRef} args={[geos.particle, mats.smoke, MAX_ZONES * SMOKE_PER_ZONE]} count={0} renderOrder={6} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={shardsRef} args={[geos.shard, mats.shard, MAX_ZONES * BREAKER_SHARDS_PER_ZONE]} count={0} renderOrder={5} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={boltsRef} args={[geos.bolt, mats.bolt, MAX_ZONES * 3]} count={0} renderOrder={7} frustumCulled={false} raycast={() => undefined} />
      <instancedMesh ref={flashesRef} args={[geos.groundQuad, mats.flash, MAX_ZONES * 3]} count={0} renderOrder={6} frustumCulled={false} raycast={() => undefined} />
    </>
  );
}
