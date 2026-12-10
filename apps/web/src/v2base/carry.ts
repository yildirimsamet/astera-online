import { GRID, canTurn, commandCenterLevel, layoutOf, spanOf, validateLayout, type BaseCommand, type BaseDoc, type Move } from '@astera/rules/base2d';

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
  /** Turned a quarter from how it stood (one rectangle only, `turnCarry`). */
  turn?: true;
}

export function beginCarry(ids: readonly string[], from: Tile, earlier?: Carry): Carry {
  const base = { ids, from, dx: 0, dy: 0, baseX: earlier ? earlier.baseX + earlier.dx : 0, baseY: earlier ? earlier.baseY + earlier.dy : 0 };
  return earlier?.turn ? { ...base, turn: true } : base;
}

/**
 * Where each carried thing stands before this finger's move, and the tiles it covers. A turned one turns about its
 * middle: a 4 × 3 at (x, y) becomes a 3 × 4 at (x, y), a 4 × 2 at (x, y) a 2 × 4 at (x + 1, y − 1).
 */
const standing = (doc: BaseDoc, c: Carry) => c.ids.flatMap((id) => {
  const p = doc.placed[id];
  const b = doc.econ.buildings.find((x) => x.id === id);
  if (!p || !b) return [];
  const was = p.turned === true;
  const turned = c.turn ? !was : was;
  const from = spanOf(b.type, was), { w, h } = spanOf(b.type, turned);
  const shift = c.turn ? { x: Math.trunc((from.w - w) / 2), y: Math.trunc((from.h - h) / 2) } : { x: 0, y: 0 };
  return [{ id, x: p.x + c.baseX + shift.x, y: p.y + c.baseY + shift.y, w, h, turned }];
});

/** The carry kept inside the land that can be built on. */
function inside(doc: BaseDoc, c: Carry, dx: number, dy: number): Carry {
  for (const s of standing(doc, c)) {
    dx = Math.min(GRID.buildMax - s.w + 1 - s.x, Math.max(GRID.buildMin - s.x, dx));
    dy = Math.min(GRID.buildMax - s.h + 1 - s.y, Math.max(GRID.buildMin - s.y, dy));
  }
  return { ...c, dx, dy };
}

/** The finger is over `tile`: carried there, all of it kept inside the land. */
export function carryTo(doc: BaseDoc, c: Carry, tile: Tile): Carry {
  return inside(doc, c, tile.tx - c.from.tx, tile.ty - c.from.ty);
}

/**
 * Turn the one carried rectangle a quarter (owner 2026-12-11: "Dikdörtgen yerleşim … istiyorum"), kept inside the
 * land; a square thing or a row is left as it is.
 */
export function turnCarry(doc: BaseDoc, c: Carry): Carry {
  const [id, ...rest] = c.ids;
  const type = id === undefined ? undefined : doc.econ.buildings.find((b) => b.id === id)?.type;
  if (rest.length > 0 || !type || !canTurn(type)) return c;
  const { turn: _, ...plain } = c;
  return inside(doc, c.turn ? plain : { ...plain, turn: true }, c.dx, c.dy);
}

/** Where the carried things would stand; a turned rectangle says so. */
export const carriedAt = (doc: BaseDoc, c: Carry): (Move & { turned?: true })[] =>
  standing(doc, c).map((s) => ({ id: s.id, x: s.x + c.dx, y: s.y + c.dy, ...(s.turned ? { turned: true as const } : {}) }));

export const carriedDoc = (doc: BaseDoc, c: Carry): BaseDoc => ({
  ...doc,
  placed: { ...doc.placed, ...Object.fromEntries(carriedAt(doc, c).map(({ id, ...at }) => [id, at])) },
});

export const carryFits = (doc: BaseDoc, c: Carry): boolean =>
  validateLayout(layoutOf(carriedDoc(doc, c)), commandCenterLevel(doc.econ)).ok;

/** What letting go here asks the server; null when nothing moved or it does not fit. */
export function carryCommand(doc: BaseDoc, c: Carry): BaseCommand | null {
  const still = carriedAt(doc, c).every((m) => {
    const p = doc.placed[m.id];
    return p?.x === m.x && p.y === m.y && (p.turned === true) === (m.turned === true);
  });
  if (still || !carryFits(doc, c)) return null;
  const moves = carriedAt(doc, c);
  const [only] = moves;
  if (!only) return null;
  return moves.length === 1 ? { kind: 'MOVE', ...only } : { kind: 'LAYOUT', moves };
}
