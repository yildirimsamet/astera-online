import { COC_BUILDINGS } from './cocData.generated.js';
import { econWithTech, type BaseDoc } from './doc.js';
import { isTrap, type BaseItemType } from './grid.js';
import type { ShipType } from './ships.js';
import { lootTable } from './loot.js';
import { commandCenterLevel, type StoredResource } from './settle.js';
import { TECH_EFFECT, hasTech, hasTechId, type TechId } from './tech.js';

/**
 * PROBES (owner 2026-12-03, item 5). A look at another base before a fleet is sent: what CoC's scouting
 * shows, the loot and the guns, as they stood when the probe arrived, and the fleet at home. Traps
 * and the clan hangar stay hidden (unless the sender has KEEN_EYE, which counts traps and gates and
 * pierces FOG).
 */
export interface ProbeReport {
  km: number;
  /** What this sender would find to take. */
  loot: Record<StoredResource, number>;
  guns: { type: BaseItemType; level: number; count: number }[];
  /** The ships at home, which all defend (G4); those away are not counted. */
  fleet: Partial<Record<ShipType, number>>;
  /** True when the defender's FOG blurred loot and fleet counts. */
  blurred?: boolean;
  /** Present when the sender has KEEN_EYE: built traps and wall gates on the base. */
  traps?: number;
  gates?: number;
}
const GUNS: ReadonlySet<string> = new Set(Object.entries(COC_BUILDINGS).flatMap(([type, b]) => (b.combat && !b.combat.hidden ? [type] : [])));

/** Round a non-negative integer to 1 significant digit (exact integer scaling). */
function roundOneSig(n: number): number {
  if (n <= 0) return 0;
  let mag = 1;
  while (mag * 10 <= n) mag *= 10;
  return Math.round(n / mag) * mag;
}

/** Round a ship count to the nearest step (5), keeping any present ship (>= 1) non-zero. */
const blurCount = (n: number): number => (n <= 0 ? 0 : Math.max(TECH_EFFECT.FOG_SHIP_STEP, Math.round(n / TECH_EFFECT.FOG_SHIP_STEP) * TECH_EFFECT.FOG_SHIP_STEP));

export function probeReport(doc: BaseDoc, senderKm: number, senderTechs?: readonly TechId[]): ProbeReport {
  const guns = new Map<BaseItemType, { type: BaseItemType; level: number; count: number }>();
  for (const b of doc.econ.buildings) {
    if (b.level < 1 || !GUNS.has(b.type)) continue;
    const was = guns.get(b.type);
    guns.set(b.type, { type: b.type, level: Math.max(b.level, was?.level ?? 0), count: (was?.count ?? 0) + 1 });
  }
  const fleet: Partial<Record<ShipType, number>> = {};
  for (const s of doc.army) fleet[s.ship] = (fleet[s.ship] ?? 0) + 1;
  const rawLoot = lootTable(econWithTech(doc), senderKm).total;
  const keen = hasTechId(senderTechs, 'KEEN_EYE');
  const blurred = hasTech(doc, 'FOG') && !keen;
  const loot: Record<StoredResource, number> = blurred
    ? { ALLOY: roundOneSig(rawLoot.ALLOY), CRYSTAL: roundOneSig(rawLoot.CRYSTAL), DEUTERIUM: roundOneSig(rawLoot.DEUTERIUM) }
    : rawLoot;
  if (blurred) {
    for (const [ship, n] of Object.entries(fleet) as [ShipType, number][]) fleet[ship] = blurCount(n);
  }
  const extra: Pick<ProbeReport, 'blurred' | 'traps' | 'gates'> = {};
  if (blurred) extra.blurred = true;
  if (keen) {
    extra.traps = doc.econ.buildings.filter((b) => b.level >= 1 && isTrap(b.type)).length;
    const walls = new Set(doc.econ.buildings.filter((b) => b.level >= 1 && b.type === 'ENERGY_WALL').map((b) => b.id));
    extra.gates = (doc.gates ?? []).filter((id) => walls.has(id)).length;
  }
  return { km: commandCenterLevel(doc.econ), loot, guns: [...guns.values()], fleet, ...extra };
}
