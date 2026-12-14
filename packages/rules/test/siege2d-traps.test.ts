import { describe, expect, it } from 'vitest';
import type { CocTrapId } from '../src/base2d/cocData.generated.js';
import { createSiege, deployShip, stepSiege, type SiegeLayoutItem } from '../src/siege2d/index.js';

/**
 * v2 STEP 2.6 (plan §10.5; CoC traps). A trap fires once, the moment an attacking ship comes
 * within its trigger radius: the Plasma Mine (Bomb) and EMP Trap (Giant Bomb) blast every
 * attacker in their damage radius; the Pulse Spring throws the heaviest ships in 2 tiles off the
 * field — lost — up to its housing limit, and (from level 2) blasts what it could not throw.
 */
const trap = (type: CocTrapId, x: number, y: number, level = 1): SiegeLayoutItem => ({ id: 't', kind: 'TRAP', type, level, x, y });

describe('siege2d traps', () => {
  it('a Plasma Mine waits for a ship within 1.5 tiles, then blasts all within 3 tiles once', () => {
    const s = createSiege({ layout: [trap('PLASMA_MINE', 20, 20)], seed: 1 });   // centre 20.5
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.5, y: 22.5 });             // 2 tiles: not yet
    deployShip(s, { ship: 'SHIELD', level: 1, x: 23, y: 20.5 });               // 2.5 tiles
    stepSiege(s);
    expect(s.traps[0]!.armed).toBe(true);
    s.units[0]!.y = 21.6;
    stepSiege(s);
    expect(s.traps[0]!.armed).toBe(false);
    expect(s.units.map((u) => u.hp)).toEqual([380, 380]);
    stepSiege(s);
    expect(s.units.map((u) => u.hp)).toEqual([380, 380]);
  });

  it('an EMP Trap blasts 175 within 3 tiles', () => {
    const s = createSiege({ layout: [trap('EMP_TRAP', 20, 20)], seed: 1 });     // 2×2, centre 21
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21, y: 22.5 });
    stepSiege(s);
    expect(s.units[0]!.hp).toBe(400 - 175);
  });

  it('a Pulse Spring throws the heaviest ships off, up to 10 housing; the rest stay', () => {
    const s = createSiege({ layout: [trap('PULSE_SPRING', 20, 20)], seed: 1 });
    deployShip(s, { ship: 'SNIPER', level: 1, x: 20.5, y: 20.5 });             // housing 4
    s.tick += 11;
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.6, y: 20.5 });             // 6
    s.tick += 11;
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.7, y: 20.5 });             // 6: overflows 10
    s.tick += 11;
    deployShip(s, { ship: 'REPAIR', level: 1, x: 20.5, y: 20.8 });             // 6: overflows 10
    stepSiege(s);
    // Throws heaviest that fit 10 housing: first SHIELD (6) + SNIPER (4) = 10; the other two (6 each) stay.
    expect(s.units.map((u) => u.alive)).toEqual([false, false, true, true]);
    expect(s.units[1]!.hp).toBe(0);
  });

  it('defending ships never set a trap off', () => {
    const s = createSiege({ layout: [trap('PLASMA_MINE', 20, 20)], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.5, y: 20.5, team: 'DEFENSE' });
    stepSiege(s);
    expect(s.traps[0]!.armed).toBe(true);
  });

  it('from level 2 the Spring also blasts the ships it could not throw', () => {
    const s = createSiege({ layout: [trap('PULSE_SPRING', 20, 20, 2)], seed: 1 });    // 12 housing, 250 damage
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.5, y: 20.5 });
    s.tick += 11;
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.6, y: 20.5 });
    s.tick += 11;
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.7, y: 20.5 });
    stepSiege(s);
    expect(s.units.map((u) => [u.alive, u.hp])).toEqual([[false, 0], [false, 0], [true, 150]]);
  });
});
