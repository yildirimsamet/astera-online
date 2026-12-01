import { describe, expect, it } from 'vitest';
import { deployMask } from '../src/base2d/grid.js';
import { createSiege, queueDrops, stepSiege, validateDrops, type DropCommand, type FleetShip, type SiegeLayoutItem, type SiegeState } from '../src/siege2d/index.js';

/**
 * v2 STEP 2.7 (plan §4.3 rule 4–5, EN-21). The phone sends its drops; the server never trusts
 * them: each must be a whole tick inside the 180 s, in order, on the field outside the red zone,
 * for a ship the fleet still holds. A fleet's ships of one type leave in the order given (so
 * the wounded ones are known). The same drops replayed give the same battle as played live.
 */
const layout: SiegeLayoutItem[] = [{ id: 'c', kind: 'BUILDING', type: 'BASTION', level: 1, x: 19, y: 19 }];
const mask = deployMask(layout);
const fleet: FleetShip[] = [
  { ship: 'SHIELD', level: 1, hpLost: 0 }, { ship: 'SHIELD', level: 2, hpLost: 100 }, { ship: 'SWARM', level: 1, hpLost: 0 },
];
const d = (tick: number, ship: DropCommand['ship'], x = 1.5, y = 1.5): DropCommand => ({ tick, ship, x, y });

describe('siege2d drops', () => {
  it('accepts lawful drops and hands each the next ship of its type', () => {
    const r = validateDrops([d(0, 'SHIELD'), d(10, 'SWARM', 40.5, 40.5), d(10, 'SHIELD', 2.5, 30)], fleet, mask);
    expect(r).toEqual({ ok: true, drops: [
      { tick: 0, ship: 'SHIELD', x: 1.5, y: 1.5, level: 1, hpLost: 0 },
      { tick: 10, ship: 'SWARM', x: 40.5, y: 40.5, level: 1, hpLost: 0 },
      { tick: 10, ship: 'SHIELD', x: 2.5, y: 30, level: 2, hpLost: 100 },
    ] });
  });

  it('refuses a bad tick, a drop out of order, a bad or red-zone spot, and a ship the fleet does not hold', () => {
    const cases: [DropCommand[], number, string][] = [
      [[d(-1, 'SHIELD')], 0, 'BAD_TICK'],
      [[d(1.5, 'SHIELD')], 0, 'BAD_TICK'],
      [[d(5400, 'SHIELD')], 0, 'BAD_TICK'],
      [[d(Number.NaN, 'SHIELD')], 0, 'BAD_TICK'],
      [[d(5, 'SHIELD'), d(4, 'SHIELD')], 1, 'OUT_OF_ORDER'],
      [[d(0, 'SHIELD', Number.POSITIVE_INFINITY, 1)], 0, 'BAD_POSITION'],
      [[d(0, 'SHIELD', -0.5, 1)], 0, 'BAD_POSITION'],
      [[d(0, 'SHIELD', 20, 20)], 0, 'RED_ZONE'],
      [[d(0, 'SHIELD', 18.5, 20)], 0, 'RED_ZONE'],
      [[d(0, 'SHIELD'), d(0, 'SHIELD'), d(0, 'SHIELD')], 2, 'NO_SHIP_LEFT'],
      [[d(0, 'EMP')], 0, 'NO_SHIP_LEFT'],
    ];
    for (const [cmds, index, code] of cases) expect(validateDrops(cmds, fleet, mask), `${code} ${JSON.stringify(cmds)}`).toEqual({ ok: false, index, code });
  });

  it('puts each drop on the field on its tick, and remembers the first (the commit)', () => {
    const s = createSiege({ layout, seed: 1 });
    const r = validateDrops([d(3, 'SHIELD'), d(3, 'SWARM', 40.5, 40.5)], fleet, mask);
    if (!r.ok) throw new Error(r.code);
    queueDrops(s, r.drops);
    for (let i = 0; i < 3; i++) stepSiege(s);
    expect(s.units).toHaveLength(0);
    expect(s.firstDropTick).toBeNull();
    stepSiege(s);
    expect(s.units).toHaveLength(6);
    expect(s.firstDropTick).toBe(3);
  });

  it('gives the same battle whether the drops arrive live or all at once', () => {
    const r = validateDrops([d(0, 'SHIELD', 1.5, 20), d(40, 'SWARM', 40.5, 20), d(90, 'SHIELD', 20, 40.5)], fleet, mask);
    if (!r.ok) throw new Error(r.code);
    const replay = createSiege({ layout, seed: 1 });
    queueDrops(replay, r.drops);
    const live = createSiege({ layout, seed: 1 });
    const play = (s: SiegeState, feed: boolean): void => {
      for (let t = 0; t < 900; t++) {
        if (feed) queueDrops(s, r.drops.filter((x) => x.tick === t));
        stepSiege(s);
      }
    };
    play(replay, false);
    play(live, true);
    expect(JSON.stringify(live.units)).toBe(JSON.stringify(replay.units));
    expect(live.buildings).toEqual(replay.buildings);
  });
});
