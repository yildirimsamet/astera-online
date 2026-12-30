import { COC_BUILDINGS, COC_TRAPS, type CocLevel } from './cocData.generated.js';
import {
  ALLOY_REFINERY_LEVELS, ASTERA_BUILDINGS, COMMAND_CENTER_LEVELS, CRYSTAL_EXTRACTOR_LEVELS, DEUTERIUM_DRILL_LEVELS, DEUTERIUM_STORAGE_LEVELS,
  FLEET_HANGAR_LEVELS, SHIPYARD_LEVELS, isAsteraBuilding, needsFor,
} from './asteraBuildings.js';
import { freeBuilders, speedUpGems } from './gems.js';
import { V2_HIDDEN_BUILDINGS } from './weapons.js';
import { isBaseItemType, isTrap, limitAt, type BaseItemType } from './grid.js';
import { droneSeconds, oreYield, wideStores, type TreeLevels } from './tech.js';
import { levelMult } from '../siege2d/roles.js';

/**
 * LAZY BASE SETTLEMENT (v2 plan §3.6, PE-09). No cron ticks a base: `settleBaseAt` works out
 * everything since `settledAt` — collector production (faster while `boostUntil` lasts) and finished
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
  /** Production runs `RAID_BOOST_PERCENT` faster until this time (the defender's comeback boost, plan §3.6). */
  boostUntil: number;
  settledAt: number;
  /** The last collect (or "start production"); every collector stops `PRODUCTION_STOP_MS` after it. Absent: `settledAt`. */
  collectedAt?: number;
  /** Builder work that is not a building's level, e.g. clearing debris (`doc.ts`). */
  otherJobs?: readonly { id: string; endsAt: number }[];
  /** Research tree levels of this base (derived from `BaseDoc.tree`, never stored twice). */
  tech?: TreeLevels;
}
export type UpgradeRefusal = 'NO_SUCH_BUILDING' | 'MAX_LEVEL' | 'BUSY' | 'WRONG_RESOURCE' | 'BUY_WITH_GEMS' | 'KM_TOO_LOW' | 'NEEDS_BUILDING' | 'BUILD_FIRST' | 'NO_BUILDER' | 'NOT_ENOUGH';
type Result<C extends string> = { ok: true; state: BaseState } | { ok: false; code: C };

const HOUR = 3_600_000;
/**
 * What a heavy raid adds to its defender's production (owner 2026-12-29: "az miktarda verelim"; ×2 before). ×2 for six
 * hours paid the defender more than the raid took in an estimated 36 of 82 live raids. A tenth is there to be seen.
 */
export const RAID_BOOST_PERCENT = 10;
/** A collector's hourly output under the boost, in whole units, so many small settles still equal one. */
const boostedPerHour = (perHour: number): number => Math.round((perHour * (100 + RAID_BOOST_PERCENT)) / 100);
/** How long `units` (resource × ms per hour) take at `fast` an hour while the boost lasts, then at `plain`. */
const msFor = (units: number, plain: number, fast: number, boostedMs: number): number =>
  units <= fast * boostedMs ? units / fast : boostedMs + (units - fast * boostedMs) / plain;
/** Owner 2026-12-09: with no collect for 24 hours every collector stops; what it holds stays (and can be raided). */
export const PRODUCTION_STOP_MS = 24 * HOUR;
export const productionStopsAt = (state: BaseState): number => (state.collectedAt ?? state.settledAt) + PRODUCTION_STOP_MS;
const COLLECTS: Partial<Record<BaseItemType, StoredResource>> = {
  ALLOY_REFINERY: 'ALLOY', CRYSTAL_EXTRACTOR: 'CRYSTAL', DEUTERIUM_DRILL: 'DEUTERIUM',
};

const GUN_TYPES = ['BASTION', 'HARPOON', 'MORTAR', 'THORN', 'ARC_PYLON'] as const;
/**
 * A gun's first-level damage per second (Faz 5 G4, owner 2026-12-16: "yer toplarının saldırı gücünü de düşürebiliriz").
 * A gun grows as a ship grows (levelMult, +8 % of its first level a level), so a base's guns keep pace with the fleet its
 * KM fields instead of CoC's 30 % a KM. The types keep CoC's strength to one another at KM 8 (Mortar splashes, Thorn
 * sees stealth). Tuned by the realistic-fleet tournament (step 5.5).
 */
