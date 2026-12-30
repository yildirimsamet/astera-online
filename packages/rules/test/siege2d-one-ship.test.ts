import { describe, expect, it } from 'vitest';
import { shipMaxHp } from '../src/base2d/army.js';
import { SHIPS, SHIP_TYPES, shipLevelStats, type ShipType } from '../src/base2d/ships.js';
import { levelsOf } from '../src/base2d/settle.js';
import * as siege from '../src/siege2d/index.js';
import {
  ARMOR_FLOOR, BARRIER, FIELD_ROLE, SIEGE_PACE, armourAt, armourDealt, attackTicksOf, SIEGE_REACH, STEALTH_SECONDS, bodiesOf, createField, createSiege, deployShip, formationPlaces, levelMult,
  shipProfile, stepSiege, type FleetShip, type SiegeLayoutItem, type SiegeState,
} from '../src/siege2d/index.js';
import { untilHit } from './fixtures/landed.js';

/**
 * FAZ 5, ONE SHIP (docs/kusatma-tek-olcek-faz5-plani-2026-12-16.md G1, G3; owner 2026-12-16: "bir gemi neyse o olsun.
 * Meydan'da farklı, üs savaşında farklı davranmasın"). A ship's hit points, blow, reload and level growth are the
 * field's in the siege too; the siege only shrinks reach and pace by one stated factor each.
 */
const levels = (ship: ShipType): number[] => [1, SHIPS[ship].maxLevel];

function fieldBody(ship: ShipType, level: number) {
  const fleet: FleetShip[] = [{ ship, level, hpLost: 0 }];
  const f = createField({ seed: 1, attack: { fleet, places: formationPlaces(fleet, 'STANDARD', 'ATTACK') }, defence: { fleet: [], formation: 'STANDARD' } });
  return f.ships.find((u) => u.team === 'ATTACK')!;
}
function siegeBody(ship: ShipType, level: number) {
  const s = createSiege({ layout: [], seed: 1 });
  deployShip(s, { ship, level, x: 1, y: 1 });
  return s.units[0]!;
}

describe('one ship in both battles (G1)', () => {
  for (const ship of SHIP_TYPES) {
    for (const level of levels(ship)) {
      it(`${ship} level ${level}: the siege body is the field body`, () => {
        const f = fieldBody(ship, level), s = siegeBody(ship, level);
        expect(s.maxHp).toBeCloseTo(f.maxHp, 9);
        expect(Math.abs(s.hitDamage)).toBeCloseTo(f.hitDamage || f.heal, 9);
        expect(s.attackTicks).toBe(f.attackTicks);
        expect(s.healer).toBe(f.heal > 0);
        expect(s.armor).toBe(f.armor);
      });
    }
  }

  it('level growth is the field\'s one step, not the CoC archetype\'s', () => {
    for (const ship of SHIP_TYPES) {
      const top = SHIPS[ship].maxLevel;
      expect(shipLevelStats(ship, top).hp).toBeCloseTo(FIELD_ROLE[ship].hp * levelMult(top), 9);
      expect(shipMaxHp(ship, 1)).toBeCloseTo(FIELD_ROLE[ship].hp, 9);
    }
  });

  it('a ship carries no siege-only combat numbers', () => {
    for (const ship of SHIP_TYPES) expect(Object.hasOwn(SHIPS[ship], 'combat')).toBe(false);
  });

  it('the card shows the one profile: whole-ship hp and damage per second', () => {
    for (const ship of SHIP_TYPES) {
      const r = FIELD_ROLE[ship], p = shipProfile(ship, 2), n = bodiesOf(ship), m = levelMult(2);
      expect(p.hp).toBeCloseTo(r.hp * m * n, 9);
      const seconds = attackTicksOf(ship) / 30;
      expect(p.dps).toBeCloseTo(Math.max(0, r.blow) * m * n / seconds, 9);
      expect(p.heal).toBeCloseTo(Math.max(0, -r.blow) * m * n / seconds, 9);
      expect(p.range).toBeCloseTo(r.range * SIEGE_REACH, 9);
      expect(p.speed).toBeCloseTo(r.speed * SIEGE_PACE, 9);
    }
  });

  it('an Assassin hides as long in the siege as on the field', () => {
    expect(siegeBody('ASSASSIN', 1).stealth).toBe(STEALTH_SECONDS * 30);
    expect(fieldBody('ASSASSIN', 1).stealth).toBe(STEALTH_SECONDS * 30);
  });
});

