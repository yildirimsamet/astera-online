import { describe, expect, it } from 'vitest';
import {
  CAPSULES, FREE_CAPSULE, capsulesCount, returnCapsules, starterBase, takeCapsules, withFreeCapsules, type BaseDoc,
} from '../src/base2d/index.js';
import type { ShipType } from '../src/base2d/ships.js';
import {
  SIEGE, capsulesAfter, createField, createSiege, formationPlaces, queueCapsuleDrops, queueDrops, stepField,
  stepSiege, throwCapsule, validateCapsuleDrops, type FieldState, type FleetShip, type SiegeLayoutItem,
} from '../src/siege2d/index.js';

/**
 * Faz 5 step 5.6 (docs/kusatma-tek-olcek-faz5-plani-2026-12-16.md §3.4; owner 2026-12-16: "Duman olabilir … Saha
 * onarımı olabilir"): SMOKE cuts sight at its edge for the defender, and every raid carries one free FIELD_MEND.
 */
const B = (id: string, type: SiegeLayoutItem['type'], level: number, x: number, y: number): SiegeLayoutItem =>
  ({ id, kind: 'BUILDING', type: type as Extract<SiegeLayoutItem, { kind: 'BUILDING' }>['type'], level, x, y });

describe('the free FIELD_MEND', () => {
  const doc = (capsules: BaseDoc['capsules']): BaseDoc => ({ ...starterBase(1_000_000), capsules });

  it('every raid carries one; it takes no slot and is never made, kept or brought home', () => {
    expect(FREE_CAPSULE).toBe('FIELD_MEND');
    expect(withFreeCapsules({ RAGE: 1 })).toEqual({ RAGE: 1, FIELD_MEND: 1 });
    expect(withFreeCapsules({})).toEqual({ FIELD_MEND: 1 });
    expect(capsulesCount({ RAGE: 2, FIELD_MEND: 1 })).toBe(2);
    expect(takeCapsules(doc({ RAGE: 1 }), { FIELD_MEND: 1 })).toEqual({ ok: false, code: 'BAD_CAPSULES' });
    expect(returnCapsules(doc({}), { FIELD_MEND: 1, RAGE: 1 }).capsules).toEqual({ RAGE: 1 });
    expect(capsulesAfter({ RAGE: 1, FIELD_MEND: 1 }, {})).toEqual({ RAGE: 1 });
  });

  it('may be dropped once, as any brought capsule', () => {
    const brought = withFreeCapsules({});
    expect(validateCapsuleDrops([{ tick: 10, capsule: 'FIELD_MEND', x: 20, y: 20 }], brought, 10).ok).toBe(true);
    expect(validateCapsuleDrops([
      { tick: 10, capsule: 'FIELD_MEND', x: 20, y: 20 },
      { tick: 20, capsule: 'FIELD_MEND', x: 20, y: 20 },
    ], brought, 10)).toEqual({ ok: false, index: 1, code: 'NO_CAPSULE_LEFT' });
  });

  it('heals attacking ships 2% max hp a second for 6 s within 2.5 tiles: clearly weaker than a paid MEND', () => {
    const s = createSiege({ layout: [B('cc', 'COMMAND_CENTER', 5, 11, 10)], seed: 1, reserve: 1 });
    queueDrops(s, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 200, x: 10.5, y: 11.5 }]);
    queueCapsuleDrops(s, [{ tick: 0, capsule: 'FIELD_MEND', x: 10.5, y: 11.5 }]);
    for (let i = 0; i < 30; i++) stepSiege(s);
    const sh = s.units[0]!;
    expect(sh.hp).toBeCloseTo(sh.maxHp - 200 + sh.maxHp * 0.02, 6);
    for (let i = 30; i < 180; i++) stepSiege(s);
    expect(sh.hp).toBeCloseTo(Math.min(sh.maxHp, sh.maxHp - 200 + sh.maxHp * 0.12), 5);
    const after = sh.hp;
    stepSiege(s);
    expect(s.zones).toHaveLength(0);
    expect(sh.hp).toBe(after);

    const healed = (c: 'MEND' | 'FIELD_MEND'): number =>
      (CAPSULES[c].healPctPerSecond ?? 0) * CAPSULES[c].durationSeconds * CAPSULES[c].radius ** 2;
    expect(healed('FIELD_MEND')).toBeLessThan(healed('MEND') / 3);
  });
});

