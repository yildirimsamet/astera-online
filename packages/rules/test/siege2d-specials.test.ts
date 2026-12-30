import { describe, expect, it } from 'vitest';
import type { BaseBuildingType } from '../src/base2d/grid.js';
import { levelsOf } from '../src/base2d/index.js';
import { FIRST_STRIKE, PULSE, STEALTH_SECONDS, WELL, createSiege, deployShip, queueDrops, stepSiege, wallAt, type SiegeLayoutItem, type SiegeState } from '../src/siege2d/index.js';
import { untilHit } from './fixtures/landed.js';

/**
 * v2 STEP 2.10 (plan §3.5 "Üs & Duvar Özel Rolü", on top of the CoC archetypes): the Swarm slips
 * over walls; the Bomber hits walls ×4 and the EMP ×3; the Repair ship heals instead of
 * fighting; the Assassin is unseen until its first blow (the Thorn sees it); an EMP blow locks
 * the guns round its mark; a Vortex blow makes them fire half as often (Faz 5: the field's verbs and
 * numbers, roles.ts). A battle with only Repair ships left is over.
 */
const B = (id: string, type: BaseBuildingType, x: number, y: number, level = 1): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level, x, y });
const W = (x: number, y: number, level = 1): SiegeLayoutItem => ({ id: `w${String(x)}_${String(y)}`, kind: 'WALL', type: 'ENERGY_WALL', level, x, y });
const run = (s: SiegeState, n: number): void => { for (let i = 0; i < n && !s.finished; i++) stepSiege(s); };
const ring = (): SiegeLayoutItem[] => {
  const out: SiegeLayoutItem[] = [B('st', 'ALLOY_STORAGE', 20, 20)];
  for (let i = 19; i <= 23; i++) out.push(W(i, 19), W(i, 23));
  for (let i = 20; i <= 22; i++) out.push(W(19, i), W(23, i));
  return out;
};

/** A bare hull: this test is about the gun, trap or capsule, not the ship's armour or barrier (siege2d-one-ship). */
const bare = (s: SiegeState): void => { for (const u of s.units) Object.assign(u, { armor: 0, barrier: 0, barrierMax: 0 }); };

