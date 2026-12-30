import { SIEGE } from './setup.js';
import type { SiegeState } from './types.js';

/**
 * PATHS (v2 plan §4.2, LD-06). One distance field per target building, shared by every ship going
 * for it: the building's own tiles are 0, other standing buildings are closed, stepping onto a
 * wall costs `wallCost(hp)` (jumpers: 1), a diagonal step √2 and only past two open sides.
 * Dijkstra with a binary heap; ties break by tile index, so every engine walks the same path.
 */
const N = SIEGE.size;
const DIAGONAL = 1.4142135623730951;
/** Neighbour order fixes tie-breaks: west, east, north, south, then the diagonals. */
const STEPS: readonly (readonly [number, number])[] = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];

export const wallCost = (hp: number): number => 10 + hp / 25;

/** A tile under another standing building, on the way through a ring of them: dearer than any open way round. */
const THROUGH = 1000;

/** Tiles under a standing building other than `targetIdx`. */
export function closedTiles(state: SiegeState, targetIdx: number): Uint8Array {
  const closed = new Uint8Array(N * N);
  for (const b of state.buildings) {
    if (!b.alive || !b.revealed || b.idx === targetIdx) continue;   // a hidden one must not bend a path
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) closed[y * N + x] = 1;
  }
  return closed;
}

/** Min-heap of (distance, tile) pairs, ties by tile index. */
class Heap {
  private d: number[] = [];
  private t: number[] = [];
  get size(): number { return this.t.length; }
  push(dist: number, tile: number): void {
    const { d, t } = this;
    let i = t.length;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (d[p]! < dist || (d[p] === dist && t[p]! <= tile)) break;
      d[i] = d[p]!; t[i] = t[p]!; i = p;
    }
    d[i] = dist; t[i] = tile;
  }
  /** The nearest of all, ties by tile: its distance and tile, before `pop` takes it out. */
  get dist(): number { return this.d[0]!; }
  get tile(): number { return this.t[0]!; }
  pop(): void {
    const { d, t } = this, dist = d.pop()!, tile = t.pop()!, n = t.length;
    if (n === 0) return;
    let i = 0;
    for (;;) {
      let m = 2 * i + 1;
      if (m >= n) break;
      if (m + 1 < n && (d[m + 1]! < d[m]! || (d[m + 1] === d[m] && t[m + 1]! < t[m]!))) m++;
      if (dist < d[m]! || (dist === d[m] && tile <= t[m]!)) break;
      d[i] = d[m]!; t[i] = t[m]!; i = m;
    }
    d[i] = dist; t[i] = tile;
  }
}

function build(state: SiegeState, targetIdx: number, ignoreWalls: boolean, through: boolean): Float64Array {
  const dist = new Float64Array(N * N).fill(Number.POSITIVE_INFINITY);
  const closed = closedTiles(state, targetIdx);
  const wall = (i: number): boolean => !ignoreWalls && state.walls[i]! > 0;
  const heap = new Heap();
  const t = state.buildings[targetIdx]!;
  for (let y = t.y; y < t.y + t.h; y++) for (let x = t.x; x < t.x + t.w; x++) { dist[y * N + x] = 0; heap.push(0, y * N + x); }
  while (heap.size > 0) {
    const d = heap.dist, i = heap.tile;
    heap.pop();
    if (d > dist[i]!) continue;
    const x = i % N, y = (i - x) / N;
    for (let k = 0; k < STEPS.length; k++) {
      const dx = STEPS[k]![0], dy = STEPS[k]![1], nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const n = ny * N + nx, diagonal = dx !== 0 && dy !== 0;
      // No step costs less than this one: the tile is as near already (CPU, EN-19: most looks end here).
      if (d + (diagonal ? DIAGONAL : 1) >= dist[n]!) continue;
      const shut = closed[n] === 1;
      if (shut && (!through || diagonal)) continue;
      let step = DIAGONAL;
      if (diagonal) {
        const side = y * N + nx, ahead = ny * N + x;
        if (closed[side] === 1 || closed[ahead] === 1 || wall(side) || wall(ahead) || wall(n)) continue;
      } else step = shut ? THROUGH : wall(n) ? wallCost(state.walls[n]!) : 1;
      if (d + step < dist[n]!) { dist[n] = d + step; heap.push(d + step, n); }
    }
  }
  return dist;
}

/** Stale fields rebuilt per tick at most; the rest keep serving until their turn (EN-19). */
const REBUILDS_PER_TICK = 2;

