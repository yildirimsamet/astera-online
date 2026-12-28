import { describe, expect, it } from 'vitest';
import { SHIPS, SHIP_TYPES, type ShipType } from '../src/base2d/index.js';
import { bodiesOf, createSiege, deployShip, shipProfile } from '../src/siege2d/index.js';

/** What a late ship does besides its blow: the card names it, the engine reads it off the ship's kind. */
const ACTS: Partial<Record<ShipType, string>> = { HOOK: 'CABLE', MIRROR: 'MIRROR', COLOSSUS: 'SWEEP' };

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
        .toEqual([u.range, u.splash, u.speed, u.prefersDefense, u.jumper, u.wallMult, u.stealth, u.blowEffect ?? ACTS[ship] ?? null]);
    }
  });

  /** Owner 2026-12-24: the cards left the commander's own research and parts out. */
  it('with research and parts is what the battle puts on the field too, a mender mended by its part alone', () => {
    const boosts = { shipDmg: 28, shipHp: 22 };
    const worn = [{ id: 'POWER_CORE', level: 3 }, { id: 'REINFORCED_HULL', level: 2 }] as const;
    for (const ship of SHIP_TYPES) for (const lift of [{ boosts }, { worn }, { boosts, worn }]) {
      const s = createSiege({ layout: [], seed: 1, ...('boosts' in lift ? { boosts } : {}) });
      deployShip(s, { ship, level: 2, x: 2, y: 2, ...('worn' in lift ? { modules: worn } : {}) });
      const u = s.units[0]!;
      const p = shipProfile(ship, 2, lift);
      expect(p.hp, ship).toBe(u.maxHp * bodiesOf(ship));
      expect(u.healer ? p.heal : p.dps, ship).toBeCloseTo(Math.abs(u.hitDamage) * 30 / u.attackTicks * p.bodies, 6);
    }
  });
});
