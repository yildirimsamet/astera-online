import { describe, expect, it } from 'vitest';
import type { ModuleId } from '../src/base2d/modules.js';
import { MODULES } from '../src/base2d/modules.js';
import type { BlowFrom } from '../src/siege2d/defenses.js';
import type { ShipType } from '../src/base2d/ships.js';
import {
  AVENGE, EVADE, RICOCHET, SIEGE, TETHER, createBattle, createSiege, deployShip, hurtUnit, landRounds, shootShip, stepBattle, stepSiege,
  type SiegeEvent, type SiegeLayoutItem, type SiegeState, type SiegeUnit,
} from '../src/siege2d/index.js';

/** THE SAME PARTS OVER THE BASE (docs/orta-son-oyun-savas-plani-2026-12-24.md §5): one ship, one part, both battles. */
const at = (id: string, type: SiegeLayoutItem['type'], x: number, y: number, level = 3): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, x, y, level } as SiegeLayoutItem);
const BASE: SiegeLayoutItem[] = [at('cc', 'COMMAND_CENTER', 30, 30), at('a', 'ALLOY_STORAGE', 12, 12), at('b', 'CRYSTAL_STORAGE', 16, 12)];
const worn = (id?: ModuleId, level = 1): { modules?: { id: ModuleId; level: number }[] } => (id ? { modules: [{ id, level }] } : {});

function siege(ship: ShipType, id?: ModuleId, x = 13.5, y = 20): { s: SiegeState; u: SiegeUnit } {
  const s = createSiege({ layout: BASE, seed: 1 });
  deployShip(s, { ship, level: 1, x, y, ...worn(id) });
  s.firstDropTick = 0;
  const u = s.units[0]!;
  u.order = s.buildings.findIndex((b) => b.id === 'a');
  return { s, u };
}
const steps = (s: SiegeState, seconds: number, each: () => void = () => undefined): void => {
  for (let i = 0; i < seconds * SIEGE.tickRate && !s.finished; i++) { stepSiege(s); each(); }
};
const building = (s: SiegeState, id: string) => s.buildings.find((b) => b.id === id)!;

describe('Ricochet over the base', () => {
  it('a blow on a building carries on to the nearest building beside it, with its share', () => {
    const { s, u } = siege('SNIPER', 'RICOCHET');
    const hops: SiegeEvent[] = [];
    steps(s, 12, () => { hops.push(...s.events.filter((e) => e.kind === 'RICOCHET')); });
    while (s.rounds.length > 0) landRounds(Object.assign(s, { tick: s.tick + 1 }));
    const a = building(s, 'a'), b = building(s, 'b');
    expect(a.maxHp - a.hp).toBeGreaterThan(0);
    expect((b.maxHp - b.hp) / (a.maxHp - a.hp)).toBeCloseTo(MODULES.RICOCHET.effect.ricochetPct![0] / 100, 6);
    expect(hops[0]).toMatchObject({ by: u.idx, from: a.idx, to: b.idx });
    expect(building(s, 'cc').hp).toBe(building(s, 'cc').maxHp);
    expect(RICOCHET.siegeRadius).toBeLessThan(14);
  });

  it('without the part, only its own building is hurt', () => {
    const { s } = siege('SNIPER');
    steps(s, 12);
    expect(building(s, 'a').hp).toBeLessThan(building(s, 'a').maxHp);
    expect(building(s, 'b').hp).toBe(building(s, 'b').maxHp);
  });
});

describe('Reactive Plates over the base', () => {
  it('a gun’s hit takes a plate, not the hull', () => {
    const { s, u } = siege('SNIPER', 'REACTIVE_PLATES');
    expect(u.plates).toBe(MODULES.REACTIVE_PLATES.effect.plates![0]);
    for (let left = u.plates - 1; left >= 0; left--) {
      shootShip(s, u, 500, 0, 0);
      expect(u.plates).toBe(left);
      expect(u.hp).toBe(u.maxHp);
    }
    shootShip(s, u, 20, 0, 0);
    expect(u.hp).toBeLessThan(u.maxHp);
  });
});

describe('Run-up over the base', () => {
  it('its first blow on a building is heavier for the way it flew, the next is not', () => {
    const blows = (id?: ModuleId): number[] => {
      const { s } = siege('BULWARK', id, 13.5, 32);
      const a = building(s, 'a'), out: number[] = [];
      let hp = a.hp;
      steps(s, 40, () => { if (a.hp < hp) { out.push(hp - a.hp); hp = a.hp; } });
      return out;
    };
    const plain = blows(), charged = blows('RUN_UP');
    expect(charged[0]).toBeCloseTo(plain[0]! * (1 + MODULES.RUN_UP.effect.runUpPct![0] / 100), 6);
    expect(charged[1]).toBeCloseTo(plain[1]!, 6);
  });
});

describe('Tether over the base', () => {
  const hit = (gap: number): number[] => {
    const { s, u } = siege('BULWARK', 'TETHER');
    deployShip(s, { ship: 'BULWARK', level: 1, x: 13.5, y: 20, ...worn('TETHER') });
    const v = s.units[1]!;
    v.x = u.x + gap; v.y = u.y;
    hurtUnit(s, u, 100);
    return [u, v].map((x) => x.maxHp - x.hp);
  };
  it('shares a hit with a linked ship near it, and not with one far off', () => {
    const share = MODULES.TETHER.effect.tetherPct![0];
    expect(hit(2)).toEqual([100 - share, share]);
    expect(hit(TETHER.siegeRadius + 1)).toEqual([100, 0]);
  });
});

