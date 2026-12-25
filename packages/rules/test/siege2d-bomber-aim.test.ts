import { describe, expect, it } from 'vitest';
import type { ShipType } from '../src/base2d/ships.js';
import type { FleetShip } from '../src/siege2d/drops.js';
import { createField, formationPlaces, stepField, type FieldShip, type FieldState } from '../src/siege2d/field.js';
import { EPS_TIE, blowOn, finished, rawBlow, rendezvous, span } from '../src/siege2d/mind/board.js';
import { burstAt } from '../src/siege2d/mind/utility.js';
import { SHELL_MIN_FLIGHT, SHELL_RADIUS, armourDealt } from '../src/siege2d/roles.js';

/**
 * A Bomber's aim in a big fight (owner 2026-12-25: many Bombers at once stalled the battle for half a second). It weighs
 * a burst on every foe; only the foes near one can be in it, so it counts those alone and picks what it always picked.
 */
const fleetOf = (comp: Partial<Record<ShipType, number>>): FleetShip[] =>
  Object.entries(comp).flatMap(([ship, n]) => Array.from({ length: n }, () => ({ ship: ship as ShipType, level: 1, hpLost: 0 })));
const field = (a: FleetShip[], d: FleetShip[], seed = 1): FieldState => createField({
  seed, attack: { fleet: a, places: formationPlaces(a, 'STANDARD', 'ATTACK') }, defence: { fleet: d, formation: 'STANDARD' },
});

/** The burst as first written (engine v4.4): every foe counted for every place it could fall. */
function counted(u: FieldShip, mark: FieldShip, foes: readonly FieldShip[], aim: number): { x: number; sy: number; worth: number } {
  const from = { x: mark.x + mark.vx * aim - u.x, sy: mark.sy + mark.vy * aim - u.sy };
  const t = aim + Math.max(SHELL_MIN_FLIGHT, rendezvous(from, { x: mark.vx, sy: mark.vy }, u.fly));
  const ahead = (w: FieldShip): { x: number; sy: number } => ({ x: w.x + w.vx * t, sy: w.sy + w.vy * t });
  const falls = (w: FieldShip): boolean => w.hp + (w.down === 0 ? w.barrier : 0) - w.incomingDmg - w.aimedDmg <= w.threat * t;
  const live = foes.filter((w) => !finished(w) && !falls(w)), at = live.map(ahead), m = ahead(mark);
  const reach = (w: FieldShip): number => SHELL_RADIUS + w.radius * 0.5;
  const takes = (c: { x: number; sy: number }): number => live.reduce((n, w, i) =>
    (span(at[i]!.x - c.x, at[i]!.sy - c.sy) <= reach(w) ? n + armourDealt(blowOn(u, w, rawBlow(u, u.hitDamage)), w.armor - w.shredded) / u.hitDamage : n), 0);
  const beside = at.filter((p, i) => live[i] !== mark && span(p.x - m.x, p.sy - m.sy) <= 2 * reach(live[i]!));
  const spots = [m, ...beside.map((p) => ({ x: (m.x + p.x) / 2, sy: (m.sy + p.sy) / 2 }))];
  if (beside.length > 1) {
    const all = beside.reduce((c, p) => ({ x: c.x + p.x, sy: c.sy + p.sy }), m), k = beside.length + 1;
    spots.push({ x: all.x / k, sy: all.sy / k });
  }
  let best = spots[0]!, worth = takes(best);
  for (const c of spots.slice(1)) { const n = takes(c); if (n > worth + EPS_TIE) { best = c; worth = n; } }
  return { ...best, worth };
}

describe('a Bomber picks where its shell falls', () => {
  it.each([
    ['a mixed fleet', { BOMBER: 6, SWARM: 8, BULWARK: 4, SHIELD: 3, SNIPER: 5, REPAIR: 2 }],
    ['a crowd of drones', { BOMBER: 8, SWARM: 25 }],
    ['Bombers alone', { BOMBER: 30 }],
  ] as const)('%s: the same burst, to the last bit, as when every foe is counted for every place', (_, comp) => {
    const s = field(fleetOf(comp), fleetOf(comp), 3);
    let compared = 0, spread = 0;
    for (let t = 0; t < 1200 && !s.finished; t++) {
      stepField(s);
      if (t % 15 !== 0) continue;
      const foes = s.ships.filter((o) => o.alive && o.team === 'DEFENSE');
      for (const u of s.ships) if (u.alive && u.ship === 'BOMBER' && u.team === 'ATTACK') for (const mark of foes) {
        const got = burstAt(u, mark, foes, 0.45), want = counted(u, mark, foes, 0.45);
        if (got.x !== want.x || got.sy !== want.sy || got.worth !== want.worth) expect(got).toEqual(want);
        compared++;
        if (want.worth > 1.5) spread++;
      }
    }
    expect(compared).toBeGreaterThan(1000);
    expect(spread).toBeGreaterThan(100); // bursts that take more than their mark
  });

  // Every ship picks its mark on the first tick: the longest one. The best of a few, as a busy machine slows one now and then.
  it('two whole fleets of them pick their first marks in under 400 ms once warm (900 before)', () => {
    const fleet = fleetOf({ BOMBER: 112 });
    const first = (): number => {
      const s = field(fleet, fleet), at = performance.now();
      stepField(s);
      return performance.now() - at;
    };
    expect(Math.min(...Array.from({ length: 5 }, first))).toBeLessThan(400);
  });
});
