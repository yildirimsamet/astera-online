import {
  GRID, V2_STRATEGIC_WEAPONS_ENABLED, V2_WALLS_ENABLED, buildSeconds, canTurn, commandCenterLevel, isTrap, layoutOf, levelsOf, limitAt, nextDockPrice, spanOf, validateLayout,
  type BaseDoc, type BaseItemType, type PlacedItem,
} from '@astera/rules/base2d';
import { itemArt } from './art.js';
import { sceneItems, type SceneItem } from './baseView.js';

/**
 * THE SHOP (notebook §10.7, step 4.4c; CoC). What the Command Center allows, counted against what
 * stands, with the first level's price; a thing not allowed yet names the level that brings it.
 */
export const SHOP_TABS = {
  RESOURCES: ['ALLOY_REFINERY', 'CRYSTAL_EXTRACTOR', 'DEUTERIUM_DRILL', 'ALLOY_STORAGE', 'CRYSTAL_STORAGE', 'DEUTERIUM_STORAGE', 'MINING_DOCK', 'BUILDER_DOCK'],
  DEFENSE: ['BASTION', 'HARPOON', 'MORTAR', 'THORN', 'ARC_PYLON', 'RADAR_STATION', 'PROBE_BATTERY', ...(V2_STRATEGIC_WEAPONS_ENABLED ? ['INTERCEPT_RAMP'] as const : []), ...(V2_WALLS_ENABLED ? ['ENERGY_WALL'] as const : [])],
  // The Clan Hangar waits for after the first release (owner 2026-12-04): one that stands is kept, none is sold.
  ARMY: ['SHIPYARD', 'FLEET_HANGAR', 'LAUNCH_PAD', 'COMMAND_PAD', 'RESEARCH_LAB', 'CAPSULE_LAB', 'MODULE_WORKSHOP', 'REPAIR_YARD', ...(V2_STRATEGIC_WEAPONS_ENABLED ? ['WEAPONS_WORKSHOP'] as const : [])],
  TRAPS: ['PLASMA_MINE', 'PULSE_SPRING', 'EMP_TRAP'],
} as const satisfies Record<string, readonly BaseItemType[]>;
export type ShopTab = keyof typeof SHOP_TABS;

/** The shelf that sells a building, if any. */
export function shelfOf(type: BaseItemType): ShopTab | null {
  const tabs = Object.keys(SHOP_TABS) as ShopTab[];
  return tabs.find((tab) => (SHOP_TABS[tab] as readonly BaseItemType[]).includes(type)) ?? null;
}

export interface ShopEntry {
  type: BaseItemType;
  built: number;
  limit: number;
  /** When none more may stand now: the Command Center level that allows one more (null when none ever does). */
  unlockKm: number | null;
  cost: number;
  resource: string;
  seconds: number;
  /** Its picture: its 3D model as the base stands it. */
  art: string;
}

const MAX_KM = 10;

export function shopEntries(doc: BaseDoc, tab: ShopTab): ShopEntry[] {
  const km = commandCenterLevel(doc.econ);
  return SHOP_TABS[tab].map((type) => {
    const built = doc.econ.buildings.filter((b) => b.type === type).length;
    const limit = limitAt(type, km);
    let unlockKm: number | null = null;
    if (built >= limit) for (let k = km + 1; k <= MAX_KM && unlockKm === null; k++) if (limitAt(type, k) > built) unlockKm = k;
    const art = itemArt(type);
    if (type === 'BUILDER_DOCK') return { type, built, limit, unlockKm, cost: nextDockPrice(built) ?? 0, resource: 'GEMS', seconds: 0, art };
    const first = levelsOf(type)[0];
    return { type, built, limit, unlockKm, cost: first?.cost ?? 0, resource: first?.resource ?? 'ALLOY', seconds: buildSeconds(type, 1, doc.tree), art };
  });
}

/** How many more things the Command Center lets the commander put up: the shop's news. Walls and docks are bought by the dozen or for gems: not news. */
export function shopNews(doc: BaseDoc): number {
  const km = commandCenterLevel(doc.econ);
  return Object.values(SHOP_TABS).flat().reduce((n, type) => {
    const first = levelsOf(type)[0];
    if (type === 'ENERGY_WALL' || type === 'BUILDER_DOCK' || !first || first.km > km) return n;
    return n + Math.max(0, limitAt(type, km) - doc.econ.buildings.filter((b) => b.type === type).length);
  }, 0);
}

