import { SIEGE } from './setup.js';
import type { SiegeBuilding, SiegeState } from './types.js';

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
  private less(a: number, b: number): boolean { return this.d[a]! < this.d[b]! || (this.d[a] === this.d[b] && this.t[a]! < this.t[b]!); }
  private swap(a: number, b: number): void {
    [this.d[a], this.d[b]] = [this.d[b]!, this.d[a]!];
    [this.t[a], this.t[b]] = [this.t[b]!, this.t[a]!];
  }
  push(dist: number, tile: number): void {
    this.d.push(dist); this.t.push(tile);
    for (let i = this.t.length - 1; i > 0;) { const p = (i - 1) >> 1; if (!this.less(i, p)) break; this.swap(i, p); i = p; }
  }
  pop(): [number, number] {
    const top: [number, number] = [this.d[0]!, this.t[0]!];
    const lastD = this.d.pop()!; const lastT = this.t.pop()!;
    if (this.t.length > 0) {
      this.d[0] = lastD; this.t[0] = lastT;
      for (let i = 0; ;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < this.t.length && this.less(l, m)) m = l;
        if (r < this.t.length && this.less(r, m)) m = r;
        if (m === i) break;
        this.swap(i, m); i = m;
      }
    }
    return top;
  }
}

function build(state: SiegeState, targetIdx: number, ignoreWalls: boolean): Float64Array {
  const dist = new Float64Array(N * N).fill(Number.POSITIVE_INFINITY);
  const closed = closedTiles(state, targetIdx);
  const wall = (i: number): boolean => !ignoreWalls && state.walls[i]! > 0;
  const enter = (i: number): number => wall(i) ? wallCost(state.walls[i]!) : 1;
  const open = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < N && y < N && closed[y * N + x] === 0;
  const heap = new Heap();
  const t = state.buildings[targetIdx]!;
  for (let y = t.y; y < t.y + t.h; y++) for (let x = t.x; x < t.x + t.w; x++) { dist[y * N + x] = 0; heap.push(0, y * N + x); }
  while (heap.size > 0) {
    const [d, i] = heap.pop();
    if (d > dist[i]!) continue;
    const x = i % N, y = (i - x) / N;
    for (const [dx, dy] of STEPS) {
      const nx = x + dx, ny = y + dy;
      if (!open(nx, ny)) continue;
      const n = ny * N + nx;
      let step = enter(n);
      if (dx !== 0 && dy !== 0) {
        if (!open(x + dx, y) || !open(x, y + dy) || wall(y * N + x + dx) || wall((y + dy) * N + x) || wall(n)) continue;
        step = DIAGONAL;
      }
      if (d + step < dist[n]!) { dist[n] = d + step; heap.push(d + step, n); }
    }
  }
  return dist;
}

/** Stale fields rebuilt per tick at most; the rest keep serving until their turn (EN-19). */
const REBUILDS_PER_TICK = 2;
/** Cached defender fields untouched for this many ticks are dropped so the map stays small. */
const DEFENDER_FIELD_TTL = 60;

/**
 * The distance field toward building `targetIdx`. A missing one is always built; a stale one
 * (after a fall) is rebuilt while this tick's budget lasts, else the old one serves — it still
 * leads to the target, at worst round a wall that is gone.
 */
export function flowField(state: SiegeState, targetIdx: number, ignoreWalls: boolean): Float64Array {
  const key = `${String(targetIdx)}:${ignoreWalls ? 1 : 0}`;
  let field = state.fields.get(key);
  if (field && state.stale.has(key) && state.rebuildsLeft > 0) {
    state.rebuildsLeft--;
    state.stale.delete(key);
    field = undefined;
  }
  if (!field) { field = build(state, targetIdx, ignoreWalls); state.fields.set(key, field); }
  return field;
}

/** Dijkstra toward one tile for a defending ship: standing buildings and non-gate walls are closed; gates cost 1. */
function buildDefender(state: SiegeState, targetTile: number): Float64Array {
  const dist = new Float64Array(N * N).fill(Number.POSITIVE_INFINITY);
  const closed = closedTiles(state, -1);
  const open = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= N || y >= N) return false;
    const i = y * N + x;
    return closed[i] === 0 && (state.walls[i]! <= 0 || state.gates[i] === 1);
  };
  const heap = new Heap();
  dist[targetTile] = 0;
  heap.push(0, targetTile);
  while (heap.size > 0) {
    const [d, i] = heap.pop();
    if (d > dist[i]!) continue;
    const x = i % N, y = (i - x) / N;
    for (const [dx, dy] of STEPS) {
      const nx = x + dx, ny = y + dy;
      if (!open(nx, ny)) continue;
      let step = 1;
      if (dx !== 0 && dy !== 0) {
        if (!open(x + dx, y) || !open(x, y + dy)) continue;
        step = DIAGONAL;
      }
      const n = ny * N + nx;
      if (d + step < dist[n]!) { dist[n] = d + step; heap.push(d + step, n); }
    }
  }
  return dist;
}

