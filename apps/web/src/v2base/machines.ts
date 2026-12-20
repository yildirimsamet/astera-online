import {
  OBSTACLE_GEMS, collectorResource, levelsOf, productionStopsAt, stockOf, storageCapacity,
  type BaseDoc, type BaseItemType, type StoredResource,
} from '@astera/rules/base2d';

/**
 * WHAT EVERY MACHINE IS DOING (notebook 5.5). RUNNING: a collector making its resource. FULL: it has
 * no room left and has stopped. STOPPED: 24 hours passed with no collect (owner 2026-12-09). BUILDING: being raised. WORKING / IDLE: a shipyard or a lab, busy or
 * not. The scene reads the state and nothing else. `doc` must be settled to `now`.
 */
export type MachineState = 'RUNNING' | 'FULL' | 'STOPPED' | 'BUILDING' | 'WORKING' | 'IDLE';
export interface Machine {
  id: string;
  type: BaseItemType;
  state: MachineState;
  /** A collector's stock against its room, 0–1 (0 for the rest). */
  fill: number;
  /** What a tap would bring in; null when it is not worth one yet or the storage has no room. */
  collect: { resource: StoredResource; amount: number } | null;
  storageFull: boolean;
  /** BUILDING and WORKING: when it ends, and how long it takes in all (0 when not known). */
  endsAt: number;
  totalMs: number;
}

/** A collector offers its stock from a tenth full: less is not worth a bubble over it. */
const WORTH_A_TAP = 0.1;

const STORES: Partial<Record<BaseItemType, StoredResource>> = { ALLOY_STORAGE: 'ALLOY', CRYSTAL_STORAGE: 'CRYSTAL', DEUTERIUM_STORAGE: 'DEUTERIUM' };

/** Every collector stopped: 24 hours have passed since the last collect (owner 2026-12-09). */
export const productionStopped = (doc: BaseDoc, now: number): boolean => now >= productionStopsAt(doc.econ);

export function machinesOf(doc: BaseDoc, now: number, minFill = WORTH_A_TAP): Machine[] {
  const room = storageCapacity(doc.econ);
  const stopped = productionStopped(doc, now);
  return doc.econ.buildings.flatMap((b): Machine[] => {
    const blank: Machine = { id: b.id, type: b.type, state: 'IDLE', fill: 0, collect: null, storageFull: false, endsAt: 0, totalMs: 0 };
    if (b.upgradeEndsAt !== undefined && b.upgradeEndsAt > now) {
      return [{ ...blank, state: 'BUILDING', endsAt: b.upgradeEndsAt, totalMs: (levelsOf(b.type)[b.level]?.seconds ?? 0) * 1000 }];
    }
    const resource = collectorResource(b.type);
    const most = levelsOf(b.type)[b.level - 1]?.collectorMax;
    if (resource && most) {
      const amount = stockOf(b);
      const fill = Math.min(1, amount / most);
      const storageFull = doc.econ.resources[resource] >= room[resource];
      const ready = minFill === 0 ? amount >= 1 : fill >= minFill;
      return [{ ...blank, state: fill >= 1 ? 'FULL' : stopped ? 'STOPPED' : 'RUNNING', fill, storageFull,
        collect: ready && !storageFull ? { resource, amount } : null }];
    }
    const keeps = STORES[b.type];
    if (keeps) return doc.econ.resources[keeps] >= room[keeps] ? [{ ...blank, state: 'FULL', fill: 1, storageFull: true }] : [];
    if (b.type === 'SHIPYARD') {
      const head = doc.training[0];
      return [head ? { ...blank, state: 'WORKING', endsAt: head.readyAt, totalMs: head.seconds * 1000 } : blank];
    }
    if (b.type === 'RESEARCH_LAB') {
      return [doc.researching && doc.researching.endsAt > now ? { ...blank, state: 'WORKING', endsAt: doc.researching.endsAt } : blank];
    }
    // Owner 2026-12-15: the yards and labs at work must show it, as the shipyard does.
    if (b.type === 'REPAIR_YARD') {
      const head = doc.rebuild?.find((r) => r.readyAt > now);
      if (doc.repair && doc.repair.endsAt > now) return [{ ...blank, state: 'WORKING', endsAt: doc.repair.endsAt }];
      return [head ? { ...blank, state: 'WORKING', endsAt: head.readyAt, totalMs: head.seconds * 1000 } : blank];
    }
    if (b.type === 'CAPSULE_LAB') {
      const head = doc.capsuleQueue?.find((c) => c.readyAt > now);
      return [head ? { ...blank, state: 'WORKING', endsAt: head.readyAt, totalMs: head.seconds * 1000 } : blank];
    }
    if (b.type === 'MODULE_WORKSHOP') {
      return [doc.moduleQueue && doc.moduleQueue.endsAt > now ? { ...blank, state: 'WORKING', endsAt: doc.moduleQueue.endsAt } : blank];
    }
    return [];
  });
}