/** The thing at (x, y); a rectangle turned a quarter when `turned` (a square one ignores it). */
export function placedOf(id: string, type: BaseItemType, x: number, y: number, turned = false): PlacedItem {
  if (isTrap(type)) return { id, kind: 'TRAP', type, x, y };
  if (type === 'ENERGY_WALL') return { id, kind: 'WALL', type, x, y };
  return turned && canTurn(type) ? { id, kind: 'BUILDING', type, x, y, turned: true } : { id, kind: 'BUILDING', type, x, y };
}

/** The thing as the scene draws it, at (x, y). */
export function ghostItem(type: BaseItemType, level: number, x: number, y: number, turned = false): SceneItem | null {
  return sceneItems([{ ...placedOf('__ghost', type, x, y, turned), level }])[0] ?? null;
}

/**
 * Whether `type` fits with its top-left at (x, y) by the server's layout rule (bounds, overlap,
 * counts). `moving` names a thing being moved, which leaves its old place.
 */
export function fitsAt(doc: BaseDoc, type: BaseItemType, x: number, y: number, moving?: string, turned = false): boolean {
  const others = layoutOf(doc).filter((item) => item.id !== moving);
  return validateLayout([...others, placedOf(moving ?? '__ghost', type, x, y, turned)], commandCenterLevel(doc.econ)).ok;
}

/** The legal spot nearest the field's centre for a new `type`, or null when none is left. */
export function freeSpot(doc: BaseDoc, type: BaseItemType, turned = false): { x: number; y: number } | null {
  const { w, h } = spanOf(type, turned);
  let best: { x: number; y: number; d: number } | null = null;
  for (let y = GRID.buildMin; y + h - 1 <= GRID.buildMax; y++) {
    for (let x = GRID.buildMin; x + w - 1 <= GRID.buildMax; x++) {
      const d = (x - (GRID.size / 2 - w / 2)) ** 2 + (y - (GRID.size / 2 - h / 2)) ** 2;
      if (best && d >= best.d) continue;
      if (fitsAt(doc, type, x, y, undefined, turned)) best = { x, y, d };
    }
  }
  return best && { x: best.x, y: best.y };
}

/** Whether a new `type` fits anywhere: the first spot settles it, so asking for many types costs no frame. */
export function hasSpot(doc: BaseDoc, type: BaseItemType): boolean {
  const { w, h } = spanOf(type);
  for (let y = GRID.buildMin; y + h - 1 <= GRID.buildMax; y++) {
    for (let x = GRID.buildMin; x + w - 1 <= GRID.buildMax; x++) if (fitsAt(doc, type, x, y)) return true;
  }
  return false;
}

/** A `w` × `h` footprint's top-left kept inside the build area. */
export function clampOrigin(x: number, y: number, w: number, h = w): { x: number; y: number } {
  const clamp = (v: number, n: number) => Math.min(GRID.buildMax - n + 1, Math.max(GRID.buildMin, v));
  return { x: clamp(x, w), y: clamp(y, h) };
}

/**
 * The next wall's spot after one is placed (CoC's wall chain): on in the direction the last two
 * went, else a free side (east, south, west, north); null when none fits or no more are allowed.
 */
export function nextWallSpot(doc: BaseDoc, last: { x: number; y: number }, prev?: { x: number; y: number }): { x: number; y: number } | null {
  const dx = prev ? Math.sign(last.x - prev.x) : 1;
  const dy = prev ? Math.sign(last.y - prev.y) : 0;
  const ways: [number, number][] = [[dx, dy], [-dy, dx], [dy, -dx], [-dx, -dy], [1, 0], [0, 1], [-1, 0], [0, -1]];
  for (const [wx, wy] of ways) {
    if (wx === 0 && wy === 0) continue;
    const spot = { x: last.x + wx, y: last.y + wy };
    if (fitsAt(doc, 'ENERGY_WALL', spot.x, spot.y)) return spot;
  }
  return null;
}
