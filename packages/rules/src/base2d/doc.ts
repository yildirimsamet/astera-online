import { STARTING_GEMS } from './gems.js';
import { isTrap, validateLayout, type BaseItemType, type LayoutError, type PlacedItem } from './grid.js';
import { commandCenterLevel, startUpgrade, type BaseBuilding, type BaseState, type UpgradeRefusal } from './settle.js';
import type { ShipType } from './ships.js';
import { COC_GLOBALS } from './cocData.generated.js';

/**
 * THE BASE DOCUMENT (v2 plan §3, notebook §10.2f). One base, whole: the economy, where each thing
 * stands, the debris, the army. The server keeps it as one row and runs these functions on it;
 * the client runs the same ones to predict (EN-21). Nothing here mutates its input.
 */
export interface BaseObstacle { id: string; type: string; x: number; y: number; size: number }
/** A trained ship, with the damage it still carries (owner 2026-12-02: wounds persist). */
export interface ArmyShip { ship: ShipType; level: number; hpLost: number }
export interface BaseDoc {
  econ: BaseState;
  /** Top-left tile of every building, wall and trap, by id. */
  placed: Readonly<Record<string, { x: number; y: number }>>;
  obstacles: BaseObstacle[];
  army: ArmyShip[];
  /** The next id number to hand out (`n<k>`). */
  nextId: number;
}
export type LayoutItem = PlacedItem & { level: number };
export type PlaceRefusal = UpgradeRefusal | 'BAD_PLACE';
type Placed = { ok: true; doc: BaseDoc; id: string } | { ok: false; code: 'BAD_PLACE'; errors: LayoutError[] } | { ok: false; code: UpgradeRefusal };

const START: readonly { id: string; type: BaseItemType; x: number; y: number }[] = [
  { id: 'cc', type: 'COMMAND_CENTER', x: 19, y: 19 },
  { id: 'dock1', type: 'BUILDER_DOCK', x: 15, y: 20 },
  { id: 'ref1', type: 'ALLOY_REFINERY', x: 24, y: 16 },
  { id: 'ext1', type: 'CRYSTAL_EXTRACTOR', x: 24, y: 22 },
];
const DEBRIS: readonly [number, number, number][] = [[5, 6, 2], [33, 8, 2], [8, 31, 1], [30, 33, 2], [12, 14, 1], [28, 27, 1], [4, 20, 2], [36, 24, 1]];

/** A new commander's base: Clash of Clans' starting village (CoC start resources, our 500 gems). */
export function starterBase(now: number): BaseDoc {
  return {
    econ: {
      buildings: START.map((s) => ({ id: s.id, type: s.type, level: 1 })),
      resources: { ALLOY: COC_GLOBALS.STARTING_GOLD, CRYSTAL: COC_GLOBALS.STARTING_ELIXIR, DEUTERIUM: 0 },
      gems: STARTING_GEMS,
      boostUntil: 0,
      settledAt: now,
    },
    placed: Object.fromEntries(START.map((s) => [s.id, { x: s.x, y: s.y }])),
    obstacles: DEBRIS.map(([x, y, size], i) => ({ id: `ob${String(i + 1)}`, type: 'DEBRIS', x, y, size })),
    army: [],
    nextId: 1,
  };
}

function itemOf(b: Pick<BaseBuilding, 'id' | 'type' | 'level'>, at: { x: number; y: number }): LayoutItem {
  const { id, type, level } = b;
  if (isTrap(type)) return { id, kind: 'TRAP', type, level, ...at };
  if (type === 'ENERGY_WALL') return { id, kind: 'WALL', type, level, ...at };
  return { id, kind: 'BUILDING', type, level, ...at };
}

/** Everything on the field with its level (obstacles at 0) — the layout check and the siege both read it. */
export function layoutOf(doc: BaseDoc): LayoutItem[] {
  const out: LayoutItem[] = [];
  for (const b of doc.econ.buildings) {
    const at = doc.placed[b.id];
    if (at) out.push(itemOf(b, at));
  }
  for (const o of doc.obstacles) out.push({ id: o.id, kind: 'OBSTACLE', type: o.type, x: o.x, y: o.y, size: o.size, level: 0 });
  return out;
}

/** Put up a new thing at (x, y): the layout must allow it, then its first level starts like any upgrade. */
export function placeNew(doc: BaseDoc, type: BaseItemType, x: number, y: number, now: number): Placed {
  const id = `n${String(doc.nextId)}`;
  const layout = [...layoutOf(doc), itemOf({ id, type, level: 0 }, { x, y })];
  const legal = validateLayout(layout, commandCenterLevel(doc.econ));
  if (!legal.ok) return { ok: false, code: 'BAD_PLACE', errors: legal.errors };
  const started = startUpgrade({ ...doc.econ, buildings: [...doc.econ.buildings, { id, type, level: 0 }] }, id, now);
  if (!started.ok) return { ok: false, code: started.code };
  return { ok: true, id, doc: { ...doc, econ: started.state, placed: { ...doc.placed, [id]: { x, y } }, nextId: doc.nextId + 1 } };
}

/** Move a building, wall or trap; obstacles stay where they fell (CoC). */
export function moveItem(doc: BaseDoc, id: string, x: number, y: number): { ok: true; doc: BaseDoc } | { ok: false; code: 'NO_SUCH_ITEM' } | { ok: false; code: 'BAD_PLACE'; errors: LayoutError[] } {
  if (!doc.placed[id]) return { ok: false, code: 'NO_SUCH_ITEM' };
  const layout = layoutOf(doc).map((i) => i.id === id ? { ...i, x, y } : i);
  const legal = validateLayout(layout, commandCenterLevel(doc.econ));
  if (!legal.ok) return { ok: false, code: 'BAD_PLACE', errors: legal.errors };
  return { ok: true, doc: { ...doc, placed: { ...doc.placed, [id]: { x, y } } } };
}
