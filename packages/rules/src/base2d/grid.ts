import { COC_BUILDINGS, COC_COUNTS_PER_KM, COC_TRAPS, type CocBuildingId, type CocTrapId } from './cocData.generated.js';
import { ASTERA_BUILDINGS, DEUTERIUM_DRILL_FROM_KM, DEUTERIUM_STORAGE_FROM_KM, SECOND_DRILL_FROM_KM, isAsteraBuilding, type AsteraBuildingId } from './asteraBuildings.js';

/**
 * THE BASE FIELD (v2 plan §3.1). 42×42 whole tiles: a 36×36 build area on tiles 3..38 inside a
 * 3-tile deploy strip. An item's (x, y) is its top-left tile; it covers [x, x+w) × [y, y+h) (`spanOf`).
 */
export const GRID = { size: 42, strip: 3, buildMin: 3, buildMax: 38 } as const;

/** Astera's own buildings, beside the Clash of Clans ones (plan §3.1, `ASTERA_BUILDINGS`). */
export type BaseBuildingType = CocBuildingId | AsteraBuildingId;
/** Anything a builder puts up and levels: a building, a wall, a trap. */
export type BaseItemType = BaseBuildingType | CocTrapId;

export type PlacedItem =
  /** `turned`: a rectangular building turned a quarter (`spanOf`); absent on a square one and on older records. */
  | { id: string; kind: 'BUILDING'; type: BaseBuildingType; x: number; y: number; turned?: true }
  | { id: string; kind: 'WALL'; type: 'ENERGY_WALL'; x: number; y: number; gate?: true }
  | { id: string; kind: 'TRAP'; type: CocTrapId; x: number; y: number }
  /** A space-debris obstacle (CoC obstacle): blocks building, never the attacker. */
  | { id: string; kind: 'OBSTACLE'; type: string; x: number; y: number; size: number };

export type LayoutError =
  | { code: 'OUT_OF_BOUNDS'; id: string }
  | { code: 'OVERLAP'; id: string; with: string }
  | { code: 'OVER_LIMIT'; id: string; type: string; limit: number }
  | { code: 'NO_COMMAND_CENTER' };

export const isTrap = (type: BaseItemType): type is CocTrapId => Object.hasOwn(COC_TRAPS, type);

/** A known building, wall or trap type — for parsing what comes over the wire. */
export const isBaseItemType = (v: string): v is BaseItemType =>
  isAsteraBuilding(v) || Object.hasOwn(COC_BUILDINGS, v) || Object.hasOwn(COC_TRAPS, v);

/** A thing's tiles on the ground: `w` along x (east), `h` along y (south). */
export interface Span { w: number; h: number }

/**
 * RECTANGULAR BUILDINGS (owner 2026-12-11: "Dikdörtgen yerleşim … istiyorum"; "Fleet hangar … dikdörtgen kalabilir.
 * Pist gibi"), unturned: the long side runs along x. Everything else is its square CoC/plan `footprint`.
 */
const SHAPES: Partial<Readonly<Record<BaseItemType, Span>>> = { FLEET_HANGAR: { w: 4, h: 3 }, COMMAND_PAD: { w: 6, h: 3 } };

function footprintOf(type: BaseItemType): number {
  if (isTrap(type)) return COC_TRAPS[type].footprint;
  if (isAsteraBuilding(type)) return ASTERA_BUILDINGS[type].footprint;
  return COC_BUILDINGS[type].footprint;
}

/** Whether a type is a rectangle, so it can be turned a quarter. */
export const canTurn = (type: BaseItemType): boolean => SHAPES[type] !== undefined;

/** The tiles a type covers, turned a quarter (`w` and `h` swapped) when `turned`. */
export function spanOf(type: BaseItemType, turned = false): Span {
  const shape = SHAPES[type];
  if (!shape) { const f = footprintOf(type); return { w: f, h: f }; }
  return turned ? { w: shape.h, h: shape.w } : shape;
}

/** The tiles a placed thing covers. */
export const spanAt = (item: PlacedItem): Span =>
  item.kind === 'OBSTACLE' ? { w: item.size, h: item.size } : spanOf(item.type, item.kind === 'BUILDING' && item.turned === true);

/**
 * WALL PIECES PER COMMAND CENTER LEVEL (owner 2026-12-04, L9): a quarter to a half more than CoC's Town Hall of
 * the same level (25, 50, 75, 100, 125, 175, 225, 250, 275), in round numbers.
 */
const WALLS_AT: Readonly<Record<number, number>> = { 2: 35, 3: 70, 4: 100, 5: 140, 6: 170, 7: 230, 8: 300, 9: 340, 10: 370 };

/** How many of a type a Command Center level allows (0 before it unlocks). */
export function limitAt(type: BaseItemType, km: number): number {
  if (isAsteraBuilding(type)) return km >= ASTERA_BUILDINGS[type].levels[0]!.km ? 1 : 0;
  if (type === 'ENERGY_WALL') return WALLS_AT[km] ?? 0;
  const allowed = COC_COUNTS_PER_KM[km]?.[type] ?? 0;
  if (type === 'DEUTERIUM_DRILL' && km >= DEUTERIUM_DRILL_FROM_KM) return Math.max(km >= SECOND_DRILL_FROM_KM ? 2 : 1, allowed);
  return type === 'DEUTERIUM_STORAGE' && km >= DEUTERIUM_STORAGE_FROM_KM ? Math.max(1, allowed) : allowed;
}

