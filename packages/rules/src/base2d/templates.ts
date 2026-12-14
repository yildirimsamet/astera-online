import { GRID, canLeave, gateLimit, isTrap, limitAt, spanAt, spanOf, type BaseItemType } from './grid.js';
import { levelsOf } from './settle.js';
import { V2_HIDDEN_BUILDINGS } from './weapons.js';
import type { LayoutItem } from './doc.js';

/**
 * READY BASES (v2 plan Faz 5, notebook 5.1). A base for any Command Center level grown from a
 * seed, the way a CoC player lays one out: the Command Center in the middle with the storages and
 * splash defenses packed round it, a wall ring round that core, the single-target defenses on its
 * rim with a second ring, and the collectors and army buildings outside. Buildings keep a tile
 * between them where there is room. Every building, wall and trap the level allows is placed,
 * each at the top level it allows or one below.
 */
const CORE: readonly BaseItemType[] = ['ALLOY_STORAGE', 'CRYSTAL_STORAGE', 'DEUTERIUM_STORAGE', 'MORTAR', 'THORN', 'ARC_PYLON', 'CLAN_HANGAR', 'REPAIR_YARD', 'RADAR_STATION', 'PROBE_BATTERY'];
const RIM: readonly BaseItemType[] = ['BASTION', 'HARPOON'];
const OUTSKIRTS: readonly BaseItemType[] = ['FLEET_HANGAR', 'LAUNCH_PAD', 'SHIPYARD', 'RESEARCH_LAB', 'CAPSULE_LAB', 'MODULE_WORKSHOP', 'ALLOY_REFINERY', 'CRYSTAL_EXTRACTOR', 'DEUTERIUM_DRILL', 'MINING_DOCK', 'WEAPONS_WORKSHOP', 'INTERCEPT_RAMP', 'BUILDER_DOCK'];
const TRAPS: readonly BaseItemType[] = ['PLASMA_MINE', 'PULSE_SPRING', 'EMP_TRAP'];
const MID = GRID.size / 2;
const N: number = GRID.size;

/** Mulberry32: small, fast, the same numbers for the same seed everywhere. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The highest level of a type a Command Center at `km` allows (the Command Center is `km` itself). */
export function topLevelAt(type: BaseItemType, km: number): number {
  if (type === 'COMMAND_CENTER') return km;
  let top = 0;
  levelsOf(type).forEach((l, i) => { if (l.km <= km) top = i + 1; });
  return top;
}

/** How many of a type a ready base at `km` holds: its limit, none while hidden or before its first level opens. */
const countAt = (type: BaseItemType, km: number): number =>
  (V2_HIDDEN_BUILDINGS.has(type) || topLevelAt(type, km) <= 0 ? 0 : limitAt(type, km));

const inside = (x: number, y: number, w: number, h = w): boolean =>
  x >= GRID.buildMin && y >= GRID.buildMin && x + w - 1 <= GRID.buildMax && y + h - 1 <= GRID.buildMax;

