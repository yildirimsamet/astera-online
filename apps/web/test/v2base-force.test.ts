import { describe, expect, it } from 'vitest';
import { createSiege, sampleKm5Base, shipProfile, type SiegeState } from '@astera/rules/siege2d';
import { ForceMeter, forceLeft } from '../src/v2base/siegeView.js';

/**
 * WHO IS WINNING (owner 2026-12-05): what each side still has to fight with, from the siege as it stands.
 */
const fresh = (): SiegeState => createSiege({ layout: sampleKm5Base(), seed: 3 });
const unit = (over: Partial<SiegeState['units'][number]>): SiegeState['units'][number] => ({
  idx: 0, team: 'ATTACK', ship: 'SWARM', level: 1, drop: 0, x: 10, y: 10, hp: 10, maxHp: 10, alive: true, speed: 1, range: 1,
  attackTicks: 30, hitDamage: 1, splash: 0, jumper: false, prefersDefense: false, prefersShips: false, escort: false, wallMult: 1, healer: false, stealth: 0, blowEffect: null,
  cooldown: 0, target: null, homeIdx: -1, lastFieldTile: -1, laneX: 0, laneY: 0, pace: 1, stand: 1, aim: 0, placedFor: -1, closing: false, struck: false, armor: 0, face: 0, turnRate: 6, barrier: 0, barrierMax: 0, down: 0, calm: 0, placeX: Number.NaN, placeY: Number.NaN, wayX: Number.NaN, wayY: Number.NaN, wayFor: -1, dropX: 0, dropY: 0, dropTick: 0, deathBlast: 0, order: -1, ...over,
});

describe('what each side has left', () => {
  it('a full reserve is our hit points; dropping a ship moves its hit points from the reserve to the field', () => {
    const reserve = [{ ship: 'SNIPER' as const, left: 3, level: 1 }];
    const hp = shipProfile('SNIPER', 1).hp;
    const s = fresh();
    expect(forceLeft(s, reserve).ours).toBe(3 * hp);
    s.units.push(unit({ ship: 'SNIPER', hp, maxHp: hp }));
    expect(forceLeft(s, [{ ship: 'SNIPER', left: 2, level: 1 }]).ours).toBe(3 * hp);
  });

  it('no siege yet: only the reserve counts, the defence has nothing to show', () => {
    expect(forceLeft(null, [{ ship: 'SNIPER', left: 2, level: 1 }])).toEqual({ ours: 2 * shipProfile('SNIPER', 1).hp, theirs: 0 });
  });

  it('a defence building halves its share when it loses half; a building that is not a defence never counts', () => {
    const s = fresh();
    const defence = s.buildings.find((b) => b.isDefense)!;
    const plain = s.buildings.find((b) => !b.isDefense)!;
    const before = forceLeft(s, []).theirs;
    plain.hp = 1;
    expect(forceLeft(s, []).theirs).toBe(before);
    const share = defence.hp;
    defence.hp = share / 2;
    expect(forceLeft(s, []).theirs).toBeCloseTo(before - share / 2, 6);
    defence.alive = false;
    expect(forceLeft(s, []).theirs).toBeCloseTo(before - share, 6);
  });

  it('a dead unit counts nothing, and the defence\'s own ships count for the defence', () => {
    const s = fresh();
    const base = forceLeft(s, []);
    s.units.push(unit({ idx: 0, hp: 40 }), unit({ idx: 1, team: 'DEFENSE', hp: 25 }), unit({ idx: 2, hp: 99, alive: false }), unit({ idx: 3, team: 'DEFENSE', hp: 77, alive: false }));
    expect(forceLeft(s, [])).toEqual({ ours: base.ours + 40, theirs: base.theirs + 25 });
  });

  it('a garrison still inside its hangar counts for the defence', () => {
    const s = fresh();
    const base = forceLeft(s, []).theirs;
    s.garrisons.push({ buildingIdx: 0, ships: [{ ship: 'SNIPER', level: 1, hpLost: 0 }, { ship: 'SNIPER', level: 1, hpLost: 0 }], alarmed: true, launched: 1, nextTick: 0, drops: [4, -1] });
    expect(forceLeft(s, []).theirs).toBe(base + shipProfile('SNIPER', 1).hp);
  });
});

describe('the meter', () => {
  it('starts both sides at full, then reads each as a share of the most it has seen', () => {
    const m = new ForceMeter();
    expect(m.observe({ ours: 100, theirs: 200 })).toEqual({ ours: 1, theirs: 1 });
    expect(m.observe({ ours: 50, theirs: 100 })).toEqual({ ours: 0.5, theirs: 0.5 });
  });

  it('a later bigger figure raises that side\'s full mark', () => {
    const m = new ForceMeter();
    m.observe({ ours: 100, theirs: 100 });
    expect(m.observe({ ours: 100, theirs: 200 })).toEqual({ ours: 1, theirs: 1 });
    expect(m.observe({ ours: 100, theirs: 100 })).toEqual({ ours: 1, theirs: 0.5 });
  });

  it('a side that never had anything reads full, not empty or broken', () => {
    expect(new ForceMeter().observe({ ours: 0, theirs: 10 })).toEqual({ ours: 1, theirs: 1 });
  });
});
