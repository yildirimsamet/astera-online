import { speedUpGems } from './gems.js';
import { shipLevelStats, type ShipType } from './ships.js';
import type { ArmyShip, BaseDoc } from './doc.js';
import type { StoredResource } from './settle.js';

/**
 * THE MODULE WORKSHOP'S PARTS (docs/filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md §4, K3/K7/C1).
 * A part is owned at a level (1..3) for the whole base; each ship type wears a loadout of owned parts, one per
 * workshop level. A part only names how much it adds to which bucket (`effect`); the battle engines read the summed
 * buckets (siege2d/modifiers.ts), never part names (SB-04: every bonus applied once).
 */
export const MODULE_IDS = [
  'POWER_CORE', 'REINFORCED_HULL', 'FRACTURE_AMP', 'DEATH_SHRAPNEL',
  // The mid and end game (docs/orta-son-oyun-savas-plani-2026-12-24.md §5): each changes who is struck, when or from where.
  'RICOCHET', 'REACTIVE_PLATES', 'RUN_UP', 'TETHER', 'EVADE', 'AVENGER',
] as const;
export type ModuleId = (typeof MODULE_IDS)[number];

/** What a part adds at levels 1/2/3. Percents add into one bucket with research (never multiplied). */
export interface ModuleEffect {
  /** Gun damage, or a Repair ship's mend. */
  dmgPct?: readonly [number, number, number];
  /** Max hull. */
  hpPct?: readonly [number, number, number];
  /** Extra damage to a target whose armor is broken or whose barrier is overloaded. */
  vsBrokenPct?: readonly [number, number, number];
  /** Thermal shock where the ship dies, as a share of its max hull (floor `DEATH_BLAST.min`). */
  deathBlastPct?: readonly [number, number, number];
  /** What a shot that lands on a hull carries on to the nearest foe beside it, a share of its blow. */
  ricochetPct?: readonly [number, number, number];
  /** Hits on the hull swallowed whole, however heavy, one plate a hit. */
  plates?: readonly [number, number, number];
  /** What a full run-up (`RUN_UP.tiles` flown) adds to the next blow. */
  runUpPct?: readonly [number, number, number];
  /** Of what its hull takes, the share its linked partners take instead. */
  tetherPct?: readonly [number, number, number];
  /** Below this share of its hull it leaps back, once a battle. */
  evadeAt?: readonly [number, number, number];
  /** What one blow gains once `AVENGE.pips` allies have fallen near it. */
  avengePct?: readonly [number, number, number];
}
/** HAS_WEAPON: only on a ship that deals damage (not on Repair). */
export type ModuleRequirement = 'HAS_WEAPON';
export interface ModuleSpec {
  workshopLevel: number;
  resource: StoredResource;
  /** Price to reach level 1/2/3; null = owned at that level as soon as the workshop stands. */
  prices: readonly [{ cost: number; seconds: number } | null, { cost: number; seconds: number }, { cost: number; seconds: number }];
  effect: ModuleEffect;
  requires?: ModuleRequirement;
  /** The only ships it fits; absent: every ship its `requires` allows. */
  only?: readonly ShipType[];
}

/** Ships of one hull: a Swarm's four drones carry no part that would play out on each of them (unreadable on a phone). */
const ONE_HULL = ['BULWARK', 'SNIPER', 'SHIELD', 'REPAIR', 'SHREDDER', 'BOMBER', 'HUNTER', 'GUARDIAN', 'ASSASSIN', 'LANCER', 'VORTEX', 'EMP'] as const satisfies readonly ShipType[];

const MID: ModuleSpec['prices'] = [{ cost: 60_000, seconds: 7_200 }, { cost: 120_000, seconds: 21_600 }, { cost: 240_000, seconds: 43_200 }];
const LATE: ModuleSpec['prices'] = [{ cost: 200_000, seconds: 21_600 }, { cost: 400_000, seconds: 43_200 }, { cost: 800_000, seconds: 86_400 }];

