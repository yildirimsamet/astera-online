import type { StoredResource } from '@astera/rules/base2d';
import type { Mote } from './siegeFx.js';

/**
 * THE LOOT, AS CARGO (owner 2026-12-06: "the resources flying to the capsule are ugly, simple, cheap"; 2026-12-07: nearly
 * invisible on a phone; "the hatch-to-chunk bars cut across the whole base", so no bars; 2026-12-11: the big rocks with comet
 * tails "grow and stretch in the air, very ugly": small alloy, crystal and deuterium icons instead). VFX brief:
 *  - What happens: a storage is breached and 2 to 8 small pieces of its resource pop up out of it, then each is pulled on a
 *    slight arc into the rocket's hatch, faster and faster, shrinking a little as it goes in; at the hatch a small spark snaps,
 *    the ring flashes the resource's colour for 0.25 s and a "+1,2K" rises over the rocket.
 *  - Library: the cargo counter's own resource icons (`/assets/v2base/ui/{alloy,crystal,deuterium}.webp`), drawn as square
 *    sprites that always face the eye, never stretched, never larger than they left; no trail, no ghosts. Landing: the
 *    effects sheet's `SPARK`.
 *  - Why: the very icon the player watches count up in the corner, flying into the rocket, reads at once as "this is my
 *    cargo"; nothing is drawn across the base, and the spark and the number say it arrived and how much.
 * The motion (`chunkAt`) is pure; `LootChunks.tsx` draws it.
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
/** An icon is this many tiles across as it leaves: well under a Hunter (1.8), still seen at the battle zoom on a phone. */
export const ICON_TILES = 0.7;
/** The icons: the cargo counter's own. */
export const ICON_ART = {
  ALLOY: '/assets/v2base/ui/alloy.webp', CRYSTAL: '/assets/v2base/ui/crystal.webp', DEUTERIUM: '/assets/v2base/ui/deuterium.webp',
} as const satisfies Record<StoredResource, string>;

/** Each resource's colour: the hatch ring's flash and the landing spark. */
export const CHUNK_LOOK = {
  vein: { ALLOY: '#ff7a1a', CRYSTAL: '#4fb4ff', DEUTERIUM: '#9cff3a' } satisfies Record<StoredResource, string>,
} as const;

const UP = 7, UP_SPREAD = 1.2, SIDE = 1.6, GRAVITY = -20;

/** Two chunks, and one more per power of ten of what was taken: at most eight. */
export function chunkCount(amount: number): number {
  const n = Number.isFinite(amount) ? Math.max(1, amount) : 1;
  return Math.min(8, 2 + Math.floor(Math.log10(n)));
}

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

export interface ChunkPose { x: number; h: number; z: number; scale: number }

/**
 * Where a chunk is `t` seconds after it was sent. It bursts from the storage top (`from`, `CHUNK_FROM_H` high) up and out
 * under gravity for `POP_S`, then it is lobbed to the `hatch` (an arc `LOB` high) with an ease-in cubic, shrinking to half,
 * and it is on the hatch at `FLIGHT_S`. `seed` picks its way out.
 */
export function chunkAt(t: number, from: { x: number; z: number }, hatch: { x: number; h: number; z: number }, seed: number): ChunkPose {
  const s = Math.max(0, t);
  const vy = UP + (unit(seed, 1) * 2 - 1) * UP_SPREAD;
  const way = unit(seed, 2) * Math.PI * 2;
  const pop = Math.min(s, POP_S);
  const px = from.x + Math.cos(way) * SIDE * pop;
  const pz = from.z + Math.sin(way) * SIDE * pop;
  const ph = CHUNK_FROM_H + vy * pop + 0.5 * GRAVITY * pop * pop;
  if (s <= POP_S) return { x: px, h: ph, z: pz, scale: 1 };
  const u = Math.min(1, (s - POP_S) / PULL_S);
  const k = u * u * u;
  return {
    x: px + (hatch.x - px) * k,
    h: ph + (hatch.h - ph) * k + LOB * Math.sin(Math.PI * u),
    z: pz + (hatch.z - pz) * k,
    scale: 1 - 0.5 * k,
  };
}

/** When each of `count` chunks sent together leaves. */
export const burstStarts = (start: number, count: number): number[] => Array.from({ length: count }, (_, i) => start + i * STAGGER_S);

/** How lit the hatch ring still is, `seconds` after a landing: 1 at the landing, 0 after `FLASH_S`. */
export const ringFlash = (seconds: number): number => (seconds < 0 ? 0 : Math.max(0, 1 - seconds / FLASH_S));

interface Flight { kind: StoredResource; share: number; start: number; from: { x: number; z: number }; hatch: { x: number; h: number; z: number }; seed: number }
/** What a chunk brings: its share of the hit, and where the hatch it lands in is. */
export interface Landing { kind: StoredResource; amount: number; hatch: Flight['hatch'] }

/** The spark that snaps at the hatch as a chunk lands: where it is in grid tiles (`half` is half the grid), in the ore's colour. */
export function landingSpark(l: Landing, half: number): Mote[] {
  const at = [l.hatch.x + half, l.hatch.z + half, l.hatch.h] as const;
  return [{
    art: 'SPARK', from: at, to: at, lob: 0, delay: 0, life: 0.24, size: [0.9, 1.5], wide: 1, reach: 'FACE', turn: l.hatch.x, spin: 0, ground: false,
    color: CHUNK_LOOK.vein[l.kind], glow: 1, heat: false, cool: false, play: true, fade: [0, 0.35],
  }];
}

export interface Posed { kind: StoredResource; seed: number; t: number; pose: ChunkPose; from: Flight['from']; hatch: Flight['hatch'] }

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
      if (t >= 0) posed.push({ kind: f.kind, seed: f.seed, t, pose: chunkAt(t, f.from, f.hatch, f.seed), from: f.from, hatch: f.hatch });
      return true;
    });
    return { posed, landed };
  }

  count(kind?: StoredResource): number { return kind === undefined ? this.flights.length : this.flights.filter((f) => f.kind === kind).length; }

  clear(): void { this.flights = []; }
}