/** How many wall pieces may be gates at Command Center `km` (2 at KM 2, +2 per further unlocked wall level). */
export function gateLimit(km: number): number {
  let top = 0;
  for (const l of COC_BUILDINGS.ENERGY_WALL.levels) if (l.km <= km) top = l.level;
  return top >= 2 ? 2 * (top - 1) : 0;
}

/**
 * Whether a base layout is legal at this Command Center level: whole tiles, inside the build
 * area, nothing overlapping, no type beyond its count, exactly one Command Center. Errors come
 * in input order, one per offending item, so the client can mark each.
 */
export function validateLayout(items: readonly PlacedItem[], km: number): { ok: true } | { ok: false; errors: LayoutError[] } {
  const errors: LayoutError[] = [];
  const owner = new Map<number, string>();
  const used = new Map<string, number>();
  if (!items.some((item) => item.kind === 'BUILDING' && item.type === 'COMMAND_CENTER')) errors.push({ code: 'NO_COMMAND_CENTER' });
  for (const item of items) {
    const { w, h } = spanAt(item);
    const inside = Number.isInteger(item.x) && Number.isInteger(item.y) && Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0
      && item.x >= GRID.buildMin && item.y >= GRID.buildMin && item.x + w - 1 <= GRID.buildMax && item.y + h - 1 <= GRID.buildMax;
    if (!inside) { errors.push({ code: 'OUT_OF_BOUNDS', id: item.id }); continue; }
    let hit: string | undefined;
    for (let y = item.y; y < item.y + h; y++) for (let x = item.x; x < item.x + w; x++) {
      const key = y * GRID.size + x;
      hit ??= owner.get(key);
      if (!owner.has(key)) owner.set(key, item.id);
    }
    if (hit !== undefined) errors.push({ code: 'OVERLAP', id: item.id, with: hit });
    if (item.kind === 'OBSTACLE') continue;
    const count = (used.get(item.type) ?? 0) + 1;
    used.set(item.type, count);
    const limit = limitAt(item.type, km);
    if (count > limit) errors.push({ code: 'OVER_LIMIT', id: item.id, type: item.type, limit });
  }
  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}

/**
 * WHERE THE ATTACKER MAY DROP A SHIP (plan §3.1). 1 marks a tile no ship may be dropped on: the
 * tiles of every building and wall and the one-tile ring around each. Traps and obstacles mark
 * nothing — a hidden trap must not give itself away. Off-field points are refused by `canDeployAt`.
 */
export function deployMask(items: readonly PlacedItem[]): Uint8Array {
  const mask = new Uint8Array(GRID.size * GRID.size);
  for (const item of items) {
    if (item.kind !== 'BUILDING' && item.kind !== 'WALL') continue;
    const { w, h } = spanAt(item);
    for (let y = Math.max(0, item.y - 1); y <= Math.min(GRID.size - 1, item.y + h); y++) {
      for (let x = Math.max(0, item.x - 1); x <= Math.min(GRID.size - 1, item.x + w); x++) mask[y * GRID.size + x] = 1;
    }
  }
  return mask;
}

/** A drop point in tile units (fractions allowed): on the field and on an open tile. */
export function canDeployAt(mask: Uint8Array, x: number, y: number): boolean {
  if (!(x >= 0 && y >= 0 && x < GRID.size && y < GRID.size)) return false;
  return mask[Math.floor(y) * GRID.size + Math.floor(x)] === 0;
}

/** Whether ships leaving `hangarId` can reach tile (0, 0) without crossing standing buildings or non-gate walls. */
export function canLeave(layout: readonly PlacedItem[], hangarId: string): boolean {
  const hangar = layout.find((i): i is Extract<PlacedItem, { kind: 'BUILDING' }> => i.id === hangarId && i.kind === 'BUILDING');
  if (!hangar) return false;
  const n = GRID.size;
  const blocked = new Uint8Array(n * n);
  for (const item of layout) {
    if (item.kind === 'BUILDING' && item.id !== hangarId) {
      const { w, h } = spanAt(item);
      for (let y = item.y; y < item.y + h; y++) for (let x = item.x; x < item.x + w; x++) blocked[y * n + x] = 1;
    } else if (item.kind === 'WALL' && !item.gate) {
      blocked[item.y * n + item.x] = 1;
    }
  }
  const seen = new Uint8Array(n * n);
  const queue: number[] = [];
  const hs = spanAt(hangar);
  for (let y = hangar.y; y < hangar.y + hs.h; y++) for (let x = hangar.x; x < hangar.x + hs.w; x++) {
    const i = y * n + x;
    seen[i] = 1;
    queue.push(i);
  }
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++]!;
    if (cur === 0) return true;
    const x = cur % n, y = (cur - x) / n;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const next = ny * n + nx;
      if (seen[next] === 1 || blocked[next] === 1) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return false;
}