export const GUN_BASE: Readonly<Record<(typeof GUN_TYPES)[number], number>> = {
  BASTION: 40, HARPOON: 39.4, MORTAR: 8.4, THORN: 24.5, ARC_PYLON: 57.6,
};
/**
 * How much more a gun deals than that (engine v5.1, owner 2026-12-26: "sadece üs üzerindeki savunmaları ... birazcık saldırı
 * gücünü birazcık can miktarlarını arttır yeter"). With GUN_HP_TUNE, the two numbers that say how strong the guns are.
 */
export const GUN_DAMAGE_TUNE = 1.1;
/**
 * Defences paid in crystal instead of CoC's alloy, so a base spends about as much of each metal (G6). The other guns went
 * back to alloy (owner 2026-12-22): with walls hidden every gun in crystal asked 5.4 crystal for one alloy at KM 10.
 */
const CRYSTAL_PAID: ReadonlySet<BaseItemType> = new Set<BaseItemType>(['MORTAR', 'PLASMA_MINE', 'PULSE_SPRING', 'EMP_TRAP']);
/**
 * A wall piece's first-level hp (owner 2026-12-16: "sur cok guclu, canı fazla"; Faz 5 G4). A piece is broken by the few
 * ships at it, whose blows grow +8 % a level, so a piece grows as a ship grows (levelMult), not with the whole fleet:
 * CoC-like rows gave wall hp per unit of fleet ×7.7 from KM2 to KM8, and at KM8 ships spent half the siege at walls.
 */
export const WALL_BASE = 950;
/** Every CoC building but a wall and a gun stands this share of its hp (owner 2026-12-16: "Üs çok kuvvetli");
 *  Astera's own buildings keep the hp they were given. */
export const BUILDING_HP_TUNE = 0.85;
/** The share a gun stands of its hp: a tenth more than the other buildings (engine v5.1, owner 2026-12-26). */
export const GUN_HP_TUNE = 0.935;
/** Walls may be paid in either alloy or crystal at every level (G6). */
const WALL_EITHER: readonly CocLevel[] = COC_BUILDINGS.ENERGY_WALL.levels.map((l): CocLevel => ({
  ...l, resource: 'ALLOY', altResource: 'CRYSTAL', hp: Math.round(WALL_BASE * levelMult(l.level)),
}));
const TUNED_GUN_LEVELS: Partial<Record<BaseItemType, readonly CocLevel[]>> = Object.fromEntries(
  GUN_TYPES.map((type) => [type, COC_BUILDINGS[type].levels.map((l): CocLevel => ({
    ...l,
    ...(CRYSTAL_PAID.has(type) ? { resource: 'CRYSTAL' as const } : {}),
    ...(l.hp === undefined ? {} : { hp: Math.round(l.hp * GUN_HP_TUNE) }),
    ...(l.dps === undefined ? {} : { dps: Math.round(GUN_BASE[type] * GUN_DAMAGE_TUNE * levelMult(l.level) * 10) / 10 }),
  }))]),
);
const TRAP_LEVELS: Partial<Record<BaseItemType, readonly CocLevel[]>> = Object.fromEntries(
  (['PLASMA_MINE', 'PULSE_SPRING', 'EMP_TRAP'] as const).map((type) => [type, COC_TRAPS[type].levels.map((l): CocLevel => ({
    ...l,
    ...(CRYSTAL_PAID.has(type) ? { resource: 'CRYSTAL' as const } : {}),
  }))]),
);

