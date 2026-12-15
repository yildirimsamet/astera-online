import {
  OBSTACLES, applyCommand, buildSeconds, ccBlockers, collectorResource, commandCenterLevel, gateLimit, isTrap, levelsOf, speedUpGems, stockOf,
  type BaseCommand, type BaseDoc, type BaseItemType, type StoredResource,
} from '@astera/rules/base2d';

/**
 * A TAPPED THING'S CARD (notebook §10.7, step 4.4). The refusal is what the same command would
 * get from the server (`applyCommand` on the settled base), so the card never promises a press
 * the server will refuse. `doc` must be settled to `now`.
 */
export interface Card {
  id: string;
  type: string;
  kind: 'BUILDING' | 'WALL' | 'TRAP' | 'OBSTACLE';
  level: number;
  upgrading: { endsAt: number; totalMs: number; finishGems: number } | null;
  /** The next level; null at the last one (and for debris). */
  next: {
    level: number; km: number; cost: number; resource: string; altResource?: StoredResource; pay?: StoredResource; seconds: number; refusal: string | null;
    /** A Command Center's: the buildings its level allows that are not built yet (owner 2026-12-15). */
    blockers?: { type: BaseItemType; missing: number }[];
  } | null;
  collect: { resource: StoredResource; amount: number } | null;
  clear: { cost: number; resource: StoredResource; seconds: number; refusal: string | null } | null;
  /** A whole row of walls chosen at once: their ids, in line order. */
  row?: readonly string[];
  /** A wall piece's gate state and the base's gate count against its Command Center limit. */
  gate?: { on: boolean; used: number; limit: number };
}

const isStored = (r: string | undefined): r is StoredResource => r === 'ALLOY' || r === 'CRYSTAL' || r === 'DEUTERIUM';

/** Pick between a level's primary resource and its alternative: primary if both suffice, else whichever covers more of the price (G6). */
export function pickPayResource(
  primary: StoredResource,
  alt: StoredResource | undefined,
  cost: number,
  held: Readonly<Record<StoredResource, number>>,
): StoredResource {
  if (alt === undefined) return primary;
  if (held[primary] >= cost) return primary;
  if (held[alt] >= cost) return alt;
  return held[alt] > held[primary] ? alt : primary;
}

const refusalOf = (doc: BaseDoc, cmd: BaseCommand, now: number): string | null => {
  const r = applyCommand(doc, cmd, now);
  return r.ok ? null : r.code;
};

export function cardOf(doc: BaseDoc, id: string, now: number): Card | null {
  const obstacle = doc.obstacles.find((o) => o.id === id);
  if (obstacle) {
    const kind = OBSTACLES[obstacle.type];
    return {
      id, type: obstacle.type, kind: 'OBSTACLE', level: 0, upgrading: null, next: null, collect: null,
      clear: kind ? { cost: kind.cost, resource: kind.resource, seconds: kind.seconds, refusal: refusalOf(doc, { kind: 'CLEAR', id }, now) } : null,
    };
  }
  const b = doc.econ.buildings.find((x) => x.id === id);
  if (!b) return null;
  const levels = levelsOf(b.type);
  const upcoming = levels[b.level];
  const kind = b.type === 'ENERGY_WALL' ? 'WALL' : isTrap(b.type) ? 'TRAP' : 'BUILDING';
  const seconds = upcoming ? buildSeconds(b.type, b.level + 1, doc.tree) : 0;
  const upgrading = b.upgradeEndsAt !== undefined && b.upgradeEndsAt > now && upcoming
    ? { endsAt: b.upgradeEndsAt, totalMs: seconds * 1000, finishGems: speedUpGems(Math.ceil((b.upgradeEndsAt - now) / 1000)) }
    : null;
  const resource = collectorResource(b.type);
  const held = stockOf(b);
  const gates = doc.gates ?? [];
  const gate = kind === 'WALL' ? { on: gates.includes(id), used: gates.length, limit: gateLimit(commandCenterLevel(doc.econ)) } : undefined;
  const altResource = upcoming && isStored(upcoming.altResource) ? upcoming.altResource : undefined;
  const blockers = b.type === 'COMMAND_CENTER' ? ccBlockers(doc.econ) : [];
  const pay = upcoming && isStored(upcoming.resource) ? pickPayResource(upcoming.resource, altResource, upcoming.cost, doc.econ.resources) : undefined;
  return {
    id, type: b.type, kind, level: b.level, upgrading,
    next: upcoming && !upgrading
      ? {
          level: upcoming.level, km: upcoming.km, cost: upcoming.cost, resource: upcoming.resource,
          ...(altResource ? { altResource } : {}), ...(pay ? { pay } : {}),
          seconds, refusal: refusalOf(doc, pay ? { kind: 'UPGRADE', id, pay } : { kind: 'UPGRADE', id }, now),
          ...(b.type === 'COMMAND_CENTER' && blockers.length > 0 ? { blockers } : {}),
        }
      : null,
    collect: resource !== undefined && held > 0 ? { resource, amount: held } : null,
    clear: null,
    ...(gate ? { gate } : {}),
  };
}

