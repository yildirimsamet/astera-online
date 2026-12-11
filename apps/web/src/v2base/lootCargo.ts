import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { StoredResource } from '@astera/rules/base2d';
import type { Mote } from './siegeFx.js';

/**
 * THE LOOT, AS CARGO (owner 2026-12-06: "the resources flying to the capsule are ugly, simple, cheap"; 2026-12-07: nearly
 * invisible on a phone at the battle zoom; and the hatch-to-chunk bars "cut across the whole base", so no bars at all). VFX brief:
 *  - What happens: a storage is breached and 2 to 8 big chunks of its ore (1.4 tiles) burst out of it and tumble up; then each
 *    is lobbed on a slight arc to the rocket's hatch, faster and faster, a short tapered streak of its ore's colour (1.0 to 1.4
 *    tiles) streaming behind it like a thrown ember; at the hatch a small spark snaps, the ring flashes the ore's colour for
 *    0.25 s and a "+1,2K" rises over the rocket.
 *  - Library: chunks procedural low-poly meshes lit by the hulls' sky envMap (alloy = dark rock with hot orange veins, crystal =
 *    blue shards, deuterium = dark rock with acid-green veins, as in the status bar). Streak: the `COMET` frame of `siege-fx.webp`
 *    (a ragged-tailed comet), lying ALONG the chunk's way, never longer than 1.4 tiles. Landing: the sheet's `SPARK`.
 *  - Why: a solid, lit chunk thrown home with a comet tail reads as plunder in flight and says where it is going, with nothing
 *    drawn across the base; the spark and the number say it arrived and how much.
 * The motion (`chunkAt`), the streak (`trailOf`, `trailAlpha`) and the shapes (`chunkGeometry`) are pure; `LootChunks.tsx` draws them.
 */
export const CHUNK_POOL = 48;
/** The burst: 0.32 s up and out, then 0.70 s of lob. */
export const POP_S = 0.32;
export const PULL_S = 0.7;
export const FLIGHT_S = POP_S + PULL_S;
/** The chunks of one hit leave this far apart. */
export const STAGGER_S = 0.06;
/** The hatch ring stays in the ore's colour this long after a landing. */
export const FLASH_S = 0.25;
/** A chunk leaves the storage top this high. */
export const CHUNK_FROM_H = 1.2;
/** A chunk is this many tiles across at full size: nearly a Hunter (1.8), so a phone at the battle zoom still sees it. */
export const CHUNK_TILES = 1.4;
/** How hard the vein or crystal glows by itself: crystal less, so it stays blue instead of washing to white under the sky. */
export const VEIN_GLOW = { ALLOY: 0.85, CRYSTAL: 0.12, DEUTERIUM: 0.85 } satisfies Record<StoredResource, number>;
/** The motion tail: fainter, smaller copies of the chunk where it was a moment ago. Hard shapes, no blur. */
export const GHOSTS = [{ lag: 0.035, scale: 0.75, opacity: 0.45 }, { lag: 0.07, scale: 0.5, opacity: 0.45 }] as const;

export const CHUNK_LOOK = {
  rock: '#2a2724',
  vein: { ALLOY: '#ff7a1a', CRYSTAL: '#4fb4ff', DEUTERIUM: '#9cff3a' } satisfies Record<StoredResource, string>,
} as const;

const UP = 7, UP_SPREAD = 1.2, SIDE = 1.6, GRAVITY = -20;
const SPIN_POP = 4, SPIN_END = 14;

/** Two chunks, and one more per power of ten of what was taken: at most eight. */
export function chunkCount(amount: number): number {
  const n = Number.isFinite(amount) ? Math.max(1, amount) : 1;
  return Math.min(8, 2 + Math.floor(Math.log10(n)));
}

/** The streak shows this fast once the lob begins. */
export const TRAIL_IN_S = 0.08;
/** How strong the streak behind a chunk is `t` seconds after the chunk was sent: none while it bursts, full as the lob begins, thinning to nothing at the landing. */
export function trailAlpha(t: number): number {
  if (t <= POP_S || t >= FLIGHT_S) return 0;
  const locked = POP_S + TRAIL_IN_S;
  return t < locked ? (t - POP_S) / TRAIL_IN_S : 1 - (t - locked) / (FLIGHT_S - locked);
}
/** The streak's length, in tiles: longer the faster the chunk goes, within these. */
export const TRAIL_MIN = 1;
export const TRAIL_MAX = 1.4;
/** How high the lob rises over the straight way, in tiles. */
export const LOB = 1.2;

