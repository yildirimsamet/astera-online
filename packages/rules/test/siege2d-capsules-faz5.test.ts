import { describe, expect, it } from 'vitest';
import {
  CAPSULES, FREE_CAPSULE, RAID_CAPSULE_KINDS, battleBoosts, capsulesCount, returnCapsules, starterBase, takeCapsules, withFreeCapsules, type BaseDoc,
} from '../src/base2d/index.js';
import type { ShipType } from '../src/base2d/ships.js';
import {
  MEYDAN, SIEGE, capsulesAfter, createField, createSiege, formationPlaces, queueCapsuleDrops, queueDrops, stepField,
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

  it('a raid takes at most three different capsules, as many of each as are ready; the free one stands beside them (owner 2026-12-22)', () => {
    expect(RAID_CAPSULE_KINDS).toBe(3);
    const all = doc({ RAGE: 3, MEND: 1, PLASMA: 1, BLIGHT: 1 });
    const three = takeCapsules(all, { RAGE: 3, MEND: 1, PLASMA: 1, BLIGHT: 0 });
    if (!three.ok) throw new Error(three.code);
    expect(three.taken).toEqual({ RAGE: 3, MEND: 1, PLASMA: 1 });
    expect(three.doc.capsules).toEqual({ BLIGHT: 1 });
    expect(Object.keys(withFreeCapsules(three.taken))).toHaveLength(4);
    expect(takeCapsules(all, { RAGE: 1, MEND: 1, PLASMA: 1, BLIGHT: 1 })).toEqual({ ok: false, code: 'BAD_CAPSULES' });
  });

  it('may be dropped once, as any brought capsule', () => {
    const brought = withFreeCapsules({});
    expect(validateCapsuleDrops([{ tick: 10, capsule: 'FIELD_MEND', x: 20, y: 20 }], brought, 10).ok).toBe(true);
    expect(validateCapsuleDrops([
      { tick: 10, capsule: 'FIELD_MEND', x: 20, y: 20 },
      { tick: 20, capsule: 'FIELD_MEND', x: 20, y: 20 },
    ], brought, 10)).toEqual({ ok: false, index: 1, code: 'NO_CAPSULE_LEFT' });
  });

  it('heals attacking ships 2% max hp a second for 6 s within 3.5 tiles (owner 2026-12-24: wider): clearly weaker than a paid MEND', () => {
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
    expect(healed('FIELD_MEND')).toBeLessThan(healed('MEND') / 2);
  });

  // Owner 2026-12-24: FIELD_REPAIR no longer brings lost ships back, it raises the free capsule.
  it('its research heals 3, 4, 5 % a second in both phases; the paid MEND stays 5 % and heals each ship longer', () => {
    const healsIn1s = (capsule: 'MEND' | 'FIELD_MEND', level: number) => {
      const boosts = battleBoosts({ tree: { FIELD_REPAIR: level } }, {});
      const s = createSiege({ layout: [B('cc', 'COMMAND_CENTER', 5, 11, 10)], seed: 1, reserve: 1, ...(boosts ? { boosts } : {}) });
      queueDrops(s, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 200, x: 10.5, y: 11.5 }]);
      queueCapsuleDrops(s, [{ tick: 0, capsule, x: 10.5, y: 11.5 }]);
      for (let i = 0; i < 30; i++) stepSiege(s);
      const siege = (s.units[0]!.hp - (s.units[0]!.maxHp - 200)) / s.units[0]!.maxHp;

      const fleet: FleetShip[] = [{ ship: 'SHIELD', level: 1, hpLost: 200 }];
      const f = createField({ seed: 1, attack: { fleet, places: [{ x: 27, y: 6 }] }, defence: { fleet: [{ ship: 'SHIELD', level: 1, hpLost: 0 }], formation: 'STANDARD' }, ...(boosts ? { boosts } : {}) });
      throwCapsule(f, capsule, f.ships[0]!.x, f.ships[0]!.y);
      const before = f.ships[0]!.hp;
      for (let i = 0; i < 30; i++) stepField(f);
      return [siege, (f.ships[0]!.hp - before) / f.ships[0]!.maxHp].map((x) => Math.round(x * 10_000) / 100);
    };
    expect([0, 1, 2, 3].map((l) => healsIn1s('FIELD_MEND', l))).toEqual([[2, 2], [3, 3], [4, 4], [5, 5]]);
    for (const l of [0, 3]) expect(healsIn1s('MEND', l)).toEqual([5, 5]);
    // The free one reaches a little further, but even fully researched it gives a ship three quarters of what the paid one does.
    expect(5 * CAPSULES.FIELD_MEND.durationSeconds).toBeLessThanOrEqual(5 * CAPSULES.MEND.durationSeconds * 0.75);
    // Only the raider's own: a defender's research heals nobody.
    expect(battleBoosts({}, { tree: { FIELD_REPAIR: 3 } })).toBeUndefined();
  });
});

