import type { ShipType } from '../base2d/ships.js';
import { SIEGE } from './setup.js';
import { closedTiles } from './flow.js';
import type { SiegeState, SiegeUnit } from './types.js';

/**
 * EACH SHIP'S OWN WAY (v2 H3; owner 2026-12-03: "all move together and fire at once, like robots"). CoC gives
 * every troop its own attack position, its own wait before the first blow on a target (0–0.8 s) and pushes troops
 * standing in one another apart. The same here, from the battle's seed and the ship's number alone, so every engine
 * draws the same: a lane off the tile's middle, a pace a few percent off, how far into its reach it stops, how long
 * it aims, and `spreadOut`.
 */
const N = SIEGE.size;
/** Furthest a lane lies from a tile's middle, in tiles; how far a pace is from its speed; the nearest a long-reach ship stops, as a part of its reach. */
const LANE = 0.3;
const PACE = 0.07;
const STAND = 0.72;
const LONG_REACH = 2;
/** Longest aim before the first blow on a target: CoC's 0.8 s, half a reload at most. */
const AIM_TICKS = 24;
/** Half the room a ship keeps from its own side, in tiles; the part of its speed it spends making room. */
const ROOM: Readonly<Record<ShipType, number>> = {
  SWARM: 0.3, SNIPER: 0.42, SHIELD: 0.55, BOMBER: 0.5, HUNTER: 0.3, REPAIR: 0.5, GUARDIAN: 0.55, ASSASSIN: 0.46, LANCER: 0.48, VORTEX: 0.55, EMP: 0.55,
};
const GIVE = 0.6;
/** Below this a push is not worth a step: a settled crowd stands still. */
const STILL = 0.02;
/** A Swarm's five places round its drop. */
const RING: readonly (readonly [number, number])[] = [[0, -0.55], [0.523, -0.17], [0.323, 0.445], [-0.323, 0.445], [-0.523, -0.17]];
const DIRS: readonly (readonly [number, number])[] = [[1, 0], [0.7071067811865476, 0.7071067811865476], [0, 1], [-0.7071067811865476, 0.7071067811865476], [-1, 0], [-0.7071067811865476, -0.7071067811865476], [0, -1], [0.7071067811865476, -0.7071067811865476]];

/** 0–1 from three whole numbers, the same in every engine. */
export function chance(seed: number, idx: number, salt: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(idx + 1, 0xc2b2ae35) ^ Math.imul(salt + 1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 0x1_0000_0000;
}

/** What is a ship's own from the moment it is on the field. */
export function ownWay(state: SiegeState, idx: number, range: number): Pick<SiegeUnit, 'laneX' | 'laneY' | 'pace' | 'stand'> {
  return {
    laneX: (chance(state.seed, idx, 0) * 2 - 1) * LANE, laneY: (chance(state.seed, idx, 1) * 2 - 1) * LANE,
    pace: 1 + (chance(state.seed, idx, 2) * 2 - 1) * PACE,
    stand: range >= LONG_REACH ? STAND + (1 - STAND) * chance(state.seed, idx, 3) : 1,
  };
}

/** Where body `i` of `bodies` comes down for a drop at (x, y), inside the field. */
export function dropPlace(x: number, y: number, i: number, bodies: number): { x: number; y: number } {
  const [ox, oy] = bodies > 1 ? RING[i % RING.length]! : [0, 0];
  const inside = (v: number): number => Math.min(N - 0.01, Math.max(0.01, v));
  return bodies > 1 ? { x: inside(x + ox), y: inside(y + oy) } : { x, y };
}

const keyOf = (t: NonNullable<SiegeUnit['target']>): number => (t.kind === 'BUILDING' ? 0 : t.kind === 'WALL' ? 1 : 2) * 10_000 + t.idx;

/** Is it in its place for the target it has? */
export const placed = (u: SiegeUnit): boolean => u.target !== null && u.placedFor === keyOf(u.target);

/** It has come into its place: it aims before its first blow on a target. */
export function takePlace(state: SiegeState, u: SiegeUnit): void {
  if (!u.target || placed(u)) return;
  u.placedFor = keyOf(u.target);
  u.aim = Math.floor(chance(state.seed, u.idx, u.placedFor + 16) * Math.min(AIM_TICKS, u.attackTicks / 2));
}

/** Not if a standing building or (for those that cannot fly over) a standing wall is in the way, unless it is already there. */
function mayStand(state: SiegeState, u: SiegeUnit, closed: Uint8Array, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= N || y >= N) return false;
  if (u.team === 'DEFENSE') {
    if (u.jumper || u.healer) return true;
    const home = u.homeIdx >= 0 && state.buildings[u.homeIdx]?.alive ? state.buildings[u.homeIdx] : undefined;
    const inHome = (tx: number, ty: number): boolean =>
      home !== undefined && tx >= home.x && tx < home.x + home.size && ty >= home.y && ty < home.y + home.size;
    const barred = (tx: number, ty: number): boolean =>
      !inHome(tx, ty) && (closed[ty * N + tx] === 1 || (state.walls[ty * N + tx]! > 0 && state.gates[ty * N + tx] === 0));
    const fx = Math.floor(u.x), fy = Math.floor(u.y);
    const tx = Math.floor(x), ty = Math.floor(y);
    return (fx === tx && fy === ty) || barred(fx, fy) || !barred(tx, ty);
  }
  const barred = (tile: number): boolean => closed[tile] === 1 || (!u.jumper && state.walls[tile]! > 0);
  const from = Math.floor(u.y) * N + Math.floor(u.x);
  const to = Math.floor(y) * N + Math.floor(x);
  return from === to || barred(from) || !barred(to);
}

