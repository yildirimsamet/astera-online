import { COC_BUILDINGS, GRID, footprintOf, isBaseItemType, type LayoutItem } from '@astera/rules/base2d';
import { KIT_OBSTACLES, modelNode } from './kitModels.js';

/**
 * THE 3D BASE'S GEOMETRY (notebook §10.7, step 4.2). Tile (x, y) of the 42×42 field is world
 * (x, z) with the field's centre at the origin; one tile is one unit, so the kit's models stand
 * on their tiles at scale 1. The scene draws one instanced mesh per kit node.
 */
const HALF = GRID.size / 2;

export interface SceneItem {
  id: string;
  kind: LayoutItem['kind'];
  type: string;
  node: string;
  level: number;
  /** Top-left tile and footprint. */
  x: number;
  y: number;
  size: number;
  /** Footprint centre in world units. */
  wx: number;
  wz: number;
  /** Turn about the vertical axis, radians. */
  yaw: number;
}

export function tileCentre(x: number, y: number, size: number): { wx: number; wz: number } {
  return { wx: x + size / 2 - HALF, wz: y + size / 2 - HALF };
}

/** The tile under a ground point, or null off the field. */
export function worldToTile(wx: number, wz: number): { tx: number; ty: number } | null {
  const tx = Math.floor(wx + HALF);
  const ty = Math.floor(wz + HALF);
  if (tx < 0 || ty < 0 || tx >= GRID.size || ty >= GRID.size) return null;
  return { tx, ty };
}

const sizeOf = (item: LayoutItem): number => (item.kind === 'OBSTACLE' ? item.size : footprintOf(item.type));

/** A wall runs east–west unless its only neighbours are north or south of it. */
function wallYaw(item: LayoutItem, walls: ReadonlySet<string>): number {
  const has = (dx: number, dy: number) => walls.has(`${String(item.x + dx)},${String(item.y + dy)}`);
  if (has(-1, 0) || has(1, 0)) return 0;
  return has(0, -1) || has(0, 1) ? Math.PI / 2 : 0;
}

export function sceneItems(layout: readonly LayoutItem[]): SceneItem[] {
  const walls = new Set(layout.filter((i) => i.kind === 'WALL').map((i) => `${String(i.x)},${String(i.y)}`));
  return layout.map((item) => {
    const size = sizeOf(item);
    const node = item.kind === 'OBSTACLE'
      ? (KIT_OBSTACLES[item.type] ?? KIT_OBSTACLES.DEBRIS!).node
      : isBaseItemType(item.type) ? modelNode(item.type, item.level) : KIT_OBSTACLES.DEBRIS!.node;
    return {
      id: item.id, kind: item.kind, type: item.type, node, level: item.level, x: item.x, y: item.y, size,
      ...tileCentre(item.x, item.y, size), yaw: item.kind === 'WALL' ? wallYaw(item, walls) : 0,
    };
  });
}

export function groupByNode(items: readonly SceneItem[]): Map<string, SceneItem[]> {
  const out = new Map<string, SceneItem[]>();
  for (const item of items) {
    const list = out.get(item.node);
    if (list) list.push(item); else out.set(item.node, [item]);
  }
  return out;
}

/** The thing whose footprint covers tile (tx, ty), or null. */
export function itemAt(items: readonly SceneItem[], tx: number, ty: number): SceneItem | null {
  return items.find((i) => tx >= i.x && tx < i.x + i.size && ty >= i.y && ty < i.y + i.size) ?? null;
}

/**
 * Orthographic zoom in screen pixels per world unit. The camera looks down a diagonal, so a field
 * of n tiles spans n·√2 across: fully out shows the whole field, the start shows the heart of the
 * base (28 tiles; a phone is narrow), fully in shows about ten tiles.
 */
export function zoomLimits(widthPx: number): { min: number; start: number; max: number } {
  const across = (tiles: number) => widthPx / (tiles * Math.SQRT2);
  return { min: across(GRID.size), start: across(28), max: widthPx / 10 };
}

export function clampTarget(x: number, z: number): { x: number; z: number } {
  const clamp = (v: number) => Math.min(HALF, Math.max(-HALF, v));
  return { x: clamp(x), z: clamp(z) };
}

/** How far a defense shoots, in tiles from its centre (the siege's measure); null for anything that does not. */
export function reachOf(type: string): { max: number; min: number } | null {
  const combat = Object.hasOwn(COC_BUILDINGS, type) ? Object.entries(COC_BUILDINGS).find(([id]) => id === type)?.[1].combat : undefined;
  return combat ? { max: combat.range / 100, min: combat.minRange / 100 } : null;
}