type Axis = 'x' | 'y';

/**
 * WHAT IS CHOSEN ON THE BASE: either nothing, one item, or a wall row anchored at the tapped wall.
 * Holding row state inside the single selection union makes it impossible for an old row or axis
 * to survive a deselect, a tap on another wall/building, a carry cancel, or the end of a move.
 */
export type Selection =
  | null
  | { kind: 'single'; id: string }
  | { kind: 'row'; id: string; ids: readonly string[]; axis: Axis };

/** Tap an item (or ground when null): always starts fresh with no leftover row state. */
export const selectItem = (id: string | null): Selection =>
  id === null ? null : { kind: 'single', id };

/** Drop any active row selection back to the anchored single item (on cancel or move end). */
export const clearRow = (sel: Selection): Selection =>
  sel?.kind === 'row' ? { kind: 'single', id: sel.id } : sel;

/**
 * Toggle or rotate "Sırayı seç" on the currently selected wall:
 * - single -> selects its primary row (when longer than 1);
 * - row -> switches to the perpendicular axis if longer than 1, else cancels back to single.
 */
export function toggleRowSelection(doc: BaseDoc, sel: Selection): Selection {
  if (sel === null) return null;
  if (sel.kind === 'single') {
    const next = wallRow(doc, sel.id, null);
    return next && next.ids.length > 1 ? { kind: 'row', id: sel.id, ids: next.ids, axis: next.axis } : sel;
  }
  const other = wallRow(doc, sel.id, sel.axis === 'x' ? 'y' : 'x');
  if (other && other.ids.length > 1) return { kind: 'row', id: sel.id, ids: other.ids, axis: other.axis };
  return { kind: 'single', id: sel.id };
}

/** The ids that a drag of `sel` carries: only the chosen row while row mode is active. */
export const selectedIds = (sel: Selection): readonly string[] =>
  sel === null ? [] : sel.kind === 'row' ? sel.ids : [sel.id];

/**
 * A ROW OF WALLS (comparison row 21; CoC's "select row"): the unbroken line of walls of the tapped
 * one's level through it, along `axis`, or along the longer line when `axis` is null (x on a tie).
 */
export function wallRow(doc: BaseDoc, id: string, axis: Axis | null): { ids: string[]; axis: Axis } | null {
  const wall = doc.econ.buildings.find((b) => b.id === id && b.type === 'ENERGY_WALL');
  const at = doc.placed[id];
  if (!wall || !at) return null;
  const same = new Map<string, string>();
  for (const b of doc.econ.buildings) {
    const p = doc.placed[b.id];
    if (b.type === 'ENERGY_WALL' && b.level === wall.level && p) same.set(`${String(p.x)},${String(p.y)}`, b.id);
  }
  const line = (dx: number, dy: number): string[] => {
    const out = [id];
    for (const step of [-1, 1]) {
      for (let k = 1; ; k++) {
        const next = same.get(`${String(at.x + dx * k * step)},${String(at.y + dy * k * step)}`);
        if (next === undefined) break;
        if (step < 0) out.unshift(next); else out.push(next);
      }
    }
    return out;
  };
  const xs = line(1, 0);
  const ys = line(0, 1);
  const pick = axis ?? (ys.length > xs.length ? 'y' : 'x');
  return { ids: pick === 'x' ? xs : ys, axis: pick };
}

/** The card of a chosen row: its walls' level, the whole row's price, and what the rules say of it. */
export function rowCardOf(doc: BaseDoc, tapped: string, ids: readonly string[], now: number): Card | null {
  const first = cardOf(doc, tapped, now);
  if (first?.kind !== 'WALL') return null;
  let next: Card['next'] = null;
  if (first.next) {
    const cost = first.next.cost * ids.length;
    const pay = isStored(first.next.resource)
      ? pickPayResource(first.next.resource, first.next.altResource, cost, doc.econ.resources)
      : undefined;
    next = {
      ...first.next, cost, ...(pay ? { pay } : {}),
      refusal: refusalOf(doc, pay ? { kind: 'UPGRADE_ROW', ids, pay } : { kind: 'UPGRADE_ROW', ids }, now),
    };
  }
  return { ...first, next, row: ids };
}