/**
 * Ships of one side standing in one another's room move apart, slower than they fly. One in its place
 * keeps its target within reach; one against a wall or a building slides along it.
 */
export function spreadOut(state: SiegeState, inReach: (u: SiegeUnit, x: number, y: number) => boolean): void {
  const head = new Int32Array(N * N).fill(-1);
  const next = new Int32Array(state.units.length).fill(-1);
  let alive = 0;
  for (const u of state.units) {
    if (!u.alive) continue;
    const tile = Math.floor(u.y) * N + Math.floor(u.x);
    next[u.idx] = head[tile]!;
    head[tile] = u.idx;
    alive++;
  }
  if (alive < 2) return;
  const closed = closedTiles(state, -1);
  for (const u of state.units) {
    if (!u.alive) continue;
    let px = 0, py = 0;
    const tx = Math.floor(u.x), ty = Math.floor(u.y);
    for (let y = Math.max(0, ty - 1); y <= Math.min(N - 1, ty + 1); y++) for (let x = Math.max(0, tx - 1); x <= Math.min(N - 1, tx + 1); x++) {
      for (let i = head[y * N + x]!; i >= 0; i = next[i]!) {
        const o = state.units[i]!;
        if (o === u || o.team !== u.team) continue;
        // An escort keeps by the ship it screens: pushing it off only to fly it back made it shake (owner 2026-12-05).
        if (u.escort && u.target?.kind === 'UNIT' && u.target.idx === o.idx) continue;
        const room = ROOM[u.ship] + ROOM[o.ship];
        const dx = u.x - o.x, dy = u.y - o.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d >= room) continue;
        const away = d > 1e-6 ? [dx / d, dy / d] as const : DIRS[Math.floor(chance(state.seed, u.idx, 4) * 8)]!;
        px += away[0] * (1 - d / room);
        py += away[1] * (1 - d / room);
      }
    }
    const push = Math.sqrt(px * px + py * py);
    if (push < STILL) continue;
    const step = Math.min(1, push) * GIVE * u.speed * SIEGE.dt;
    const sx = (px / push) * step, sy = (py / push) * step;
    const held = placed(u) && inReach(u, u.x, u.y);
    const go = (x: number, y: number): boolean => {
      if (!mayStand(state, u, closed, x, y) || (held && !inReach(u, x, y))) return false;
      u.x = x;
      u.y = y;
      return true;
    };
    if (!go(u.x + sx, u.y + sy) && !go(u.x + sx, u.y)) go(u.x, u.y + sy);
  }
}
