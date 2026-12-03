import { GRID, commandCenterLevel, footprintOf, layoutOf, validateLayout, type BaseCommand, type BaseDoc } from '@astera/rules/base2d';
import { editedDoc } from './editModel.js';

/**
 * CARRYING A THING (owner 2026-12-03, item 10; measured on CoC). The finger that pressed the chosen thing drags it
 * by the point it took it by; it stays inside the land that can be built on; let go where it fits, it is moved.
 */
interface Tile { tx: number; ty: number }
export interface Carry {
  /** One thing, or a whole row of walls. */
  ids: readonly string[];
  /** The tile the finger took it by. */
  from: Tile;
  /** How far it has been carried by that finger, on top of where it stood when taken. */
  dx: number;
  dy: number;
  /** Where an earlier finger left it, if it did not fit there. */
  baseX: number;
  baseY: number;
}

export function beginCarry(ids: readonly string[], from: Tile, earlier?: Carry): Carry {
  return { ids, from, dx: 0, dy: 0, baseX: earlier ? earlier.baseX + earlier.dx : 0, baseY: earlier ? earlier.baseY + earlier.dy : 0 };
}

const standing = (doc: BaseDoc, c: Carry) => c.ids.flatMap((id) => {
  const p = doc.placed[id];
  const b = doc.econ.buildings.find((x) => x.id === id);
  return p && b ? [{ id, x: p.x + c.baseX, y: p.y + c.baseY, size: footprintOf(b.type) }] : [];
});

/** The finger is over `tile`: carried there, all of it kept inside the land. */
export function carryTo(doc: BaseDoc, c: Carry, tile: Tile): Carry {
  let dx = tile.tx - c.from.tx;
  let dy = tile.ty - c.from.ty;
  for (const s of standing(doc, c)) {
    dx = Math.min(GRID.buildMax - s.size + 1 - s.x, Math.max(GRID.buildMin - s.x, dx));
    dy = Math.min(GRID.buildMax - s.size + 1 - s.y, Math.max(GRID.buildMin - s.y, dy));
  }
  return { ...c, dx, dy };
}

export const carriedAt = (doc: BaseDoc, c: Carry): { id: string; x: number; y: number }[] =>
  standing(doc, c).map((s) => ({ id: s.id, x: s.x + c.dx, y: s.y + c.dy }));

export const carriedDoc = (doc: BaseDoc, c: Carry): BaseDoc =>
  editedDoc(doc, Object.fromEntries(carriedAt(doc, c).map((m) => [m.id, { x: m.x, y: m.y }])));

export const carryFits = (doc: BaseDoc, c: Carry): boolean =>
  validateLayout(layoutOf(carriedDoc(doc, c)), commandCenterLevel(doc.econ)).ok;

/** What letting go here asks the server; null when nothing moved or it does not fit. */
export function carryCommand(doc: BaseDoc, c: Carry): BaseCommand | null {
  if ((c.baseX + c.dx === 0 && c.baseY + c.dy === 0) || !carryFits(doc, c)) return null;
  const moves = carriedAt(doc, c);
  const [only] = moves;
  if (!only) return null;
  return moves.length === 1 ? { kind: 'MOVE', ...only } : { kind: 'LAYOUT', moves };
}
