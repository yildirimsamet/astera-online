import type { NeutralTier } from '../types.js';
import { COC_BUILDINGS } from './cocData.generated.js';
import type { Held } from './defence.js';
import type { ArmyShip, LayoutItem } from './doc.js';
import type { BaseItemType } from './grid.js';
import { spreadLootPool, type LootTable } from './loot.js';
import type { ProbeReport } from './probe.js';
import type { BaseBuilding, StoredResource } from './settle.js';
import { SHIPS, SHIP_TYPES, armyCapacity, researchStep, type ShipType } from './ships.js';
import { templateBase, topLevelAt } from './templates.js';

/**
 * NEUTRAL READY BASES (PvE, G4). Every neutral world in a base season carries a deterministic
 * template base seeded by its planet id, garrisoned at 35 % of its Fleet Hangar capacity and
 * stocked by its tier. After a battle with >= 1 star the world rests before it can be raided again
 * (`neutralRestMs`); every haul is paid in full, however many came before it (owner 2026-12-27).
 */
export const NEUTRAL_REST_MS = 12 * 3_600_000;

/** An abandoned base's tier on a base server: 0 is KM 1 (owner 2026-12-26). The season game knows 1–3 only, and so does the wire. */
export type BaseNeutralTier = 0 | NeutralTier;

/** The tier as the database holds it. A world without one is a KM 2 base. */
export const asBaseNeutralTier = (stored: number | null | undefined): BaseNeutralTier =>
  (stored === 0 || stored === 2 || stored === 3 ? stored : 1);

/**
 * v2 neutral tiers (owner 2026-12-20): T1 = KM 2 (newcomer friendly), T2 = KM 5, T3 = KM 7. What their stores hold grows
 * with them (owner 2026-12-22: "Kademeli yap"; before, a KM 2 base held as much as a KM 5 one). T1 also feeds KM 4,
 * which does not yet beat a KM 5 base; the deuterium pays a raid's fuel and a little over.
 * T0 = KM 1 (owner 2026-12-26): a new commander's first raid. It fills a level 1 cargo rocket, and opens again after two hours.
 */
const TIERS: Readonly<Record<BaseNeutralTier, { km: number; restMs?: number; stores: Readonly<Record<StoredResource, number>> }>> = {
  0: { km: 1, restMs: 2 * 3_600_000, stores: { ALLOY: 2_500, CRYSTAL: 2_500, DEUTERIUM: 40 } },
  1: { km: 2, stores: { ALLOY: 40_000, CRYSTAL: 40_000, DEUTERIUM: 200 } },
  2: { km: 5, stores: { ALLOY: 100_000, CRYSTAL: 100_000, DEUTERIUM: 300 } },
  3: { km: 7, stores: { ALLOY: 180_000, CRYSTAL: 180_000, DEUTERIUM: 500 } },
};

/** How long an abandoned base rests after a raid that took a star. */
export const neutralRestMs = (tier: BaseNeutralTier): number => TIERS[tier].restMs ?? NEUTRAL_REST_MS;

/** Who may raid an abandoned base: a KM 1 one is for KM 1 and KM 2 commanders, the others for everyone (owner 2026-12-26). */
const SMALLEST_FOR_KM = 2;
export const neutralOpenTo = (km: number, attackerKm: number): boolean => km > TIERS[0].km || attackerKm <= SMALLEST_FOR_KM;

/**
 * THE FIRST RAIDS FLY FAST (owner 2026-12-26). Until a commander has fought this many battles, a fleet sent at full speed
 * at an abandoned base is there in a minute, and home in another. Over a player's base the usual time holds: its owner's
 * warning must not shrink to a minute. The fuel is the distance's, as ever. They belong to the first steps: from `untilKm`
 * on every flight takes its own time (owner 2026-12-31).
 */
export const QUICK_RAIDS = { count: 3, minutes: 1, untilKm: 3 } as const;
export const quickRaidsLeft = (fought: number, km: number): number => (km >= QUICK_RAIDS.untilKm ? 0 : Math.max(0, QUICK_RAIDS.count - fought));
/** One way of a raid's flight, from the `minutes` its ships would need: what the sheet shows and what the server flies. */
export const raidMinutes = (minutes: number, raid: { neutral: boolean; pace: number; left: number }): number =>
  (raid.neutral && raid.pace === 1 && raid.left > 0 ? Math.min(minutes, QUICK_RAIDS.minutes) : minutes);

/**
 * Dynamic v2 neutral scaling (owner 2026-12-20): mirrors v1's 26 opening up to 130 cap by galaxy population, with 15 to 40
 * KM 1 bases beside them (owner 2026-12-26).
 */
