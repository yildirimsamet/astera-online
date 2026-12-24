import { describe, expect, it } from 'vitest';
import { SHIP_TYPES, V2_WALLS_ENABLED } from '@astera/rules/base2d';
import { shipProfile, type ShipProfile } from '@astera/rules/siege2d';
import { de } from '../src/i18n/locales/de/index.js';
import { en } from '../src/i18n/locales/en/index.js';
import { es } from '../src/i18n/locales/es/index.js';
import { fr } from '../src/i18n/locales/fr/index.js';
import { ja } from '../src/i18n/locales/ja/index.js';
import { tr } from '../src/i18n/locales/tr/index.js';
import { ROLES, familyOf, roleOf } from '../src/v2base/shipRole.js';

/**
 * WHAT A SHIP IS FOR (owner 2026-12-05): the one line on a ship card, read off the battle's own figures. First match wins.
 */
const plain: ShipProfile = {
  bodies: 1, hp: 100, dps: 10, heal: 0, range: 1, splash: 0, speed: 2, armourClass: 'LIGHT',
  prefersDefense: false, prefersShips: false, escort: false, jumper: false, wallMult: 1,
  stealthSeconds: 0, effect: null, armor: 0, barrier: 0, dome: 0,
};
const with_ = (over: Partial<ShipProfile>): ShipProfile => ({ ...plain, ...over });

describe('a ship\'s role, read off its profile', () => {
  it('a ship with nothing special hits any target', () => { expect(roleOf(plain)).toBe('any'); });
  it('a healer repairs, before anything else', () => { expect(roleOf(with_({ heal: 5, escort: true, effect: 'EMP', prefersShips: true }))).toBe('repair'); });
  it('an escort escorts, before the effects', () => { expect(roleOf(with_({ escort: true, effect: 'EMP' }))).toBe('escort'); });
  it('an EMP silences, before a vortex', () => { expect(roleOf(with_({ effect: 'EMP', stealthSeconds: 3 }))).toBe('emp'); });
  it('a vortex slows, before stealth', () => { expect(roleOf(with_({ effect: 'VORTEX', stealthSeconds: 3 }))).toBe('vortex'); });
  it('the end game ships are named by their act, before what they hunt or reach', () => {
    expect(roleOf(with_({ effect: 'CABLE', range: 5 }))).toBe('hook');
    expect(roleOf(with_({ effect: 'MIRROR', prefersDefense: true }))).toBe('mirror');
    expect(roleOf(with_({ effect: 'SWEEP', armourClass: 'HEAVY' }))).toBe('sweep');
    expect([familyOf('hook'), familyOf('mirror'), familyOf('sweep')]).toEqual(['control', 'armour', 'offence']);
    expect([roleOf(shipProfile('HOOK', 1)), roleOf(shipProfile('MIRROR', 1)), roleOf(shipProfile('COLOSSUS', 1))]).toEqual(['hook', 'mirror', 'sweep']);
  });
  it('a stealth ship strikes unseen, before hunting', () => { expect(roleOf(with_({ stealthSeconds: 2, prefersShips: true }))).toBe('stealth'); });
  it('a ship hunter hunts ships, before wall breaking', () => { expect(roleOf(with_({ prefersShips: true, wallMult: 3 }))).toBe('shipHunter'); });
  it('a wall breaker breaks walls, before hunting defences (none while walls are hidden, owner 2026-12-17)', () => {
    expect(roleOf(with_({ wallMult: 2, prefersDefense: true }))).toBe(V2_WALLS_ENABLED ? 'wallBreaker' : 'defenceHunter');
  });
  it('a defence hunter hunts defences, before area damage', () => { expect(roleOf(with_({ prefersDefense: true, splash: 2 }))).toBe('defenceHunter'); });
  it('area damage comes before long range', () => { expect(roleOf(with_({ splash: 1, range: 5 }))).toBe('splash'); });
  it('a range of 3 tiles is long range, before armour', () => {
    expect(roleOf(with_({ range: 3, armourClass: 'HEAVY' }))).toBe('longRange');
    expect(roleOf(with_({ range: 2.9 }))).toBe('any');
  });
  it('heavy armour is a tank', () => { expect(roleOf(with_({ armourClass: 'HEAVY' }))).toBe('tank'); });
  it('a jumper with nothing else is "any": flying over walls is a badge, not a role', () => { expect(roleOf(with_({ jumper: true }))).toBe('any'); });
  it('a jumper that prefers defences is a defence hunter', () => { expect(roleOf(with_({ jumper: true, prefersDefense: true }))).toBe('defenceHunter'); });

  it('groups the roles in five families', () => {
    expect([familyOf('repair'), familyOf('escort')]).toEqual(['support', 'support']);
    expect(['emp', 'vortex', 'stealth'].map((r) => familyOf(r as never))).toEqual(['control', 'control', 'control']);
    expect(familyOf('tank')).toBe('armour');
    for (const r of ['shipHunter', 'wallBreaker', 'defenceHunter', 'splash', 'longRange', 'any'] as const) expect(familyOf(r)).toBe('offence');
  });

  it('every ship at every level has a role with a line in all six languages', () => {
    const trees = { de, en, es, fr, ja, tr } as const;
    for (const ship of SHIP_TYPES) {
      for (const level of [1, 5]) {
        const role = roleOf(shipProfile(ship, level));
        expect(ROLES).toContain(role);
        for (const [lang, tree] of Object.entries(trees)) {
          const text: unknown = (tree.base2.army as { role: Record<string, unknown> }).role[role];
          expect(typeof text === 'string' && text.length > 0, `${lang} ${role}`).toBe(true);
        }
      }
    }
  });

  it('has the card strings in all six languages', () => {
    for (const [lang, tree] of Object.entries({ de, en, es, fr, ja, tr })) {
      const army = tree.base2.army as unknown as Record<string, unknown>;
      expect(typeof army.overWalls, lang).toBe('string');
      expect(String(army.levelShort), lang).toContain('{{level}}');
      for (const id of ROLES) expect(String((army.role as Record<string, unknown>)[id]).length, `${lang} ${id}`).toBeLessThanOrEqual(18);
    }
  });
});
