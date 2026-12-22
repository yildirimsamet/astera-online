import { SHIP_SIZE, type ShipType } from '../base2d/ships.js';
import { SIEGE } from './setup.js';
import { closedTiles, segmentBarred } from './flow.js';
import type { SiegeState, SiegeUnit } from './types.js';
import { detAtan2, detCos, detSin } from '../combat2d/detMath.js';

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
/** Half the room a ship keeps from its own side, in tiles: 0.42 of its size (`SHIP_SIZE`). */
export const roomOf = (ship: ShipType): number => 0.42 * SHIP_SIZE[ship];
/** The part of its speed a ship spends making room. */
/** How far inside its reach a place is cut, in tiles. */
const PLACE_MARGIN = 1e-6;
const GIVE = 0.6;
/** Below this a push is not worth a step: a settled crowd stands still. */
const STILL = 0.02;
/** The part of a walking ship's push from another walking ship that still holds it back (the rest is let go). */
const HOLD_BACK = 0.5;
/** A Swarm's five places round its drop, on a circle of radius 0.8 so landed drones do not overlap. */
const RING: readonly (readonly [number, number])[] = [[0, -0.8], [0.7608, -0.2472], [0.4702, 0.6472], [-0.4702, 0.6472], [-0.7608, -0.2472]];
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

const offBase = (x: number, y: number): boolean => x < 0 || y < 0 || x >= N || y >= N;

/**
 * Not if a standing building or (for those that cannot fly over) a standing wall is in the way, unless it is already
 * there. Off the base nothing is in the way, but a ship on it stays on it.
 */
function mayStand(state: SiegeState, u: SiegeUnit, closed: Uint8Array, x: number, y: number): boolean {
  if (offBase(x, y)) return offBase(u.x, u.y);
  const barred = (tile: number): boolean => closed[tile] === 1 || (!u.jumper && state.walls[tile]! > 0);
  const to = Math.floor(y) * N + Math.floor(x);
  if (offBase(u.x, u.y)) return !barred(to);
  const from = Math.floor(u.y) * N + Math.floor(u.x);
  return from === to || barred(from) || !barred(to);
}

/** A ship's bucket for who stands near it: its tile, the base's tiles wrapped round for those off it (a far one shares a bucket only by chance, and its distance tells). */
const bucketOf = (x: number, y: number): number => (((Math.floor(y) % N) + N) % N) * N + (((Math.floor(x) % N) + N) % N);

/**
 * Ships of one side standing in one another's room move apart, slower than they fly. One in its place
 * with its target in reach stays; one against a wall or a building slides along it. One that walked this tick (from
 * where it stood, `before`: x, y per unit) is pushed back against its walk by a ship standing in its place never, by
 * another walking ship only half as hard; aside, as ever. Pushed straight back, it walked in again the next tick, and
 * shook (owner 2026-12-15). Ships still off the base (come on from the field, owner 2026-12-17) spread out alike.
 */
