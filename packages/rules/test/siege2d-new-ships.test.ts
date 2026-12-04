import { describe, expect, it } from 'vitest';
import { SHIPS } from '../src/base2d/ships.js';
import {
  DAMAGE_VS,
  GUARDIAN_AURA,
  createSiege,
  damageVs,
  deployShip,
  shipProfile,
  stepSiege,
  guardianAuraMult,
  type SiegeLayoutItem,
} from '../src/siege2d/index.js';

const B = (id: string, type: 'COMMAND_CENTER' | 'BASTION', level: number, x: number, y: number): SiegeLayoutItem =>
  ({ id, kind: 'BUILDING', type, level, x, y });

describe('siege2d G9 armour classes, counters, HUNTER, GUARDIAN, LANCER & openSpace', () => {
  it('exposes the single DAMAGE_VS multiplier table with default 1', () => {
    expect(DAMAGE_VS.HUNTER?.LIGHT).toBe(2.5);
    expect(DAMAGE_VS.HUNTER?.HEAVY).toBe(1);
    expect(DAMAGE_VS.HUNTER?.BUILDING).toBe(0.3);
    expect(DAMAGE_VS.HUNTER?.WALL).toBe(0.3);
    expect(DAMAGE_VS.LANCER?.HEAVY).toBe(2.5);
    expect(DAMAGE_VS.LANCER?.DEFENSE).toBe(2.5);
    expect(DAMAGE_VS.LANCER?.LIGHT).toBe(0.6);

    expect(damageVs('HUNTER', 'LIGHT')).toBe(2.5);
    expect(damageVs('HUNTER', 'HEAVY')).toBe(1);
    expect(damageVs('HUNTER', 'BUILDING')).toBe(0.3);
    expect(damageVs('HUNTER', 'DEFENSE')).toBe(0.3);
    expect(damageVs('HUNTER', 'WALL')).toBe(0.3);
    expect(damageVs('LANCER', 'HEAVY')).toBe(2.5);
    expect(damageVs('LANCER', 'DEFENSE')).toBe(2.5);
    expect(damageVs('LANCER', 'LIGHT')).toBe(0.6);
    expect(damageVs('SNIPER', 'LIGHT')).toBe(1);
    expect(damageVs('SHIELD', 'HEAVY')).toBe(1);
    expect(damageVs('BOMBER', 'BUILDING')).toBe(1);
  });

  it('HUNTER deals ×2.5 to LIGHT, ×1 to HEAVY, and ×0.3 to buildings and walls', () => {
    const firstHitLoss = (targetShip: 'SNIPER' | 'SHIELD') => {
      const s = createSiege({ layout: [], seed: 1, openSpace: true });
      deployShip(s, { ship: 'HUNTER', level: 1, x: 10, y: 10, team: 'ATTACK' });
      deployShip(s, { ship: targetShip, level: 5, x: 11, y: 10, team: 'DEFENSE' });
      const hunter = s.units[0]!;
      const foe = s.units[1]!;
      foe.hp = 10_000;
      foe.maxHp = 10_000;
      foe.hitDamage = 0;
      const baseHit = hunter.hitDamage;
      for (let t = 0; t < 40 && foe.hp === 10_000; t++) stepSiege(s);
      return (10_000 - foe.hp) / baseHit;
    };
    expect(firstHitLoss('SNIPER')).toBeCloseTo(2.5, 6);
    expect(firstHitLoss('SHIELD')).toBeCloseTo(1.0, 6);

    const bldSiege = createSiege({ layout: [B('cc', 'COMMAND_CENTER', 5, 12, 9)], seed: 1 });
    deployShip(bldSiege, { ship: 'HUNTER', level: 1, x: 11, y: 10, team: 'ATTACK' });
    const hunterB = bldSiege.units[0]!;
    const cc = bldSiege.buildings[0]!;
    const ccStart = cc.hp;
    for (let t = 0; t < 40 && cc.hp === ccStart; t++) stepSiege(bldSiege);
    expect((ccStart - cc.hp) / hunterB.hitDamage).toBeCloseTo(0.3, 6);

    const wallSiege = createSiege({
      layout: [
        B('cc', 'COMMAND_CENTER', 5, 16, 9),
        { id: 'w1', kind: 'WALL', type: 'ENERGY_WALL', level: 5, x: 12, y: 10 },
      ],
      seed: 1,
    });
    deployShip(wallSiege, { ship: 'HUNTER', level: 1, x: 11, y: 10.5, team: 'ATTACK' });
    const hunterW = wallSiege.units[0]!;
    hunterW.target = { kind: 'WALL', idx: 10 * 42 + 12 };
    const tile = 10 * 42 + 12;
    const wallStart = wallSiege.walls[tile]!;
    for (let t = 0; t < 40 && wallSiege.walls[tile] === wallStart; t++) stepSiege(wallSiege);
    expect((wallStart - wallSiege.walls[tile]!) / hunterW.hitDamage).toBeCloseTo(0.3, 6);
  });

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

  it('LANCER has range 5 and deals ×2.5 vs HEAVY/GUARDIAN/defenses and ×0.6 vs LIGHT', () => {
    expect(shipProfile('LANCER', 1).range).toBe(5);

    const hitRatio = (targetShip: 'SHIELD' | 'GUARDIAN' | 'SNIPER') => {
      const s = createSiege({ layout: [], seed: 1, openSpace: true });
      deployShip(s, { ship: 'LANCER', level: 1, x: 10, y: 10, team: 'ATTACK' });
      deployShip(s, { ship: targetShip, level: 1, x: 14.8, y: 10, team: 'DEFENSE' });
      const lancer = s.units[0]!;
      const foe = s.units[1]!;
      foe.hp = 10_000;
      foe.maxHp = 10_000;
      foe.hitDamage = 0;
      for (let t = 0; t < 60 && foe.hp === 10_000; t++) stepSiege(s);
      return (10_000 - foe.hp) / lancer.hitDamage;
    };
    expect(hitRatio('SHIELD')).toBeCloseTo(2.5, 6);
    expect(hitRatio('GUARDIAN')).toBeCloseTo(2.5, 6);
    expect(hitRatio('SNIPER')).toBeCloseTo(0.6, 6);

    const defSiege = createSiege({ layout: [B('b1', 'BASTION', 5, 15, 9)], seed: 1 });
    deployShip(defSiege, { ship: 'LANCER', level: 1, x: 11, y: 10.5, team: 'ATTACK' });
    const lancer = defSiege.units[0]!;
    const bastion = defSiege.buildings[0]!;
    bastion.hp = 10_000;
    bastion.maxHp = 10_000;
    bastion.locked = 200;
    for (let t = 0; t < 60 && bastion.hp === 10_000; t++) stepSiege(defSiege);
    expect((10_000 - bastion.hp) / lancer.hitDamage).toBeCloseTo(2.5, 6);
  });

  it('GUARDIAN aura reduces ally damage by 35% within 2.5 tiles, does not stack, and does not cover Guardians', () => {
    expect(GUARDIAN_AURA.radius).toBe(2.5);
    expect(GUARDIAN_AURA.damageReduction).toBe(0.35);

    const s = createSiege({ layout: [], seed: 3, openSpace: true });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 10, y: 10, team: 'ATTACK' });
    deployShip(s, { ship: 'SNIPER', level: 1, x: 12, y: 10, team: 'ATTACK' }); // dist 2.0 <= 2.5
    deployShip(s, { ship: 'SNIPER', level: 1, x: 13, y: 10, team: 'ATTACK' }); // dist 3.0 > 2.5
    expect(guardianAuraMult(s, s.units[1]!)).toBeCloseTo(0.65, 6);
    expect(guardianAuraMult(s, s.units[2]!)).toBe(1);
    expect(guardianAuraMult(s, s.units[0]!)).toBe(1);

    // Second Guardian nearby does not stack.
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 11.5, y: 10, team: 'ATTACK' });
    expect(guardianAuraMult(s, s.units[1]!)).toBeCloseTo(0.65, 6);
    expect(guardianAuraMult(s, s.units[0]!)).toBe(1);

    // Verify actual damage reduction from an enemy hit.
    deployShip(s, { ship: 'SHIELD', level: 1, x: 12.5, y: 10, team: 'DEFENSE' });
    const ally = s.units[1]!;
    const attacker = s.units[4]!;
    ally.hp = 10_000;
    ally.maxHp = 10_000;
    for (const u of s.units) if (u !== attacker) u.hitDamage = 0;
    for (let t = 0; t < 60 && ally.hp === 10_000; t++) stepSiege(s);
    expect((10_000 - ally.hp) / attacker.hitDamage).toBeCloseTo(0.65, 6);

    // Dead Guardian stops giving aura.
    s.units[0]!.alive = false;
    s.units[3]!.alive = false;
    expect(guardianAuraMult(s, ally)).toBe(1);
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