describe('SMOKE: sight never crosses the cloud’s edge for the defender', () => {
  // A Bastion at 20..23 (centre 21.5, 21.5); a ship 6 tiles south of it, well in its range.
  const siege = (ship: { x: number; y: number }, smoke?: { x: number; y: number; tick?: number }) => {
    const s = createSiege({ layout: [B('g', 'BASTION', 1, 20, 20), B('cc', 'COMMAND_CENTER', 1, 2, 2)], seed: 1, reserve: 1 });
    queueDrops(s, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 0, ...ship }]);   // a capsule lands once a ship has
    if (smoke) queueCapsuleDrops(s, [{ tick: smoke.tick ?? 0, capsule: 'SMOKE', x: smoke.x, y: smoke.y }]);
    stepSiege(s); stepSiege(s);
    return s;
  };
  const gun = { x: 21.5, y: 21.5 };
  const far = { x: 21.5, y: 27.5 };

  it('in the siege, a gun inside the cloud cannot fire out of it, nor a gun outside fire into it', () => {
    expect(siege(far).buildings[0]!.targetIdx).toBe(0);
    expect(siege(far, gun).buildings[0]!.targetIdx).toBe(-1);
    expect(siege({ x: 21.5, y: 24 }, gun).buildings[0]!.targetIdx).toBe(0);    // both inside: it sees
    expect(siege(far, far).buildings[0]!.targetIdx).toBe(-1);
  });

  it('lasts 8 s, then the gun sees again', () => {
    const s = siege(far, gun);
    s.units[0]!.x = far.x; s.units[0]!.y = far.y;
    for (let i = 2; i < CAPSULES.SMOKE.durationSeconds * SIEGE.tickRate + 1; i++) {
      stepSiege(s);
      s.units[0]!.x = far.x; s.units[0]!.y = far.y;
    }
    expect(s.zones).toHaveLength(0);
    stepSiege(s);
    expect(s.buildings[0]!.targetIdx).toBe(0);
  });

  const one = (ship: ShipType): FleetShip[] => [{ ship, level: 3, hpLost: 0 }];
  const field = (): FieldState => createField({
    seed: 7, attack: { fleet: one('SNIPER'), places: formationPlaces(one('SNIPER'), 'STANDARD', 'ATTACK') },
    defence: { fleet: one('SNIPER'), formation: 'STANDARD' },
  });

  it('on the field, a defender inside the cloud picks nobody outside it, nor one outside a raider inside; raiders see through', () => {
    const plain = field();
    stepField(plain);
    const [atk, def] = [plain.ships.find((u) => u.team === 'ATTACK')!, plain.ships.find((u) => u.team === 'DEFENSE')!];
    expect(def.target).toBe(atk.idx);

    const onDef = field();
    const d = onDef.ships.find((u) => u.team === 'DEFENSE')!;
    throwCapsule(onDef, 'SMOKE', d.x, d.y);
    stepField(onDef);
    expect(d.target).toBe(-1);
    expect(onDef.ships.find((u) => u.team === 'ATTACK')!.target).toBe(d.idx);

    const onAtk = field();
    const a = onAtk.ships.find((u) => u.team === 'ATTACK')!;
    throwCapsule(onAtk, 'SMOKE', a.x, a.y);
    stepField(onAtk);
    expect(onAtk.ships.find((u) => u.team === 'DEFENSE')!.target).toBe(-1);
  });
});
