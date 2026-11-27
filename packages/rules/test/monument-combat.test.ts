import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  RESEARCH_TECH,
  activeBattleFleet,
  createBattleRecording,
  fleetCount,
  fleetEntries,
  fleetValue,
  monumentBattleControl,
  mulberry32,
  resolveBattle,
  resolveMonumentCombat,
  type DefenderStack,
  type Fleet,
  type HpDamageLots,
  type JointAttackerStack,
  type Rng,
  type TechLevels,
} from '../src/index.js';
import { LIVE_MOBILE_HULLS } from './fixtures/liveLine.js';

const flat = (): Rng => () => 0.5;
const attacker = (fleet: Fleet, id = 'attacker', damage?: HpDamageLots, tech: TechLevels = {}): JointAttackerStack => ({
  contributionId: id, playerId: id, fleet, tech: { tech }, ...(damage ? { damage } : {}),
});
const defender = (fleet: Fleet, id = 'defender', damage?: HpDamageLots, tech: TechLevels = {}): DefenderStack => ({
  stackId: id, playerId: id, fleet, tech: { tech }, ...(damage ? { damage } : {}),
});
const compact = (fleet: Fleet): Fleet => Object.fromEntries(fleetEntries(fleet));

describe('monument capture condition', () => {
  it('takes control from cargo-only defence only when a combat attacker survives', () => {
    expect(monumentBattleControl({ DART: 1, COURIER: 2 }, {})).toBe('ATTACKER');
    expect(monumentBattleControl({ COURIER: 2 }, {})).toBe('EMPTY');
    expect(monumentBattleControl({}, {})).toBe('EMPTY');
    expect(monumentBattleControl({ DART: 100 }, { COURIER: 1 })).toBe('ATTACKER');
    expect(monumentBattleControl({ COURIER: 1 }, { ARGOSY: 1 })).toBe('DEFENDER');
    expect(monumentBattleControl({ DART: 1 }, { CORSAIR: 1, ARGOSY: 1 })).toBe('DEFENDER');
    expect(monumentBattleControl({}, { DART: 1 })).toBe('DEFENDER');
  });

  it('displaces surviving cargo after the last defending warship leaves without counting it as destroyed', () => {
    const result = resolveMonumentCombat([attacker({ CORSAIR: 3 })], [defender({ CORSAIR: 1, ATLAS: 1 })], flat(), true);
    expect(result.control).toBe('ATTACKER');
    // Dead or retreated (combat v3), the Corsair no longer holds the field.
    expect((result.defenderLosses.CORSAIR ?? 0) + (result.defenderRetreated?.CORSAIR ?? 0)).toBe(1);
    expect((result.defenderSurvivors.ATLAS ?? 0) + (result.defenderLosses.ATLAS ?? 0)).toBe(1);
    expect(result.defenderLossValue).toBe(fleetValue(result.defenderLosses));
  });

  it('cannot displace cargo with a surviving warship that arrived unable to fight', () => {
    const result = resolveMonumentCombat([
      attacker({ CORSAIR: 1, ARGOSY: 1 }, 'a', [{ hull: 'CORSAIR', count: 1, damageBp: 9500 }]),
    ], [defender({ ARGOSY: 1 })], flat(), true);
    expect(result.control).toBe('DEFENDER');
  });

  it('keeps cargo-only control after a repelled attack', () => {
    const result = resolveMonumentCombat([attacker({ COURIER: 1 })], [defender({ COURIER: 1 })], flat());
    expect(result.control).toBe('DEFENDER');
    expect(result.defenderSurvivors.COURIER).toBe(1);
  });

  it('keeps the defender when both sides lose their warships and retain only cargo', () => {
    const damage = [{ hull: 'PIKE' as const, count: 1, damageBp: 9400 }];
    let checked = 0;
    for (let seed = 0; seed < 64; seed++) {
      const result = resolveMonumentCombat([attacker({ PIKE: 1, COURIER: 1 }, 'a', damage)],
        [defender({ PIKE: 1, ARGOSY: 1 }, 'd', damage)], mulberry32(seed), true);
      // Lost to fire or retreated (combat v3): either way no warship holds the field.
      if (activeBattleFleet(result.attackerSurvivors, result.attackerRetreated).PIKE
        || activeBattleFleet(result.defenderSurvivors, result.defenderRetreated).PIKE) continue;
      checked++;
      expect(result.attackerSurvivors.COURIER).toBe(1);
      expect(result.defenderSurvivors.ARGOSY).toBe(1);
      expect(result.control).toBe('DEFENDER');
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('handles an empty monument without allowing a cargo-only capture', () => {
    expect(resolveMonumentCombat([attacker({ DART: 1 })], [], flat()).control).toBe('ATTACKER');
    expect(resolveMonumentCombat([attacker({ COURIER: 1 })], [], flat()).control).toBe('EMPTY');
  });

  it('does not declare a capture on simultaneous destruction', () => {
    let checked = 0;
    for (let seed = 0; seed < 64; seed++) {
      const result = resolveMonumentCombat(
        [attacker({ PIKE: 1 }, 'a', [{ hull: 'PIKE', count: 1, damageBp: 9999 }])],
        [defender({ PIKE: 1 }, 'd', [{ hull: 'PIKE', count: 1, damageBp: 9999 }])], mulberry32(seed),
      );
      if (fleetCount(result.attackerSurvivors) + fleetCount(result.defenderSurvivors) > 0) continue;
      checked++;
      expect(result.control).toBe('EMPTY');
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('monument battle carries every owner’s HP damage', () => {
  it('honors the lone defender’s damaged hull rather than treating it as a home host', () => {
    const a = [attacker({ DART: 20 })];
    const whole = createBattleRecording(), hurt = createBattleRecording();
    const healthy = resolveMonumentCombat(a, [defender({ DART: 10 })], flat(), false, whole);
    const wounded = resolveMonumentCombat(a, [defender({ DART: 10 }, 'd', [{ hull: 'DART', count: 5, damageBp: 9500 }])], flat(), false, hurt);
    const entered = (r: typeof hurt) => r.ships.filter(ship => ship.side === 'DEFENCE').map(ship => ship.hp / ship.maxHp).sort((x, y) => x - y);
    expect(entered(whole)).toEqual(Array(10).fill(1));
    entered(hurt).forEach((share, i) => { expect(share).toBeCloseTo(i < 5 ? 0.05 : 1, 9); });
    // The wounded five fight as wounded: each is lost or leaves through the retreat window.
    const hurtShips = hurt.ships.filter(ship => ship.side === 'DEFENCE' && ship.hp < ship.maxHp).map(ship => ship.id);
    const standing = hurt.rounds.at(-1)!.after.filter(ship => hurtShips.includes(ship.id) && ship.hp > 0);
    expect(standing.length).toBeLessThanOrEqual(wounded.defenderRetreated?.DART ?? 0);
    expect(healthy.control).toBe('ATTACKER');
    expect(wounded.control).toBe('ATTACKER');
  });

  it('keeps sub-bp damage on both sides when neither side fires', () => {
    const result = resolveMonumentCombat(
      [attacker({ COURIER: 3 }, 'a', [{ hull: 'COURIER', count: 2, damageBp: 0, remainderBp: 0.25 }])],
      [defender({ ATLAS: 2 }, 'd', [{ hull: 'ATLAS', count: 1, damageBp: 2000, remainderBp: 0.75 }])], flat(),
    );
    expect(result.attackerDamage[0]).toMatchObject({ hull: 'COURIER', count: 2, damageBp: 0 });
    expect(result.attackerDamage[0]?.remainderBp).toBeCloseTo(0.25, 8);
    expect(result.defenderDamage[0]).toMatchObject({ hull: 'ATLAS', count: 1, damageBp: 2000 });
    expect(result.defenderDamage[0]?.remainderBp).toBeCloseTo(0.75, 8);
    expect(result.contributions[0]?.survivorDamage).toEqual(result.attackerDamage);
    expect(result.defenders[0]?.survivorDamage).toEqual(result.defenderDamage);
  });

  it('randomly fires at all owners while retaining each owner’s carried wounds', () => {
    const result = resolveMonumentCombat([attacker({ DART: 20 })], [
      defender({ DART: 10 }, 'healthy'),
      defender({ DART: 10 }, 'worn', [{ hull: 'DART', count: 5, damageBp: 9500, remainderBp: 0.5 }]),
    ], flat());
    expect(result.rounds[0]?.defenderLosses.DART ?? 0).toBeGreaterThan(0);
    const worn = result.defenders.find(row => row.playerId === 'worn')!;
    expect((worn.losses.DART ?? 0) + (worn.survivors.DART ?? 0)).toBe(10);
    expect(worn.survivorDamage.reduce((sum, row) => sum + row.count, 0)).toBeGreaterThanOrEqual(5 - (worn.losses.DART ?? 0));
    const deaths = result.rounds[0]!.casualties ?? [];
    expect(deaths.find(row => row.side === 'DEFENCE' && row.playerId === 'healthy')?.fleet.DART ?? 0)
      .toBeLessThan(deaths.find(row => row.side === 'DEFENCE' && row.playerId === 'worn')?.fleet.DART ?? 0);
  });

  it('reads each defender’s own armor and leaves transports covered by ally combat ships', () => {
    const result = resolveMonumentCombat([attacker({ DART: 10 })], [
      defender({ CITADEL: 2 }, 'plain'),
      defender({ CITADEL: 2 }, 'armored', undefined, { SHIP_ARMOR: RESEARCH_TECH.weaponMaxLevel }),
      defender({ ARGOSY: 2 }, 'cargo', [{ hull: 'ARGOSY', count: 2, damageBp: 5000, remainderBp: 0.25 }]),
    ], flat());
    expect(result.shieldLeft).toBe(0);
    const cargo = result.defenders.find((row) => row.playerId === 'cargo')!;
    expect(compact(cargo.losses)).toEqual({});
    expect(cargo.survivorDamage[0]?.remainderBp).toBeCloseTo(0.25, 8);
    const plain = result.defenders.find((row) => row.playerId === 'plain')!;
    const armored = result.defenders.find((row) => row.playerId === 'armored')!;
    // Each stack keeps its own armor; the protected cargo retains exact arrival wounds.
    expect(plain.sent).toEqual({ CITADEL: 2 });
    expect(armored.sent).toEqual({ CITADEL: 2 });
    const plainSolo = resolveMonumentCombat([attacker({ DART: 40 })], [defender({ CITADEL: 2 }, 'plain')], flat());
    const armoredSolo = resolveMonumentCombat([attacker({ DART: 40 })], [defender({ CITADEL: 2 }, 'armored', undefined, { SHIP_ARMOR: RESEARCH_TECH.weaponMaxLevel })], flat());
    // Armor reads into the defending power, and the same swarm pays more to clear it.
    expect(armoredSolo.balance!.defenderPower).toBeGreaterThan(plainSolo.balance!.defenderPower);
    expect(armoredSolo.attackerLossValue).toBeGreaterThan(plainSolo.attackerLossValue);
  });

  it('never heals an untouched attacker while a cargo-only defender has no return fire', () => {
    const result = resolveMonumentCombat(
      [attacker({ CITADEL: 2 }, 'a', [{ hull: 'CITADEL', count: 2, damageBp: 1000, remainderBp: 0.125 }])],
      [defender({ COURIER: 1 })], flat(),
    );
    expect(result.control).toBe('ATTACKER');
    expect(result.attackerDamage[0]).toMatchObject({ count: 2, damageBp: 1000 });
    expect(result.attackerDamage[0]?.remainderBp).toBeCloseTo(0.125, 8);
  });

  it('preserves an untouched final sliver of HP when adding the BP fields would round to full destruction', () => {
    const remainderBp = 1 - Number.EPSILON;
    const result = resolveMonumentCombat(
      [attacker({ COURIER: 1 }, 'a', [{ hull: 'COURIER', count: 1, damageBp: 9999, remainderBp }])],
      [defender({ COURIER: 1 })], flat(),
    );
    expect(result.attackerSurvivors.COURIER).toBe(1);
    expect(result.attackerDamage).toEqual([{ hull: 'COURIER', count: 1, damageBp: 9999, remainderBp }]);
  });

  it('rejects malformed counts, damage, duplicate identities and non-monument hulls', () => {
    expect(() => resolveMonumentCombat([], [defender({ DART: 1 })], flat())).toThrow(RangeError);
    for (const fleet of [{ DART: -1 }, { DART: 0.5 }, { BASTION: 1 }, { PROSPECTOR: 1 }]) {
      expect(() => resolveMonumentCombat([attacker(fleet)], [defender({ DART: 1 })], flat())).toThrow(RangeError);
      expect(() => resolveMonumentCombat([attacker({ DART: 1 })], [defender(fleet)], flat())).toThrow(RangeError);
    }
    expect(() => resolveMonumentCombat([attacker({ DART: 1 })], [defender({ DART: 1 }, 'd', [{ hull: 'DART', count: 2, damageBp: 10 }])], flat())).toThrow(RangeError);
    expect(() => resolveMonumentCombat([attacker({ DART: 1 })], [defender({ DART: 1 }, 'd', [{ hull: 'DART', count: 1, damageBp: 0, remainderBp: 1 }])], flat())).toThrow(RangeError);
    expect(() => resolveMonumentCombat([attacker({ DART: 1 }), attacker({ DART: 1 })], [], flat())).toThrow(RangeError);
    expect(() => resolveMonumentCombat([attacker({ DART: 1 })], [defender({ DART: 1 }), defender({ DART: 1 })], flat())).toThrow(RangeError);
  });

  it('keeps the normal planet’s host damage prohibition', () => {
    expect(() => resolveBattle([attacker({ DART: 1 })], [defender({ DART: 10 }, 'host', [{ hull: 'DART', count: 1, damageBp: 1000 }])], 0, flat())).toThrow(RangeError);
  });

  it('conserves all owner fleets, losses and damage on seeded battles', () => {
    fc.assert(fc.property(
      fc.array(fc.record({ hull: fc.constantFrom(...LIVE_MOBILE_HULLS), count: fc.integer({ min: 1, max: 25 }), damageBp: fc.integer({ min: 0, max: 9500 }), armor: fc.integer({ min: 0, max: RESEARCH_TECH.weaponMaxLevel }) }), { minLength: 2, maxLength: 8 }),
      fc.integer({ min: 0, max: 1_000_000 }),
      (rows, seed) => {
        const split = Math.ceil(rows.length / 2);
        const attackers = rows.slice(0, split).map((row, i) => attacker({ [row.hull]: row.count }, `a${String(i)}`, [{ hull: row.hull, count: row.count, damageBp: row.damageBp, remainderBp: 0.375 }], { SHIP_ARMOR: row.armor }));
        const defenders = rows.slice(split).map((row, i) => defender({ [row.hull]: row.count }, `d${String(i)}`, [{ hull: row.hull, count: row.count, damageBp: row.damageBp, remainderBp: 0.375 }], { SHIP_ARMOR: row.armor }));
        const result = resolveMonumentCombat(attackers, defenders, mulberry32(seed));
        expect(result).toEqual(resolveMonumentCombat(attackers, defenders, mulberry32(seed)));
        expect(result.attackerLossValue).toBe(result.contributions.reduce((sum, row) => sum + row.lossValue, 0));
        expect(result.defenderLossValue).toBe(result.defenders.reduce((sum, row) => sum + row.lossValue, 0));
        for (const row of [...result.contributions, ...result.defenders]) {
          for (const [hull, count] of fleetEntries(row.sent)) expect((row.survivors[hull] ?? 0) + (row.losses[hull] ?? 0)).toBe(count);
          expect(fleetValue(row.losses)).toBe(row.lossValue);
          for (const damage of row.survivorDamage) {
            expect(damage.count).toBeLessThanOrEqual(row.survivors[damage.hull] ?? 0);
            expect(damage.damageBp + (damage.remainderBp ?? 0)).toBeLessThan(10000);
          }
        }
      },
    ), { seed: 20261003, numRuns: 150 });
  });
});
