import { describe, expect, it } from 'vitest';
import type { CocTrapId } from '../src/base2d/cocData.generated.js';
import { FIELD_ROLE, createSiege, deployShip, stepSiege, type SiegeLayoutItem, type SiegeState } from '../src/siege2d/index.js';

/**
 * v2 STEP 2.6 (plan §10.5; CoC traps). A trap fires once, the moment an attacking ship comes
 * within its trigger radius: the Plasma Mine (Bomb) and EMP Trap (Giant Bomb) blast every
 * attacker in their damage radius; the Pulse Spring throws the heaviest ships in 2 tiles off the
 * field — lost — up to its housing limit, and (from level 2) blasts what it could not throw.
 */
const trap = (type: CocTrapId, x: number, y: number, level = 1): SiegeLayoutItem => ({ id: 't', kind: 'TRAP', type, level, x, y });

/** A Shield's level-1 hull: the field's (Faz 5, one ship). */
const SHIELD_HP = FIELD_ROLE.SHIELD.hp;

/** A bare hull: this test is about the gun, trap or capsule, not the ship's armour or barrier (siege2d-one-ship). */
const bare = (s: SiegeState): void => { for (const u of s.units) Object.assign(u, { armor: 0, barrier: 0, barrierMax: 0 }); };

describe('siege2d traps', () => {
  it('a Plasma Mine waits for a ship within 1.5 tiles, then blasts all within 3 tiles once', () => {
    const s = createSiege({ layout: [trap('PLASMA_MINE', 20, 20)], seed: 1 });   // centre 20.5
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.5, y: 22.5 });             // 2 tiles: not yet
    deployShip(s, { ship: 'SHIELD', level: 1, x: 23, y: 20.5 });               // 2.5 tiles
    bare(s);
    stepSiege(s);
    expect(s.traps[0]!.armed).toBe(true);
    s.units[0]!.y = 21.6;
    stepSiege(s);
    expect(s.traps[0]!.armed).toBe(false);
    expect(s.units.map((u) => u.hp)).toEqual([SHIELD_HP - 20, SHIELD_HP - 20]);
    stepSiege(s);
    expect(s.units.map((u) => u.hp)).toEqual([SHIELD_HP - 20, SHIELD_HP - 20]);
  });

  it('an EMP Trap arms a 0.7 s (21-tick) telegraph fuse on trigger, lets ships escape its blast radius, and blasts ships still inside when the fuse expires', () => {
    const s = createSiege({ layout: [trap('EMP_TRAP', 20, 20)], seed: 1 });     // 2×2, centre 21
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21, y: 22.5 });               // stays in 3-tile blast radius
    s.tick += 11;
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21, y: 23.2 });               // will move out before detonation
    bare(s);
    stepSiege(s);
    // Trigger tick arms the fuse: trap is still armed, zero damage dealt yet.
    expect(s.traps[0]!.armed).toBe(true);
    expect(s.traps[0]!.fuse).toBe(21);
    expect(s.units.map((u) => u.hp)).toEqual([SHIELD_HP, SHIELD_HP]);

    // Ship 1 retreats outside the 3-tile damage radius during the telegraph window.
    s.units[1]!.y = 26;
    for (let i = 0; i < 20; i++) {
      stepSiege(s);
      expect(s.traps[0]!.armed).toBe(true);
      expect(s.units[0]!.hp).toBe(SHIELD_HP);
    }

    // 21st tick after arming: fuse hits 0 and detonates.
    stepSiege(s);
    expect(s.traps[0]!.armed).toBe(false);
    expect(s.traps[0]!.fuse).toBeUndefined();
    expect(s.units[0]!.hp).toBe(SHIELD_HP - 175);
    expect(s.units[1]!.hp).toBe(SHIELD_HP);
  });

  it('a Pulse Spring throws the heaviest ships off, up to a weight of 10 (a ship’s hangar room and one more); the rest stay', () => {
    const s = createSiege({ layout: [trap('PULSE_SPRING', 20, 20)], seed: 1 });
    deployShip(s, { ship: 'SNIPER', level: 1, x: 20.5, y: 20.5 });             // weight 4
    s.tick += 11;
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.6, y: 20.5 });             // 6
    s.tick += 11;
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.7, y: 20.5 });             // 6: overflows 10
    s.tick += 11;
    deployShip(s, { ship: 'REPAIR', level: 1, x: 20.5, y: 20.8 });             // 6: overflows 10
    stepSiege(s);
    // Throws heaviest that fit a weight of 10: first SHIELD (6) + SNIPER (4) = 10; the other two (6 each) stay.
    expect(s.units.map((u) => u.alive)).toEqual([false, false, true, true]);
    expect(s.units[1]!.hp).toBe(0);
  });

  it('from level 2 the Spring also blasts the ships it could not throw', () => {
    const s = createSiege({ layout: [trap('PULSE_SPRING', 20, 20, 2)], seed: 1 });    // a weight of 12, 250 damage
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.5, y: 20.5 });
    s.tick += 11;
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.6, y: 20.5 });
    s.tick += 11;
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.7, y: 20.5 });
    bare(s);
    stepSiege(s);
    expect(s.units.map((u) => [u.alive, u.hp])).toEqual([[false, 0], [false, 0], [true, SHIELD_HP - 250]]);
  });
});
