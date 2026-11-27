import { SHIP_DAMAGE } from '../constants.js';
import type { HpDamageLot } from '../radiationHp.js';
import { SHIP_TYPE_ORDER, emptyFleetCounts } from './constants.js';
import { shipBp } from './targeting.js';
import type { CombatSimState, FleetCounts, ShipTypeId } from './types.js';

export interface ExtractedStackDamage {
  survivingCounts: FleetCounts;
  /** The survivors' wounds in the live season's shape: whole basis points plus the remainder. */
  lots: HpDamageLot[];
}

/**
 * Extracts surviving fleet counts and permanent `HpDamageLots` for a given `stackId` after combat.
 * Every body is one ship, a Swarm drone too (owner, 2026-11-28), so a dead drone is simply lost.
 * Ground turrets (`isGround`) are NEVER emitted as damage lots (they use 70% free `defenceSalvage`).
 */
export function extractCombat2DDamageLots(state: CombatSimState, stackId: string): ExtractedStackDamage {
  const survivingCounts = emptyFleetCounts();
  const buckets = new Map<ShipTypeId, Map<number, number>>();
  const destroyed = SHIP_DAMAGE.destroyedBp;

  for (const s of state.ships) {
    if (s.stackId !== stackId) continue;
    if (!s.alive && !s.escaped) continue;
    survivingCounts[s.type] += 1;
    if (shipBp(s).isGround) continue;
    const hp = Math.max(0, Math.min(s.maxHp, s.hp));
    // Never "destroyed" while it flies home: an alive ship keeps at least its last fraction of a bp.
    const dmgBp = Math.min(destroyed - 1e-9, (1 - hp / s.maxHp) * destroyed);
    if (dmgBp <= 0) continue;
    let byBp = buckets.get(s.type);
    if (!byBp) {
      byBp = new Map();
      buckets.set(s.type, byBp);
    }
    byBp.set(dmgBp, (byBp.get(dmgBp) ?? 0) + 1);
  }

  const lots: HpDamageLot[] = [];
  for (const type of SHIP_TYPE_ORDER) {
    for (const [dmg, count] of buckets.get(type) ?? []) {
      const damageBp = Math.floor(dmg);
      lots.push({ hull: type, count, damageBp, remainderBp: dmg - damageBp });
    }
  }
  return { survivingCounts, lots };
}