describe('siege2d ship specials', () => {
  it('the Swarm slips over walls', () => {
    const s = createSiege({ layout: ring(), seed: 1 });
    deployShip(s, { ship: 'SWARM', level: 1, x: 21.5, y: 30.5 });
    run(s, 40 * 30);
    expect(s.buildings[0]!.alive).toBe(false);
    expect(s.walls.every((hp, i) => hp === s.wallMaxHp[i])).toBe(true);
  });

  it('the Bomber hits a wall four times as hard, the EMP three times', () => {
    // A wide level-5 ring so the Bomber's 3-tile reach cannot touch the store over it.
    const full = levelsOf('ENERGY_WALL')[4]!.hp!;
    const wide: SiegeLayoutItem[] = [B('st', 'ALLOY_STORAGE', 20, 20)];
    for (let i = 16; i <= 26; i++) wide.push(W(i, 16, 5), W(i, 26, 5));
    for (let i = 17; i <= 25; i++) wide.push(W(16, i, 5), W(26, i, 5));
    for (const [ship, mult] of [['BOMBER', 4], ['EMP', 3]] as const) {
      const s = createSiege({ layout: wide, seed: 1 });
      deployShip(s, { ship, level: 1, x: 21.5, y: 31.5 });
      const u = s.units[0]!;
      for (let i = 0; i < 600 && wallAt(s, 21, 26) === full; i++) stepSiege(s);
      expect(u.target?.kind, ship).toBe('WALL');
      expect(full - wallAt(s, 21, 26), ship).toBeCloseTo(mult * u.hitDamage, 9);
    }
  });

  it('the Repair ship heals hurt ships near it and never strikes', () => {
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 30, 30)], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 5.5, y: 5.5, hpLost: 100 });
    deployShip(s, { ship: 'REPAIR', level: 1, x: 5.5, y: 8.5 });
    stepSiege(s);
    const [ward, mender] = [s.units[0]!, s.units[1]!];
    expect(ward.hp).toBeCloseTo(ward.maxHp - 100 - mender.hitDamage, 9);
    run(s, 30 * 30);
    expect(ward.hp).toBe(ward.maxHp);
    expect(s.buildings[0]!.hp).toBeLessThan(s.buildings[0]!.maxHp);
  });

  /** Owner 2026-12-09 (N5): its ward whole, it went to the first hurt ship in the list, however far. */
  it('the Repair ship, its ward whole, goes to the nearest hurt ship, not the first one listed', () => {
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 30, 30)], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 5.5, y: 5.5 });
    deployShip(s, { ship: 'REPAIR', level: 1, x: 5.5, y: 8.5 });
    stepSiege(s);
    expect(s.units[1]!.target).toEqual({ kind: 'UNIT', idx: 0 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 34.5, y: 4.5, hpLost: 100 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 8.5, y: 8.5, hpLost: 100 });
    stepSiege(s);
    expect(s.units[1]!.target).toEqual({ kind: 'UNIT', idx: 3 });
  });

  it('a battle with only Repair ships left is over', () => {
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 30, 30)], seed: 1 });
    queueDrops(s, [{ tick: 0, ship: 'REPAIR', level: 1, hpLost: 0, x: 2, y: 2 }]);
    run(s, 10);
    expect(s.finished).toBe(true);
  });

  it('the Assassin is unseen until its first blow, which lands 1.75 times, as on the field; the Thorn sees it', () => {
    const s = createSiege({ layout: [B('c', 'BASTION', 20, 20), B('st', 'ALLOY_STORAGE', 2, 30)], seed: 1 });
    deployShip(s, { ship: 'ASSASSIN', level: 1, x: 21.5, y: 29.5 });
    const a = s.units[0]!, gun = s.buildings[0]!;
    expect(a.stealth).toBe(STEALTH_SECONDS * 30);
    let t = 0, unseen = true;
    while (!s.events.some((e) => e.kind === 'SHOT') && t++ < 600) { unseen &&= a.hp === a.maxHp; stepSiege(s); }
    while (gun.hp === gun.maxHp && t++ < 600) stepSiege(s);
    expect(unseen).toBe(true);
    expect(gun.maxHp - gun.hp).toBeCloseTo(a.hitDamage * FIRST_STRIKE, 6);
    stepSiege(s); // the guns see it from the tick after its blow has landed
    expect(a.stealth).toBe(0);
    run(s, 4 * 30);
    expect(a.hp).toBeLessThan(a.maxHp);
    const th = createSiege({ layout: [B('th', 'THORN', 20, 20, 1), B('st', 'ALLOY_STORAGE', 2, 30)], seed: 1 });
    deployShip(th, { ship: 'ASSASSIN', level: 1, x: 21.5, y: 27.5 });
    untilHit(th);
    expect(th.units[0]!.hp).toBeLessThan(th.units[0]!.maxHp);
  });

  it('an EMP blow locks the guns round its mark for the pulse, as on the field', () => {
    const s = createSiege({ layout: [B('c', 'BASTION', 20, 20), B('m', 'MORTAR', 23, 20), B('far', 'BASTION', 30, 20)], seed: 1 });
    deployShip(s, { ship: 'EMP', level: 1, x: 21.5, y: 27.5 });
    let t = 0;
    while (s.buildings.every((b) => b.locked === 0) && t++ < 600) stepSiege(s);
    expect(s.buildings.map((b) => b.locked > 0)).toEqual([true, true, false]);
    expect(Math.max(...s.buildings.map((b) => b.locked))).toBe(PULSE.ticks); // the pulse goes off as the round lands, after the guns' turn
    const shooter = createSiege({ layout: [B('c', 'BASTION', 20, 20)], seed: 1 });
    shooter.buildings[0]!.locked = 60;
    deployShip(shooter, { ship: 'SHIELD', level: 1, x: 21.5, y: 27.5 });
    run(shooter, 59);
    expect(shooter.units[0]!.hp).toBe(shooter.units[0]!.maxHp);
  });

  it('a Vortex blow makes the guns round its mark fire half as often for the well, as on the field', () => {
    const shots = (slowed: boolean): number => {
      const s = createSiege({ layout: [B('c', 'BASTION', 20, 20)], seed: 1 });
      if (slowed) s.buildings[0]!.slowed = 90;
      deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });
      bare(s);
      const u = s.units[0]!;
      run(s, 90);
      return Math.round((u.maxHp - u.hp) / (levelsOf('BASTION')[0]!.dps! * 0.8));
    };
    expect(shots(false)).toBe(4);
    expect(shots(true)).toBe(2);
    const v = createSiege({ layout: [B('c', 'BASTION', 20, 20)], seed: 1 });
    deployShip(v, { ship: 'VORTEX', level: 1, x: 21.5, y: 27.5 });
    for (let i = 0; i < 300 && v.buildings[0]!.slowed === 0; i++) stepSiege(v);
    expect(v.buildings[0]!.slowed).toBe(WELL.ticks); // the well opens as the round lands, after the gun's turn
  });
});
