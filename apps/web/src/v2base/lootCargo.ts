import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { StoredResource } from '@astera/rules/base2d';

/**
 * THE LOOT, AS CARGO (owner 2026-12-06: "the resources flying to the capsule are ugly, simple, cheap"). VFX brief:
 *  - What happens: a storage is breached and chunks of its ore burst out of it, tumble up, then the rocket's cargo beam
 *    catches them and drags them in fast; the hatch ring flashes the ore's colour as each one lands.
 *  - Library: none. Procedural low-poly meshes lit by the same sky envMap as the hulls; the resource art in the status bar is
 *    the reference (alloy = dark rock with hot orange veins, crystal = blue shards, deuterium = dark rock with acid-green veins).
 *  - Why: solid, lit cargo reads as plunder taken by force; flat icons on a plate read as a UI sticker.
 * The motion (`chunkAt`) and the shapes (`chunkGeometry`) are pure; `Rocket.tsx` draws them.
 */
export const CHUNK_POOL = 48;
/** The burst: 0.32 s up and out, then 0.70 s of beam. */
export const POP_S = 0.32;
export const PULL_S = 0.7;
export const FLIGHT_S = POP_S + PULL_S;
/** The chunks of one hit leave this far apart. */
export const STAGGER_S = 0.06;
/** The hatch ring stays in the ore's colour this long after a landing. */
export const FLASH_S = 0.12;
/** A chunk leaves the storage top this high. */
export const CHUNK_FROM_H = 1.2;
/** A chunk is this many tiles across at full size: a small crate beside a ship (a Hunter is 1.8). */
export const CHUNK_TILES = 0.8;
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

/** One chunk per power of ten of what was taken, at least one and at most six. */
export function chunkCount(amount: number): number {
  const n = Number.isFinite(amount) ? Math.max(1, amount) : 1;
  return Math.min(6, Math.max(1, 1 + Math.floor(Math.log10(n))));
}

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
 * under gravity for `POP_S`, then the beam takes it to the `hatch` with an ease-in cubic, shrinking to half and spinning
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
    h: ph + (hatch.h - ph) * k,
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

interface Flight { kind: StoredResource; start: number; from: { x: number; z: number }; hatch: { x: number; h: number; z: number }; seed: number }
export interface Posed { kind: StoredResource; seed: number; t: number; pose: ChunkPose; from: Flight['from']; hatch: Flight['hatch'] }

/** The chunks in the air: sends a burst, says where each is now, says which have landed. It owns no meshes. */
export class Cargo {
  private flights: Flight[] = [];
  private sent = 0;

  /** Sends `chunkCount(amount)` chunks of `kind` from `from` to `hatch`, the first at `now`; fewer when the pool of that kind is full. Returns how many left. */
  send(kind: StoredResource, from: Flight['from'], hatch: Flight['hatch'], amount: number, now: number): number {
    const room = CHUNK_POOL - this.count(kind);
    const starts = burstStarts(now, chunkCount(amount)).slice(0, Math.max(0, room));
    for (const start of starts) this.flights.push({ kind, start, from, hatch, seed: this.sent++ });
    return starts.length;
  }

  /** Where every chunk that has left is at `now`, and the kinds of the ones that have arrived (each is then forgotten). */
  step(now: number): { posed: Posed[]; landed: StoredResource[] } {
    const posed: Posed[] = [];
    const landed: StoredResource[] = [];
    this.flights = this.flights.filter((f) => {
      const t = now - f.start;
      if (t >= FLIGHT_S) { landed.push(f.kind); return false; }
      if (t >= 0) posed.push({ kind: f.kind, seed: f.seed, t, pose: chunkAt(t, f.from, f.hatch, f.seed), from: f.from, hatch: f.hatch });
      return true;
    });
    return { posed, landed };
  }

  count(kind?: StoredResource): number { return kind === undefined ? this.flights.length : this.flights.filter((f) => f.kind === kind).length; }

  clear(): void { this.flights = []; }
}
