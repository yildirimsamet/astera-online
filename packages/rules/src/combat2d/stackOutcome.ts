import { SHIP_DAMAGE } from '../constants.js';
import type { HpDamageLot } from '../radiationHp.js';
import type { Fleet } from '../types.js';
import { SHIP_TYPE_ORDER } from './constants.js';
import { shipBp } from './targeting.js';
import type { CombatSimState, ShipTypeId, TeamId } from './types.js';

/**
 * ONE STACK'S BATTLE, SHIP BY SHIP, IN THE LIVE OUTCOME SHAPE (step 2.1b-7).
 * Mirrors the live `DefenderOutcome` / `JointContributionOutcome` fleets: sparse `Fleet`s,
 * `sent = survivors + losses`, `retreated ⊆ survivors` (`activeBattleFleet`), and the
 * survivors' wounds as `HpDamageLot`s. Prices, loot and salvage are the live rules' to add.
 */
export interface Combat2DStackOutcome {
  stackId: string;
  ownerId: string;
  team: TeamId;
  sent: Fleet;
  /** Every ship that comes home: still on the field at the end, or escaped over the edge. */
  survivors: Fleet;
  /** The escaped part of `survivors`. */
  retreated: Fleet;
  losses: Fleet;
  /** Wounded survivors, whole basis points plus the remainder. Never a ground gun (they rebuild from salvage). */
  survivorDamage: HpDamageLot[];
  /** When the stack's retreat order fired, in battle seconds; null if it never did. */
  retreatTriggeredSec: number | null;
  /** Hull HP its ships took off enemy ships (the live `hullDamage`; no shield, dome or overkill). */
  hullDamage: number;
}

const add = (fleet: Fleet, type: ShipTypeId): void => {
  fleet[type] = (fleet[type] ?? 0) + 1;
};

/** Every stack's outcome, in the order the battle was given its stacks. */
export function stackOutcomes(state: CombatSimState): Combat2DStackOutcome[] {
  const destroyed = SHIP_DAMAGE.destroyedBp;
  const out: Combat2DStackOutcome[] = state.stacks.map((st) => ({
    stackId: st.stackId,
    ownerId: st.ownerId,
    team: st.team,
    sent: {},
    survivors: {},
    retreated: {},
    losses: {},
    survivorDamage: [],
    retreatTriggeredSec: st.retreatTriggeredSec,
    hullDamage: 0,
  }));
  const wounds = state.stacks.map(() => new Map<ShipTypeId, Map<number, number>>());

  for (const s of state.ships) {
    const o = out[s.stackIdx]!;
    add(o.sent, s.type);
    o.hullDamage += s.hullDamageDealt;
    if (!s.alive && !s.escaped) {
      add(o.losses, s.type);
      continue;
    }
    add(o.survivors, s.type);
    if (s.escaped) add(o.retreated, s.type);
    if (shipBp(s).isGround) continue;
    const hp = Math.max(0, Math.min(s.maxHp, s.hp));
    // A ship that flies home is never "destroyed": it keeps at least a sliver of a basis point.
    const dmg = Math.min(destroyed - 1e-9, (1 - hp / s.maxHp) * destroyed);
    if (dmg <= 0) continue;
    const byType = wounds[s.stackIdx]!;
    const byDmg = byType.get(s.type) ?? new Map<number, number>();
    byDmg.set(dmg, (byDmg.get(dmg) ?? 0) + 1);
    byType.set(s.type, byDmg);
  }

  out.forEach((o, i) => {
    for (const type of SHIP_TYPE_ORDER) {
      for (const [dmg, count] of wounds[i]!.get(type) ?? []) {
        const damageBp = Math.floor(dmg);
        o.survivorDamage.push({ hull: type, count, damageBp, remainderBp: dmg - damageBp });
      }
    }
  });
  return out;
}
