import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import * as base from '../src/base2d/index.js';
import {
  ASTERA_BUILDINGS, COC_BUILDINGS, COC_TRAPS, GUN_BASE, GUN_DAMAGE_TUNE, SHIPS, WALL_BASE, fleetStrength, isBaseItemType, levelsOf, limitAt, type BaseItemType,
} from '../src/base2d/index.js';
import { FIELD_ROLE, MEYDAN, SIEGE, levelMult } from '../src/siege2d/index.js';

/**
 * Faz 5 G4 (owner 2026-12-16: "yer toplarının saldırı gücünü de düşürebiliriz"; order: guns first). CoC's gun rows grow
 * about 30 % a KM while an Astera fleet grows with its room and its lab: a ready base's guns dealt, per unit of fleet,
 * ×6.6 more at KM10 than at KM3. A gun now grows as a ship grows (levelMult), from its own first-level damage.
 */
const GUNS = ['BASTION', 'HARPOON', 'MORTAR', 'THORN', 'ARC_PYLON'] as const;
const topAt = (t: BaseItemType, km: number) => levelsOf(t).filter((l) => l.km <= km).at(-1);
/** What every gun of a ready base at `km` deals per second, per unit of the fleet that KM fields. */
const perStrength = (km: number): number =>
  GUNS.reduce((n, t) => n + limitAt(t, km) * (topAt(t, km)?.dps ?? 0), 0) / fleetStrength(km);

describe('Faz 5 G4: guns on the fleet’s scale', () => {
  it('the CoC gun tune and the wall table are gone', () => {
    expect('GUN_TUNE' in base).toBe(false);
    expect('WALL_HP' in base).toBe(false);
  });

  it('a wall piece grows as a ship grows: the few ships at a piece hit +8 % a level, not the whole fleet', () => {
    // Measured 2026-12-16: wall hp per unit of fleet ×7.7 from KM2 to KM8 (CoC-like rows); at KM8 ships spent half the
    // siege at walls and ran out of time.
    for (const l of levelsOf('ENERGY_WALL')) expect(l.hp, `L${String(l.level)}`).toBe(Math.round(WALL_BASE * levelMult(l.level)));
  });

  it('a gun grows as a ship grows: its first-level damage × levelMult', () => {
    for (const t of GUNS) {
      for (const l of levelsOf(t)) expect(l.dps, `${t} L${String(l.level)}`).toBeCloseTo(GUN_BASE[t] * GUN_DAMAGE_TUNE * levelMult(l.level), 1);
    }
  });

  // Step 5.5 (realistic-fleet tournament with capsules, KM4–6 × 10 seeds): 1.77★, 3★ 23 %, 0★ 13 % (G5); all defences one
  // level lower give +7.6 points (owner 2026-12-16: "Yeterli say"; "KM2–3 kolay kalsın"). Walls hold the clock, guns the fleet.
  it('holds the step 5.5 tuning: guns at about 40 dps a level-1 Bastion before GUN_DAMAGE_TUNE, walls at 950', () => {
    expect(GUN_BASE).toEqual({ BASTION: 40, HARPOON: 39.4, MORTAR: 8.4, THORN: 24.5, ARC_PYLON: 57.6 });
    expect(WALL_BASE).toBe(950);
  });

  /** Owner 2026-12-26: only the guns, "birazcık saldırı gücünü birazcık can miktarlarını arttır yeter". */
  describe('v5.1: the guns alone, a little stronger', () => {
    /** How much more a gun deals and stands than in v5.0. */
    const DAMAGE = 1.1, HULL = 1.1, OLD_HP_SHARE = 0.85;

    it('every gun at every level deals and stands 10 % more than it did', () => {
      for (const t of GUNS) for (const [i, l] of levelsOf(t).entries()) {
        const at = `${t} L${String(l.level)}`, raw = COC_BUILDINGS[t].levels[i]!.hp!;
        expect(Math.abs(l.dps! / (Math.round(GUN_BASE[t] * levelMult(l.level) * 10) / 10) - DAMAGE), at).toBeLessThan(0.01);
        // Both are whole numbers: half a point each way.
        expect(Math.abs(l.hp! - HULL * Math.round(raw * OLD_HP_SHARE)), at).toBeLessThanOrEqual(1.1);
      }
    });

    it('nothing else moves: the other buildings, traps, walls and ships, a gun\'s price, time, range and reload', () => {
      const guns: readonly string[] = GUNS;
      const types = [...new Set([...Object.keys(COC_BUILDINGS), ...Object.keys(COC_TRAPS), ...Object.keys(ASTERA_BUILDINGS)])].filter(isBaseItemType)
        .filter((t) => t !== 'COMMAND_PAD').sort();   // the Command Runway came later, with v5.2
      expect(types).toHaveLength(30);
      const levels = types.map((t) => [t, guns.includes(t) ? levelsOf(t).map(({ hp: _hp, dps: _dps, ...rest }) => rest) : levelsOf(t)]);
      const all = JSON.stringify([levels, GUNS.map((t) => COC_BUILDINGS[t].combat), SHIPS, FIELD_ROLE, SIEGE, MEYDAN]);
      expect(createHash('sha256').update(all).digest('hex').slice(0, 12)).toBe('c716b819b513');
    });
  });

  it('the fleet a KM fields is its hangars’ room × the ship level its lab reaches', () => {
    expect(fleetStrength(2)).toBe(40);
    expect(fleetStrength(3)).toBeCloseTo(90 * levelMult(2), 6);
    expect(fleetStrength(8)).toBeCloseTo(272 * levelMult(7), 6);
  });

  it('a ready base’s guns per unit of fleet stay within ×2.3 from KM3 to KM10 (CoC rows: ×6.6)', () => {
    const r = [3, 4, 5, 6, 7, 8, 9, 10].map(perStrength);
    expect(Math.max(...r) / Math.min(...r)).toBeLessThanOrEqual(2.3);
  });
});
