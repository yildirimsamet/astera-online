import { COC_BUILDINGS } from './cocData.generated.js';
import type { BaseDoc } from './doc.js';
import type { BaseItemType } from './grid.js';
import { lootTable } from './loot.js';
import { commandCenterLevel, type StoredResource } from './settle.js';

/**
 * PROBES (owner 2026-12-03, item 5). A look at another base before a fleet is sent: what CoC's scouting
 * shows, the loot and the guns, as they stood when the probe arrived. Traps, the garrison and the clan
 * hangar stay hidden.
 */
export interface ProbeReport {
  km: number;
  /** What this sender would find to take. */
  loot: Record<StoredResource, number>;
  guns: { type: BaseItemType; level: number; count: number }[];
}
/** Alloy, by the sender's Command Center: CoC's price for a look at a village (`townhall_levels.csv` AttackCost, 18.350.7). */
const COST: readonly number[] = [5, 10, 50, 100, 150, 250, 350, 550, 750, 900];
/** Probes one commander may have on their way at once. */
export const PROBE_LIMIT = 3;

export const probeCost = (km: number): number => COST[Math.min(COST.length, Math.max(1, km)) - 1]!;
/** Twice as fast as a fleet. */
export const probeSeconds = (flightSec: number): number => flightSec / 2;

const GUNS: ReadonlySet<string> = new Set(Object.entries(COC_BUILDINGS).flatMap(([type, b]) => (b.combat && !b.combat.hidden ? [type] : [])));

export function probeReport(doc: BaseDoc, senderKm: number): ProbeReport {
  const guns = new Map<BaseItemType, { type: BaseItemType; level: number; count: number }>();
  for (const b of doc.econ.buildings) {
    if (b.level < 1 || !GUNS.has(b.type)) continue;
    const was = guns.get(b.type);
    guns.set(b.type, { type: b.type, level: Math.max(b.level, was?.level ?? 0), count: (was?.count ?? 0) + 1 });
  }
  return { km: commandCenterLevel(doc.econ), loot: lootTable(doc.econ, senderKm).total, guns: [...guns.values()] };
}
