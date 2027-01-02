import { CANNOT_FIGHT, shipMaxHp } from '../base2d/army.js';
import type { CapsuleCounts } from '../base2d/capsules.js';
import type { ShipType } from '../base2d/ships.js';
import { destructionPercent, starsOf } from '../base2d/trophies.js';
import type { SiegeState, SiegeTeam } from './types.js';

/**
 * THE OUTCOME (v2 plan §4.3 rule 7). Destruction counts buildings (never walls or traps); each
 * building reports the share of its hit points that fell (loot, `lootTaken`). Every drop reports
 * whether it lived and the hit points it lost: a Swarm lives while one drone does, and its loss
 * is its drones' missing hit points shared out (a dead drone counts as all lost). Hull Plate and a
 * Reinforced Hull add hit points the ship itself does not have: a wound is the share lost, on the ship's own
 * (as the field counts it, `fieldOutcome`), or a wound would grow at every raid. One that lives has lost no more
 * than what keeps it from fighting, or its wound would be a whole ship and the raid could not settle.
 */
export interface SiegeShipOutcome { drop: number; ship: ShipType; level: number; alive: boolean; hpLost: number }
export interface SiegeResult {
  percent: number;
  commandCenterDestroyed: boolean;
  /** Command Center hull damage percent (0–100; at most 99 while still standing, 100 once fallen). */
  ccDamagePct?: number;
  stars: number;
  destroyed: Record<string, number>;
  ships: SiegeShipOutcome[];
  /** The defender's ships that came out (garrison and clan), by release order. */
  defenders: SiegeShipOutcome[];
  /** Battle capsules landed during the siege (G7). */
  capsulesUsed: CapsuleCounts;
  ticks: number;
  /** A battle on the field alone (`BattleInput.fieldOnly`): whether the attacker won it. Absent over a base, where the stars say it. */
  won?: boolean;
  /** Present when that side fielded a Commander Ship in this battle. */
  attackerCommanderSurvived?: boolean;
  defenderCommanderSurvived?: boolean;
}

function outcomes(state: SiegeState, team: SiegeTeam): SiegeShipOutcome[] {
  const out: SiegeShipOutcome[] = [];
  for (const u of state.units) {
    if (u.team !== team || u.commander !== undefined) continue;
    const bodies = state.units.filter((x) => x.drop === u.drop && x.team === team);
    if (bodies[0] !== u) continue;
    const left = bodies.reduce((n, x) => n + (x.alive ? x.hp : 0), 0);
    const alive = bodies.some((x) => x.alive);
    const own = shipMaxHp(u.ship, u.level);
    const lost = ((bodies.length * u.maxHp - left) / bodies.length) * (own / u.maxHp);
    out.push({ drop: u.drop, ship: u.ship, level: u.level, alive, hpLost: alive ? Math.min(lost, own * CANNOT_FIGHT) : lost });
  }
  return out;
}

export function siegeResult(state: SiegeState): SiegeResult {
  const fallen = state.buildings.filter((b) => !b.alive).length;
  const percent = destructionPercent(fallen, state.countedBuildings);
  const cc = state.buildings.find((b) => b.type === 'COMMAND_CENTER');
  const commandCenterDestroyed = cc !== undefined && !cc.alive;
  const ccDamagePct = cc === undefined ? 0 : !cc.alive ? 100 : Math.min(99, Math.floor((100 * Math.max(0, cc.maxHp - cc.hp)) / Math.max(1, cc.maxHp)));
  const destroyed: Record<string, number> = {};
  for (const b of state.buildings) destroyed[b.id] = b.alive ? (b.maxHp - b.hp) / b.maxHp : 1;
  return {
    percent, commandCenterDestroyed, ccDamagePct, stars: starsOf(percent, commandCenterDestroyed), destroyed,
    ships: outcomes(state, 'ATTACK'), defenders: outcomes(state, 'DEFENSE'),
    capsulesUsed: { ...state.capsulesUsed }, ticks: state.tick,
  };
}
