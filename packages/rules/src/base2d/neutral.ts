import type { NeutralTier } from '../types.js';
import { COC_BUILDINGS } from './cocData.generated.js';
import type { Held } from './defence.js';
import type { ArmyShip, LayoutItem } from './doc.js';
import type { BaseItemType } from './grid.js';
import { spreadLootPool, type LootTable, type ResourceAmounts } from './loot.js';
import type { ProbeReport } from './probe.js';
import type { BaseBuilding, StoredResource } from './settle.js';
import { SHIPS, SHIP_TYPES, armyCapacity, researchStep, type ShipType } from './ships.js';
import { templateBase, topLevelAt } from './templates.js';
import { roomAt } from './trophies.js';

/**
 * NEUTRAL READY BASES (PvE, G4). Every neutral world in a base season carries a deterministic
 * template base seeded by its planet id, garrisoned at 35 % of its Fleet Hangar capacity and
 * stocked by its tier. After a battle with >= 1 star the world rests for 12 h before it can be
 * raided again; a commander's own hauls pay less after the third in a day (`neutralShare`).
 */
export const NEUTRAL_REST_MS = 12 * 3_600_000;

/**
 * v2 neutral tiers (owner 2026-12-20): T1 = KM 2 (newcomer friendly), T2 = KM 5, T3 = KM 7. What their stores hold grows
 * with them (owner 2026-12-22: "Kademeli yap"; before, a KM 2 base held as much as a KM 5 one). T1 also feeds KM 4,
 * which does not yet beat a KM 5 base; the deuterium pays a raid's fuel and a little over.
 */
const TIERS: Readonly<Record<NeutralTier, { km: number; stores: Readonly<Record<StoredResource, number>> }>> = {
  1: { km: 2, stores: { ALLOY: 40_000, CRYSTAL: 40_000, DEUTERIUM: 200 } },
  2: { km: 5, stores: { ALLOY: 100_000, CRYSTAL: 100_000, DEUTERIUM: 300 } },
  3: { km: 7, stores: { ALLOY: 180_000, CRYSTAL: 180_000, DEUTERIUM: 500 } },
};

/**
 * NO FARM (owner 2026-12-22: "Sürekli bir farm yuvasına dönüşmesin"). A commander's first three hauls from neutral bases
 * in 24 hours are paid in full, the next ones a half, a quarter, then a tenth. Every fight that carried something home
 * counts, starred or not: a base left standing with no star stays open, and would otherwise be emptied again and again.
 */
export const NEUTRAL_HAULS = { full: 3, laterPct: [50, 25, 10], windowMs: 24 * 3_600_000 } as const;

/** Whether a fight at a neutral base counts toward the day: anything at all came home. */
export const isHaul = (loot: ResourceAmounts | undefined): boolean => Object.values(loot ?? {}).some((n) => n > 0);

/** The share of a neutral base's stores this commander may take now, from when their hauls came; and when it is full again. */
export function neutralShare(hauledAt: readonly number[], now: number): { pct: number; fullAt: number | null } {
  const fullAt = roomAt(hauledAt, NEUTRAL_HAULS.full, NEUTRAL_HAULS.windowMs, now);
  if (fullAt === null) return { pct: 100, fullAt };
  const over = hauledAt.filter((at) => at + NEUTRAL_HAULS.windowMs > now).length - NEUTRAL_HAULS.full;
  return { pct: NEUTRAL_HAULS.laterPct[Math.min(over, NEUTRAL_HAULS.laterPct.length - 1)]!, fullAt };
}

/** Dynamic v2 neutral scaling (owner 2026-12-20): mirrors v1's 26 opening up to 130 cap by galaxy population. */
export const V2_NEUTRAL_OPENING = {
  initial: { 1: 15, 2: 8, 3: 3 } as Readonly<Record<NeutralTier, number>>,
  cap: { 1: 76, 2: 38, 3: 16 } as Readonly<Record<NeutralTier, number>>,
  perPlayer: { 1: 0.25, 2: 0.12, 3: 0.05 } as Readonly<Record<NeutralTier, number>>,
} as const;

