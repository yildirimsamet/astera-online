import { describe, expect, it } from 'vitest';
import { SHIPS } from '../src/base2d/ships.js';
import { createSiege, deployShip, stepSiege, type SiegeLayoutItem } from '../src/siege2d/index.js';

const B = (id: string, type: 'COMMAND_CENTER' | 'BASTION', level: number, x: number, y: number): SiegeLayoutItem =>
  ({ id, kind: 'BUILDING', type, level, x, y });

/**
 * Faz 5 (G2, owner 2026-12-16 "bir gemi neyse o olsun"): the G9 class multipliers (DAMAGE_VS) and the Guardian's
 * invisible aura are gone from the siege, as from the field; armour and barriers do that work (siege2d-one-ship).
 */
describe('siege2d G9 HUNTER, GUARDIAN & openSpace', () => {
  it('HUNTER hunts ships within 6 tiles before buildings and prioritizes LIGHT ships over HEAVY', () => {
    const s = createSiege({ layout: [B('cc', 'COMMAND_CENTER', 5, 11, 9)], seed: 2 });
    deployShip(s, { ship: 'HUNTER', level: 1, x: 10, y: 10, team: 'ATTACK' });
    // Close heavy ship (2 tiles away) and slightly farther light ship (4.5 tiles away, within 6).
    deployShip(s, { ship: 'SHIELD', level: 1, x: 10, y: 12, team: 'DEFENSE' });
    deployShip(s, { ship: 'SNIPER', level: 1, x: 10, y: 14.5, team: 'DEFENSE' });
    stepSiege(s);
    const hunter = s.units[0]!;
    expect(hunter.target).toEqual({ kind: 'UNIT', idx: 2 });
  });

  it('GUARDIAN follows nearest friendly non-Guardian, non-Repair ship', () => {
    const s = createSiege({ layout: [], seed: 4, openSpace: true });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 5, y: 20, team: 'ATTACK' });
    deployShip(s, { ship: 'REPAIR', level: 1, x: 6, y: 20, team: 'ATTACK' });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 6.5, y: 20, team: 'ATTACK' });
    deployShip(s, { ship: 'SNIPER', level: 1, x: 12, y: 20, team: 'ATTACK' });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 38, y: 20, team: 'DEFENSE' });
    const w = s.units[0]!;
    const startX = w.x;
    for (let t = 0; t < 15; t++) stepSiege(s);
    expect(w.x).toBeGreaterThan(startX);
    expect(w.target).toEqual({ kind: 'UNIT', idx: 3 });
  });

  it('openSpace runs a symmetric ship-vs-ship battle to elimination with no buildings', () => {
    const s = createSiege({ layout: [], seed: 11, openSpace: true });
    for (let i = 0; i < 4; i++) deployShip(s, { ship: 'HUNTER', level: 3, x: 2, y: 17 + i * 2, team: 'ATTACK' });
    for (let i = 0; i < 4; i++) deployShip(s, { ship: 'SNIPER', level: 3, x: 40, y: 17 + i * 2, team: 'DEFENSE' });
    s.firstDropTick = 0;
    while (!s.finished) stepSiege(s);
    expect(s.tick).toBeGreaterThan(30);
    expect(s.tick).toBeLessThan(30 * 60);
    expect(s.units.some((u) => u.alive && u.team === 'ATTACK')).toBe(true);
    expect(s.units.some((u) => u.alive && u.team === 'DEFENSE')).toBe(false);
    expect(SHIPS.HUNTER.armourClass).toBe('LIGHT');
  });
});