describe('BLIGHT in the siege works on the guns (owner 2026-12-16: "Kuşatmada toplara etki etsin")', () => {
  // A Bastion at 20..23 (centre 21.5, 21.5) and a ship 5 tiles south of it, in its range.
  const reloadAfterFirstShot = (blight?: { x: number; y: number }): number => {
    const s = createSiege({ layout: [B('g', 'BASTION', 1, 20, 20), B('cc', 'COMMAND_CENTER', 1, 2, 2)], seed: 1, reserve: 1 });
    queueDrops(s, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 0, x: 21.5, y: 26.5 }]);
    if (blight) queueCapsuleDrops(s, [{ tick: 0, capsule: 'BLIGHT', ...blight }]);
    const g = s.buildings[0]!;
    for (let i = 0; i < 5 * SIEGE.tickRate && g.cooldown === 0; i++) {
      stepSiege(s);
      s.units[0]!.x = 21.5; s.units[0]!.y = 26.5;
    }
    return g.cooldown;
  };

  it('a gun the cloud touches reloads 20 % slower; one outside it does not; the raider it covers is untouched', () => {
    const plain = reloadAfterFirstShot();
    expect(plain).toBeGreaterThan(0);
    expect(reloadAfterFirstShot({ x: 21.5, y: 21.5 })).toBe(Math.round(plain * (1 + (CAPSULES.BLIGHT.fireSlowPct ?? 0) / 100)));
    expect(reloadAfterFirstShot({ x: 21.5, y: 26.5 })).toBe(plain);
    const s = createSiege({ layout: [B('cc', 'COMMAND_CENTER', 1, 2, 2)], seed: 1, reserve: 1 });
    queueDrops(s, [{ tick: 0, ship: 'SHIELD', level: 1, hpLost: 0, x: 21.5, y: 26.5 }]);
    queueCapsuleDrops(s, [{ tick: 0, capsule: 'BLIGHT', x: 21.5, y: 26.5 }]);
    stepSiege(s); stepSiege(s);
    expect(s.units[0]!.hp).toBe(s.units[0]!.maxHp);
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

  // The siege holds no home ship since 2026-12-13, so Blight works on the field only (owner 2026-12-16: garrison code gone).
  it('BLIGHT on the field: a home ship inside loses 6 % of its max hp a second and moves 30 % slower; a raider inside is untouched', () => {
    // A Shield, not a Sniper, at home: it closes on the raider from the first tick, so its pace shows.
    const make = (): FieldState => createField({
      seed: 7, attack: { fleet: one('SNIPER'), places: formationPlaces(one('SNIPER'), 'STANDARD', 'ATTACK') },
      defence: { fleet: one('SHIELD'), formation: 'STANDARD' },
    });
    const plain = make(), blighted = make();
    const side = (f: FieldState, team: 'ATTACK' | 'DEFENSE') => f.ships.find((u) => u.team === team)!;
    const [pd, bd, ba] = [side(plain, 'DEFENSE'), side(blighted, 'DEFENSE'), side(blighted, 'ATTACK')];
    const from = { x: bd.x, sy: bd.sy };
    throwCapsule(blighted, 'BLIGHT', bd.x, bd.y);
    throwCapsule(blighted, 'BLIGHT', ba.x, ba.y);
    stepField(plain);
    stepField(blighted);
    expect(pd.hp).toBe(pd.maxHp);
    expect(bd.hp).toBeCloseTo(bd.maxHp * (1 - 0.06 / MEYDAN.tickRate), 9);
    expect(ba.hp).toBe(ba.maxHp);
    // Both home ships close on the raider together; the one in the cloud covers less ground.
    const moved = (u: { x: number; sy: number }) => Math.hypot(u.x - from.x, u.sy - from.sy);
    for (let t = 0; t < 10 * MEYDAN.tickRate && moved(pd) < 1; t++) { stepField(plain); stepField(blighted); }
    expect(moved(pd)).toBeGreaterThanOrEqual(1);
    expect(moved(bd)).toBeGreaterThan(0);
    expect(moved(bd)).toBeLessThan(moved(pd) * 0.8);
  });
});
