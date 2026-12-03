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

/** Tiles under a standing building other than `targetIdx`. */
export function closedTiles(state: SiegeState, targetIdx: number): Uint8Array {
  const closed = new Uint8Array(N * N);
  for (const b of state.buildings) {
    if (!b.alive || !b.revealed || b.idx === targetIdx) continue;   // a hidden one must not bend a path
    for (let y = b.y; y < b.y + b.size; y++) for (let x = b.x; x < b.x + b.size; x++) closed[y * N + x] = 1;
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
  for (let y = t.y; y < t.y + t.size; y++) for (let x = t.x; x < t.x + t.size; x++) { dist[y * N + x] = 0; heap.push(0, y * N + x); }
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

/** Call whenever a wall or building falls or a hidden one shows: every field goes stale. */
export function invalidateFields(state: SiegeState): void {
  for (const key of state.fields.keys()) state.stale.add(key);
}

/** Start of a tick: refill the rebuild budget. */
export function beginTick(state: SiegeState): void {
  state.rebuildsLeft = REBUILDS_PER_TICK;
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
