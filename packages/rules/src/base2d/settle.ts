import { COC_BUILDINGS, COC_TRAPS, type CocLevel } from './cocData.generated.js';
import {
  ALLOY_REFINERY_LEVELS, ASTERA_BUILDINGS, COMMAND_CENTER_LEVELS, CRYSTAL_EXTRACTOR_LEVELS, DEUTERIUM_DRILL_LEVELS, DEUTERIUM_STORAGE_LEVELS,
  isAsteraBuilding, needsFor,
} from './asteraBuildings.js';
import { freeBuilders, speedUpGems } from './gems.js';
import { isTrap, type BaseItemType } from './grid.js';
import { TECH_EFFECT, hasTechId, type TechId } from './tech.js';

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
  /** The last collect (or "start production"); every collector stops `PRODUCTION_STOP_MS` after it. Absent: `settledAt`. */
  collectedAt?: number;
  /** Builder work that is not a building's level, e.g. clearing debris (`doc.ts`). */
  otherJobs?: readonly { id: string; endsAt: number }[];
  /** Specialisation techs active on this base (derived from `BaseDoc.techs`, never stored twice). */
  tech?: readonly TechId[];
}
export type UpgradeRefusal = 'NO_SUCH_BUILDING' | 'MAX_LEVEL' | 'BUSY' | 'WRONG_RESOURCE' | 'BUY_WITH_GEMS' | 'KM_TOO_LOW' | 'NEEDS_BUILDING' | 'NO_BUILDER' | 'NOT_ENOUGH';
type Result<C extends string> = { ok: true; state: BaseState } | { ok: false; code: C };

const HOUR = 3_600_000;
const BOOST = 2;
/** Owner 2026-12-09: with no collect for 24 hours every collector stops; what it holds stays (and can be raided). */
export const PRODUCTION_STOP_MS = 24 * HOUR;
export const productionStopsAt = (state: BaseState): number => (state.collectedAt ?? state.settledAt) + PRODUCTION_STOP_MS;
const COLLECTS: Partial<Record<BaseItemType, StoredResource>> = {
  ALLOY_REFINERY: 'ALLOY', CRYSTAL_EXTRACTOR: 'CRYSTAL', DEUTERIUM_DRILL: 'DEUTERIUM',
};

/** Soften defence buildings against CoC's raw numbers without editing cocData.generated.ts (G1 §4). */
export const GUN_TUNE = { hp: 0.85, dps: 0.75 } as const;
const GUN_TYPES = ['BASTION', 'HARPOON', 'MORTAR', 'THORN', 'ARC_PYLON'] as const;
/** Defences and traps paid in crystal instead of alloy to balance the two sinks (G6). */
const CRYSTAL_PAID: ReadonlySet<BaseItemType> = new Set<BaseItemType>([
  ...GUN_TYPES, 'PLASMA_MINE', 'PULSE_SPRING', 'EMP_TRAP',
]);
/** Walls may be paid in either alloy or crystal at every level (G6). */
const WALL_EITHER: readonly CocLevel[] = COC_BUILDINGS.ENERGY_WALL.levels.map((l): CocLevel => ({
  ...l, resource: 'ALLOY', altResource: 'CRYSTAL',
}));
const TUNED_GUN_LEVELS: Partial<Record<BaseItemType, readonly CocLevel[]>> = Object.fromEntries(
  GUN_TYPES.map((type) => [type, COC_BUILDINGS[type].levels.map((l): CocLevel => ({
    ...l,
    ...(CRYSTAL_PAID.has(type) ? { resource: 'CRYSTAL' as const } : {}),
    ...(l.hp === undefined ? {} : { hp: Math.round(l.hp * GUN_TUNE.hp) }),
    ...(l.dps === undefined ? {} : { dps: Math.round(l.dps * GUN_TUNE.dps * 10) / 10 }),
  }))]),
);
const TRAP_LEVELS: Partial<Record<BaseItemType, readonly CocLevel[]>> = Object.fromEntries(
  (['PLASMA_MINE', 'PULSE_SPRING', 'EMP_TRAP'] as const).map((type) => [type, COC_TRAPS[type].levels.map((l): CocLevel => ({
    ...l,
    ...(CRYSTAL_PAID.has(type) ? { resource: 'CRYSTAL' as const } : {}),
  }))]),
);

