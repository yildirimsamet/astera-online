import { COC_BUILDINGS, COC_TRAPS, type CocLevel } from './cocData.generated.js';
import { ASTERA_BUILDINGS, COMMAND_CENTER_LEVELS, DEUTERIUM_DRILL_LEVELS, isAsteraBuilding, needsFor } from './asteraBuildings.js';
import { freeBuilders, speedUpGems } from './gems.js';
import { isTrap, type BaseItemType } from './grid.js';

/**
 * LAZY BASE SETTLEMENT (v2 plan §3.6, PE-09). No cron ticks a base: `settleBaseAt` works out
 * everything since `settledAt` — collector production (×2 while `boostUntil` lasts) and finished
 * upgrades — when the base is read. A collector's stock is kept in exact whole units
 * (resource × ms ÷ hour, i.e. `perHour × ms`), so many small settles equal one big settle.
 */
export type StoredResource = 'ALLOY' | 'CRYSTAL' | 'DEUTERIUM';
export interface BaseBuilding {
  id: string;
  type: BaseItemType;
  /** 0 = placed, not yet built. */
  level: number;
  /** While upgrading: when the next level is done. The old level keeps working until then, a collector excepted. */
  upgradeEndsAt?: number;
  /** A collector's uncollected output, in resource × ms per hour. */
  stockUnits?: number;
}
export interface BaseState {
  buildings: BaseBuilding[];
  resources: Record<StoredResource, number>;
  gems: number;
  /** Production runs ×2 until this time (the defender's comeback boost, plan §3.6). */
  boostUntil: number;
  settledAt: number;
  /** Builder work that is not a building's level, e.g. clearing debris (`doc.ts`). */
  otherJobs?: readonly { id: string; endsAt: number }[];
}
export type UpgradeRefusal = 'NO_SUCH_BUILDING' | 'MAX_LEVEL' | 'BUSY' | 'WRONG_RESOURCE' | 'BUY_WITH_GEMS' | 'KM_TOO_LOW' | 'NEEDS_BUILDING' | 'NO_BUILDER' | 'NOT_ENOUGH';
type Result<C extends string> = { ok: true; state: BaseState } | { ok: false; code: C };

const HOUR = 3_600_000;
const BOOST = 2;
const COLLECTS: Partial<Record<BaseItemType, StoredResource>> = {
  ALLOY_REFINERY: 'ALLOY', CRYSTAL_EXTRACTOR: 'CRYSTAL', DEUTERIUM_DRILL: 'DEUTERIUM',
};

/** Soften defence buildings against CoC's raw numbers without editing cocData.generated.ts (G1 §4). */
export const GUN_TUNE = { hp: 0.85, dps: 0.75 } as const;
const GUN_TYPES = ['BASTION', 'HARPOON', 'MORTAR', 'THORN', 'ARC_PYLON'] as const;
const TUNED_GUN_LEVELS: Partial<Record<BaseItemType, readonly CocLevel[]>> = Object.fromEntries(
  GUN_TYPES.map((type) => [type, COC_BUILDINGS[type].levels.map((l): CocLevel => ({
    ...l,
    ...(l.hp === undefined ? {} : { hp: Math.round(l.hp * GUN_TUNE.hp) }),
    ...(l.dps === undefined ? {} : { dps: Math.round(l.dps * GUN_TUNE.dps * 10) / 10 }),
  }))]),
);

export function levelsOf(type: BaseItemType): readonly CocLevel[] {
  if (isTrap(type)) return COC_TRAPS[type].levels;
  if (isAsteraBuilding(type)) return ASTERA_BUILDINGS[type].levels;
  if (type === 'COMMAND_CENTER') return COMMAND_CENTER_LEVELS;
  if (type === 'DEUTERIUM_DRILL') return DEUTERIUM_DRILL_LEVELS;
  return TUNED_GUN_LEVELS[type] ?? COC_BUILDINGS[type].levels;
}
const at = (b: BaseBuilding, level = b.level): CocLevel | undefined => levelsOf(b.type)[level - 1];

/** A collector's stock in whole resource units. */
/** What a collector makes (undefined for every other building). */
export const collectorResource = (type: BaseItemType): StoredResource | undefined => COLLECTS[type];
export const stockOf = (b: BaseBuilding): number => Math.floor((b.stockUnits ?? 0) / HOUR);

export function commandCenterLevel(state: BaseState): number {
  return state.buildings.find((b) => b.type === 'COMMAND_CENTER')?.level ?? 0;
}

export function storageCapacity(state: BaseState): Record<StoredResource, number> {
  const cap = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
  for (const b of state.buildings) {
    const storage = at(b)?.storage;
    if (storage) for (const r of ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const) cap[r] += storage[r] ?? 0;
  }
  return cap;
}

