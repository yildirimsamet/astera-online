import { CANNOT_FIGHT, shipMaxHp } from '../base2d/army.js';
import type { CapsuleCounts } from '../base2d/capsules.js';
import type { ShipType } from '../base2d/ships.js';
import { destructionPercent, starsOf } from '../base2d/trophies.js';
import type { SiegeState, SiegeTeam } from './types.js';

/**
 * THE OUTCOME (v2 plan §4.3 rule 7). Destruction counts buildings (never walls or traps); each
 * building reports the share of its hit points that fell (loot, `lootTaken`). Every drop reports
 * whether it lived and the hit points it lost: a Swarm lives while one drone does, and its loss
 * is the five drones' missing hit points shared out (a dead drone counts as all lost). A Reinforced
 * Hull adds hit points the ship itself does not have: one that lives on those alone has lost no more
 * than what keeps it from fighting, or its wound would be a whole ship and the raid could not settle.
 */
export interface SiegeShipOutcome { drop: number; ship: ShipType; level: number; alive: boolean; hpLost: number }
export interface SiegeResult {
  percent: number;
  commandCenterDestroyed: boolean;
  stars: number;
  destroyed: Record<string, number>;
  ships: SiegeShipOutcome[];
  /** The defender's ships that came out (garrison and clan), by release order. */
  defenders: SiegeShipOutcome[];
  /** Battle capsules landed during the siege (G7). */
  capsulesUsed: CapsuleCounts;
  ticks: number;
}

function outcomes(state: SiegeState, team: SiegeTeam): SiegeShipOutcome[] {
  const out: SiegeShipOutcome[] = [];
  for (const u of state.units) {
    if (u.team !== team) continue;
    const bodies = state.units.filter((x) => x.drop === u.drop && x.team === team);
    if (bodies[0] !== u) continue;
    const left = bodies.reduce((n, x) => n + (x.alive ? x.hp : 0), 0);
    const alive = bodies.some((x) => x.alive);
    const lost = (bodies.length * u.maxHp - left) / bodies.length;
    out.push({ drop: u.drop, ship: u.ship, level: u.level, alive, hpLost: alive ? Math.min(lost, shipMaxHp(u.ship, u.level) * CANNOT_FIGHT) : lost });
  }
  return out;
}

export function siegeResult(state: SiegeState): SiegeResult {
  const fallen = state.buildings.filter((b) => !b.alive).length;
  const percent = destructionPercent(fallen, state.countedBuildings);
  const commandCenterDestroyed = state.buildings.some((b) => b.type === 'COMMAND_CENTER' && !b.alive);
  const destroyed: Record<string, number> = {};
  for (const b of state.buildings) destroyed[b.id] = b.alive ? (b.maxHp - b.hp) / b.maxHp : 1;
  return {
    percent, commandCenterDestroyed, stars: starsOf(percent, commandCenterDestroyed), destroyed,
    ships: outcomes(state, 'ATTACK'), defenders: outcomes(state, 'DEFENSE'),
    capsulesUsed: { ...state.capsulesUsed }, ticks: state.tick,
  };
}
