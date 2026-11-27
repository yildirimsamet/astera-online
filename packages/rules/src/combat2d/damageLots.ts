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
 * Extracts surviving fleet counts and permanent `HpDamageLots` for a given `stackId` after combat.
 * Every body is one ship, a Swarm drone too (owner, 2026-11-28), so a dead drone is simply lost.
 * Ground turrets (`isGround`) are NEVER emitted as damage lots (they use 70% free `defenceSalvage`).
 */
export function extractCombat2DDamageLots(state: CombatSimState, stackId: string): ExtractedStackDamage {
  const survivingCounts = emptyFleetCounts();
  const buckets = new Map<ShipTypeId, Map<number, number>>();

  for (const s of state.ships) {
    if (s.stackId !== stackId) continue;
    if (!s.alive && !s.escaped) continue;
    survivingCounts[s.type] += 1;
    if (shipBp(s).isGround) continue;
    const hp = Math.max(0, Math.min(s.maxHp, s.hp));
    const dmgBp = Math.min(
      COMBAT2D_DESTROYED_BP - 1,
      Math.max(0, Math.round((1 - hp / s.maxHp) * COMBAT2D_DESTROYED_BP)),
    );
    if (dmgBp <= 0) continue;
    let byBp = buckets.get(s.type);
    if (!byBp) {
      byBp = new Map();
      buckets.set(s.type, byBp);
    }
    byBp.set(dmgBp, (byBp.get(dmgBp) ?? 0) + 1);
  }

  const lots: Combat2DDamageLot[] = [];
  for (const type of SHIP_TYPE_ORDER) {
    for (const [damageBp, count] of buckets.get(type) ?? []) lots.push({ type, count, damageBp });
  }
  return { survivingCounts, lots };
}