export function v2NeutralDemand(playerCount: number): Record<NeutralTier, number> {
  const n = Math.max(0, Math.floor(playerCount));
  const target = (tier: NeutralTier): number => Math.min(
    V2_NEUTRAL_OPENING.cap[tier],
    Math.max(V2_NEUTRAL_OPENING.initial[tier], Math.ceil(n * V2_NEUTRAL_OPENING.perPlayer[tier])),
  );
  return { 1: target(1), 2: target(2), 3: target(3) };
}
const GARRISON_FILL = 0.35;
const VISIBLE_GUNS: ReadonlySet<string> = new Set(
  Object.entries(COC_BUILDINGS).flatMap(([type, b]) => (b.combat && !b.combat.hidden ? [type] : [])),
);

/**
 * The number an abandoned base is called by (owner 2026-12-22, D11-1), from the name the server stores ("Neutral T1-07"):
 * one of its own in the galaxy, whatever its tier. Null for any other name.
 */
export function neutralNumber(name: string): number | null {
  const [, tier, ordinal] = /^Neutral T([1-3])-(\d+)$/.exec(name) ?? [];
  return tier === undefined ? null : (Number(ordinal) - 1) * 3 + Number(tier);
}

export function neutralKm(tier: NeutralTier): number {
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

export function neutralLayout(tier: NeutralTier, planetId: string): LayoutItem[] {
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
 * Garrison for a neutral base: ships unlocked at `km` at Research Lab max levels, filling 35 % of
 * the template's FLEET_HANGAR capacity (including HUNTER from KM 4, GUARDIAN from KM 5, LANCER from
 * KM 6, HOOK in its place on half of them from KM 7), split over the hangars the same way `defenders()` splits a home fleet.
 */
export function neutralFleet(km: number, seed: number, existingLayout?: readonly LayoutItem[]): Held[] {
  const layout = existingLayout ?? templateBase(km, seed);
  const hangars: BaseBuilding[] = layout
    .filter((i): i is Extract<LayoutItem, { kind: 'BUILDING' }> => i.kind === 'BUILDING' && i.type === 'FLEET_HANGAR' && i.level > 0)
    .map((b) => ({ id: b.id, type: b.type, level: b.level }));
  if (hangars.length === 0) return [];

  const budget = Math.floor(armyCapacity(hangars) * GARRISON_FILL);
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

  const fit = ships.sort((a, b) => SHIPS[b.ship].housing - SHIPS[a.ship].housing || SHIP_TYPES.indexOf(a.ship) - SHIP_TYPES.indexOf(b.ship));
  return hangars
    .map((h, i): Held => ({ buildingId: h.id, ships: fit.filter((_, k) => k % hangars.length === i) }))
    .filter((h) => h.ships.length > 0);
}

/** What the attacker may take: the tier's stores at the day's `sharePct`, spread over the Command Center and storages. */
export function neutralLoot(layout: readonly LayoutItem[], km: number, attackerKm: number, sharePct = 100): LootTable {
  const tier = Object.values(TIERS).find((t) => t.km === km);
  if (!tier) throw new Error(`no neutral base stands at KM ${String(km)}`);
  const buildings: BaseBuilding[] = layout
    .filter((i): i is Extract<LayoutItem, { kind: 'BUILDING' }> => i.kind === 'BUILDING')
    .map((b) => ({ id: b.id, type: b.type, level: b.level }));
  const share = (n: number): number => Math.floor((n * sharePct) / 100);
  return spreadLootPool(buildings, km, { ALLOY: share(tier.stores.ALLOY), CRYSTAL: share(tier.stores.CRYSTAL), DEUTERIUM: share(tier.stores.DEUTERIUM) }, attackerKm);
}

/** A probe over a neutral base: exact template reading (never blurred), its stores at the sender's share of the day. */
export function neutralProbeReport(km: number, seed: number, senderKm: number, sharePct = 100): ProbeReport {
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
    loot: neutralLoot(layout, km, senderKm, sharePct).total,
    guns: [...guns.values()],
    fleet,
  };
}