function rawLevelsOf(type: BaseItemType): readonly CocLevel[] {
  if (isTrap(type)) return TRAP_LEVELS[type] ?? COC_TRAPS[type].levels;
  if (isAsteraBuilding(type)) return ASTERA_BUILDINGS[type].levels;
  if (type === 'COMMAND_CENTER') return COMMAND_CENTER_LEVELS;
  if (type === 'FLEET_HANGAR') return FLEET_HANGAR_LEVELS;
  if (type === 'SHIPYARD') return SHIPYARD_LEVELS;
  if (type === 'DEUTERIUM_DRILL') return DEUTERIUM_DRILL_LEVELS;
  if (type === 'DEUTERIUM_STORAGE') return DEUTERIUM_STORAGE_LEVELS;
  if (type === 'ALLOY_REFINERY') return ALLOY_REFINERY_LEVELS;
  if (type === 'CRYSTAL_EXTRACTOR') return CRYSTAL_EXTRACTOR_LEVELS;
  return COC_BUILDINGS[type].levels;
}

const TUNED_LEVELS = new Map<BaseItemType, readonly CocLevel[]>();

export function levelsOf(type: BaseItemType): readonly CocLevel[] {
  if (type === 'ENERGY_WALL') return WALL_EITHER;
  const gun = TUNED_GUN_LEVELS[type];
  if (gun || isTrap(type) || isAsteraBuilding(type)) return gun ?? rawLevelsOf(type);
  let tuned = TUNED_LEVELS.get(type);
  if (!tuned) {
    tuned = rawLevelsOf(type).map((l): CocLevel => (l.hp === undefined ? l : { ...l, hp: Math.round(l.hp * BUILDING_HP_TUNE) }));
    TUNED_LEVELS.set(type, tuned);
  }
  return tuned;
}
const at = (b: BaseBuilding, level = b.level): CocLevel | undefined => levelsOf(b.type)[level - 1];

/**
 * The fleet a ready base at `km` fields, in room × ship level (Faz 5 G4): every Fleet Hangar it may hold at its top
 * level, times levelMult of the ship level its Research Lab reaches (a lab level opens the next ship level).
 */
export function fleetStrength(km: number): number {
  const reached = (type: BaseItemType): CocLevel[] => levelsOf(type).filter((l) => l.km <= km);
  const room = limitAt('FLEET_HANGAR', km) * (reached('FLEET_HANGAR').at(-1)?.housing ?? 0);
  return room * levelMult(1 + reached('RESEARCH_LAB').length);
}

/** A collector's stock in whole resource units. */
/** What a collector makes (undefined for every other building). */
export const collectorResource = (type: BaseItemType): StoredResource | undefined => COLLECTS[type];
export const stockOf = (b: BaseBuilding): number => Math.floor((b.stockUnits ?? 0) / HOUR);

export function commandCenterLevel(state: BaseState): number {
  return state.buildings.find((b) => b.type === 'COMMAND_CENTER')?.level ?? 0;
}

/** Collector output per hour at `level`, with ORE_YIELD when researched. */
export function collectorPerHour(type: BaseItemType, level: number, tree?: TreeLevels): number {
  return oreYield(levelsOf(type)[level - 1]?.perHour ?? 0, tree);
}

/** One building's storage capacity for `resource` at `level`, with WIDE_STORES when researched. */
export function buildingStorage(type: BaseItemType, level: number, resource: StoredResource, tree?: TreeLevels): number {
  return wideStores(levelsOf(type)[level - 1]?.storage?.[resource] ?? 0, tree);
}

/** Build or upgrade duration in seconds for `level`, with BUILD_DRONES when researched. */
export function buildSeconds(type: BaseItemType, level: number, tree?: TreeLevels): number {
  return droneSeconds(levelsOf(type)[level - 1]?.seconds ?? 0, tree);
}

export function storageCapacity(state: BaseState): Record<StoredResource, number> {
  const cap = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
  for (const b of state.buildings) {
    if (!at(b)?.storage) continue;
    for (const r of ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const) cap[r] += buildingStorage(b.type, b.level, r, state.tech);
  }
  return cap;
}

