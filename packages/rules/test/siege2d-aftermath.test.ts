import { describe, expect, it } from 'vitest';
import { createSiege, fleetAfter, garrisonsAfter, hashSiege, queueDrops, siegeResult, stepSiege, validateDrops, type SiegeResult } from '../src/siege2d/index.js';
import { deployMask } from '../src/base2d/index.js';
import { SIEGE_SCENARIOS } from './fixtures/siegeScenarios.js';

/**
 * v2 STEP 3.7 (plan §4.3-7; owner 2026-12-02: wounds persist). After a siege the server needs,
 * per ship it sent or held, who lived and with what wounds: dropped attackers by drop order,
 * undropped ones home untouched, garrison ships by their bay; a bay never opened keeps its ships.
 */
describe('siege aftermath', () => {
  it('maps drops back onto the fleet: the dead go, the living keep their wounds, the unused come home whole', () => {
    const fleet = [{ ship: 'SWARM' as const, level: 1, hpLost: 0 }, { ship: 'SWARM' as const, level: 1, hpLost: 2 }, { ship: 'SNIPER' as const, level: 2, hpLost: 0 }];
    const cmds = [{ tick: 0, ship: 'SWARM' as const, x: 0, y: 0 }, { tick: 3, ship: 'SNIPER' as const, x: 0, y: 0 }];
    const result: SiegeResult = { percent: 10, commandCenterDestroyed: false, stars: 0, destroyed: {}, ticks: 900, defenders: [], capsulesUsed: {},
      ships: [{ drop: 0, ship: 'SWARM', level: 1, alive: false, hpLost: 30 }, { drop: 1, ship: 'SNIPER', level: 2, alive: true, hpLost: 7 }] };
    expect(fleetAfter(fleet, cmds, result)).toEqual([{ ship: 'SWARM', level: 1, hpLost: 2 }, { ship: 'SNIPER', level: 2, hpLost: 7 }]);
  });

  it('a drop the battle ended before never landed: that ship comes home whole', () => {
    const fleet = [{ ship: 'SWARM' as const, level: 1, hpLost: 0 }];
    const result: SiegeResult = { percent: 0, commandCenterDestroyed: false, stars: 0, destroyed: {}, ticks: 10, defenders: [], capsulesUsed: {}, ships: [] };
    expect(fleetAfter(fleet, [{ tick: 50, ship: 'SWARM', x: 0, y: 0 }], result)).toEqual(fleet);
  });

  it('garrison survivors per bay, from a real siege; the golden hash is untouched by the bookkeeping', () => {
    const sc = SIEGE_SCENARIOS.specialsRaid!();
    const v = validateDrops(sc.drops, sc.fleet, deployMask(sc.layout));
    if (!v.ok) throw new Error(v.code);
    const s = createSiege({ layout: sc.layout, seed: 7, reserve: v.drops.length, garrisons: sc.garrisons });
    queueDrops(s, v.drops);
    while (!s.finished) stepSiege(s);
    expect(`${hashSiege(s)}@${String(s.tick)}`).toBe('16f7cfb7@1410');
    const result = siegeResult(s);
    const after = garrisonsAfter(s, result);
    expect(after.map((g) => g.buildingId)).toEqual(sc.garrisons.map((g) => g.buildingId));
    const alive = result.defenders.filter((d) => d.alive).length;
    const released = s.garrisons.reduce((n, g) => n + g.drops.filter((d) => d >= 0).length, 0);
    const held = s.garrisons.reduce((n, g) => n + g.drops.filter((d) => d < 0).length, 0);
    expect(after.reduce((n, g) => n + g.ships.length, 0)).toBe(alive + held);
    expect(released).toBe(result.defenders.length);
  });
});
