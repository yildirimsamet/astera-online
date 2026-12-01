import { COC_BUILDINGS, COC_COUNTS_PER_KM, COC_TRAPS, type CocBuildingId, type CocTrapId } from './cocData.generated.js';

/**
 * THE BASE FIELD (v2 plan §3.1). 42×42 whole tiles: a 36×36 build area on tiles 3..38 inside a
 * 3-tile deploy strip. An item's (x, y) is its top-left tile; it covers [x, x+size) on each axis.
 */
export const GRID = { size: 42, strip: 3, buildMin: 3, buildMax: 38 } as const;

/** Astera's own buildings, beside the Clash of Clans ones (plan §3.1). */
export type BaseBuildingType = CocBuildingId | 'GARRISON_BAY';
/** The Savunma Hangarı: no CoC counterpart; plan §3.3 — 3×3, one from KM 2. */
const ASTERA_BUILDINGS: Readonly<Record<Exclude<BaseBuildingType, CocBuildingId>, { footprint: number; fromKm: number }>> = {
  GARRISON_BAY: { footprint: 3, fromKm: 2 },
};

export type PlacedItem =
  | { id: string; kind: 'BUILDING'; type: BaseBuildingType; x: number; y: number }
  | { id: string; kind: 'WALL'; type: 'ENERGY_WALL'; x: number; y: number }
  | { id: string; kind: 'TRAP'; type: CocTrapId; x: number; y: number }
  /** A space-debris obstacle (CoC obstacle): blocks building, never the attacker. */
  | { id: string; kind: 'OBSTACLE'; type: string; x: number; y: number; size: number };

export type LayoutError =
  | { code: 'OUT_OF_BOUNDS'; id: string }
  | { code: 'OVERLAP'; id: string; with: string }
  | { code: 'OVER_LIMIT'; id: string; type: string; limit: number }
  | { code: 'NO_COMMAND_CENTER' };

const isTrap = (type: BaseBuildingType | CocTrapId): type is CocTrapId => Object.hasOwn(COC_TRAPS, type);

export function footprintOf(type: BaseBuildingType | CocTrapId): number {
  if (isTrap(type)) return COC_TRAPS[type].footprint;
  if (type === 'GARRISON_BAY') return ASTERA_BUILDINGS.GARRISON_BAY.footprint;
  return COC_BUILDINGS[type].footprint;
}

const sizeOf = (item: PlacedItem): number => item.kind === 'OBSTACLE' ? item.size : footprintOf(item.type);

/** How many of a type a Command Center level allows (0 before it unlocks). */
export function limitAt(type: BaseBuildingType | CocTrapId, km: number): number {
  if (type === 'GARRISON_BAY') return km >= ASTERA_BUILDINGS.GARRISON_BAY.fromKm ? 1 : 0;
  return COC_COUNTS_PER_KM[km]?.[type] ?? 0;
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
    const size = sizeOf(item);
    const inside = Number.isInteger(item.x) && Number.isInteger(item.y) && Number.isInteger(size) && size > 0
      && item.x >= GRID.buildMin && item.y >= GRID.buildMin && item.x + size - 1 <= GRID.buildMax && item.y + size - 1 <= GRID.buildMax;
    if (!inside) { errors.push({ code: 'OUT_OF_BOUNDS', id: item.id }); continue; }
    let hit: string | undefined;
    for (let y = item.y; y < item.y + size; y++) for (let x = item.x; x < item.x + size; x++) {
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
    const size = footprintOf(item.type);
    for (let y = Math.max(0, item.y - 1); y <= Math.min(GRID.size - 1, item.y + size); y++) {
      for (let x = Math.max(0, item.x - 1); x <= Math.min(GRID.size - 1, item.x + size); x++) mask[y * GRID.size + x] = 1;
    }
  }
  return mask;
}

/** A drop point in tile units (fractions allowed): on the field and on an open tile. */
export function canDeployAt(mask: Uint8Array, x: number, y: number): boolean {
  if (!(x >= 0 && y >= 0 && x < GRID.size && y < GRID.size)) return false;
  return mask[Math.floor(y) * GRID.size + Math.floor(x)] === 0;
}