export function templateBase(km: number, seed: number): LayoutItem[] {
  const random = rng(seed);
  /** 1 = something stands here; 2 = a building's one-tile margin (free, but kept free of other buildings). */
  const grid = new Uint8Array(N * N);
  const out: LayoutItem[] = [];
  const counts = new Map<string, number>();

  const fits = (x: number, y: number, w: number, h: number, margin: boolean): boolean => {
    if (!inside(x, y, w, h)) return false;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      const v = grid[j * N + i]!;
      if (v === 1 || (margin && v === 2)) return false;
    }
    return true;
  };
  const mark = (x: number, y: number, w: number, h: number, margin: boolean) => {
    if (margin) {
      for (let j = Math.max(0, y - 1); j <= Math.min(N - 1, y + h); j++) for (let i = Math.max(0, x - 1); i <= Math.min(N - 1, x + w); i++) {
        if (grid[j * N + i] === 0) grid[j * N + i] = 2;
      }
    }
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) grid[j * N + i] = 1;
  };
  const levelFor = (type: BaseItemType): number => {
    const top = topLevelAt(type, km);
    return type === 'COMMAND_CENTER' || type === 'ENERGY_WALL' ? top : Math.max(1, top - (random() < 0.25 ? 1 : 0));
  };
  const add = (type: BaseItemType, x: number, y: number) => {
    const n = (counts.get(type) ?? 0) + 1;
    counts.set(type, n);
    const id = type === 'COMMAND_CENTER' ? 'cc' : `${type.toLowerCase()}-${String(n)}`;
    const level = levelFor(type);
    if (isTrap(type)) out.push({ id, kind: 'TRAP', type, x, y, level });
    else if (type === 'ENERGY_WALL') out.push({ id, kind: 'WALL', type, x, y, level });
    else out.push({ id, kind: 'BUILDING', type, x, y, level });
  };
  /** Put one of `type` as near `(tx, ty)` (its centre) as fits; a building first tries to keep its margin. */
  const place = (type: BaseItemType, tx: number, ty: number): [number, number] | null => {
    const { w, h } = spanOf(type);
    const building = !isTrap(type);
    for (const margin of building ? [true, false] : [false]) {
      let best: { x: number; y: number; d: number } | null = null;
      for (let y = GRID.buildMin; y <= GRID.buildMax - h + 1; y++) for (let x = GRID.buildMin; x <= GRID.buildMax - w + 1; x++) {
        if (!fits(x, y, w, h, margin)) continue;
        const d = Math.hypot(x + w / 2 - tx, y + h / 2 - ty) + random() * 0.8;
        if (!best || d < best.d) best = { x, y, d };
      }
      if (best) { mark(best.x, best.y, w, h, building); add(type, best.x, best.y); return [best.x + w / 2, best.y + h / 2]; }
    }
    return null;
  };
  /** Round the centre at `radius`, the k-th of n, turned by `turn`. */
  const around = (k: number, n: number, radius: number, turn: number): [number, number] => {
    const a = turn + (2 * Math.PI * k) / Math.max(1, n);
    return [MID + Math.cos(a) * radius, MID + Math.sin(a) * radius];
  };
  const bounds = () => {
    let x0 = N, y0 = N, x1 = 0, y1 = 0;
    for (const i of out) {
      if (i.kind !== 'BUILDING') continue;
      const { w, h } = spanAt(i);
      x0 = Math.min(x0, i.x); y0 = Math.min(y0, i.y); x1 = Math.max(x1, i.x + w - 1); y1 = Math.max(y1, i.y + h - 1);
    }
    return { x0, y0, x1, y1 };
  };
  let walls = countAt('ENERGY_WALL', km);
  const wallAt = (x: number, y: number): boolean => {
    if (walls <= 0 || !inside(x, y, 1) || grid[y * N + x] === 1) return false;
    grid[y * N + x] = 1;
    add('ENERGY_WALL', x, y);
    walls--;
    return true;
  };
  /** A wall ring one free tile outside the buildings placed so far, walked round from a seeded corner. */
  const ring = () => {
    const b = bounds();
    const x0 = b.x0 - 2, y0 = b.y0 - 2, x1 = b.x1 + 2, y1 = b.y1 + 2;
    const path: [number, number][] = [];
    for (let x = x0; x < x1; x++) path.push([x, y0]);
    for (let y = y0; y < y1; y++) path.push([x1, y]);
    for (let x = x1; x > x0; x--) path.push([x, y1]);
    for (let y = y1; y > y0; y--) path.push([x0, y]);
    const start = Math.floor(random() * path.length);
    for (let k = 0; k < path.length && walls > 0; k++) {
      const [x, y] = path[(start + k) % path.length]!;
      wallAt(x, y);
    }
  };

  // The core: the Command Center, then what an attacker comes for and what guards it from splash.
  const cc = spanOf('COMMAND_CENTER').w;
  mark(MID - cc / 2, MID - cc / 2, cc, cc, true);
  add('COMMAND_CENTER', MID - cc / 2, MID - cc / 2);
  const turn = random() * Math.PI * 2;
  const guns = RIM.flatMap((t) => Array.from({ length: countAt(t, km) }, () => t));
  const core = CORE.flatMap((t) => Array.from({ length: countAt(t, km) }, () => t));
  // One or two guns cannot ring a core: they hug the Command Center, and the storages gather at them.
  const fewGuns = guns.length <= 2;
  if (fewGuns) {
    const at = guns.map((t, k) => place(t, ...around(k, guns.length, 3.5, turn))).filter((g) => g !== null);
    core.forEach((t, k) => { const g = at[k % Math.max(1, at.length)]; place(t, ...(g ?? around(k, core.length, 3.5, turn))); });
  } else {
    core.forEach((t, k) => { place(t, ...around(k, core.length, 3.5, turn)); });
  }
  ring();
  // The rim: the single-target guns just outside the ring, spread all round.
  const rim = fewGuns ? [] : guns;
  const coreBox = bounds();
  // Just outside the ring (two tiles out, one wide); with no walls yet, close in on the core.
  // Aimed no further than a Bastion (9 tiles) can still reach the Command Center from; a taken spot moves it out to the nearest free one.
  const rimRadius = Math.min(Math.max(coreBox.x1 - coreBox.x0, coreBox.y1 - coreBox.y0) / 2 + (countAt('ENERGY_WALL', km) > 0 ? 4 : 2), 7.5);
  rim.forEach((t, k) => { place(t, ...around(k, rim.length, rimRadius, turn + Math.PI / Math.max(1, rim.length))); });
  if (walls > 0) ring();
  // Walls the rings could not take double up beside the walls already standing, nearest the centre first.
  while (walls > 0) {
    let best: { x: number; y: number; d: number } | null = null;
    for (const w of out) {
      if (w.kind !== 'WALL') continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const x = w.x + dx, y = w.y + dy;
        if (!inside(x, y, 1) || grid[y * N + x] === 1) continue;
        const d = Math.hypot(x + 0.5 - MID, y + 0.5 - MID);
        if (!best || d < best.d) best = { x, y, d };
      }
    }
    if (!best) break;
    wallAt(best.x, best.y);
  }
  // The outskirts: the army and the collectors, spread round outside.
  const outer = OUTSKIRTS.flatMap((t) => Array.from({ length: countAt(t, km) }, () => t));
  outer.forEach((t, k) => { place(t, ...around(k, outer.length, 15, turn + 0.3)); });
  // Traps where attackers walk in: round the core ring.
  const traps = TRAPS.flatMap((t) => Array.from({ length: countAt(t, km) }, () => t));
  traps.forEach((t, k) => { place(t, ...around(k, traps.length, rimRadius - 1.5, turn + 0.7 + random())); });
  placeGates(out, km);
  return out;
}