describe('Evade over the base', () => {
  it('hurt past its mark it backs off once, away from what it was facing', () => {
    const { s, u } = siege('BULWARK', 'EVADE');
    steps(s, 6);
    const y = u.y;
    hurtUnit(s, u, u.maxHp * 0.7);
    expect(u.evadeAt).toBe(0);
    steps(s, EVADE.seconds);
    expect(u.y - y).toBeGreaterThan(EVADE.siegeTiles * 0.5);
    expect(u.dash).toBe(0);
  });
});

describe('Avenger over the base', () => {
  it('ships of its side falling near it load one heavy blow', () => {
    const { s, u } = siege('SNIPER', 'AVENGER');
    for (let i = 0; i < AVENGE.pips; i++) deployShip(s, { ship: 'BOMBER', level: 1, x: u.x, y: u.y });
    for (const d of s.units.slice(1)) hurtUnit(s, d, d.hp + 1);
    const a = building(s, 'a'), blows: number[] = [];
    let hp = a.hp;
    steps(s, 12, () => { if (a.hp < hp) { blows.push(hp - a.hp); hp = a.hp; } });
    expect(blows[0]).toBeCloseTo(blows[1]! * (1 + MODULES.AVENGER.effect.avengePct![0] / 100), 6);
    expect(blows[2]).toBeCloseTo(blows[1]!, 6);
  });
});

describe('what the field spent stays spent at the base', () => {
  it('plates lost, a leap used and allies mourned come along with the ship', () => {
    const fleet = [{ ship: 'SNIPER' as const, level: 1, hpLost: 0, modules: [{ id: 'REACTIVE_PLATES' as const, level: 2 }, { id: 'EVADE' as const, level: 1 }, { id: 'AVENGER' as const, level: 1 }] }];
    const b = createBattle({
      layout: BASE, seed: 1, fleet, held: [], formation: 'STANDARD', plan: { side: 'S', places: [{ x: 24, y: 50 }] },
    });
    const f = b.field.ships[0]!;
    f.plates = 1; f.evadeAt = 0; f.grief = 2;
    for (let i = 0; i < 400 && b.phase !== 'SIEGE'; i++) stepBattle(b);
    expect(b.phase).toBe('SIEGE');
    expect(b.siege.units[0]).toMatchObject({ plates: 1, evadeAt: 0, grief: 2 });
  });
});

/** The breaking moment names what felled the ship (owner 2026-12-26), so the engine tells it: nobody can work it out from outside. */
describe('what struck a ship last', () => {
  const byTrap = (trap: string): BlowFrom => ({ by: null, trap, x: 0, y: 0 });
  const GUNS: SiegeLayoutItem[] = [...BASE, at('gun', 'BASTION', 20, 20, 8), at('mortar', 'MORTAR', 16, 20, 5)];
  const over = (parts: (ModuleId | undefined)[], ship: ShipType = 'SNIPER'): SiegeState => {
    const s = createSiege({ layout: GUNS, seed: 1 });
    for (const id of parts) deployShip(s, { ship, level: 1, x: 23, y: 25, ...worn(id) });
    for (const u of s.units) { u.x = 23 + 0.4 * u.idx; u.y = 25; }
    return s;
  };

  it('is the gun or the trap that hurt its hull, and nothing before one has', () => {
    const s = createSiege({ layout: [...GUNS, { id: 'mine', kind: 'TRAP', type: 'PLASMA_MINE', level: 1, x: 23, y: 25 }], seed: 1 });
    deployShip(s, { ship: 'BULWARK', level: 1, x: 23.5, y: 25.5 });
    expect(s.units[0]!.struckBy).toBeNull();
    s.buildings.forEach((b) => { b.isDefense = false; });
    stepSiege(s);
    expect(s.units[0]!.struckBy).toBe('mine');
    const g = over([undefined], 'BULWARK');
    g.buildings.find((b) => b.id === 'mortar')!.isDefense = false;
    steps(g, 1);
    expect(g.units[0]!.struckBy).toBe('gun');
  });

  it('is not a trap whose hit a plate swallowed', () => {
    const { s, u } = siege('SNIPER', 'REACTIVE_PLATES');
    hurtUnit(s, u, 50, byTrap('mine'));
    expect(u.struckBy).toBeNull();
    u.plates = 0;
    hurtUnit(s, u, 50, byTrap('mine'));
    expect(u.struckBy).toBe('mine');
  });

  it('is what hurt the ship it is tethered to, when the share of that fells it', () => {
    const { s, u } = siege('BULWARK', 'TETHER');
    deployShip(s, { ship: 'BULWARK', level: 1, x: 13.5, y: 20, ...worn('TETHER') });
    const v = s.units[1]!;
    v.x = u.x + 1; v.y = u.y; v.hp = 1;
    v.struckBy = 'mortar';
    hurtUnit(s, u, 100, byTrap('mine'));
    expect(v).toMatchObject({ alive: false, struckBy: 'mine' });
  });

  it('a burst tells it of every ship it reaches', () => {
    const s = over([undefined, undefined, undefined], 'SNIPER');
    s.buildings.find((b) => b.id === 'gun')!.isDefense = false;
    steps(s, 6);
    expect(s.units.map((u) => u.struckBy)).toEqual(['mortar', 'mortar', 'mortar']);
  });

  it('a ship a Pulse Spring throws off was struck by it', () => {
    const s = createSiege({ layout: [{ id: 'spring', kind: 'TRAP', type: 'PULSE_SPRING', level: 1, x: 20, y: 20 }], seed: 1 });
    deployShip(s, { ship: 'SNIPER', level: 1, x: 20.5, y: 20.5 });
    stepSiege(s);
    expect(s.units[0]).toMatchObject({ alive: false, struckBy: 'spring' });
  });
});