export function levelsOf(type: BaseItemType): readonly CocLevel[] {
  if (isTrap(type)) return TRAP_LEVELS[type] ?? COC_TRAPS[type].levels;
  if (isAsteraBuilding(type)) return ASTERA_BUILDINGS[type].levels;
  if (type === 'COMMAND_CENTER') return COMMAND_CENTER_LEVELS;
  if (type === 'DEUTERIUM_DRILL') return DEUTERIUM_DRILL_LEVELS;
  if (type === 'DEUTERIUM_STORAGE') return DEUTERIUM_STORAGE_LEVELS;
  if (type === 'ALLOY_REFINERY') return ALLOY_REFINERY_LEVELS;
  if (type === 'CRYSTAL_EXTRACTOR') return CRYSTAL_EXTRACTOR_LEVELS;
  if (type === 'ENERGY_WALL') return WALL_EITHER;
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

/** Collector output per hour at `level`, with RICH_HEARTHS (+10 %) when researched. */
export function collectorPerHour(type: BaseItemType, level: number, techs?: readonly TechId[]): number {
  const base = levelsOf(type)[level - 1]?.perHour ?? 0;
  return base > 0 && hasTechId(techs, 'RICH_HEARTHS') ? Math.round((base * (100 + TECH_EFFECT.RICH_HEARTHS_PCT)) / 100) : base;
}

/** One building's storage capacity for `resource` at `level`, with DEEP_VAULTS (+15 %) when researched. */
export function buildingStorage(type: BaseItemType, level: number, resource: StoredResource, techs?: readonly TechId[]): number {
  const base = levelsOf(type)[level - 1]?.storage?.[resource] ?? 0;
  return base > 0 && hasTechId(techs, 'DEEP_VAULTS') ? Math.floor((base * (100 + TECH_EFFECT.DEEP_VAULTS_PCT)) / 100) : base;
}

/** Build or upgrade duration in seconds for `level`, with MASTER_DRONES (−10 %) when researched. */
export function buildSeconds(type: BaseItemType, level: number, techs?: readonly TechId[]): number {
  const base = levelsOf(type)[level - 1]?.seconds ?? 0;
  return base > 0 && hasTechId(techs, 'MASTER_DRONES') ? Math.max(1, Math.floor((base * (100 - TECH_EFFECT.MASTER_DRONES_PCT)) / 100)) : base;
}

export function storageCapacity(state: BaseState): Record<StoredResource, number> {
  const cap = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
  for (const b of state.buildings) {
    if (!at(b)?.storage) continue;
    for (const r of ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const) cap[r] += buildingStorage(b.type, b.level, r, state.tech);
  }
  return cap;
}

/** Units a collector at `level` makes over [from, to), ×2 for the part before `boostUntil`, capped. */
function produce(b: BaseBuilding, level: number, from: number, to: number, boostUntil: number, techs?: readonly TechId[]): number {
  const data = at(b, level);
  const units = b.stockUnits ?? 0;
  const perHour = collectorPerHour(b.type, level, techs);
  if (!perHour || !data?.collectorMax || to <= from) return units;
  const boosted = Math.max(0, Math.min(to, boostUntil) - from);
  return Math.min(data.collectorMax * HOUR, units + perHour * ((to - from) + (BOOST - 1) * boosted));
}

export function settleBaseAt(state: BaseState, now: number): BaseState {
  if (now < state.settledAt) return state;
  const from = state.settledAt;
  const collectedAt = state.collectedAt ?? from;
  const until = Math.min(now, collectedAt + PRODUCTION_STOP_MS);
  const buildings = state.buildings.map((b): BaseBuilding => {
    const collector = COLLECTS[b.type] !== undefined;
    const end = b.upgradeEndsAt;
    if (end !== undefined && end > now) return b;
    if (end !== undefined) {
      const done: BaseBuilding = { id: b.id, type: b.type, level: b.level + 1 };
      if (collector) done.stockUnits = produce({ ...done, stockUnits: b.stockUnits ?? 0 }, done.level, Math.max(from, end), until, state.boostUntil, state.tech);
      return done;
    }
    return collector ? { ...b, stockUnits: produce(b, b.level, from, until, state.boostUntil, state.tech) } : b;
  });
  return { ...state, buildings, settledAt: now, collectedAt };
}

/** Move a collector's stock into storage, as far as storage has room; the rest stays. Restarts every collector. */
export function collect(state: BaseState, id: string): BaseState {
  const b = state.buildings.find((x) => x.id === id);
  const resource = b ? COLLECTS[b.type] : undefined;
  if (!b || !resource) return state;
  const room = Math.max(0, storageCapacity(state)[resource] - state.resources[resource]);
  const amount = Math.min(stockOf(b), room);
  return {
    ...state,
    collectedAt: state.settledAt,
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
    buildings: s.buildings.map((x) => x.id === id ? { ...x, upgradeEndsAt: now + buildSeconds(b.type, b.level + 1, s.tech) * 1000 } : x),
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