/** Units a collector at `level` makes over [from, to), boosted for the part before `boostUntil`, capped. */
function produce(b: BaseBuilding, level: number, from: number, to: number, boostUntil: number, tree?: TreeLevels): number {
  const data = at(b, level);
  const units = b.stockUnits ?? 0;
  const perHour = collectorPerHour(b.type, level, tree);
  if (!perHour || !data?.collectorMax || to <= from) return units;
  const boosted = Math.max(0, Math.min(to, boostUntil) - from);
  return Math.min(data.collectorMax * HOUR, units + perHour * (to - from - boosted) + boostedPerHour(perHour) * boosted);
}

/**
 * When the last working collector is full, counted from `settledAt`: `produce` turned round. Null when none is filling, or
 * when the 24-hour stop comes first. One under upgrade makes nothing, so it is left out.
 */
export function collectorsFullAt(state: BaseState): number | null {
  const from = state.settledAt;
  const boosted = Math.max(0, state.boostUntil - from);
  let last = from;
  for (const b of state.buildings) {
    const perHour = collectorPerHour(b.type, b.level, state.tech);
    const max = at(b, b.level)?.collectorMax;
    if (!perHour || !max || b.upgradeEndsAt !== undefined) continue;
    last = Math.max(last, from + msFor(max * HOUR - (b.stockUnits ?? 0), perHour, boostedPerHour(perHour), boosted));
  }
  return last > from && last <= productionStopsAt(state) ? Math.ceil(last) : null;
}

const ratePerHour = (state: BaseState, resource: StoredResource, boosted: boolean): number => state.buildings.reduce((sum, b) => {
  if (COLLECTS[b.type] !== resource || b.upgradeEndsAt !== undefined) return sum;
  const perHour = collectorPerHour(b.type, b.level, state.tech);
  return sum + (boosted ? boostedPerHour(perHour) : perHour);
}, 0);

/** What the working collectors of `resource` make an hour at `settledAt`: more while the boost lasts, nothing from one being upgraded. */
export const madePerHour = (state: BaseState, resource: StoredResource): number =>
  ratePerHour(state, resource, state.boostUntil > state.settledAt);

/** How long the working collectors take to make `amount` from `settledAt` on, with the boost for as long as it lasts. */
export function msToMake(state: BaseState, resource: StoredResource, amount: number): number {
  return msFor(amount * HOUR, ratePerHour(state, resource, false), ratePerHour(state, resource, true), Math.max(0, state.boostUntil - state.settledAt));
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
      if (collector) {
        const seedUnits = b.level === 0 ? 5 * HOUR : (b.stockUnits ?? 0);
        done.stockUnits = produce({ ...done, stockUnits: seedUnits }, done.level, Math.max(from, end), until, state.boostUntil, state.tech);
      }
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
/**
 * Every building a commander can put up for resources: not walls or traps, not the gem-bought docks, not the Clan Hangar
 * (none is sold until after the first release, owner 2026-12-04), not the strategic weapons while they are off. Read at
 * call time: `weapons.ts` reaches back here through the army's modules.
 */
const raised = (): BaseItemType[] => [...Object.keys(COC_BUILDINGS), ...Object.keys(ASTERA_BUILDINGS)].filter(isBaseItemType)
  .filter((type) => type !== 'COMMAND_CENTER' && type !== 'ENERGY_WALL' && type !== 'CLAN_HANGAR' && !isTrap(type)
    && !V2_HIDDEN_BUILDINGS.has(type) && levelsOf(type)[0]?.resource !== 'GEMS');

/**
 * What the Command Center waits for before it rises (owner 2026-12-15): every building its level allows, every copy, at
 * level 1 or more. A building still going up (level 0) is not built yet; one upgrading from level 1 is.
 */
export function ccBlockers(state: BaseState): { type: BaseItemType; missing: number }[] {
  const km = commandCenterLevel(state);
  return raised().flatMap((type) => {
    const missing = limitAt(type, km) - state.buildings.filter((b) => b.type === type && b.level >= 1).length;
    return missing > 0 ? [{ type, missing }] : [];
  });
}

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
  if (b.type === 'COMMAND_CENTER' && ccBlockers(s).length > 0) return { ok: false, code: 'BUILD_FIRST' };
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
