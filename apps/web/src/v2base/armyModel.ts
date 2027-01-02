import type { TFunction } from 'i18next';
import {
  CAPSULES, LAB_CAPSULES, MODULES, V2_WALLS_ENABLED, VISIBLE_LAB_CAPSULES, MODULE_IDS, MODULE_MAX_LEVEL, SHIPS, SHIP_TYPES, applyCommand, armyCapacity, capsuleCapacity, capsuleHeal, capsulesCount, capsulesHeld, equipFleet, paidPrice, rebuildCost, repairQuote,
  levelsOf, moduleLevel, moduleSlots, researchLevel, researchStep, shipPrice, siegeBoosts, speedUpGems, trainLockedAt, trainSeconds, wornModules, workshopLevel,
  type ArmyShip, type BaseCommand, type BaseDoc, type CapsuleType, type LabCapsuleType, type ModuleId, type Researching, type ShipPrice, type ShipType, type StoredResource, type TreeLevels,
} from '@astera/rules/base2d';
import type { ShipLift } from '@astera/rules/siege2d';

/** What a capsule does: the Shield Breaker without the walls it mostly breaks while walls are hidden (owner 2026-12-17). */
export const capsuleEffectKey = (capsule: CapsuleType) =>
  (!V2_WALLS_ENABLED && capsule === 'BREAKER' ? 'base2.capsules.items.BREAKER.effectNoWalls' as const : `base2.capsules.items.${capsule}.effect` as const);
/** The same line with this commander's own numbers in it: their research raises what the free capsule heals. */
export const capsuleEffect = (t: TFunction, capsule: CapsuleType, tree?: TreeLevels): string =>
  t(capsuleEffectKey(capsule), { rate: capsuleHeal(capsule, siegeBoosts({ tree })) });

/**
 * THE ARMY SCREEN'S NUMBERS (notebook §10.7, step 4.5). Shipyard, Lab and the Repair Yard
 * read from one settled base; every refusal is the answer the same command gets from the rules.
 */
export interface ShipRow {
  ship: ShipType;
  level: number;
  housing: number;
  /** What the next one costs: 0 for a resource it does not ask. */
  cost: ShipPrice;
  seconds: number;
  /** The Shipyard level that trains it, while the Shipyard is below it. */
  locked: number | null;
  /** Why one more cannot be trained now. */
  refusal: string | null;
  inArmy: number;
  wounded: number;
}
export interface LabRow { ship: ShipType; level: number; next: { cost: number; resource: string; deuterium: number; seconds: number; lab: number } | null; refusal: string | null }
export type RunningResearch = Researching & { finishGems: number };
export interface CapsuleRow {
  capsule: LabCapsuleType;
  cost: number;
  resource: StoredResource;
  seconds: number;
  /** The Capsule Lab level that unlocks it, while the lab is below it (and built). */
  locked: number | null;
  refusal: string | null;
  ready: number;
}
/** One part on the workshop shelf: its level, what it adds now and at the next level (one bucket per part), the next price. */
export interface ModuleRow {
  module: ModuleId;
  /** The workshop level that sells it. */
  opensAt: number;
  level: number;
  effect: number;
  nextEffect: number | null;
  next: { cost: number; resource: StoredResource; seconds: number } | null;
  refusal: string | null;
}
/** What a ship type wears, the owned parts it could wear, and those that would fit it once made. */
export interface LoadoutRow { ship: ShipType; worn: ModuleId[]; options: ModuleId[]; missing: ModuleId[] }
export interface WorkshopView {
  level: number;
  slots: number;
  running: { module: ModuleId; toLevel: number; endsAt: number; finishGems: number } | null;
  rows: ModuleRow[];
  loadouts: LoadoutRow[];
}

/** One part slot of a ship type (owner 2026-12-15, "attachment sistemi gibi"): a worn part, an open slot, or one the workshop has yet to open. */
export type PartSlot = { kind: 'PART'; module: ModuleId; level: number } | { kind: 'EMPTY' } | { kind: 'LOCKED'; opensAt: number };

/** A ship type's slots, one per workshop level that can be built (owner 2026-12-22: no slot no level opens); none without a workshop. */
export function partSlots(w: WorkshopView, ship: ShipType): PartSlot[] {
  if (w.level === 0) return [];
  const worn = w.loadouts.find((l) => l.ship === ship)?.worn ?? [];
  return Array.from({ length: moduleSlots(levelsOf('MODULE_WORKSHOP').length) }, (_, i): PartSlot => {
    if (i >= w.slots) return { kind: 'LOCKED', opensAt: i + 1 };
    const module = worn[i];
    return module === undefined ? { kind: 'EMPTY' } : { kind: 'PART', module, level: w.rows.find((r) => r.module === module)?.level ?? 1 };
  });
}

/** A loadout with slot `index` holding `module` (or emptied with null): a part worn in another slot moves, the gaps close. */
export function refit(worn: readonly ModuleId[], index: number, module: ModuleId | null): ModuleId[] {
  const slots: (ModuleId | null)[] = worn.map((m) => (m === module ? null : m));
  slots[index] = module;
  return slots.filter((m): m is ModuleId => m !== null);
}