/** Owner 2026-12-22: armour and the Shredder's armour break grow with the ship's level, so a counter holds at every level. */
describe('armour grows with the level', () => {
  const each = (ship: ShipType): number[] => Array.from({ length: SHIPS[ship].maxLevel }, (_, i) => i + 1);

  it('by the one level step, in whole points, on the field, in the siege and on the card', () => {
    expect(each('BULWARK').map((l) => fieldBody('BULWARK', l).armor)).toEqual([9, 10, 10, 11, 12]);
    expect(each('GUARDIAN').map((l) => fieldBody('GUARDIAN', l).armor)).toEqual([7, 8, 8, 9]);
    for (const ship of SHIP_TYPES) for (const l of each(ship)) {
      expect(siegeBody(ship, l).armor, `${ship} L${String(l)}`).toBe(fieldBody(ship, l).armor);
      expect(shipProfile(ship, l).armor, `${ship} L${String(l)}`).toBe(fieldBody(ship, l).armor);
    }
  });

  it('a lightly armoured ship stays light at every level (the Hunter\'s prey, no armour line on its card)', () => {
    for (const ship of SHIP_TYPES) if (FIELD_ROLE[ship].armor <= 1) for (const l of each(ship)) expect(fieldBody(ship, l).armor, ship).toBe(FIELD_ROLE[ship].armor);
  });

  it('a Swarm leaves a quarter of its blow at most on a Bulwark of its own level, at every level', () => {
    // 11.5 a blow (v4.2.1) against whole points of armour: 22, 20, 25, 23 and 21 %; with armour that stood still, 41 % at level 5.
    for (const l of each('SWARM')) {
      const blow = fieldBody('SWARM', l).hitDamage;
      expect(armourDealt(blow, armourAt('BULWARK', l)) / blow, `L${String(l)}`).toBeLessThan(0.26);
    }
  });

  it('a Shredder strips the whole armour of a Bulwark of its own level, at every level', () => {
    for (const l of each('SHREDDER')) expect(fieldBody('SHREDDER', l).shredAmount, `L${String(l)}`).toBe(fieldBody('BULWARK', l).armor);
  });
});

describe('reach and pace: one factor each (G3)', () => {
  it('every ship\'s siege reach and pace is its field reach and pace times the factor', () => {
    for (const ship of SHIP_TYPES) {
      const s = siegeBody(ship, 1);
      expect(s.range).toBeCloseTo(FIELD_ROLE[ship].range * SIEGE_REACH, 9);
      expect(s.speed).toBeCloseTo(FIELD_ROLE[ship].speed * SIEGE_PACE, 9);
    }
  });

  it('the three bands stay in order, and the long band stays inside the shortest long gun (Bastion, 9 tiles)', () => {
    const reach = (ship: ShipType): number => siegeBody(ship, 1).range;
    expect(reach('SWARM')).toBeLessThan(reach('REPAIR'));
    expect(reach('REPAIR')).toBeLessThan(reach('SNIPER'));
    for (const ship of SHIP_TYPES) expect(reach(ship)).toBeLessThan(9);
  });
});