export function spreadOut(state: SiegeState, inReach: (u: SiegeUnit, x: number, y: number) => boolean, before?: Float64Array): void {
  const head = new Int32Array(N * N).fill(-1);
  const next = new Int32Array(state.units.length).fill(-1);
  let alive = 0;
  for (const u of state.units) {
    if (!u.alive) continue;
    const bucket = bucketOf(u.x, u.y);
    next[u.idx] = head[bucket]!;
    head[bucket] = u.idx;
    alive++;
  }
  if (alive < 2) return;
  const closed = closedTiles(state, -1);
  for (const u of state.units) {
    if (!u.alive) continue;
    // One in its place, with its target in reach, is not pushed out of it (plan K4): the others make room for it.
    if (placed(u) && inReach(u, u.x, u.y)) continue;
    let px = 0, py = 0, sx0 = 0, sy0 = 0;
    const tx = Math.floor(u.x), ty = Math.floor(u.y);
    for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) {
      for (let i = head[bucketOf(x, y)]!; i >= 0; i = next[i]!) {
        const o = state.units[i]!;
        if (o === u || o.team !== u.team) continue;
        // An escort keeps by the ship it screens: pushing it off only to fly it back made it shake (owner 2026-12-05).
        if (u.escort && u.target?.kind === 'UNIT' && u.target.idx === o.idx) continue;
        const room = roomOf(u.ship) + roomOf(o.ship);
        const dx = u.x - o.x, dy = u.y - o.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d >= room) continue;
        const away = d > 1e-6 ? [dx / d, dy / d] as const : DIRS[Math.floor(chance(state.seed, u.idx, 4) * 8)]!;
        // One standing in its place is a fixed thing in the way; its push is kept apart (see below).
        if (placed(o)) { sx0 += away[0] * (1 - d / room); sy0 += away[1] * (1 - d / room); continue; }
        px += away[0] * (1 - d / room);
        py += away[1] * (1 - d / room);
      }
    }
    if (before && !placed(u)) {
      const wx = u.x - before[2 * u.idx]!, wy = u.y - before[2 * u.idx + 1]!;
      const walk = Math.sqrt(wx * wx + wy * wy);
      const back = walk > 1e-9 ? (sx0 * wx + sy0 * wy) / walk : 0;
      if (back < 0) {
        // The push of a placed ship against its walk goes; what pushes it aside stays, so it slides round it.
        sx0 -= (back * wx) / walk;
        sy0 -= (back * wy) / walk;
      }
      // Another walking ship holds it back only half as hard: a crowd still spreads, and none walks in and out by turns.
      const held = walk > 1e-9 ? (px * wx + py * wy) / walk : 0;
      if (held < 0) {
        px -= ((1 - HOLD_BACK) * held * wx) / walk;
        py -= ((1 - HOLD_BACK) * held * wy) / walk;
      }
    }
    px += sx0;
    py += sy0;
    const push = Math.sqrt(px * px + py * py);
    if (push < STILL) continue;
    const step = Math.min(1, push) * GIVE * u.speed * SIEGE.dt;
    const sx = (px / push) * step, sy = (py / push) * step;
    const go = (x: number, y: number): boolean => {
      if (!mayStand(state, u, closed, x, y)) return false;
      u.x = x;
      u.y = y;
      return true;
    };
    if (!go(u.x + sx, u.y + sy) && !go(u.x + sx, u.y)) go(u.x, u.y + sy);
  }
}


/** A building's tiles: `w` along x, `h` along y. */
export interface Box { x: number; y: number; w: number; h: number }

/** Squared distance from a point to a rectangle's edge (0 inside). */
export function edgeDistSq(px: number, py: number, x: number, y: number, w: number, h: number): number {
  const dx = Math.max(x - px, 0, px - (x + w));
  const dy = Math.max(y - py, 0, py - (y + h));
  return dx * dx + dy * dy;
}

/** The length of the line round a building of `w` × `h` tiles, `d` tiles from its edge: four sides and four quarter circles. */
export const ringLength = (b: { w: number; h: number }, d: number): number => 2 * (b.w + b.h) + 2 * Math.PI * d;

/**
 * The point `s` tiles along that line, clockwise from the top-left end of the top side (x right, y down; the building
 * covers [x, x+w) × [y, y+h)): top side, top-right arc, right side, bottom-right arc, bottom side, bottom-left
 * arc, left side, top-left arc. `s` wraps.
 */
export function ringPoint(b: Box, d: number, s: number): { x: number; y: number } {
  const len = ringLength(b, d);
  let t = ((s % len) + len) % len;
  const arc = (Math.PI * d) / 2;
  const on = (cx: number, cy: number, start: number): { x: number; y: number } => {
    const a = start + (d > 0 ? t / d : 0);
    return { x: cx + d * detCos(a), y: cy + d * detSin(a) };
  };
  if (t <= b.w) return { x: b.x + t, y: b.y - d };
  t -= b.w;
  if (t <= arc) return on(b.x + b.w, b.y, -Math.PI / 2);
  t -= arc;
  if (t <= b.h) return { x: b.x + b.w + d, y: b.y + t };
  t -= b.h;
  if (t <= arc) return on(b.x + b.w, b.y + b.h, 0);
  t -= arc;
  if (t <= b.w) return { x: b.x + b.w - t, y: b.y + b.h + d };
  t -= b.w;
  if (t <= arc) return on(b.x, b.y + b.h, Math.PI / 2);
  t -= arc;
  if (t <= b.h) return { x: b.x - d, y: b.y + b.h - t };
  t -= b.h;
  return on(b.x, b.y, Math.PI);
}