/** The part's one effect value at `level` (0 below level 1). */
export const partEffect = (id: ModuleId, level: number): number => {
  const e = MODULES[id].effect;
  const steps = e.dmgPct ?? e.hpPct ?? e.vsBrokenPct ?? e.deathBlastPct ?? e.ricochetPct ?? e.plates ?? e.runUpPct ?? e.tetherPct ?? e.evadeAt ?? e.avengePct;
  return level > 0 && steps ? steps[level - 1]! : 0;
};

function workshopOf(doc: BaseDoc, now: number): WorkshopView {
  const level = workshopLevel(doc);
  const owned = (id: ModuleId): number => moduleLevel(doc, id);
  const q = doc.moduleQueue;
  return {
    level,
    slots: moduleSlots(level),
    running: q ? { ...q, finishGems: speedUpGems(Math.ceil((q.endsAt - now) / 1000)) } : null,
    rows: MODULE_IDS.map((module): ModuleRow => {
      const lv = owned(module);
      const top = lv >= MODULE_MAX_LEVEL;
      const price = top ? null : MODULES[module].prices[lv];
      return {
        module, opensAt: MODULES[module].workshopLevel, level: lv, effect: partEffect(module, lv), nextEffect: top ? null : partEffect(module, lv + 1),
        next: price ? { cost: price.cost, resource: MODULES[module].resource, seconds: price.seconds } : null,
        refusal: refusalOf(doc, { kind: 'START_MODULE', module }, now),
      };
    }),
    loadouts: SHIP_TYPES.map((ship): LoadoutRow => ({
      ship,
      worn: (doc.loadouts?.[ship] ?? []).filter((id) => owned(id) > 0),
      options: MODULE_IDS.filter((id) => wornModules(ship, [id], owned, 1).length > 0),
      missing: MODULE_IDS.filter((id) => owned(id) === 0 && wornModules(ship, [id], () => 1, 1).length > 0),
    })),
  };
}

/** What the commander's own research and fitted parts add to a ship type (owner 2026-12-24: its cards show it). */
export function shipLiftOf(doc: BaseDoc, ship: ShipType): ShipLift {
  return { boosts: siegeBoosts(doc), worn: equipFleet(doc, [{ ship, level: 1, hpLost: 0 }])[0]?.modules };
}

export interface ArmyView {
  /** What this commander's research and parts add to a ship type. */
  lift: (ship: ShipType) => ShipLift;
  room: { used: number; cap: number };
  queue: QueueItem<{ ship: ShipType }>[];
  ships: ShipRow[];
  lab: { researching: RunningResearch | null; rows: LabRow[] };
  repair: { wounded: number; endsAt: number | null; refusal: string | null; cost: Record<StoredResource, number>; seconds: number };
  /** Ships shot down defending the base (owner 2026-12-03): rebuilt in the dock at half price, twice as fast. */
  rebuild: { wrecks: WreckRow[]; queue: { ship: ShipType; readyAt: number }[] };
  /** Battle capsules made in the Capsule Lab (G7). */
  /** The Module Workshop (Faz 4): parts to level, and what each ship type wears. */
  workshop: WorkshopView;
  capsules: { labLevel: number; slots: { used: number; cap: number; away: number }; queue: QueueItem<{ capsule: CapsuleType }>[]; rows: CapsuleRow[] };
}
/** One order in a queue: what it is, what was paid for it (half comes back on a cancel), how long it takes and when it is done. */
export type QueueItem<T> = T & { paid: ShipPrice; seconds: number; readyAt: number };
/** A card of the queue row: a run of the same order, the index of its last order (the one a cancel takes), and the clock — on the first card only. */
export interface QueueCard<T> { item: T; count: number; last: number; left: number | null; progress: number }

/** The queue as CoC shows it (owner 2026-12-05): consecutive orders of the same thing as one card ×N; only the first card's clock runs. */
export function queueCards<T extends { seconds: number; readyAt: number }>(queue: readonly T[], same: (a: T, b: T) => boolean, now: number): QueueCard<T>[] {
  const cards: QueueCard<T>[] = [];
  queue.forEach((item, index) => {
    const card = cards.at(-1);
    if (card && same(card.item, item)) {
      card.count += 1;
      card.last = index;
      return;
    }
    const first = index === 0;
    const left = Math.max(0, item.readyAt - now);
    cards.push({ item, count: 1, last: index, left: first ? left : null, progress: first ? Math.min(1, Math.max(0, 1 - left / (item.seconds * 1000 || 1))) : 0 });
  });
  return cards;
}
export interface WreckRow { ship: ShipType; count: number; cost: ShipPrice; refusal: string | null }

const refusalOf = (doc: BaseDoc, cmd: BaseCommand, now: number): string | null => {
  const r = applyCommand(doc, cmd, now);
  return r.ok ? null : r.code;
};
const housingOf = (ships: readonly { ship: ShipType }[]): number => ships.reduce((n, s) => n + SHIPS[s.ship].housing, 0);

