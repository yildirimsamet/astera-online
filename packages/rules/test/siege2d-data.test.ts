import { describe, expect, it } from 'vitest';
import { COC_BUILDINGS, COC_TRAPS, COC_TROOP_COMBAT } from '../src/base2d/cocData.generated.js';

/**
 * v2 STEP 2.1 (plan §10.5, §10.2e). The siege fights with CoC's combat numbers: each defense's
 * range / minimum range / reload / splash / trigger and per-level DPS, each trap's per-level
 * damage and radii, and each archetype's speed, reach, reload, splash and target preference.
 * Ranges and radii stay in CoC units (1 tile = 100).
 */
describe('siege2d CoC combat data', () => {
  it('gives the five defenses their CoC weapon', () => {
    expect(COC_BUILDINGS.BASTION.combat).toEqual({ range: 900, minRange: 0, attackMs: 800, splash: 0, trigger: 0, hidden: false });
    expect(COC_BUILDINGS.HARPOON.combat).toMatchObject({ range: 1000, attackMs: 500 });
    expect(COC_BUILDINGS.MORTAR.combat).toMatchObject({ range: 1100, minRange: 400, attackMs: 5000, splash: 150 });
    expect(COC_BUILDINGS.THORN.combat).toMatchObject({ range: 700, attackMs: 1300, splash: 100 });
    expect(COC_BUILDINGS.ARC_PYLON.combat).toMatchObject({ range: 700, attackMs: 600, trigger: 600, hidden: true });
    expect(COC_BUILDINGS.BASTION.levels.slice(0, 4).map((l) => l.dps)).toEqual([7, 10, 13, 17]);
    expect(COC_BUILDINGS.ALLOY_STORAGE.combat).toBeUndefined();
  });

  it('gives every defense level a DPS and every building level hit points', () => {
    for (const id of ['BASTION', 'HARPOON', 'MORTAR', 'THORN', 'ARC_PYLON'] as const) {
      for (const l of COC_BUILDINGS[id].levels) expect(l.dps, `${id} ${String(l.level)}`).toBeGreaterThan(0);
    }
    for (const [id, b] of Object.entries(COC_BUILDINGS)) for (const l of b.levels) expect(l.hp, `${id} ${String(l.level)}`).toBeGreaterThan(0);
  });

  it('gives the traps CoC damage, radii and the spring’s lift limit', () => {
    expect(COC_TRAPS.PLASMA_MINE.combat).toEqual({ damageRadius: 300, trigger: 150, ejectRadius: 0 });
    expect(COC_TRAPS.PLASMA_MINE.levels[0]).toMatchObject({ trapDamage: 20 });
    expect(COC_TRAPS.EMP_TRAP.combat).toEqual({ damageRadius: 300, trigger: 200, ejectRadius: 0 });
    expect(COC_TRAPS.EMP_TRAP.levels[0]).toMatchObject({ trapDamage: 175 });
    expect(COC_TRAPS.PULSE_SPRING.combat).toEqual({ damageRadius: 0, trigger: 100, ejectRadius: 200 });
    expect(COC_TRAPS.PULSE_SPRING.levels[0]).toMatchObject({ ejectHousing: 10 });
    expect(COC_TRAPS.PULSE_SPRING.levels[1]).toMatchObject({ ejectHousing: 12, trapDamage: 250 });
    expect(COC_TRAPS.EMP_TRAP.levels[0]!.ejectHousing).toBeUndefined();
  });

  it('gives each archetype its movement and weapon', () => {
    expect(COC_TROOP_COMBAT.Barbarian).toEqual({ speed: 220, range: 40, attackMs: 1000, splash: 0, prefersDefense: false, jumper: false, flying: false });
    expect(COC_TROOP_COMBAT.Giant).toMatchObject({ speed: 150, range: 100, attackMs: 2000, prefersDefense: true });
    expect(COC_TROOP_COMBAT['Hog Rider']).toMatchObject({ prefersDefense: true, jumper: true });
    expect(COC_TROOP_COMBAT.Healer).toMatchObject({ range: 450, splash: 150, flying: true });
    expect(COC_TROOP_COMBAT.Valkyrie).toMatchObject({ splash: 100, attackMs: 1800 });
  });
});