/** How a thing moves this instant: stretched up by `stretch`, its gun pointing at `heading`. Null: it stands still. */
export interface Motion { stretch: number; heading?: number; recoil?: number }

/** Pumps and yards at work. `t` in seconds, each building's own phase added in. */
export function workMotion(state: MachineState | null, t: number): Motion | null {
  return state === 'RUNNING' || state === 'WORKING' ? { stretch: 1 + Math.sin(t * 4.2) * 0.02 } : null;
}

/** What reached a new level between two looks at the same base (a thing only just read is not a moment). */
export function raisedSince(before: BaseDoc, after: BaseDoc): { id: string; type: BaseItemType; level: number }[] {
  const was = new Map(before.econ.buildings.map((b) => [b.id, b.level]));
  return after.econ.buildings.flatMap((b) => {
    const level = was.get(b.id);
    return level !== undefined && b.level > level ? [{ id: b.id, type: b.type, level: b.level }] : [];
  });
}

export interface Cleared { id: string; x: number; y: number; size: number; gems: number }
/** The debris cleared between two looks, where it stood, and the gems each piece paid (`settleDoc`'s order). */
export function clearedSince(before: BaseDoc, after: BaseDoc): Cleared[] {
  const left = new Set(after.obstacles.map((o) => o.id));
  return before.obstacles.filter((o) => o.clearEndsAt !== undefined && !left.has(o.id))
    .sort((a, b) => (a.clearEndsAt ?? 0) - (b.clearEndsAt ?? 0) || (a.id < b.id ? -1 : 1))
    .map(({ id, x, y, size }, i) => ({ id, x, y, size, gems: OBSTACLE_GEMS[(before.obstaclesCleared + i) % OBSTACLE_GEMS.length] ?? 0 }));
}

/** A raised building's pop: up, a little under, and still, in 0.7 s. `ms` since it was raised. */
const POP_MS = 700;
export function popStretch(ms: number): number {
  if (ms < 0 || ms >= POP_MS) return 1;
  const k = ms / POP_MS;
  return 1 + Math.sin(k * Math.PI * 2.5) * 0.22 * (1 - k);
}

/** A tapped building's hop: up a little and back in 0.22 s. `ms` since the tap. */
const HOP_MS = 220;
export function selectHop(ms: number): number {
  if (ms <= 0 || ms >= HOP_MS) return 1;
  return 1 + Math.sin((ms / HOP_MS) * Math.PI) * 0.08;
}

/**
 * The raised ids that say their level: every building, and of the walls raised in one moment only
 * the one the commander tapped (`prefer`) or else the one nearest the middle of where they stand
 * (`where`), so a row says it once.
 */
export function noteOnce(raised: readonly { id: string; type: string; at: number }[], where: (id: string) => { x: number; z: number } | undefined, prefer?: string | null): Set<string> {
  const walls = new Map<number, string[]>();
  const out = new Set<string>();
  for (const r of raised) {
    if (r.type !== 'ENERGY_WALL') { out.add(r.id); continue; }
    walls.set(r.at, [...(walls.get(r.at) ?? []), r.id]);
  }
  for (const ids of walls.values()) {
    if (prefer != null && ids.includes(prefer)) { out.add(prefer); continue; }
    const spots = ids.flatMap((id) => { const p = where(id); return p ? [{ id, ...p }] : []; });
    const mx = spots.reduce((n, p) => n + p.x, 0) / Math.max(1, spots.length);
    const mz = spots.reduce((n, p) => n + p.z, 0) / Math.max(1, spots.length);
    const middle = spots.reduce<{ id: string; d: number } | null>((best, p) => {
      const d = (p.x - mx) ** 2 + (p.z - mz) ** 2;
      return best === null || d < best.d ? { id: p.id, d } : best;
    }, null);
    if (middle) out.add(middle.id);
  }
  return out;
}