/** The `s` of the point of that line nearest to (x, y). */
export function ringParam(b: Box, d: number, x: number, y: number): number {
  const len = ringLength(b, d);
  const arc = (Math.PI * d) / 2;
  const right = b.x + b.w, bottom = b.y + b.h;
  const cx = Math.min(right, Math.max(b.x, x)), cy = Math.min(bottom, Math.max(b.y, y));
  let nx = x - cx, ny = y - cy;
  const out = Math.sqrt(nx * nx + ny * ny);
  let qx = cx, qy = cy;
  if (out > 1e-12) { nx /= out; ny /= out; } else {
    // Inside the building: out through the nearest side.
    const gaps = [y - b.y, right - x, bottom - y, x - b.x];
    const side = gaps.indexOf(Math.min(...gaps));
    [nx, ny] = side === 0 ? [0, -1] : side === 1 ? [1, 0] : side === 2 ? [0, 1] : [-1, 0];
    qx = side === 1 ? right : side === 3 ? b.x : x;
    qy = side === 0 ? b.y : side === 2 ? bottom : y;
  }
  const flat = (v: number): boolean => Math.abs(v) < 1e-12;
  let s: number;
  if (flat(nx)) s = ny < 0 ? qx - b.x : b.w + arc + b.h + arc + (right - qx);
  else if (flat(ny)) s = nx > 0 ? b.w + arc + (qy - b.y) : 2 * b.w + b.h + 3 * arc + (bottom - qy);
  else {
    const a = detAtan2(ny, nx);
    if (nx > 0 && ny < 0) s = b.w + d * (a + Math.PI / 2);
    else if (nx > 0) s = (b.w + b.h) + arc + d * a;
    else if (ny > 0) s = 2 * b.w + b.h + 2 * arc + d * (a - Math.PI / 2);
    else s = 2 * (b.w + b.h) + 3 * arc + d * (a + 2 * Math.PI - Math.PI);
  }
  return ((s % len) + len) % len;
}

/** Why a point is not a place: its ground, or the ships already in theirs. */
type Spot = 'FREE' | 'GROUND' | 'CROWDED';

/**
 * Every ship that fires at a building takes its own place round it (plan K2): on the line `d` tiles off the building's
 * edge, at the first free point from the one nearest to it, going out both ways in steps of half a body. A point is free
 * when it is on the field, off every standing building, not on a wall (for a ship that cannot fly over), not in a breach, reachable in a
 * straight line, and a body's room away from every place already taken. A ranged ship that finds the ground bad at its
 * own distance tries the same point at its full reach. False when there is none: it stands where it is.
 */
function spotOf(state: SiegeState, u: SiegeUnit, closed: Uint8Array, px: number, py: number): Spot {
  if (px < 0.5 || py < 0.5 || px > N - 0.5 || py > N - 0.5) return 'GROUND';
  const tile = Math.floor(py) * N + Math.floor(px);
  if (closed[tile] === 1 || (!u.jumper && state.walls[tile]! > 0)) return 'GROUND';
  // A broken wall piece is the way through for all behind it: no one stands in it (owner 2026-12-16).
  if (state.wallMaxHp[tile]! > 0 && state.walls[tile]! <= 0) return 'GROUND';
  if (!u.jumper && segmentBarred(state, closed, u.x, u.y, px, py)) return 'GROUND';
  const own = roomOf(u.ship);
  for (const o of state.units) {
    if (o === u || !o.alive || o.team !== u.team || !placed(o)) continue;
    // One that found no place stands where it is: that spot is taken as surely as a place.
    const ox = Number.isFinite(o.placeX) ? o.placeX : o.x, oy = Number.isFinite(o.placeX) ? o.placeY : o.y;
    if (Math.sqrt((px - ox) * (px - ox) + (py - oy) * (py - oy)) < own + roomOf(o.ship)) return 'CROWDED';
  }
  return 'FREE';
}

