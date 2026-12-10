import { COC_BUILDINGS, GRID, isBaseItemType, spanAt, type LayoutItem } from '@astera/rules/base2d';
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
  /** Top-left tile and the tiles it covers along x and y (`spanAt`: a turned rectangle's are swapped). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Its model's own long side in tiles, the side it is scaled to before `yaw` turns it. */
  span: number;
  /** Footprint centre in world units. */
  wx: number;
  wz: number;
  /** Turn about the vertical axis, radians. */
  yaw: number;
  /** Drawn this many times its model's size (rubble spreads over what fell). */
  scale?: number;
  /** An EMP holds it (a wall): its post stands, its field is dead. */
  dark?: boolean;
  /** A wall piece turned into a gate: defenders fly through, drawn in lower-third amber. */
  gate?: boolean;
  /** It has fallen: its wreck is drawn. */
  ruin?: boolean;
}

export function tileCentre(x: number, y: number, w: number, h = w): { wx: number; wz: number } {
  return { wx: x + w / 2 - HALF, wz: y + h / 2 - HALF };
}

/** The tile under a ground point, or null off the field. */
export function worldToTile(wx: number, wz: number): { tx: number; ty: number } | null {
  const tx = Math.floor(wx + HALF);
  const ty = Math.floor(wz + HALF);
  if (tx < 0 || ty < 0 || tx >= GRID.size || ty >= GRID.size) return null;
  return { tx, ty };
}


/** A wall runs east–west unless its only neighbours are north or south of it. */
function wallYaw(item: LayoutItem, walls: ReadonlySet<string>): number {
  const has = (dx: number, dy: number) => walls.has(`${String(item.x + dx)},${String(item.y + dy)}`);
  if (has(-1, 0) || has(1, 0)) return 0;
  return has(0, -1) || has(0, 1) ? Math.PI / 2 : 0;
}

export function sceneItems(layout: readonly LayoutItem[]): SceneItem[] {
  const walls = new Set(layout.filter((i) => i.kind === 'WALL').map((i) => `${String(i.x)},${String(i.y)}`));
  return layout.map((item) => {
    const { w, h } = spanAt(item);
    const turned = item.kind === 'BUILDING' && item.turned === true;
    const node = item.kind === 'OBSTACLE'
      ? (KIT_OBSTACLES[item.type] ?? KIT_OBSTACLES.DEBRIS!).node
      : isBaseItemType(item.type) ? modelNode(item.type, item.level) : KIT_OBSTACLES.DEBRIS!.node;
    return {
      id: item.id, kind: item.kind, type: item.type, node, level: item.level, x: item.x, y: item.y, w, h, span: Math.max(w, h),
      ...tileCentre(item.x, item.y, w, h), yaw: item.kind === 'WALL' ? wallYaw(item, walls) : turned ? Math.PI / 2 : 0,
      ...(item.kind === 'WALL' && item.gate ? { gate: true } : {}),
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
  return items.find((i) => tx >= i.x && tx < i.x + i.w && ty >= i.y && ty < i.y + i.h) ?? null;
}

/** How far a defense shoots, in tiles from its centre (the siege's measure); null for anything that does not. */
export function reachOf(type: string): { max: number; min: number } | null {
  const combat = Object.hasOwn(COC_BUILDINGS, type) ? Object.entries(COC_BUILDINGS).find(([id]) => id === type)?.[1].combat : undefined;
  return combat ? { max: combat.range / 100, min: combat.minRange / 100 } : null;
}

/** Each thing's own beat, so a row of the same machine never moves as one. */
export const phaseOf = (item: Pick<SceneItem, 'wx' | 'wz'>): number => Math.abs(item.wx * 7 + item.wz * 13) % (Math.PI * 2);

/** The field's tile nearest to a world point: a ship dropped past the field's edge lands on it. */
export function nearestTile(x: number, z: number): { tx: number; ty: number } {
  const clamp = (v: number) => Math.min(GRID.size - 1, Math.max(0, Math.floor(v + GRID.size / 2)));
  return { tx: clamp(x), ty: clamp(z) };
}

/** Where a ship dropped at a world point lands, in tiles; past the field's edge, on the edge. */
export function dropPoint(x: number, z: number): { x: number; y: number } {
  const at = (v: number) => Math.round(Math.min(GRID.size - 0.5, Math.max(0.2, v + GRID.size / 2)) * 100) / 100;
  return { x: at(x), y: at(z) };
}