export const MODULES: Readonly<Record<ModuleId, ModuleSpec>> = {
  POWER_CORE: { workshopLevel: 1, resource: 'CRYSTAL', prices: [null, { cost: 12_000, seconds: 1_800 }, { cost: 32_000, seconds: 7_200 }], effect: { dmgPct: [8, 11, 14] } },
  REINFORCED_HULL: { workshopLevel: 1, resource: 'ALLOY', prices: [null, { cost: 12_000, seconds: 1_800 }, { cost: 32_000, seconds: 7_200 }], effect: { hpPct: [10, 14, 18] } },
  FRACTURE_AMP: {
    workshopLevel: 1, resource: 'CRYSTAL', requires: 'HAS_WEAPON',
    prices: [{ cost: 8_000, seconds: 900 }, { cost: 18_000, seconds: 2_700 }, { cost: 40_000, seconds: 10_800 }],
    effect: { vsBrokenPct: [18, 23, 28] },
  },
  DEATH_SHRAPNEL: {
    workshopLevel: 1, resource: 'ALLOY',
    prices: [{ cost: 8_000, seconds: 900 }, { cost: 18_000, seconds: 2_700 }, { cost: 40_000, seconds: 10_800 }],
    effect: { deathBlastPct: [12, 15, 18] },
  },
  // One shot on one ship at a time: not a burst (Bomber, Vortex, EMP), a lance or a cleave.
  RICOCHET: {
    workshopLevel: 2, resource: 'CRYSTAL', only: ['SNIPER', 'SHIELD', 'SHREDDER', 'HUNTER', 'GUARDIAN', 'ASSASSIN'],
    prices: MID, effect: { ricochetPct: [25, 32, 40] },
  },
  REACTIVE_PLATES: { workshopLevel: 2, resource: 'ALLOY', only: ONE_HULL, prices: MID, effect: { plates: [1, 2, 3] } },
  // Ships that close in: a gun that keeps its distance never has a run to spend.
  RUN_UP: {
    workshopLevel: 2, resource: 'CRYSTAL', only: ['SWARM', 'BULWARK', 'SHIELD', 'HUNTER', 'ASSASSIN'],
    prices: MID, effect: { runUpPct: [80, 110, 140] },
  },
  TETHER: { workshopLevel: 3, resource: 'ALLOY', only: ONE_HULL, prices: LATE, effect: { tetherPct: [30, 40, 50] } },
  EVADE: { workshopLevel: 3, resource: 'ALLOY', only: ONE_HULL, prices: LATE, effect: { evadeAt: [35, 40, 45] } },
  AVENGER: {
    workshopLevel: 3, resource: 'CRYSTAL', requires: 'HAS_WEAPON', only: ONE_HULL,
    prices: LATE, effect: { avengePct: [100, 130, 160] },
  },
};
export const MODULE_MAX_LEVEL = 3;

/** A part worn into battle, its level frozen when the fleet left (C1). */
export interface WornModule { id: ModuleId; level: number }
export type EquippedShip = ArmyShip & { modules?: readonly WornModule[] };
export interface ModuleQueue { module: ModuleId; toLevel: number; endsAt: number }

/** Part slots per ship type: one per workshop level (K3: T1 1, T2 2, T3 3). */
export const moduleSlots = (workshopLevel: number): number => Math.max(0, Math.min(MODULE_MAX_LEVEL, workshopLevel));

export const workshopLevel = (doc: BaseDoc): number =>
  Math.max(0, ...doc.econ.buildings.filter((b) => b.type === 'MODULE_WORKSHOP').map((b) => b.level));

/** The level the base owns a part at; 0 without a workshop. The free parts count as level 1 once it stands. */
export function moduleLevel(doc: BaseDoc, id: ModuleId): number {
  if (workshopLevel(doc) === 0) return 0;
  const owned = doc.modules?.[id] ?? 0;
  return MODULES[id].prices[0] === null ? Math.max(1, owned) : owned;
}

const fits = (ship: ShipType, id: ModuleId): boolean =>
  (MODULES[id].requires !== 'HAS_WEAPON' || shipLevelStats(ship, 1).dps > 0) && (MODULES[id].only?.includes(ship) ?? true);

interface Refusal<C extends string> { ok: false; code: C }
interface Done { ok: true; doc: BaseDoc }

