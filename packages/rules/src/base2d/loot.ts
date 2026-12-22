import { COC_GLOBALS, COC_LOOT_PER_KM } from './cocData.generated.js';
import { buildingStorage, commandCenterLevel, stockOf, type BaseState, type StoredResource } from './settle.js';
import { buriedShare } from './tech.js';

/**
 * LOOT (v2 plan §3.6; CoC 18.350.7). The stored pool is split over the Command Center and the
 * storages by capacity; each offers the defender-KM share of its part, the total capped per
 * resource (scaled down evenly). Refineries/extractors offer 50 % of their stock and drills 75 %,
 * uncapped. A higher attacker KM cuts every share. Whole units: a sum is floored once, then split without losing any.
 */
export type ResourceAmounts = Partial<Record<StoredResource, number>>;
export interface LootTable {
  perBuilding: Record<string, ResourceAmounts>;
  total: Record<StoredResource, number>;
  cap: Record<StoredResource, number>;
}
const RESOURCES = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const;
const H = 3_600_000;
const COLLECTOR: Partial<Record<string, { resource: StoredResource; percent: number }>> = {
  ALLOY_REFINERY: { resource: 'ALLOY', percent: COC_GLOBALS.RESOURCE_PRODUCTION_LOOT_PERCENTAGE },
  CRYSTAL_EXTRACTOR: { resource: 'CRYSTAL', percent: COC_GLOBALS.RESOURCE_PRODUCTION_LOOT_PERCENTAGE },
  DEUTERIUM_DRILL: { resource: 'DEUTERIUM', percent: COC_GLOBALS.RESOURCE_PRODUCTION_LOOT_PERCENTAGE_DARK_ELIXIR },
};
/** Attacker KM above the defender's: 0 → 100 %, +1 → 80, +2 → 50, +3 → 25, +4 or more → 5. */
const PENALTY = [100, 80, 50, 25, 5];

export function kmPenaltyPercent(attackerKm: number, defenderKm: number): number {
  return PENALTY[Math.min(PENALTY.length - 1, Math.max(0, attackerKm - defenderKm))]!;
}

const add = (into: Record<string, ResourceAmounts>, id: string, r: StoredResource, n: number): void => {
  if (n > 0) into[id] = { ...into[id], [r]: (into[id]?.[r] ?? 0) + n };
};

function storageHolders(buildings: BaseState['buildings'], r: StoredResource, tech?: BaseState['tech']): { id: string; held: number }[] {
  return buildings.flatMap((b) => {
    const held = buildingStorage(b.type, b.level, r, tech);
    return held ? [{ id: b.id, held }] : [];
  });
}

/** `total` whole units split by weight, none lost: floors of the running sum, so the parts add up to `total`. */
function splitWhole(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((n, w) => n + w, 0);
  let run = 0;
  return weights.map((w) => {
    const before = Math.floor((total * run) / sum);
    run += w;
    return Math.floor((total * run) / sum) - before;
  });
}

/** Spread fixed per-resource loot pools over a base's Command Center and storages by capacity, with the attacker KM penalty. */
export function spreadLootPool(buildings: BaseState['buildings'], km: number, pools: Record<StoredResource, number>, attackerKm: number): LootTable {
  const rule = COC_LOOT_PER_KM[Math.max(1, Math.min(km, 10))]!;
  const cap = { ALLOY: rule.storageCap, CRYSTAL: rule.storageCap, DEUTERIUM: rule.deuteriumCap };
  const penalty = kmPenaltyPercent(attackerKm, km);
  const perBuilding: Record<string, ResourceAmounts> = {};
  for (const r of RESOURCES) {
    const holders = storageHolders(buildings, r);
    const room = holders.reduce((n, h) => n + h.held, 0);
    if (room <= 0) continue;
    const parts = splitWhole(Math.floor((pools[r] * penalty) / 100), holders.map((h) => h.held));
    holders.forEach((h, i) => { add(perBuilding, h.id, r, parts[i]!); });
  }
  return { perBuilding, total: totalOf(perBuilding), cap };
}