/** Cached defender distance field toward `targetTile`; null when not cached and this tick's rebuild budget is spent. */
export function defenderField(state: SiegeState, targetTile: number): Float64Array | null {
  const entry = state.defenderFields.get(targetTile);
  if (entry) {
    entry.usedAt = state.tick;
    if (entry.stale && state.rebuildsLeft > 0) {
      state.rebuildsLeft--;
      entry.field = buildDefender(state, targetTile);
      entry.stale = false;
    }
    return entry.field;
  }
  if (state.rebuildsLeft <= 0) return null;
  state.rebuildsLeft--;
  const field = buildDefender(state, targetTile);
  state.defenderFields.set(targetTile, { field, stale: false, usedAt: state.tick });
  return field;
}

/** Call whenever a wall or building falls or a hidden one shows: every field goes stale. */
export function invalidateFields(state: SiegeState): void {
  for (const key of state.fields.keys()) state.stale.add(key);
  for (const entry of state.defenderFields.values()) entry.stale = true;
}

/** Start of a tick: refill the rebuild budget and drop defender fields idle for 60 ticks. */
export function beginTick(state: SiegeState): void {
  state.rebuildsLeft = REBUILDS_PER_TICK;
  for (const [tile, entry] of state.defenderFields) {
    if (state.tick - entry.usedAt >= DEFENDER_FIELD_TTL) state.defenderFields.delete(tile);
  }
}

/** The neighbouring tile that gets a ship at (x, y) closest by a step the field allows, or null once it is on 0 or boxed in. */
export function nextStep(state: SiegeState, field: Float64Array, x: number, y: number, ignoreWalls = false): { x: number; y: number } | null {
  const tx = Math.floor(x), ty = Math.floor(y);
  const barred = (i: number): boolean => field[i] === Number.POSITIVE_INFINITY || (!ignoreWalls && state.walls[i]! > 0);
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

/** Next open tile along a defender field: standing buildings and non-gate walls are barred, gates are open. */
export function nextDefenderStep(state: SiegeState, field: Float64Array, closed: Uint8Array, x: number, y: number): { x: number; y: number } | null {
  const tx = Math.floor(x), ty = Math.floor(y);
  const barred = (i: number): boolean => field[i] === Number.POSITIVE_INFINITY || closed[i] === 1 || (state.walls[i]! > 0 && state.gates[i] === 0);
  let best = field[ty * N + tx] ?? Number.POSITIVE_INFINITY;
  if (best === 0) return null;
  let out: { x: number; y: number } | null = null;
  for (const [dx, dy] of STEPS) {
    const nx = tx + dx, ny = ty + dy;
    if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
    const n = ny * N + nx;
    if (barred(n)) continue;
    const d = field[n]!;
    if (d >= best) continue;
    if (dx !== 0 && dy !== 0 && (barred(ty * N + nx) || barred(ny * N + tx))) continue;
    best = d;
    out = { x: nx, y: ny };
  }
  return out;
}

/** Whether the straight segment from (x0, y0) to (x1, y1) crosses any tile barred to a defender (its own `home` is open). */
export function segmentBarred(
  state: SiegeState, closed: Uint8Array, home: SiegeBuilding | undefined,
  x0: number, y0: number, x1: number, y1: number,
): boolean {
  const inHome = (tx: number, ty: number): boolean =>
    home !== undefined && tx >= home.x && tx < home.x + home.w && ty >= home.y && ty < home.y + home.h;
  const barred = (tx: number, ty: number): boolean => {
    if (tx < 0 || ty < 0 || tx >= N || ty >= N) return true;
    if (inHome(tx, ty)) return false;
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
 * passes to it, it has not reached it, and it lies ahead: the way the far end of its path does (a near step may lie
 * aside, or a lane's width behind, where the path turns round a corner).
 */
export function aimAlong(
  x: number, y: number, first: { x: number; y: number }, lane: { x: number; y: number },
  next: (at: { x: number; y: number }) => { x: number; y: number } | null, barred: (tx: number, ty: number) => boolean,
  goal?: { x: number; y: number }, kept?: { x: number; y: number },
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
  const far = path[path.length - 1]!;
  const kx = kept.x - x, ky = kept.y - y, hx = far.x + 0.5 - x, hy = far.y + 0.5 - y;
  if (kx * kx + ky * ky <= KEEP_REACHED * KEEP_REACHED || kx * hx + ky * hy <= 0 || openLines(x, y, kept.x, kept.y, barred, KEEP_SLACK) === 0) return fresh;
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

/** Best open tile orthogonally bordering `home` along `field`, so a defender can step out of its own hangar. */
export function homeExit(
  state: SiegeState, field: Float64Array, closed: Uint8Array, home: SiegeBuilding,
): { dist: number; inX: number; inY: number; outX: number; outY: number } | null {
  let best: { dist: number; inX: number; inY: number; outX: number; outY: number } | null = null;
  const check = (inX: number, inY: number, outX: number, outY: number): void => {
    if (outX < 0 || outY < 0 || outX >= N || outY >= N) return;
    const i = outY * N + outX;
    if (closed[i] === 1 || (state.walls[i]! > 0 && state.gates[i] === 0)) return;
    const dist = field[i]!;
    if (dist < (best?.dist ?? Number.POSITIVE_INFINITY)) best = { dist, inX, inY, outX, outY };
  };
  for (let x = home.x; x < home.x + home.w; x++) {
    check(x, home.y, x, home.y - 1);
    check(x, home.y + home.h - 1, x, home.y + home.h);
  }
  for (let y = home.y; y < home.y + home.h; y++) {
    check(home.x, y, home.x - 1, y);
    check(home.x + home.w - 1, y, home.x + home.w, y);
  }
  return best;
}