/**
 * The distance field toward building `targetIdx`. A missing one is always built; a stale one
 * (after a fall) is rebuilt while this tick's budget lasts, else the old one serves — it still
 * leads to the target, at worst round a wall that is gone. `through`: for a target other buildings close in on every
 * side, the way that breaks through the fewest of them (owner 2026-12-24).
 */
export function flowField(state: SiegeState, targetIdx: number, ignoreWalls: boolean, through = false): Float64Array {
  const key = `${String(targetIdx)}:${ignoreWalls ? 1 : 0}${through ? ':through' : ''}`;
  let field = state.fields.get(key);
  if (field && state.stale.has(key) && state.rebuildsLeft > 0) {
    state.rebuildsLeft--;
    state.stale.delete(key);
    field = undefined;
  }
  if (!field) { field = build(state, targetIdx, ignoreWalls, through); state.fields.set(key, field); }
  return field;
}

/** Call whenever a wall or building falls or a hidden one shows: every field goes stale. */
export function invalidateFields(state: SiegeState): void {
  for (const key of state.fields.keys()) state.stale.add(key);
}

/** Start of a tick: refill the rebuild budget. */
export function beginTick(state: SiegeState): void {
  state.rebuildsLeft = REBUILDS_PER_TICK;
}

/** The neighbouring tile that gets a ship at (x, y) closest by a step the field allows, or null once it is on 0 or boxed in. `closed`: on a way through buildings, the tiles under them (no corner of one is cut). */
export function nextStep(state: SiegeState, field: Float64Array, x: number, y: number, ignoreWalls = false, closed: Uint8Array | null = null): { x: number; y: number } | null {
  const tx = Math.floor(x), ty = Math.floor(y);
  const barred = (i: number): boolean => field[i] === Number.POSITIVE_INFINITY || closed?.[i] === 1 || (!ignoreWalls && state.walls[i]! > 0);
  let best = field[ty * N + tx] ?? Number.POSITIVE_INFINITY;
  if (best === 0) return null;
  let out: { x: number; y: number } | null = null;
  for (const [dx, dy] of STEPS) {
    const nx = tx + dx, ny = ty + dy;
    if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
    const n = ny * N + nx;
    const d = field[n]!;
    if (d >= best) continue;
    if (dx !== 0 && dy !== 0 && (barred(n) || barred(ty * N + nx) || barred(ny * N + tx))) continue;
    best = d;
    out = { x: nx, y: ny };
  }
  return out;
}

/** Whether the straight segment from (x0, y0) to (x1, y1) crosses a standing building or a non-gate wall. */
export function segmentBarred(state: SiegeState, closed: Uint8Array, x0: number, y0: number, x1: number, y1: number): boolean {
  const barred = (tx: number, ty: number): boolean => {
    if (tx < 0 || ty < 0 || tx >= N || ty >= N) return true;
    const i = ty * N + tx;
    return closed[i] === 1 || (state.walls[i]! > 0 && state.gates[i] === 0);
  };
  return lineBarred(x0, y0, x1, y1, barred);
}

/** Whether the straight segment from (x0, y0) to (x1, y1) crosses a tile `barred` says no to (both sides of a corner it passes through). */
function lineBarred(x0: number, y0: number, x1: number, y1: number, barred: (tx: number, ty: number) => boolean): boolean {
  let tx = Math.floor(x0), ty = Math.floor(y0);
  const ex = Math.floor(x1), ey = Math.floor(y1);
  if (barred(tx, ty)) return true;
  if (tx === ex && ty === ey) return false;
  const dx = x1 - x0, dy = y1 - y0;
  const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const tDeltaX = stepX !== 0 ? Math.abs(1 / dx) : Number.POSITIVE_INFINITY;
  const tDeltaY = stepY !== 0 ? Math.abs(1 / dy) : Number.POSITIVE_INFINITY;
  let tMaxX = stepX > 0 ? (tx + 1 - x0) * tDeltaX : stepX < 0 ? (x0 - tx) * tDeltaX : Number.POSITIVE_INFINITY;
  let tMaxY = stepY > 0 ? (ty + 1 - y0) * tDeltaY : stepY < 0 ? (y0 - ty) * tDeltaY : Number.POSITIVE_INFINITY;
  for (let k = 0; k < 2 * N && (tx !== ex || ty !== ey); k++) {
    const canX = tx !== ex, canY = ty !== ey;
    if (canX && (!canY || tMaxX < tMaxY)) {
      tx += stepX;
      tMaxX += tDeltaX;
      if (barred(tx, ty)) return true;
    } else if (canY && (!canX || tMaxY < tMaxX)) {
      ty += stepY;
      tMaxY += tDeltaY;
      if (barred(tx, ty)) return true;
    } else {
      if (barred(tx + stepX, ty) || barred(tx, ty + stepY)) return true;
      tx += stepX;
      ty += stepY;
      tMaxX += tDeltaX;
      tMaxY += tDeltaY;
      if (barred(tx, ty)) return true;
    }
  }
  return false;
}