export const V2_NEUTRAL_OPENING = {
  initial: { 0: 15, 1: 15, 2: 8, 3: 3 } as Readonly<Record<BaseNeutralTier, number>>,
  cap: { 0: 40, 1: 76, 2: 38, 3: 16 } as Readonly<Record<BaseNeutralTier, number>>,
  perPlayer: { 0: 0.15, 1: 0.25, 2: 0.12, 3: 0.05 } as Readonly<Record<BaseNeutralTier, number>>,
} as const;

export function v2NeutralDemand(playerCount: number): Record<BaseNeutralTier, number> {
  const n = Math.max(0, Math.floor(playerCount));
  const target = (tier: BaseNeutralTier): number => Math.min(
    V2_NEUTRAL_OPENING.cap[tier],
    Math.max(V2_NEUTRAL_OPENING.initial[tier], Math.ceil(n * V2_NEUTRAL_OPENING.perPlayer[tier])),
  );
  return { 0: target(0), 1: target(1), 2: target(2), 3: target(3) };
}
const GARRISON_FILL = 0.35;
const VISIBLE_GUNS: ReadonlySet<string> = new Set(
  Object.entries(COC_BUILDINGS).flatMap(([type, b]) => (b.combat && !b.combat.hidden ? [type] : [])),
);

/**
 * The number an abandoned base is called by (owner 2026-12-22, D11-1), from the name the server stores ("Neutral T1-07"):
 * one of its own in the galaxy, whatever its tier. Null for any other name. A KM 1 base is stored as "Neutral T1-101" and up
 * (owner 2026-12-26): past the 76 of T1, so its number is free, and an installed older client can read it.
 */
export function neutralNumber(name: string): number | null {
  const [, tier, ordinal] = /^Neutral T([1-3])-(\d+)$/.exec(name) ?? [];
  return tier === undefined ? null : (Number(ordinal) - 1) * 3 + Number(tier);
}

export function neutralKm(tier: BaseNeutralTier): number {
  return TIERS[tier].km;
}

