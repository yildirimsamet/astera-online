import type { SceneItem } from './baseView.js';
import { tierOf, type Tier } from './spriteModel.js';

/**
 * THE BARRIER'S FIELDS (owner 2026-12-03: "elektro manyetik bariyer"). A straight line of wall tiles is one
 * field between the posts at its ends (`wallPosts`); it is drawn a tile at a time, halfway between two tiles'
 * centres along `along` (world x or z), as strong as the weaker tile (`tier`). At a gate tile, the field runs
 * up to the gate's two edges (`span: 0.5`) and a post stands at each edge (`wallPostSpots`), none in the middle.
 */
export interface WallLink {
  a: string; b: string; wx: number; wz: number; along: 'x' | 'z';
  /** Length in tiles: 1 between two walls, 0.5 up to a gate's edge. */
  span: number;
  tier: Tier; postA: boolean; postB: boolean;
  /** An EMP holds the base: the field is dead, its last current sputtering. */
  dark: boolean;
}

export interface WallGate { id: string; wx: number; wz: number; along: 'x' | 'z'; tier: Tier; dark: boolean }

export interface WallPost { id: string; wx: number; wz: number; level: number; dark: boolean; gate: boolean }

const weaker = (a: SceneItem, b: SceneItem): Tier => tierOf(a.type, Math.min(a.level, b.level));
const key = (x: number, y: number) => `${String(x)},${String(y)}`;
const standing = (items: readonly SceneItem[]): Map<string, SceneItem> =>
  new Map(items.flatMap((i) => (i.kind === 'WALL' && !i.ruin ? [[key(i.x, i.y), i] as const] : [])));

/** Which axis a gate's opening runs along: the line of its neighbours, or x when tied / alone. */
function gateAlong(w: SceneItem, walls: ReadonlyMap<string, SceneItem>): 'x' | 'z' {
  const has = (dx: number, dy: number) => walls.has(key(w.x + dx, w.y + dy));
  const nx = (has(-1, 0) ? 1 : 0) + (has(1, 0) ? 1 : 0);
  const nz = (has(0, -1) ? 1 : 0) + (has(0, 1) ? 1 : 0);
  return nz > nx ? 'z' : 'x';
}

const connects = (a: SceneItem, b: SceneItem, along: 'x' | 'z', walls: ReadonlyMap<string, SceneItem>): boolean =>
  (!a.gate || gateAlong(a, walls) === along) && (!b.gate || gateAlong(b, walls) === along);

/** The non-gate wall tiles that wear a post at their centre: ends of a line, corners, crossings. */
export function wallPosts(items: readonly SceneItem[]): Set<string> {
  const walls = standing(items);
  const out = new Set<string>();
  for (const w of walls.values()) {
    if (w.gate) continue;
    const at = (dx: number, dy: number, along: 'x' | 'z') => {
      const n = walls.get(key(w.x + dx, w.y + dy));
      return n !== undefined && connects(w, n, along, walls);
    };
    const [west, east, north, south] = [at(-1, 0, 'x'), at(1, 0, 'x'), at(0, -1, 'z'), at(0, 1, 'z')];
    const alongX = west && east && !north && !south;
    const alongZ = north && south && !west && !east;
    if (!alongX && !alongZ) out.add(w.id);
  }
  return out;
}

/** Standing gates with their axis, strength and EMP state (broken gates are gone). */
export function wallGates(items: readonly SceneItem[]): WallGate[] {
  const walls = standing(items);
  const out: WallGate[] = [];
  for (const w of walls.values()) {
    if (!w.gate) continue;
    out.push({ id: w.id, wx: w.wx, wz: w.wz, along: gateAlong(w, walls), tier: tierOf(w.type, w.level), dark: w.dark === true });
  }
  return out;
}

/** Every emitter post's world spot: normal wall posts plus deduplicated gate-edge posts (shared between adjacent gates). */
export function wallPostSpots(items: readonly SceneItem[]): WallPost[] {
  const walls = standing(items);
  const posts = wallPosts(items);
  const out: WallPost[] = [];
  const edgePosts = new Map<string, WallPost>();
  for (const w of walls.values()) {
    if (w.gate) {
      const along = gateAlong(w, walls);
      const edges: readonly (readonly [number, number])[] = along === 'x'
        ? [[w.wx - 0.5, w.wz], [w.wx + 0.5, w.wz]]
        : [[w.wx, w.wz - 0.5], [w.wx, w.wz + 0.5]];
      for (const [wx, wz] of edges) {
        const k = `${String(Math.round(wx * 2))},${String(Math.round(wz * 2))}`;
        const prev = edgePosts.get(k);
        if (prev) {
          prev.level = Math.max(prev.level, w.level);
          prev.dark = prev.dark && w.dark === true;
        } else {
          edgePosts.set(k, { id: `gate-post:${k}`, wx, wz, level: w.level, dark: w.dark === true, gate: true });
        }
      }
      continue;
    }
    if (posts.has(w.id)) out.push({ id: w.id, wx: w.wx, wz: w.wz, level: w.level, dark: w.dark === true, gate: false });
  }
  return [...out, ...edgePosts.values()];
}

export function wallLinks(items: readonly SceneItem[]): WallLink[] {
  const walls = standing(items);
  const posts = wallPosts(items);
  const out: WallLink[] = [];
  const push = (p: SceneItem, q: SceneItem, along: 'x' | 'z') => {
    if ((p.gate && q.gate) || !connects(p, q, along, walls)) return;
    if (!p.gate && !q.gate) {
      out.push({
        a: p.id, b: q.id, along, span: 1, tier: weaker(p, q), dark: p.dark === true,
        postA: posts.has(p.id), postB: posts.has(q.id),
        wx: along === 'x' ? (p.wx + q.wx) / 2 : p.wx,
        wz: along === 'z' ? (p.wz + q.wz) / 2 : p.wz,
      });
      return;
    }
    if (!p.gate) {
      out.push({
        a: p.id, b: q.id, along, span: 0.5, tier: tierOf(p.type, p.level), dark: p.dark === true,
        postA: posts.has(p.id), postB: true,
        wx: along === 'x' ? p.wx + 0.25 : p.wx,
        wz: along === 'z' ? p.wz + 0.25 : p.wz,
      });
      return;
    }
    out.push({
      a: p.id, b: q.id, along, span: 0.5, tier: tierOf(q.type, q.level), dark: q.dark === true,
      postA: true, postB: posts.has(q.id),
      wx: along === 'x' ? q.wx - 0.25 : q.wx,
      wz: along === 'z' ? q.wz - 0.25 : q.wz,
    });
  };
  for (const p of walls.values()) {
    const east = walls.get(key(p.x + 1, p.y));
    const south = walls.get(key(p.x, p.y + 1));
    if (east) push(p, east, 'x');
    if (south) push(p, south, 'z');
  }
  return out;
}