export function claimPlace(state: SiegeState, u: SiegeUnit, b: Box): boolean {
  const closed = closedTiles(state, -1);
  const own = roomOf(u.ship);
  const spot = (px: number, py: number): Spot => spotOf(state, u, closed, px, py);
  // A hair inside its reach, so rounding cannot leave the place just out of it.
  const reach = u.range - PLACE_MARGIN;
  const d = reach * u.stand;
  const s0 = ringParam(b, d, u.x, u.y);
  const steps = Math.floor(ringLength(b, d) / 2 / own);
  for (let j = 0; j <= 2 * steps; j++) {
    const s = s0 + (j % 2 === 1 ? (j + 1) / 2 : -(j / 2)) * own;
    let at = ringPoint(b, d, s);
    let kind = spot(at.x, at.y);
    if (kind === 'GROUND' && u.range >= LONG_REACH && d < reach) {
      at = ringPoint(b, reach, s);
      kind = spot(at.x, at.y);
    }
    if (kind !== 'FREE') continue;
    u.placeX = at.x;
    u.placeY = at.y;
    takePlace(state, u);
    return true;
  }
  u.placeX = Number.NaN;
  u.placeY = Number.NaN;
  return false;
}


/** How far from where it stands a ship looks for a place of its own when the line round its building has none. */
const NEAR_LOOK = 3;

/**
 * With no free point on the line round its building (walls and others' places on it), a ship in reach takes the free
 * point nearest to where it stands from which the building is still in reach, on a spiral out from itself (owner
 * 2026-12-16: "iç içe yığılıyor"; a crowd let stand where it came made a pile). False when there is none in NEAR_LOOK.
 */
export function placeNear(state: SiegeState, u: SiegeUnit, b: Box): boolean {
  const closed = closedTiles(state, -1);
  const reach = u.range - PLACE_MARGIN;
  const gap = roomOf(u.ship) / 2;
  const count = Math.ceil((NEAR_LOOK / gap) * (NEAR_LOOK / gap));
  for (let k = 0; k <= count; k++) {
    const r = gap * Math.sqrt(k);
    const px = u.x + r * detCos(k * GOLDEN_ANGLE), py = u.y + r * detSin(k * GOLDEN_ANGLE);
    const ex = Math.max(b.x - px, 0, px - b.x - b.w), ey = Math.max(b.y - py, 0, py - b.y - b.h);
    if (ex * ex + ey * ey > reach * reach || spotOf(state, u, closed, px, py) !== 'FREE') continue;
    u.placeX = px;
    u.placeY = py;
    takePlace(state, u);
    return true;
  }
  return false;
}

/** Drops this close together and this soon after one another share a spot, so they land on a spiral round it. */
const SPIRAL_NEAR = 0.3;
const SPIRAL_TICKS = 10;
const GOLDEN_ANGLE = 2.39996;
const SPIRAL_STEP = 1;

/** Where a drop at (x, y) of a ship of this size lands: the spot itself, or its place on the spiral if others came down there just before. */
export function spiralDrop(state: SiegeState, team: SiegeUnit['team'], ship: ShipType, jumper: boolean, x: number, y: number): { x: number; y: number } {
  const before = new Set<number>();
  for (const o of state.units) {
    if (o.alive && o.team === team && state.tick - o.dropTick <= SPIRAL_TICKS && Math.abs(o.dropX - x) <= SPIRAL_NEAR && Math.abs(o.dropY - y) <= SPIRAL_NEAR) before.add(o.drop);
  }
  const k = before.size;
  if (k === 0) return { x, y };
  const r = SPIRAL_STEP * Math.sqrt(k) * SHIP_SIZE[ship];
  const px = x + r * detCos(k * GOLDEN_ANGLE), py = y + r * detSin(k * GOLDEN_ANGLE);
  if (px < 0.5 || py < 0.5 || px > N - 0.5 || py > N - 0.5) return { x, y };
  const tile = Math.floor(py) * N + Math.floor(px);
  if (closedTiles(state, -1)[tile] === 1 || (!jumper && state.walls[tile]! > 0)) return { x, y };
  return { x: px, y: py };
}
