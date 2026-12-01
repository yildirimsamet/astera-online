import type { ShipType } from '../base2d/ships.js';
import { destructionPercent, starsOf } from '../base2d/trophies.js';
import type { SiegeState } from './types.js';

/**
 * THE OUTCOME (v2 plan §4.3 rule 7). Destruction counts buildings (never walls or traps); each
 * building reports the share of its hit points that fell (loot, `lootTaken`). Every drop reports
 * whether it lived and the hit points it lost: a Swarm lives while one drone does, and its loss
 * is the five drones' missing hit points shared out (a dead drone counts as all lost).
 */
export interface SiegeShipOutcome { drop: number; ship: ShipType; level: number; alive: boolean; hpLost: number }
export interface SiegeResult {
  percent: number;
  commandCenterDestroyed: boolean;
  stars: number;
  destroyed: Record<string, number>;
  ships: SiegeShipOutcome[];
  ticks: number;
}

export function siegeResult(state: SiegeState): SiegeResult {
  const fallen = state.buildings.filter((b) => !b.alive).length;
  const percent = destructionPercent(fallen, state.countedBuildings);
  const commandCenterDestroyed = state.buildings.some((b) => b.type === 'COMMAND_CENTER' && !b.alive);
  const destroyed: Record<string, number> = {};
  for (const b of state.buildings) destroyed[b.id] = b.alive ? (b.maxHp - b.hp) / b.maxHp : 1;
  const ships: SiegeShipOutcome[] = [];
  for (const u of state.units) {
    if (u.team !== 'ATTACK') continue;
    const bodies = state.units.filter((x) => x.drop === u.drop && x.team === 'ATTACK');
    if (bodies[0] !== u) continue;
    const left = bodies.reduce((n, x) => n + (x.alive ? x.hp : 0), 0);
    ships.push({ drop: u.drop, ship: u.ship, level: u.level, alive: bodies.some((x) => x.alive), hpLost: (bodies.length * u.maxHp - left) / bodies.length });
  }
  return { percent, commandCenterDestroyed, stars: starsOf(percent, commandCenterDestroyed), destroyed, ships, ticks: state.tick };
}
