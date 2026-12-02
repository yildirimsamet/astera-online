import {
  collectorResource, levelsOf, stockOf, storageCapacity,
  type BaseDoc, type BaseItemType, type StoredResource,
} from '@astera/rules/base2d';

/**
 * WHAT EVERY MACHINE IS DOING (notebook 5.5). RUNNING: a collector making its resource. FULL: it has
 * no room left and has stopped. BUILDING: being raised. WORKING / IDLE: a shipyard or a lab, busy or
 * not. The scene reads the state and nothing else. `doc` must be settled to `now`.
 */
export type MachineState = 'RUNNING' | 'FULL' | 'BUILDING' | 'WORKING' | 'IDLE';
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

export function machinesOf(doc: BaseDoc, now: number): Machine[] {
  const room = storageCapacity(doc.econ);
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
      return [{ ...blank, state: fill >= 1 ? 'FULL' : 'RUNNING', fill, storageFull,
        collect: fill >= WORTH_A_TAP && !storageFull ? { resource, amount } : null }];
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
    return [];
  });
}

/** Where a working thing stands this instant: turned by `yaw`, stretched up by `stretch`. Null: it stands still. */
export interface Motion { yaw: number; stretch: number }

/** Pumps at work, a Bastion's gun sweeping on guard. `t` in seconds, each building's own phase added in. */
export function workMotion(type: BaseItemType, state: MachineState | null, t: number): Motion | null {
  if (state === 'RUNNING' || state === 'WORKING') return { yaw: 0, stretch: 1 + Math.sin(t * 4.2) * 0.035 };
  if (type === 'BASTION' && state !== 'BUILDING') return { yaw: Math.sin(t * 0.45) * 0.7, stretch: 1 };
  return null;
}

/** What reached a new level between two looks at the same base (a thing only just read is not a moment). */
export function raisedSince(before: BaseDoc, after: BaseDoc): { id: string; type: BaseItemType; level: number }[] {
  const was = new Map(before.econ.buildings.map((b) => [b.id, b.level]));
  return after.econ.buildings.flatMap((b) => {
    const level = was.get(b.id);
    return level !== undefined && b.level > level ? [{ id: b.id, type: b.type, level: b.level }] : [];
  });
}

/** A raised building's pop: up, a little under, and still, in 0.7 s. `ms` since it was raised. */
const POP_MS = 700;
export function popStretch(ms: number): number {
  if (ms < 0 || ms >= POP_MS) return 1;
  const k = ms / POP_MS;
  return 1 + Math.sin(k * Math.PI * 2.5) * 0.22 * (1 - k);
}
