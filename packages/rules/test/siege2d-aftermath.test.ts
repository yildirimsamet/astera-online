import { describe, expect, it } from 'vitest';
import { fleetAfter, type SiegeResult } from '../src/siege2d/index.js';

/**
 * v2 STEP 3.7 (plan §4.3-7; owner 2026-12-02: wounds persist). After a siege the server needs,
 * per ship it sent, who lived and with what wounds: dropped attackers by drop order, undropped ones home untouched.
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
});