/** Stable 32-bit FNV-1a hash of a planet id: same world = same base for ever. */
export function neutralSeed(planetId: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < planetId.length; i++) {
    h ^= planetId.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function neutralLayout(tier: BaseNeutralTier, planetId: string): LayoutItem[] {
  return templateBase(neutralKm(tier), neutralSeed(planetId));
}

function shipLevelAtKm(ship: ShipType, km: number): number {
  const lab = topLevelAt('RESEARCH_LAB', km);
  let level = 1;
  for (let step = researchStep(ship, level); step && step.lab <= lab; step = researchStep(ship, level)) {
    level = step.toLevel;
  }
  return level;
}

const unlocked = (ship: ShipType, km: number): boolean => SHIPS[ship].unlockKm <= km;

/**
 * A fleet of `budget` hangar room: ships unlocked at `km` at Research Lab max levels (HUNTER from KM 4, GUARDIAN from KM 5,
 * LANCER from KM 6, HOOK in its place on half of them from KM 7), the largest first.
 */
export function mixedFleet(km: number, seed: number, budget: number): ArmyShip[] {
  const shares: Partial<Record<ShipType, number>> = {};
  const addShare = (ship: ShipType, pct: number) => { shares[ship] = (shares[ship] ?? 0) + pct; };
  addShare(unlocked('SHIELD', km) ? 'SHIELD' : 'SWARM', 25);
  addShare(unlocked('GUARDIAN', km) ? 'GUARDIAN' : unlocked('SHIELD', km) ? 'SHIELD' : 'SWARM', 15);
  addShare(unlocked('BOMBER', km) ? 'BOMBER' : unlocked('SNIPER', km) ? 'SNIPER' : 'SWARM', 15);
  addShare(unlocked('HUNTER', km) ? 'HUNTER' : unlocked('SNIPER', km) ? 'SNIPER' : 'SWARM', 15);
  // half the bases bring Hooks in the Lancers' place, once they are open: the next target asks for another fleet
  addShare(unlocked('HOOK', km) && seed % 2 === 1 ? 'HOOK' : unlocked('LANCER', km) ? 'LANCER' : 'SWARM', 15);
  addShare(unlocked('SNIPER', km) ? 'SNIPER' : 'SWARM', 15);

  let remaining = budget;
  const ships: ArmyShip[] = [];
  const push = (ship: ShipType, count: number) => {
    const level = shipLevelAtKm(ship, km);
    for (let i = 0; i < count; i++) ships.push({ ship, level, hpLost: 0 });
  };
  for (const ship of ['SHIELD', 'GUARDIAN', 'LANCER', 'HOOK', 'BOMBER', 'HUNTER', 'SNIPER'] as const) {
    const pct = shares[ship] ?? 0;
    if (pct <= 0) continue;
    const housing = SHIPS[ship].housing;
    const count = Math.min(Math.floor(Math.floor((budget * pct) / 100) / housing), Math.floor(remaining / housing));
    if (count > 0) {
      push(ship, count);
      remaining -= count * housing;
    }
  }
  const swarmCount = Math.floor(remaining / SHIPS.SWARM.housing);
  if (swarmCount > 0) {
    push('SWARM', swarmCount);
    remaining -= swarmCount * SHIPS.SWARM.housing;
  }
  if (unlocked('SNIPER', km) && remaining >= SHIPS.SNIPER.housing) {
    push('SNIPER', Math.floor(remaining / SHIPS.SNIPER.housing));
  }
  return ships.sort((a, b) => SHIPS[b.ship].housing - SHIPS[a.ship].housing || SHIP_TYPES.indexOf(a.ship) - SHIP_TYPES.indexOf(b.ship));
}

/**
 * Who keeps a KM 1 base: one ship of these, always the same at one base (owner 2026-12-31: the first three raids all met a
 * Swarm). Behind the base's guns each of them leaves the tutorial's fleet at least a star.
 */
export const KM1_GUARDS = ['SWARM', 'SHIELD', 'SNIPER'] as const;
export const km1Guard = (seed: number): (typeof KM1_GUARDS)[number] => KM1_GUARDS[seed % KM1_GUARDS.length]!;

/**
 * Garrison for a neutral base: a `mixedFleet` filling 35 % of the template's FLEET_HANGAR capacity,
 * split over the hangars the same way `defenders()` splits a home fleet. A KM 1 base is kept by one ship: it is a new
 * commander's first raid, and with two the guns of engine v5.1 sent some of the tutorial's fleets home without a star (2026-12-29).
 */
export function neutralFleet(km: number, seed: number, existingLayout?: readonly LayoutItem[]): Held[] {
  const layout = existingLayout ?? templateBase(km, seed);
  const hangars: BaseBuilding[] = layout
    .filter((i): i is Extract<LayoutItem, { kind: 'BUILDING' }> => i.kind === 'BUILDING' && i.type === 'FLEET_HANGAR' && i.level > 0)
    .map((b) => ({ id: b.id, type: b.type, level: b.level }));
  if (hangars.length === 0) return [];

  const fit: ArmyShip[] = km === 1 ? [{ ship: km1Guard(seed), level: 1, hpLost: 0 }] : mixedFleet(km, seed, Math.floor(armyCapacity(hangars) * GARRISON_FILL));
  return hangars
    .map((h, i): Held => ({ buildingId: h.id, ships: fit.filter((_, k) => k % hangars.length === i) }))
    .filter((h) => h.ships.length > 0);
}

/** What the attacker may take: the tier's stores, spread over the Command Center and storages. */
export function neutralLoot(layout: readonly LayoutItem[], km: number, attackerKm: number): LootTable {
  const tier = Object.values(TIERS).find((t) => t.km === km);
  if (!tier) throw new Error(`no neutral base stands at KM ${String(km)}`);
  const buildings: BaseBuilding[] = layout
    .filter((i): i is Extract<LayoutItem, { kind: 'BUILDING' }> => i.kind === 'BUILDING')
    .map((b) => ({ id: b.id, type: b.type, level: b.level }));
  return spreadLootPool(buildings, km, tier.stores, attackerKm);
}

/** A probe over a neutral base: exact template reading (never blurred), its stores for this sender. */
export function neutralProbeReport(km: number, seed: number, senderKm: number): ProbeReport {
  const layout = templateBase(km, seed);
  const guns = new Map<BaseItemType, { type: BaseItemType; level: number; count: number }>();
  for (const item of layout) {
    if (item.kind !== 'BUILDING' || item.level < 1 || !VISIBLE_GUNS.has(item.type)) continue;
    const was = guns.get(item.type);
    guns.set(item.type, { type: item.type, level: Math.max(item.level, was?.level ?? 0), count: (was?.count ?? 0) + 1 });
  }
  const fleet: Partial<Record<ShipType, number>> = {};
  for (const g of neutralFleet(km, seed, layout)) {
    for (const s of g.ships) fleet[s.ship] = (fleet[s.ship] ?? 0) + 1;
  }
  return {
    km,
    loot: neutralLoot(layout, km, senderKm).total,
    guns: [...guns.values()],
    fleet,
  };
}