/** Start levelling one part: one at a time, paid up front, independent of the Lab and the Shipyard. */
export function startModule(doc: BaseDoc, id: ModuleId, now: number):
  | Done | Refusal<'NO_WORKSHOP' | 'BUSY' | 'MAX_LEVEL' | 'NOT_ENOUGH'> | { ok: false; code: 'WORKSHOP_TOO_LOW'; level: number } {
  const shop = workshopLevel(doc);
  if (shop === 0) return { ok: false, code: 'NO_WORKSHOP' };
  const spec = MODULES[id];
  if (shop < spec.workshopLevel) return { ok: false, code: 'WORKSHOP_TOO_LOW', level: spec.workshopLevel };
  if (doc.moduleQueue) return { ok: false, code: 'BUSY' };
  const level = moduleLevel(doc, id);
  if (level >= MODULE_MAX_LEVEL) return { ok: false, code: 'MAX_LEVEL' };
  const price = spec.prices[level]!;
  if (doc.econ.resources[spec.resource] < price.cost) return { ok: false, code: 'NOT_ENOUGH' };
  const resources = { ...doc.econ.resources, [spec.resource]: doc.econ.resources[spec.resource] - price.cost };
  return { ok: true, doc: { ...doc, econ: { ...doc.econ, resources }, moduleQueue: { module: id, toLevel: level + 1, endsAt: now + price.seconds * 1000 } } };
}

/** Land a finished part (called by settleDoc). */
export function settleModules(doc: BaseDoc, now: number): BaseDoc {
  const q = doc.moduleQueue;
  if (!q || q.endsAt > now) return doc;
  return { ...doc, modules: { ...doc.modules, [q.module]: q.toLevel }, moduleQueue: null };
}

/** Finish the running part now for the usual speed-up price. */
export function finishModuleNow(doc: BaseDoc, now: number): Done | Refusal<'NOT_WORKING'> | { ok: false; code: 'NOT_ENOUGH_GEMS'; price: number } {
  const q = doc.moduleQueue;
  if (!q || q.endsAt <= now) return { ok: false, code: 'NOT_WORKING' };
  const price = speedUpGems(Math.ceil((q.endsAt - now) / 1000));
  if (doc.econ.gems < price) return { ok: false, code: 'NOT_ENOUGH_GEMS', price };
  return { ok: true, doc: settleModules({ ...doc, econ: { ...doc.econ, gems: doc.econ.gems - price }, moduleQueue: { ...q, endsAt: now } }, now) };
}

/** Set which owned parts a ship type wears; an empty list clears it. */
export function setLoadout(doc: BaseDoc, ship: ShipType, modules: readonly ModuleId[]):
  | Done | Refusal<'DUPLICATE' | 'NOT_OWNED' | 'REQUIRES'> | { ok: false; code: 'TOO_MANY'; slots: number } {
  const slots = moduleSlots(workshopLevel(doc));
  if (modules.length > slots) return { ok: false, code: 'TOO_MANY', slots };
  if (new Set(modules).size !== modules.length) return { ok: false, code: 'DUPLICATE' };
  if (modules.some((m) => moduleLevel(doc, m) === 0)) return { ok: false, code: 'NOT_OWNED' };
  if (modules.some((m) => !fits(ship, m))) return { ok: false, code: 'REQUIRES' };
  const { [ship]: _gone, ...rest } = doc.loadouts ?? {};
  return { ok: true, doc: { ...doc, loadouts: modules.length === 0 ? rest : { ...rest, [ship]: [...modules] } } };
}

/** The parts a ship of this type wears from a loadout: owned ones it can use, no part twice, at most `slots`. */
export function wornModules(ship: ShipType, loadout: readonly ModuleId[], levelOf: (id: ModuleId) => number, slots: number): WornModule[] {
  return [...new Set(loadout)]
    .filter((id) => levelOf(id) > 0 && fits(ship, id))
    .slice(0, slots)
    .map((id): WornModule => ({ id, level: Math.min(MODULE_MAX_LEVEL, levelOf(id)) }));
}

/** Freeze each ship's loadout and part levels onto a leaving fleet; a stale loadout is re-checked, never trusted. */
export function equipFleet(doc: BaseDoc, fleet: readonly ArmyShip[]): EquippedShip[] {
  const slots = moduleSlots(workshopLevel(doc));
  return fleet.map((s) => {
    const worn = wornModules(s.ship, doc.loadouts?.[s.ship] ?? [], (id) => moduleLevel(doc, id), slots);
    const plain = { ship: s.ship, level: s.level, hpLost: s.hpLost };
    return worn.length > 0 ? { ...plain, modules: worn } : plain;
  });
}

/** The same ships without their parts: what lands home and what a scout sees. */
export const withoutModules = (fleet: readonly ArmyShip[]): ArmyShip[] => fleet.map((s) => ({ ship: s.ship, level: s.level, hpLost: s.hpLost }));