/** How many steps of its path ahead a ship looks for a straight way. */
const SIGHT = 8;
/** This close to the point it aimed at, a ship has reached it and aims anew. */
const KEEP_REACHED = 0.3;
/** How much room a ship wants either side of a new straight way before it takes it. */
const CLEAR = 0.2;
/** How far either side of its middle a way it already took may still be open for it to keep it. */
const KEEP_SLACK = 0.1;

/** Of a straight way's middle line and the two lines `side` either side of it, how many pass nothing barred. */
function openLines(x0: number, y0: number, x1: number, y1: number, barred: (tx: number, ty: number) => boolean, side: number): number {
  const open = lineBarred(x0, y0, x1, y1, barred) ? 0 : 1;
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 1e-9) return 3 * open;
  const nx = (-dy / len) * side, ny = (dx / len) * side;
  return open + (lineBarred(x0 + nx, y0 + ny, x1 + nx, y1 + ny, barred) ? 0 : 1) + (lineBarred(x0 - nx, y0 - ny, x1 - nx, y1 - ny, barred) ? 0 : 1);
}
const clearLine = (x0: number, y0: number, x1: number, y1: number, barred: (tx: number, ty: number) => boolean): boolean =>
  openLines(x0, y0, x1, y1, barred, CLEAR) === 3;

/**
 * WHERE A SHIP HEADS (owner 2026-12-05: "neden zig zag yaparak ilerliyorlar?"). Steering for the middle of the next
 * tile drew a staircase of kinks; a ship instead looks `SIGHT` steps along its path (`next`) and heads for the
 * furthest of them it reaches in a straight line past nothing `barred`, off the tile's middle by its own `lane`.
 * Open ground is crossed in one line; it bends only round what is in its way. A `goal` in plain sight (the middle
 * of the building it goes for) is flown at straight.
 *
 * By a corner the line to a far point came and went with each small step, and a ship aiming anew each tick turned
 * back and forth between two points there (owner 2026-12-16). So it takes a new straight way only with CLEAR room
 * either side of it, and keeps the point it aimed at last (`kept`) while some line of its body (KEEP_SLACK) still
 * passes to it, it has not reached it, and it lies ahead: on ground with less of the way left to go (`toGo`, the
 * path's own measure) than the ground it stands on. A near step may lie aside, or a lane's width behind, where the
 * path turns round a corner, and the far end of its path may lie behind it where the way turns back round a wall.
 */
export function aimAlong(
  x: number, y: number, first: { x: number; y: number }, lane: { x: number; y: number },
  next: (at: { x: number; y: number }) => { x: number; y: number } | null, barred: (tx: number, ty: number) => boolean,
  toGo: (tx: number, ty: number) => number, goal?: { x: number; y: number }, kept?: { x: number; y: number },
): { x: number; y: number } {
  const path = [first];
  let at = first;
  for (let k = 1; k < SIGHT; k++) {
    const step = next(at);
    if (!step || barred(step.x, step.y)) break;
    path.push(step);
    at = step;
  }
  const fresh = freshAim(x, y, path, lane, barred, goal);
  if (!kept || !Number.isFinite(kept.x)) return fresh;
  const kx = kept.x - x, ky = kept.y - y;
  const ahead = toGo(Math.floor(kept.x), Math.floor(kept.y)) < toGo(Math.floor(x), Math.floor(y));
  if (kx * kx + ky * ky <= KEEP_REACHED * KEEP_REACHED || !ahead || openLines(x, y, kept.x, kept.y, barred, KEEP_SLACK) === 0) return fresh;
  return kept;
}

function freshAim(
  x: number, y: number, path: readonly { x: number; y: number }[], lane: { x: number; y: number },
  barred: (tx: number, ty: number) => boolean, goal?: { x: number; y: number },
): { x: number; y: number } {
  if (goal && clearLine(x, y, goal.x + lane.x, goal.y + lane.y, barred)) return { x: goal.x + lane.x, y: goal.y + lane.y };
  const first = path[0]!;
  for (let i = path.length - 1; i > 0; i--) {
    const p = path[i]!;
    const px = p.x + 0.5 + lane.x, py = p.y + 0.5 + lane.y;
    if (clearLine(x, y, px, py, barred)) return { x: px, y: py };
  }
  return { x: first.x + 0.5 + lane.x, y: first.y + 0.5 + lane.y };
}