/** A number in [0, 1) from two integers: the same every time, no Math.random. */
function unit(a: number, b: number): number {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b + 0x7f4a7c15) | 0, 0x85ebca6b);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** A rock: a dodecahedron with every corner pushed out or in by up to 18 %, by a hash of where the corner is, so faces that share a corner move it together. */
function rock(seed: number): THREE.BufferGeometry {
  const g = new THREE.DodecahedronGeometry(0.5, 0);
  const p = g.getAttribute('position');
  const key = (i: number) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  const push = new Map<string, number>();
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    let f = push.get(k);
    if (f === undefined) {
      f = 1 + (unit(push.size + 1, seed) * 2 - 1) * 0.18;
      push.set(k, f);
    }
    v.fromBufferAttribute(p, i).multiplyScalar(f);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** Four of the twelve faces (a third) are vein; the rest are rock. The vein faces come last, so two draw groups cover them. */
function veined(g: THREE.BufferGeometry, seed: number): THREE.BufferGeometry {
  const p = g.getAttribute('position');
  const faces = p.count / 9; // a pentagon is three triangles, nine vertices
  const order = Array.from({ length: faces }, (_, i) => i).sort((a, b) => unit(a, seed + 7) - unit(b, seed + 7));
  const vein = new Set(order.slice(0, 4));
  const rockFaces = Array.from({ length: faces }, (_, i) => i).filter((i) => !vein.has(i));
  const out = new Float32Array(p.count * 3);
  let at = 0;
  for (const face of [...rockFaces, ...vein]) {
    for (let i = face * 9; i < face * 9 + 9; i++) { out[at++] = p.getX(i); out[at++] = p.getY(i); out[at++] = p.getZ(i); }
  }
  const sorted = new THREE.BufferGeometry();
  sorted.setAttribute('position', new THREE.BufferAttribute(out, 3));
  sorted.addGroup(0, rockFaces.length * 9, 0);
  sorted.addGroup(rockFaces.length * 9, vein.size * 9, 1);
  sorted.computeVertexNormals();
  return sorted;
}

/** Three long prisms leaning a little apart, all crystal. */
function crystals(): THREE.BufferGeometry {
  const lean: [number, number, number][] = [[0, 0, 0], [0.22, 0.8, 0.18], [-0.2, 2.1, -0.22]];
  const shards = lean.map(([x, y, z], i) => {
    const s = new THREE.OctahedronGeometry(0.5, 0);
    s.scale(0.55, 2.2, 0.55);
    s.rotateZ(x);
    s.rotateY(y);
    s.rotateX(z);
    s.translate((i - 1) * 0.16, 0, (1 - i) * 0.1);
    return s;
  });
  const merged = mergeGeometries(shards, false);
  shards.forEach((s) => { s.dispose(); });
  merged.clearGroups();
  merged.addGroup(0, merged.getAttribute('position').count, 1);
  merged.computeVertexNormals();
  return merged;
}

/** The chunk's shape, made once per kind: material 0 is the rock, 1 the vein (or the crystal). */
export function chunkGeometry(kind: StoredResource): THREE.BufferGeometry {
  return kind === 'CRYSTAL' ? crystals() : veined(rock(1), 5);
}

export interface ChunkPose { x: number; h: number; z: number; scale: number; spin: number }

/**
 * Where a chunk is `t` seconds after it was sent. It bursts from the storage top (`from`, `CHUNK_FROM_H` high) up and out
 * under gravity for `POP_S`, then it is lobbed to the `hatch` (an arc `LOB` high) with an ease-in cubic, shrinking to half and spinning
 * faster, and it is on the hatch at `FLIGHT_S`. `seed` picks its way out.
 */
export function chunkAt(t: number, from: { x: number; z: number }, hatch: { x: number; h: number; z: number }, seed: number): ChunkPose {
  const s = Math.max(0, t);
  const vy = UP + (unit(seed, 1) * 2 - 1) * UP_SPREAD;
  const way = unit(seed, 2) * Math.PI * 2;
  const pop = Math.min(s, POP_S);
  const px = from.x + Math.cos(way) * SIDE * pop;
  const pz = from.z + Math.sin(way) * SIDE * pop;
  const ph = CHUNK_FROM_H + vy * pop + 0.5 * GRAVITY * pop * pop;
  const phase = unit(seed, 3) * Math.PI * 2;
  if (s <= POP_S) return { x: px, h: ph, z: pz, scale: 1, spin: phase + SPIN_POP * s };
  const u = Math.min(1, (s - POP_S) / PULL_S);
  const k = u * u * u;
  return {
    x: px + (hatch.x - px) * k,
    h: ph + (hatch.h - ph) * k + LOB * Math.sin(Math.PI * u),
    z: pz + (hatch.z - pz) * k,
    scale: 1 - 0.5 * k,
    // The turn rate climbs from 4 to 14 radians a second across the pull.
    spin: phase + SPIN_POP * POP_S + SPIN_POP * u * PULL_S + ((SPIN_END - SPIN_POP) * PULL_S * u * u) / 2 + (s > FLIGHT_S ? SPIN_END * (s - FLIGHT_S) : 0),
  };
}

/** When each of `count` chunks sent together leaves. */
export const burstStarts = (start: number, count: number): number[] => Array.from({ length: count }, (_, i) => start + i * STAGGER_S);

/** How lit the hatch ring still is, `seconds` after a landing: 1 at the landing, 0 after `FLASH_S`. */
export const ringFlash = (seconds: number): number => (seconds < 0 ? 0 : Math.max(0, 1 - seconds / FLASH_S));

interface Flight { kind: StoredResource; share: number; start: number; from: { x: number; z: number }; hatch: { x: number; h: number; z: number }; seed: number }
/** What a chunk brings: its share of the hit, and where the hatch it lands in is. */
export interface Landing { kind: StoredResource; amount: number; hatch: Flight['hatch'] }
/** The streak behind a chunk, tail to head, and how strong it is. */
export interface Trail { alpha: number; tail: Spot; head: Spot }
interface Spot { x: number; h: number; z: number }

/** The chunk's streak `t` seconds in: it ends on the chunk and reaches back along the way it came, `TRAIL_MIN` to `TRAIL_MAX` long. */
export function trailOf(t: number, from: { x: number; z: number }, hatch: Spot, seed: number): { tail: Spot; head: Spot } {
  const now = chunkAt(t, from, hatch, seed);
  const before = chunkAt(t - 0.04, from, hatch, seed);
  const head = { x: now.x, h: now.h, z: now.z };
  const d = { x: before.x - now.x, h: before.h - now.h, z: before.z - now.z };
  const run = Math.hypot(d.x, d.h, d.z);
  // The speed in tiles a second, over a quarter of a second: 4 tiles of way make the streak 1, 12 make it 1.4.
  const length = Math.min(TRAIL_MAX, Math.max(TRAIL_MIN, TRAIL_MIN + ((run / 0.04) / 12) * (TRAIL_MAX - TRAIL_MIN)));
  const k = run > 1e-9 ? length / run : 0;
  return { head, tail: run > 1e-9 ? { x: head.x + d.x * k, h: head.h + d.h * k, z: head.z + d.z * k } : { ...head, x: head.x - length } };
}

/** The spark that snaps at the hatch as a chunk lands: where it is in grid tiles (`half` is half the grid), in the ore's colour. */
export function landingSpark(l: Landing, half: number): Mote[] {
  const at = [l.hatch.x + half, l.hatch.z + half, l.hatch.h] as const;
  return [{
    art: 'SPARK', from: at, to: at, lob: 0, delay: 0, life: 0.24, size: [0.9, 1.5], wide: 1, reach: 'FACE', turn: l.hatch.x, spin: 0, ground: false,
    color: CHUNK_LOOK.vein[l.kind], glow: 1, heat: false, play: true, fade: [0, 0.35],
  }];
}

export interface Posed { kind: StoredResource; seed: number; t: number; trail: Trail; pose: ChunkPose; from: Flight['from']; hatch: Flight['hatch'] }

/** The chunks in the air: sends a burst, says where each is now, says which have landed. It owns no meshes. */
export class Cargo {
  private flights: Flight[] = [];
  private sent = 0;

  /** Sends `chunkCount(amount)` chunks of `kind` from `from` to `hatch`, the first at `now`; fewer when the pool of that kind is full. Returns how many left. */
  send(kind: StoredResource, from: Flight['from'], hatch: Flight['hatch'], amount: number, now: number): number {
    const room = CHUNK_POOL - this.count(kind);
    const starts = burstStarts(now, chunkCount(amount)).slice(0, Math.max(0, room));
    const share = Number.isFinite(amount) && amount > 0 ? amount / Math.max(1, starts.length) : 0;
    for (const start of starts) this.flights.push({ kind, share, start, from, hatch, seed: this.sent++ });
    return starts.length;
  }

  /** Where every chunk that has left is at `now`, and what the ones that have arrived brought (each is then forgotten). */
  step(now: number): { posed: Posed[]; landed: Landing[] } {
    const posed: Posed[] = [];
    const landed: Landing[] = [];
    this.flights = this.flights.filter((f) => {
      const t = now - f.start;
      if (t >= FLIGHT_S) { landed.push({ kind: f.kind, amount: f.share, hatch: f.hatch }); return false; }
      if (t >= 0) posed.push({ kind: f.kind, seed: f.seed, t, trail: { alpha: trailAlpha(t), ...trailOf(t, f.from, f.hatch, f.seed) }, pose: chunkAt(t, f.from, f.hatch, f.seed), from: f.from, hatch: f.hatch });
      return true;
    });
    return { posed, landed };
  }

  count(kind?: StoredResource): number { return kind === undefined ? this.flights.length : this.flights.filter((f) => f.kind === kind).length; }

  clear(): void { this.flights = []; }
}
