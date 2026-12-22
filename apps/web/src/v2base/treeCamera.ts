import type { TreeNodeId } from '@astera/rules/base2d';
import { TREE_POSITIONS, TREE_WORLD, type TreePoint } from './treeModel.js';

/**
 * THE TREE CANVAS'S CAMERA: plain numbers in, plain numbers out. `x`/`y` is where the canvas's top-left corner sits on
 * the screen, `zoom` the screen pixels per canvas unit. One finger pans, two zoom about their middle; the canvas can
 * never be dragged further off the screen than `margin`.
 */
export interface TreeCamera { x: number; y: number; zoom: number }
export interface TreeScreen { width: number; height: number }
export interface TreePinch { factor: number; x: number; y: number; dx: number; dy: number }

/** `start`: a node's 12 px name is 11 px on the screen, the kit's floor (G-10). Under `far` names give way to pictures. */
export const TREE_ZOOM = { min: 0.42, max: 1.5, start: 0.95, far: 0.8, margin: 24 } as const;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** One axis: the canvas edge stays within `margin` of the screen's; smaller than the screen it sits in the middle. */
function axis(offset: number, canvas: number, screen: number): number {
  const m = TREE_ZOOM.margin;
  if (canvas + 2 * m <= screen) return (screen - canvas) / 2;
  return clamp(offset, screen - canvas - m, m);
}

export function clampTreeView(c: TreeCamera, screen: TreeScreen): TreeCamera {
  const zoom = clamp(c.zoom, TREE_ZOOM.min, TREE_ZOOM.max);
  return { zoom, x: axis(c.x, TREE_WORLD.width * zoom, screen.width), y: axis(c.y, TREE_WORLD.height * zoom, screen.height) };
}

/** The view a visit opens on: near enough to read, the trunk's row across the bottom; or, given the node to research next, that node in the middle. */
export function initialTreeView(screen: TreeScreen, next: TreeNodeId | null = null): TreeCamera {
  const zoom = TREE_ZOOM.start;
  const at = TREE_POSITIONS[next ?? 'WIDE_STORES'];
  return clampTreeView({ zoom, x: screen.width / 2 - at.x * zoom, y: next === null ? screen.height - 56 - (at.y + 90) * zoom : screen.height / 2 - at.y * zoom }, screen);
}

/** The whole tree's width on the screen, from the trunk up. */
export function wholeTreeView(screen: TreeScreen): TreeCamera {
  const zoom = clamp((screen.width - 8) / TREE_WORLD.width, TREE_ZOOM.min, TREE_ZOOM.far - 0.01);
  const trunk = TREE_POSITIONS.WIDE_STORES;
  return clampTreeView({ zoom, x: screen.width / 2 - trunk.x * zoom, y: screen.height - 56 - (trunk.y + 90) * zoom }, screen);
}

export const worldToScreen = (c: TreeCamera, p: TreePoint): TreePoint => ({ x: c.x + p.x * c.zoom, y: c.y + p.y * c.zoom });

export const pannedTree = (c: TreeCamera, screen: TreeScreen, dx: number, dy: number): TreeCamera =>
  clampTreeView({ ...c, x: c.x + dx, y: c.y + dy }, screen);

/** Two fingers: the canvas point between them stays under them while the spread zooms and the middle's drift pans. */
export function pinchedTree(c: TreeCamera, screen: TreeScreen, p: TreePinch): TreeCamera {
  const zoom = clamp(c.zoom * p.factor, TREE_ZOOM.min, TREE_ZOOM.max);
  const k = zoom / c.zoom;
  return clampTreeView({ zoom, x: p.x - (p.x - c.x) * k + p.dx, y: p.y - (p.y - c.y) * k + p.dy }, screen);
}
