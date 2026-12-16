import { describe, expect, it } from 'vitest';
import { createSiege, deployShip, stepSiege } from '../src/siege2d/index.js';

/**
 * Faz 5 (G2, owner 2026-12-16 "bir gemi neyse o olsun"): the G9 class multipliers (DAMAGE_VS) and the Guardian's
 * invisible aura are gone from the siege, as from the field; armour and barriers do that work (siege2d-one-ship).
 */
describe('siege2d G9 GUARDIAN', () => {
  it('GUARDIAN follows nearest friendly non-Guardian, non-Repair ship', () => {
    const s = createSiege({ layout: [], seed: 4 });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 5, y: 20 });
    deployShip(s, { ship: 'REPAIR', level: 1, x: 6, y: 20 });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 6.5, y: 20 });
    deployShip(s, { ship: 'SNIPER', level: 1, x: 12, y: 20 });
    const w = s.units[0]!;
    const startX = w.x;
    for (let t = 0; t < 15; t++) stepSiege(s);
    expect(w.x).toBeGreaterThan(startX);
    expect(w.target).toEqual({ kind: 'UNIT', idx: 3 });
  });

});
