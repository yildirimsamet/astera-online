import type { SceneItem } from './baseView.js';
import { tierOf, type Tier } from './spriteModel.js';

/**
 * THE BARRIER'S FIELDS (owner 2026-12-03: "elektro manyetik bariyer"). A wall tile is a post; two standing
 * posts side by side hold a field between them, drawn halfway between their centres along `along` (world x
 * or z), as strong as the weaker post (`tier`).
 */
export interface WallLink { a: string; b: string; wx: number; wz: number; along: 'x' | 'z'; tier: Tier }

const weaker = (a: SceneItem, b: SceneItem): Tier => tierOf(a.type, Math.min(a.level, b.level));

export function wallLinks(items: readonly SceneItem[]): WallLink[] {
  const posts = new Map<string, SceneItem>();
  for (const i of items) if (i.kind === 'WALL' && !i.ruin) posts.set(`${String(i.x)},${String(i.y)}`, i);
  const out: WallLink[] = [];
  for (const p of posts.values()) {
    const east = posts.get(`${String(p.x + 1)},${String(p.y)}`);
    const south = posts.get(`${String(p.x)},${String(p.y + 1)}`);
    if (east) out.push({ a: p.id, b: east.id, wx: (p.wx + east.wx) / 2, wz: p.wz, along: 'x', tier: weaker(p, east) });
    if (south) out.push({ a: p.id, b: south.id, wx: p.wx, wz: (p.wz + south.wz) / 2, along: 'z', tier: weaker(p, south) });
  }
  return out;
}