/** One ship type in the hangars: how many, at what level, how many are hurt, and the room they take. */
export interface HangarRow { ship: ShipType; level: number; count: number; hurt: number; room: number }

/** The fleet at hand, a row a ship type in the army's order (owner 2026-12-15: the hangar sheet shows it). */
export function hangarFleet(army: readonly ArmyShip[]): HangarRow[] {
  return SHIP_TYPES.flatMap((ship) => {
    const of = army.filter((a) => a.ship === ship);
    if (of.length === 0) return [];
    return [{ ship, level: Math.max(...of.map((a) => a.level)), count: of.length, hurt: of.filter((a) => a.hpLost > 0).length, room: of.length * SHIPS[ship].housing }];
  });
}

/** The army that can fly now, against the hangar room: trained ships only (not queued, not in the dock). */
export function readyArmy(doc: BaseDoc): { used: number; cap: number } {
  return { used: housingOf(doc.army), cap: armyCapacity(doc.econ.buildings) };
}
const capsuleLabLevel = (doc: BaseDoc): number => Math.max(0, ...doc.econ.buildings.filter((b) => b.type === 'CAPSULE_LAB').map((b) => b.level));

/** `doc` must be settled to `now`. */
export function armyView(doc: BaseDoc, now: number): ArmyView {
  const capLab = capsuleLabLevel(doc);
  const ships = SHIP_TYPES.map((ship): ShipRow => {
    const spec = SHIPS[ship];
    const level = researchLevel(doc, ship);
    return {
      ship, level, housing: spec.housing, cost: shipPrice(doc, ship), seconds: trainSeconds(ship, doc),
      locked: trainLockedAt(doc, ship),
      refusal: refusalOf(doc, { kind: 'TRAIN', ship, count: 1 }, now),
      inArmy: doc.army.filter((s) => s.ship === ship).length,
      wounded: doc.army.filter((s) => s.ship === ship && s.hpLost > 0).length,
    };
  });
  const lab = SHIP_TYPES.map((ship): LabRow => {
    const level = researchLevel(doc, ship);
    const step = researchStep(ship, level);
    return { ship, level, next: step && { cost: step.cost, resource: step.resource, deuterium: step.deuterium, seconds: step.seconds, lab: step.lab }, refusal: refusalOf(doc, { kind: 'RESEARCH', ship }, now) };
  });
  return {
    lift: (ship) => shipLiftOf(doc, ship),
    room: {
      used: housingOf(doc.army) + housingOf(doc.training) + housingOf(doc.repair?.ships ?? []) + housingOf(doc.rebuild ?? [])
        + SHIP_TYPES.reduce((n, ship) => n + (doc.away?.[ship] ?? 0) * SHIPS[ship].housing, 0),
      cap: armyCapacity(doc.econ.buildings),
    },
    queue: doc.training.map((q) => ({ ship: q.ship, paid: paidPrice(q), seconds: q.seconds, readyAt: q.readyAt })),
    ships,
    lab: {
      researching: doc.researching ? { ...doc.researching, finishGems: speedUpGems(Math.ceil((doc.researching.endsAt - now) / 1000)) } : null,
      rows: lab,
    },
    repair: { wounded: doc.army.filter((s) => s.hpLost > 0).length, endsAt: doc.repair?.endsAt ?? null, refusal: refusalOf(doc, { kind: 'REPAIR' }, now), ...repairQuote(doc) },
    rebuild: {
      wrecks: SHIP_TYPES.flatMap((ship) => {
        const count = doc.wrecks?.[ship] ?? 0;
        return count > 0 ? [{ ship, count, cost: rebuildCost(doc, ship), refusal: refusalOf(doc, { kind: 'REBUILD', ship, count: 1 }, now) }] : [];
      }),
      queue: (doc.rebuild ?? []).map((q) => ({ ship: q.ship, readyAt: q.readyAt })),
    },
    workshop: workshopOf(doc, now),
    capsules: {
      labLevel: capLab,
      slots: { used: capsulesHeld(doc), cap: capsuleCapacity(doc.econ.buildings, doc.tree), away: capsulesCount(doc.capsulesAway) },
      queue: (doc.capsuleQueue ?? []).map((q) => ({ capsule: q.capsule, paid: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0, [CAPSULES[q.capsule].resource]: q.paid }, seconds: q.seconds, readyAt: q.readyAt })),
      rows: LAB_CAPSULES.filter((capsule) => VISIBLE_LAB_CAPSULES.includes(capsule) || (doc.capsules?.[capsule] ?? 0) > 0).map((capsule): CapsuleRow => {
        const spec = CAPSULES[capsule];
        return {
          capsule, cost: spec.cost, resource: spec.resource, seconds: spec.seconds,
          locked: capLab > 0 && capLab < spec.labLevel ? spec.labLevel : null,
          refusal: refusalOf(doc, { kind: 'MAKE_CAPSULE', capsule }, now),
          ready: doc.capsules?.[capsule] ?? 0,
        };
      }),
    },
  };
}