export function lootTable(defender: BaseState, attackerKm: number): LootTable {
  const km = commandCenterLevel(defender);
  const rule = COC_LOOT_PER_KM[Math.max(1, Math.min(km, 10))]!;
  const cap = { ALLOY: rule.storageCap, CRYSTAL: rule.storageCap, DEUTERIUM: rule.deuteriumCap };
  const percent = { ALLOY: rule.storagePercent, CRYSTAL: rule.storagePercent, DEUTERIUM: rule.deuteriumPercent };
  const penalty = kmPenaltyPercent(attackerKm, km);
  const keep = 100 - buriedShare(defender.tech);
  const cut = (n: number): number => (keep === 100 ? n : Math.floor((n * keep) / 100));
  const perBuilding: Record<string, ResourceAmounts> = {};
  for (const r of RESOURCES) {
    const holders = storageHolders(defender.buildings, r, defender.tech);
    const room = holders.reduce((n, h) => n + h.held, 0);
    const pool = Math.min(defender.resources[r], room);
    const offer = Math.min(cap[r], Math.floor((pool * percent[r]) / 100));
    const parts = splitWhole(cut(Math.floor((offer * penalty) / 100)), holders.map((h) => h.held));
    holders.forEach((h, i) => { add(perBuilding, h.id, r, parts[i]!); });
  }
  for (const b of defender.buildings) {
    const c = COLLECTOR[b.type];
    if (c) add(perBuilding, b.id, c.resource, cut(Math.floor((Math.floor((stockOf(b) * c.percent) / 100) * penalty) / 100)));
  }
  return { perBuilding, total: totalOf(perBuilding), cap };
}

function totalOf(perBuilding: Record<string, ResourceAmounts>): Record<StoredResource, number> {
  const total = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
  for (const amounts of Object.values(perBuilding)) for (const r of RESOURCES) total[r] += amounts[r] ?? 0;
  return total;
}

/** What the attacker took, given each building's destroyed share (0..1, by hit points). */
export function lootTaken(table: LootTable, destroyed: Readonly<Record<string, number>>): { perBuilding: Record<string, ResourceAmounts>; total: Record<StoredResource, number> } {
  const perBuilding: Record<string, ResourceAmounts> = {};
  for (const [id, amounts] of Object.entries(table.perBuilding)) {
    const share = Math.min(1, Math.max(0, destroyed[id] ?? 0));
    for (const r of RESOURCES) add(perBuilding, id, r, Math.floor((amounts[r] ?? 0) * share));
  }
  return { perBuilding, total: totalOf(perBuilding) };
}

/**
 * What the cargo rocket carries of a haul (owner 2026-12-04, L10): a resource over its hold is cut to it, every
 * building's share alike (whole units), so the defender loses only what is carried.
 */
export function capTaken(
  taken: { perBuilding: Record<string, ResourceAmounts>; total: Record<StoredResource, number> },
  hold: Readonly<Record<StoredResource, number>>,
): { perBuilding: Record<string, ResourceAmounts>; total: Record<StoredResource, number> } {
  const perBuilding: Record<string, ResourceAmounts> = {};
  const ids = Object.keys(taken.perBuilding);
  for (const r of RESOURCES) {
    const had = ids.map((id) => taken.perBuilding[id]![r] ?? 0);
    const kept = taken.total[r] <= hold[r] ? had : splitWhole(hold[r], had);
    ids.forEach((id, i) => { add(perBuilding, id, r, kept[i]!); });
  }
  return { perBuilding, total: totalOf(perBuilding) };
}

/** What the defender really lost between two states: the pool and every collector's stock, per resource. */
export function lootLost(before: BaseState, after: BaseState): Record<StoredResource, number> {
  const held = (state: BaseState): Record<StoredResource, number> => {
    const sum = { ...state.resources };
    for (const b of state.buildings) {
      const c = COLLECTOR[b.type];
      if (c) sum[c.resource] += (b.stockUnits ?? 0) / H;
    }
    return sum;
  };
  const was = held(before);
  const is = held(after);
  // Whole units: a collector's stock is kept in unit-milliseconds, and the division must not leave float dust.
  const lost = (r: StoredResource) => Math.max(0, Math.round(was[r] - is[r]));
  return { ALLOY: lost('ALLOY'), CRYSTAL: lost('CRYSTAL'), DEUTERIUM: lost('DEUTERIUM') };
}

/** Take the loot out of the defender: collectors lose from their stock, the rest from the pool. */
export function applyLootLoss(defender: BaseState, taken: { perBuilding: Record<string, ResourceAmounts> }): BaseState {
  const resources = { ...defender.resources };
  const buildings = defender.buildings.map((b) => {
    const amounts = taken.perBuilding[b.id];
    if (!amounts) return b;
    const c = COLLECTOR[b.type];
    if (c) return { ...b, stockUnits: Math.max(0, (b.stockUnits ?? 0) - (amounts[c.resource] ?? 0) * H) };
    for (const r of RESOURCES) resources[r] = Math.max(0, resources[r] - (amounts[r] ?? 0));
    return b;
  });
  return { ...defender, resources, buildings };
}
