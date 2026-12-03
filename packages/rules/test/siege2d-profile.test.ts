import { describe, expect, it } from 'vitest';
import { SHIPS, SHIP_TYPES } from '../src/base2d/index.js';
import { bodiesOf, createSiege, deployShip, shipProfile } from '../src/siege2d/index.js';

/** Owner 2026-12-04 (K4): a ship's card shows its figures. They are the ones a battle fights with. */
describe('a ship’s profile', () => {
  it('is what the battle puts on the field, for every ship at every level', () => {
    for (const ship of SHIP_TYPES) for (let level = 1; level <= SHIPS[ship].maxLevel; level++) {
      const s = createSiege({ layout: [], seed: 1 });
      deployShip(s, { ship, level, x: 2, y: 2 });
      const u = s.units[0]!;
      const p = shipProfile(ship, level);
      expect(p.bodies, ship).toBe(s.units.length);
      expect(p.hp, ship).toBe(u.maxHp * bodiesOf(ship));
      expect(Math.abs(p.heal > 0 ? p.heal : p.dps)).toBeCloseTo(Math.abs(u.hitDamage) * 30 / u.attackTicks * p.bodies, 0);
      expect(p.heal > 0).toBe(u.healer);
      expect([p.range, p.splash, p.speed, p.prefersDefense, p.jumper, p.wallMult, p.stealthSeconds * 30, p.effect])
        .toEqual([u.range, u.splash, u.speed, u.prefersDefense, u.jumper, u.wallMult, u.stealth, u.blowEffect]);
    }
  });
});