/** Units a collector at `level` makes over [from, to), ×2 for the part before `boostUntil`, capped. */
function produce(b: BaseBuilding, level: number, from: number, to: number, boostUntil: number): number {
  const data = at(b, level);
  const units = b.stockUnits ?? 0;
  if (!data?.perHour || !data.collectorMax || to <= from) return units;
  const boosted = Math.max(0, Math.min(to, boostUntil) - from);
  return Math.min(data.collectorMax * HOUR, units + data.perHour * ((to - from) + (BOOST - 1) * boosted));
}

export function settleBaseAt(state: BaseState, now: number): BaseState {
  if (now < state.settledAt) return state;
  const from = state.settledAt;
  const buildings = state.buildings.map((b): BaseBuilding => {
    const collector = COLLECTS[b.type] !== undefined;
    const end = b.upgradeEndsAt;
    if (end !== undefined && end > now) return b;
    if (end !== undefined) {
      const done: BaseBuilding = { id: b.id, type: b.type, level: b.level + 1 };
      if (collector) done.stockUnits = produce({ ...done, stockUnits: b.stockUnits ?? 0 }, done.level, Math.max(from, end), now, state.boostUntil);
      return done;
    }
    return collector ? { ...b, stockUnits: produce(b, b.level, from, now, state.boostUntil) } : b;
  });
  return { ...state, buildings, settledAt: now };
}

/** Move a collector's stock into storage, as far as storage has room; the rest stays. */
export function collect(state: BaseState, id: string): BaseState {
  const b = state.buildings.find((x) => x.id === id);
  const resource = b ? COLLECTS[b.type] : undefined;
  if (!b || !resource) return state;
  const room = Math.max(0, storageCapacity(state)[resource] - state.resources[resource]);
  const amount = Math.min(stockOf(b), room);
  return {
    ...state,
    resources: { ...state.resources, [resource]: state.resources[resource] + amount },
    buildings: state.buildings.map((x) => x.id === id ? { ...x, stockUnits: (x.stockUnits ?? 0) - amount * HOUR } : x),
  };
}

/** Builders with nothing to do at `now`. */
export const idleBuilders = (state: BaseState, now: number): number => freeBuilders(
  state.buildings.filter((b) => b.type === 'BUILDER_DOCK' && b.level > 0).length,
  [...state.buildings.flatMap((b) => b.upgradeEndsAt === undefined ? [] : [{ endsAt: b.upgradeEndsAt }]), ...(state.otherJobs ?? [])], now);

/**
 * Start building or upgrading `id` to its next level, paid in its resource (or, where CoC allows,
 * `pay` = its alternative, e.g. a level-5+ wall in crystal). A collector is collected first.
 */
export function startUpgrade(state: BaseState, id: string, now: number, pay?: StoredResource): Result<UpgradeRefusal> {
  let s = settleBaseAt(state, now);
  const b = s.buildings.find((x) => x.id === id);
  if (!b) return { ok: false, code: 'NO_SUCH_BUILDING' };
  const next = at(b, b.level + 1);
  if (!next) return { ok: false, code: 'MAX_LEVEL' };
  if (b.upgradeEndsAt !== undefined) return { ok: false, code: 'BUSY' };
  if (next.resource === 'GEMS') return { ok: false, code: 'BUY_WITH_GEMS' };
  const resource = pay ?? next.resource;
  if (resource !== next.resource && resource !== next.altResource) return { ok: false, code: 'WRONG_RESOURCE' };
  if (next.km > commandCenterLevel(s)) return { ok: false, code: 'KM_TOO_LOW' };
  const needs = needsFor(b.type, b.level + 1);
  if (needs && !s.buildings.some((x) => x.type === needs.type && x.level >= needs.level)) return { ok: false, code: 'NEEDS_BUILDING' };
  if (idleBuilders(s, now) === 0) return { ok: false, code: 'NO_BUILDER' };
  if (COLLECTS[b.type] !== undefined) s = collect(s, id);
  if (s.resources[resource] < next.cost) return { ok: false, code: 'NOT_ENOUGH' };
  s = {
    ...s,
    resources: { ...s.resources, [resource]: s.resources[resource] - next.cost },
    buildings: s.buildings.map((x) => x.id === id ? { ...x, upgradeEndsAt: now + next.seconds * 1000 } : x),
  };
  return { ok: true, state: settleBaseAt(s, now) };
}

/** Finish a running upgrade now for the CoC speed-up price of the whole seconds left. */
export function finishNow(state: BaseState, id: string, now: number): Result<'NOT_UPGRADING' | 'NOT_ENOUGH_GEMS'> {
  const s = settleBaseAt(state, now);
  const end = s.buildings.find((x) => x.id === id)?.upgradeEndsAt;
  if (end === undefined) return { ok: false, code: 'NOT_UPGRADING' };
  const price = speedUpGems(Math.ceil((end - now) / 1000));
  if (s.gems < price) return { ok: false, code: 'NOT_ENOUGH_GEMS' };
  return { ok: true, state: settleBaseAt({
    ...s, gems: s.gems - price,
    buildings: s.buildings.map((x) => x.id === id ? { ...x, upgradeEndsAt: now } : x),
  }, now) };
}