/** Faz 5 step 5.2 (G2): the field's armour, barrier and mender's fatigue at a base too; no hidden multiplier left. */
describe('the field rules at a base (G2)', () => {
  const B = (id: string, type: 'BASTION' | 'ALLOY_STORAGE', x: number, y: number): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level: 1, x, y });
  const still = (s: SiegeState): void => { for (const u of s.units) { u.speed = 0; u.hitDamage = u.healer ? u.hitDamage : 0; } };
  const blow = levelsOf('BASTION')[0]!.dps! * 0.8;

  it('the siege has no class multiplier and no invisible aura', () => {
    for (const name of ['DAMAGE_VS', 'damageVs', 'GUARDIAN_AURA', 'guardianAuraMult', 'hurtUnitWithAura']) expect(Object.hasOwn(siege, name), name).toBe(false);
  });

  it('a gun\'s shot meets flat armour with the 20 % floor, as on the field', () => {
    for (const ship of ['BULWARK', 'SWARM', 'GUARDIAN'] as const) {
      const s = createSiege({ layout: [B('c', 'BASTION', 20, 20)], seed: 1 });
      deployShip(s, { ship, level: 1, x: 21.5, y: 29.5 });
      still(s);
      for (const u of s.units) Object.assign(u, { barrier: 0, barrierMax: 0 }); // the hull's armour, not the Guardian's dome
      untilHit(s);
      const hit = s.units.find((u) => u.hp < u.maxHp)!;
      expect(hit.maxHp - hit.hp, ship).toBeCloseTo(Math.max(blow * ARMOR_FLOOR, blow - FIELD_ROLE[ship].armor), 9);
    }
  });

  it('a Shield facing the gun takes its shot on the barrier; from behind it hits the hull', () => {
    const front = createSiege({ layout: [B('c', 'BASTION', 20, 20)], seed: 1 });
    deployShip(front, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });
    still(front);
    const w = front.units[0]!;
    w.face = -Math.PI / 2; // nose to the gun (north, y falls)
    untilHit(front);
    expect(w.hp).toBe(w.maxHp);
    expect(w.barrierMax - w.barrier).toBeCloseTo(blow, 9);
    const back = createSiege({ layout: [B('c', 'BASTION', 20, 20)], seed: 1 });
    deployShip(back, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });
    still(back);
    back.units[0]!.face = Math.PI / 2; // nose away
    back.units[0]!.turnRate = 0;
    untilHit(back);
    expect(back.units[0]!.barrier).toBe(back.units[0]!.barrierMax);
    expect(back.units[0]!.hp).toBeLessThan(back.units[0]!.maxHp);
  });

  it('a Shield in the gun\'s line covers the ship behind it, as on the field', () => {
    const s = createSiege({ layout: [B('c', 'BASTION', 20, 20)], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 25.5 });
    deployShip(s, { ship: 'SNIPER', level: 1, x: 21.5, y: 29.5 });
    still(s);
    const [w, back] = [s.units[0]!, s.units[1]!];
    w.face = -Math.PI / 2; w.turnRate = 0;
    s.buildings[0]!.targetIdx = back.idx;
    untilHit(s);
    expect(back.hp).toBe(back.maxHp);
    expect(w.barrier).toBeLessThan(w.barrierMax);
  });

  it('a broken barrier is down for its overload, then comes back at half, as on the field', () => {
    const s = createSiege({ layout: [B('c', 'BASTION', 20, 20)], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });
    still(s);
    const w = s.units[0]!;
    w.face = -Math.PI / 2; w.turnRate = 0;
    w.barrier = 1;
    untilHit(s);
    expect(w.barrier).toBe(0);
    expect(w.down).toBe(Math.round(BARRIER.downSeconds * 30));
    w.hp = w.maxHp * 100; w.maxHp = w.hp; // keep it alive through the overload
    for (let i = 0; i < Math.round(BARRIER.downSeconds * 30); i++) stepSiege(s);
    expect(w.down).toBe(0);
    expect(w.barrier).toBeCloseTo(w.barrierMax * BARRIER.raised, 0);
  });

  it('a Repair ship tells what its last mend put back, ship by ship: tired, and never more than was missing', () => {
    const s = createSiege({ layout: [{ id: 'st', kind: 'BUILDING', type: 'ALLOY_STORAGE', level: 1, x: 36, y: 36 }], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 5.5, y: 5.5, hpLost: 5 });
    deployShip(s, { ship: 'BULWARK', level: 1, x: 5.9, y: 5.5, hpLost: 300 });
    deployShip(s, { ship: 'REPAIR', level: 1, x: 5.5, y: 8 });
    for (const u of s.units) { u.speed = 0; u.hitDamage = Math.min(u.hitDamage, 0); }
    s.firstDropTick = 0;
    s.tick = 100 * 30;
    const [shield, bulwark, mender] = [s.units[0]!, s.units[1]!, s.units[2]!];
    expect(mender.mends).toEqual([]);
    const was = [shield.hp, bulwark.hp];
    while (mender.cooldown === 0) stepSiege(s);
    expect([...mender.mends].sort((p, q) => p.to - q.to)).toEqual([
      { to: shield.idx, amount: shield.hp - was[0]! }, { to: bulwark.idx, amount: bulwark.hp - was[1]! },
    ]);
    expect(shield.hp - was[0]!).toBeCloseTo(5, 9);
    expect(bulwark.hp - was[1]!).toBeCloseTo(-mender.hitDamage * 0.35, 6);
  });
  it('a Repair ship tires as on the field: after the charge its mend falls to 35 % by 100 s of the siege', () => {
    const mend = (secondsIn: number): number => {
      const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 30, 30)], seed: 1 });
      deployShip(s, { ship: 'SHIELD', level: 1, x: 5.5, y: 5.5, hpLost: 200 });
      deployShip(s, { ship: 'REPAIR', level: 1, x: 5.5, y: 8.5 });
      still(s);
      s.firstDropTick = -secondsIn * 30;
      const before = s.units[0]!.hp;
      stepSiege(s);
      return s.units[0]!.hp - before;
    };
    expect(mend(0)).toBeCloseTo(-FIELD_ROLE.REPAIR.blow, 9);
    expect(mend(100) / mend(0)).toBeCloseTo(0.35, 9);
  });
});