/** Turn up to min(gateLimit(km), 4) passable outer-ring walls into gates, spread evenly by angle from the centre. */
function placeGates(out: LayoutItem[], km: number): void {
  const want = Math.min(gateLimit(km), 4);
  if (want <= 0) return;
  const blocked = new Uint8Array(N * N);
  for (const item of out) {
    if (item.kind === 'BUILDING') {
      const { w, h } = spanAt(item);
      for (let y = item.y; y < item.y + h; y++) for (let x = item.x; x < item.x + w; x++) blocked[y * N + x] = 1;
    } else if (item.kind === 'WALL') {
      blocked[item.y * N + item.x] = 1;
    }
  }
  const outside = new Uint8Array(N * N);
  const queue = [0];
  outside[0] = 1;
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++]!;
    const x = cur % N, y = (cur - x) / N;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const next = ny * N + nx;
      if (outside[next] === 1 || blocked[next] === 1) continue;
      outside[next] = 1;
      queue.push(next);
    }
  }
  const free = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < N && y < N && blocked[y * N + x] === 0;
  const isOut = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < N && y < N && outside[y * N + x] === 1;
  const walls = out.filter((i): i is Extract<LayoutItem, { kind: 'WALL' }> => i.kind === 'WALL');
  const passable = walls.filter((w) => (free(w.x - 1, w.y) && free(w.x + 1, w.y)) || (free(w.x, w.y - 1) && free(w.x, w.y + 1)));
  const outer = passable.filter((w) =>
    (free(w.x - 1, w.y) && free(w.x + 1, w.y) && (isOut(w.x - 1, w.y) || isOut(w.x + 1, w.y)))
    || (free(w.x, w.y - 1) && free(w.x, w.y + 1) && (isOut(w.x, w.y - 1) || isOut(w.x, w.y + 1))));
  const pool = outer.length > 0 ? outer : passable;
  if (pool.length === 0) return;
  const info = pool.map((w) => ({ w, a: Math.atan2(w.y + 0.5 - MID, w.x + 0.5 - MID), r: Math.hypot(w.x + 0.5 - MID, w.y + 0.5 - MID) }));
  const chosen = new Set<string>();
  const angDist = (a: number, b: number): number => {
    const d = Math.abs(a - b);
    return Math.min(d, 2 * Math.PI - d);
  };
  for (let k = 0; k < want; k++) {
    const target = -Math.PI + (2 * Math.PI * k) / want;
    let best: (typeof info)[number] | null = null;
    for (const c of info) {
      if (chosen.has(c.w.id)) continue;
      if (!best) { best = c; continue; }
      const dC = angDist(c.a, target), dB = angDist(best.a, target);
      if (dC < dB - 1e-9 || (Math.abs(dC - dB) <= 1e-9 && (c.r > best.r || (c.r === best.r && c.w.id < best.w.id)))) best = c;
    }
    if (!best) break;
    best.w.gate = true;
    chosen.add(best.w.id);
  }
  // Ensure every FLEET_HANGAR can reach (0,0); if any is still boxed in by a wall, open one adjacent wall tile.
  for (const h of out) {
    if (h.kind !== 'BUILDING' || h.type !== 'FLEET_HANGAR' || canLeave(out, h.id)) continue;
    for (const w of walls) {
      if (w.gate || chosen.size >= gateLimit(km)) continue;
      w.gate = true;
      if (canLeave(out, h.id)) { chosen.add(w.id); break; }
      delete w.gate;
    }
  }
}
