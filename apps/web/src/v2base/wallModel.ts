import type { SceneItem } from './baseView.js';
import { tierOf, type Tier } from './spriteModel.js';

/**
 * THE BARRIER'S FIELDS (owner 2026-12-03: "elektro manyetik bariyer"). A straight line of wall tiles is one
 * field between the posts at its ends (`wallPosts`); it is drawn a tile at a time, halfway between two tiles'
 * centres along `along` (world x or z), as strong as the weaker tile (`tier`).
 */
export interface WallLink { a: string; b: string; wx: number; wz: number; along: 'x' | 'z'; tier: Tier; postA: boolean; postB: boolean;
  /** An EMP holds the base: the field is dead, its last current sputtering. */
  dark: boolean;
  /** Either endpoint is a gate: drawn in lower-third amber as an open doorway. */
  gate: boolean }

const weaker = (a: SceneItem, b: SceneItem): Tier => tierOf(a.type, Math.min(a.level, b.level));
const key = (x: number, y: number) => `${String(x)},${String(y)}`;
const standing = (items: readonly SceneItem[]): Map<string, SceneItem> =>
  new Map(items.flatMap((i) => (i.kind === 'WALL' && !i.ruin ? [[key(i.x, i.y), i] as const] : [])));

/** The tiles that wear a post: the ends of a line, its corners, crossings, and every gate. */
export function wallPosts(items: readonly SceneItem[]): Set<string> {
  const walls = standing(items);
  const out = new Set<string>();
  for (const w of walls.values()) {
    if (w.gate) { out.add(w.id); continue; }
    const at = (dx: number, dy: number) => walls.has(key(w.x + dx, w.y + dy));
    const [west, east, north, south] = [at(-1, 0), at(1, 0), at(0, -1), at(0, 1)];
    const alongX = west && east && !north && !south;
    const alongZ = north && south && !west && !east;
    if (!alongX && !alongZ) out.add(w.id);
  }
  return out;
}

export function wallLinks(items: readonly SceneItem[]): WallLink[] {
  const walls = standing(items);
  const posts = wallPosts(items);
  const out: WallLink[] = [];
  for (const p of walls.values()) {
    const east = walls.get(key(p.x + 1, p.y));
    const south = walls.get(key(p.x, p.y + 1));
    const of = (b: SceneItem) => ({
      a: p.id, b: b.id, tier: weaker(p, b), dark: p.dark === true,
      gate: p.gate === true || b.gate === true, postA: posts.has(p.id), postB: posts.has(b.id),
    });
    if (east) out.push({ ...of(east), wx: (p.wx + east.wx) / 2, wz: p.wz, along: 'x' });
    if (south) out.push({ ...of(south), wx: p.wx, wz: (p.wz + south.wz) / 2, along: 'z' });
  }
  return out;
}
