import { DEFAULT_SHIP_BLUEPRINTS, SHIP_TYPE_ORDER, emptyFleetCounts } from './constants.js';
import { shipBp } from './targeting.js';
import type { CombatSimState, FleetCounts, ShipTypeId } from './types.js';

export const COMBAT2D_DESTROYED_BP = 10_000;
/** Mirrors live `shipMaintenance.ts:20`: strictly more than 5% HP (`damageBp < 9500`) to enter combat. */
export const COMBAT2D_CAN_FIGHT_MAX_BP = 9_500;

export interface Combat2DDamageLot {
  type: ShipTypeId;
  count: number;
  /** Integer damage in basis points (`1..9999`, where `10000` = destroyed). */
  damageBp: number;
}

export interface PartitionedCombat2DFleet {
  eligible: FleetCounts;
  excluded: FleetCounts;
  /** Weighted average starting HP fraction (`0.05..1`) per eligible ship type for `FleetStackInput`. */
  initialHpFraction: Partial<Record<ShipTypeId, number>>;
}

/**
 * Filters out wounded mobile ships at <= 5% HP (`damageBp >= 9500`, matching live `shipMaintenance.ts`),
 * keeping ground turrets untouched and computing exact weighted starting HP fractions for combat entry.
 */
export function partitionEligibleCombat2DFleet(
  counts: FleetCounts,
  lots: readonly Combat2DDamageLot[] | null | undefined,
): PartitionedCombat2DFleet {
  const eligible = { ...counts };
  const excluded = emptyFleetCounts();
  const initialHpFraction: Partial<Record<ShipTypeId, number>> = {};

  const woundedEligibleByType = new Map<ShipTypeId, { count: number; hpFrac: number }[]>();

  for (const lot of lots ?? []) {
    if (lot.count <= 0) continue;
    const isGround = Boolean(DEFAULT_SHIP_BLUEPRINTS[lot.type].isGround);
    if (isGround) continue;
    if (lot.damageBp >= COMBAT2D_CAN_FIGHT_MAX_BP) {
      const drop = Math.min(eligible[lot.type], lot.count);
      eligible[lot.type] -= drop;
      excluded[lot.type] += drop;
    } else if (lot.damageBp > 0) {
      const list = woundedEligibleByType.get(lot.type) ?? [];
      list.push({ count: lot.count, hpFrac: Math.max(0.05, 1 - lot.damageBp / COMBAT2D_DESTROYED_BP) });
      woundedEligibleByType.set(lot.type, list);
    }
  }

  for (const type of SHIP_TYPE_ORDER) {
    const eligN = eligible[type];
    if (eligN <= 0) continue;
    const wounded = woundedEligibleByType.get(type);
    if (!wounded || wounded.length === 0) continue;
    let woundedN = 0;
    let hpSum = 0;
    for (const w of wounded) {
      const take = Math.min(eligN - woundedN, w.count);
      if (take <= 0) break;
      woundedN += take;
      hpSum += take * w.hpFrac;
    }
    const healthyN = Math.max(0, eligN - woundedN);
    hpSum += healthyN * 1.0;
    initialHpFraction[type] = +(hpSum / eligN).toFixed(6);
  }

  return { eligible, excluded, initialHpFraction };
}

export interface ExtractedStackDamage {
  survivingCounts: FleetCounts;
  lots: Combat2DDamageLot[];
}

/**
 * Extracts surviving fleet counts and permanent `HpDamageLots` for a given `stackId` after combat:
 * - Ground turrets (`isGround`) are NEVER emitted as damage lots (they use 70% free `defenceSalvage`).
 * - Swarm (`spawnCount > 1`): dead drones are NEVER cheaply resurrected — partial packages carry
 *   exact missing drone HP as `damageBp` (`e.g., 3/5 drones alive -> 4000 bp`), billed linearly on repair.
 */
export function extractCombat2DDamageLots(state: CombatSimState, stackId: string): ExtractedStackDamage {
  const survivingCounts = emptyFleetCounts();
  const lots: Combat2DDamageLot[] = [];

  const byType = new Map<ShipTypeId, { spawnCount: number; maxHp: number; hps: number[] }>();

  for (const s of state.ships) {
    if (s.stackId !== stackId) continue;
    if (!s.alive && !s.escaped) continue;
    const bp = shipBp(state, s);
    if (bp.isGround) {
      survivingCounts[s.type] += 1;
      continue;
    }
    let entry = byType.get(s.type);
    if (!entry) {
      entry = { spawnCount: Math.max(1, bp.spawnCount), maxHp: s.maxHp, hps: [] };
      byType.set(s.type, entry);
    }
    entry.hps.push(Math.max(0, Math.min(s.maxHp, s.hp)));
  }

  for (const type of SHIP_TYPE_ORDER) {
    const entry = byType.get(type);
    if (!entry || entry.hps.length === 0) continue;

    if (entry.spawnCount === 1) {
      survivingCounts[type] = entry.hps.length;
      const bpBuckets = new Map<number, number>();
      for (const hp of entry.hps) {
        const dmgBp = Math.min(
          COMBAT2D_DESTROYED_BP - 1,
          Math.max(0, Math.round((1 - hp / entry.maxHp) * COMBAT2D_DESTROYED_BP)),
        );
        if (dmgBp > 0) {
          bpBuckets.set(dmgBp, (bpBuckets.get(dmgBp) ?? 0) + 1);
        }
      }
      for (const [damageBp, count] of bpBuckets.entries()) {
        lots.push({ type, count, damageBp });
      }
    } else {
      // Swarm packages: sort highest HP first so full packages stay clean and partial losses concentrate honestly!
      entry.hps.sort((a, b) => b - a);
      const pkgSize = entry.spawnCount;
      const pkgMaxHp = pkgSize * entry.maxHp;
      const totalPackages = Math.ceil(entry.hps.length / pkgSize);
      survivingCounts[type] = totalPackages;

      const bpBuckets = new Map<number, number>();
      for (let p = 0; p < totalPackages; p++) {
        let pkgHp = 0;
        const start = p * pkgSize;
        const end = Math.min(entry.hps.length, start + pkgSize);
        for (let k = start; k < end; k++) pkgHp += entry.hps[k]!;
        const dmgBp = Math.min(
          COMBAT2D_DESTROYED_BP - 1,
          Math.max(0, Math.round((1 - pkgHp / pkgMaxHp) * COMBAT2D_DESTROYED_BP)),
        );
        if (dmgBp > 0) {
          bpBuckets.set(dmgBp, (bpBuckets.get(dmgBp) ?? 0) + 1);
        }
      }
      for (const [damageBp, count] of bpBuckets.entries()) {
        lots.push({ type, count, damageBp });
      }
    }
  }

  return { survivingCounts, lots };
}
