import { COC_BUILDINGS } from './cocData.generated.js';
import { econWithTech, type BaseDoc } from './doc.js';
import type { BaseItemType } from './grid.js';
import type { ShipType } from './ships.js';
import { lootTable } from './loot.js';
import { commandCenterLevel, type StoredResource } from './settle.js';

/**
 * PROBES (owner 2026-12-03, item 5). A look at another base before a fleet is sent: what CoC's scouting
 * shows, the loot and the guns, as they stood when the probe arrived, and the fleet at home. Traps
 * and the clan hangar stay hidden.
 */
export interface ProbeReport {
  km: number;
  /** What this sender would find to take. */
  loot: Record<StoredResource, number>;
  guns: { type: BaseItemType; level: number; count: number }[];
  /** The ships at home, which all defend (G4); those away are not counted. */
  fleet: Partial<Record<ShipType, number>>;
  /** Never set by the rules now (FOG and KEEN_EYE left the tree); kept for the stored reports and the screens that read them. */
  blurred?: boolean;
  traps?: number;
  gates?: number;
}
const GUNS: ReadonlySet<string> = new Set(Object.entries(COC_BUILDINGS).flatMap(([type, b]) => (b.combat && !b.combat.hidden ? [type] : [])));

export function probeReport(doc: BaseDoc, senderKm: number): ProbeReport {
  const guns = new Map<BaseItemType, { type: BaseItemType; level: number; count: number }>();
  for (const b of doc.econ.buildings) {
    if (b.level < 1 || !GUNS.has(b.type)) continue;
    const was = guns.get(b.type);
    guns.set(b.type, { type: b.type, level: Math.max(b.level, was?.level ?? 0), count: (was?.count ?? 0) + 1 });
  }
  const fleet: Partial<Record<ShipType, number>> = {};
  for (const s of doc.army) fleet[s.ship] = (fleet[s.ship] ?? 0) + 1;
  const loot = lootTable(econWithTech(doc), senderKm).total;
  return { km: commandCenterLevel(doc.econ), loot, guns: [...guns.values()], fleet };
}
