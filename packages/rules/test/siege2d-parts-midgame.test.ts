import { describe, expect, it } from 'vitest';
import type { ModuleId } from '../src/base2d/modules.js';
import { MODULES } from '../src/base2d/modules.js';
import type { ShipType } from '../src/base2d/ships.js';
import {
  AVENGE, EVADE, FIELD_ROLE, MEYDAN, RICOCHET, RUN_UP, TETHER, armourDealt, avenges, bodiesOf, createField, stepField,
  type FieldEvent, type FieldShip, type FieldState, type FleetShip,
} from '../src/siege2d/index.js';

/**
 * THE MID AND END GAME PARTS (docs/orta-son-oyun-savas-plani-2026-12-24.md §5): each changes who is struck, when or
 * from where, and each has an answer on the field. Every mechanic is seen as an event.
 */
interface Put { ship: ShipType; x: number; y: number; id?: ModuleId; level?: number }
const fleet = (put: readonly Put[]): FleetShip[] =>
  put.map((p) => ({ ship: p.ship, level: 1, hpLost: 0, ...(p.id ? { modules: [{ id: p.id, level: p.level ?? 1 }] } : {}) }));

function lab(attack: readonly Put[], defence: readonly Put[], seed = 1): FieldState {
  return createField({
    seed, attack: { fleet: fleet(attack), places: attack }, defence: { fleet: fleet(defence), formation: 'STANDARD', places: defence },
  });
}
const side = (s: FieldState, team: 'ATTACK' | 'DEFENSE'): FieldShip[] => s.ships.filter((u) => u.team === team);
/** Holds a ship in place and all but harmless (a side with no gun left has lost), so a test reads one thing at a time. */
const still = (u: FieldShip): void => { u.speed = 0; u.hitDamage = 1e-9; };
function run(s: FieldState, seconds: number, each: (events: readonly FieldEvent[]) => void): void {
  for (let i = 0; i < seconds * MEYDAN.tickRate && !s.finished; i++) { stepField(s); each(s.events); }
}
const first = <K extends FieldEvent['kind']>(s: FieldState, seconds: number, kind: K): Extract<FieldEvent, { kind: K }> | undefined => {
  let found: Extract<FieldEvent, { kind: K }> | undefined;
  run(s, seconds, (events) => { found ??= events.find((e): e is Extract<FieldEvent, { kind: K }> => e.kind === kind); });
  return found;
};

describe('Ricochet: a shot that lands on a hull hops to the nearest foe beside it', () => {
  const pair = (gap: number, id?: ModuleId): FieldState => {
    const s = lab([{ ship: 'SNIPER', x: 24, y: 44, ...(id ? { id } : {}) }], [{ ship: 'BULWARK', x: 24, y: 20 }, { ship: 'BOMBER', x: 24 + gap, y: 20 }]);
    side(s, 'DEFENSE').forEach(still);
    return s;
  };

  it('strikes the neighbour once with its share of the blow, and never hops again', () => {
    const s = pair(4, 'RICOCHET');
    const [gun] = side(s, 'ATTACK'), [tank, beside] = side(s, 'DEFENSE');
    const hops: Extract<FieldEvent, { kind: 'RICOCHET' }>[] = [], hits: number[] = [];
    let shots = 0;
    run(s, 8, (events) => {
      for (const e of events) {
        if (e.kind === 'RICOCHET') hops.push(e);
        if (e.kind === 'SHOT' && e.by === gun!.idx) shots++;
        if (e.kind === 'HIT' && e.to === beside!.idx) hits.push(e.amount);
      }
    });
    expect(hops.length).toBeGreaterThan(0);
    expect(hops.length).toBeLessThanOrEqual(shots);
    expect(hops[0]).toMatchObject({ by: gun!.idx, from: tank!.idx, to: beside!.idx });
    expect(hits[0]).toBeCloseTo(armourDealt((gun!.hitDamage * MODULES.RICOCHET.effect.ricochetPct![0]) / 100, FIELD_ROLE.BOMBER.armor), 6);
  });

  it('spacing answers it: no hop past its reach; and none without the part', () => {
    expect(first(pair(RICOCHET.radius + 2, 'RICOCHET'), 8, 'RICOCHET')).toBeUndefined();
    expect(first(pair(4), 8, 'RICOCHET')).toBeUndefined();
  });

  it('a barrier answers it: a shot a Shield stops does not hop', () => {
    const s = lab([{ ship: 'SNIPER', x: 24, y: 44, id: 'RICOCHET' }], [{ ship: 'SHIELD', x: 24, y: 20 }, { ship: 'BOMBER', x: 28, y: 20 }]);
    side(s, 'DEFENSE').forEach(still);
    let blocked = 0, hops = 0;
    run(s, 8, (events) => { for (const e of events) { if (e.kind === 'BLOCK') blocked++; if (e.kind === 'RICOCHET') hops++; } });
    expect(blocked).toBeGreaterThan(0);
    expect(hops).toBe(0);
  });
});

describe('Reactive Plates: the first hits on the hull are swallowed, however heavy', () => {
  it('each hit takes one plate and no hull; the next one bites', () => {
    const s = lab([{ ship: 'SNIPER', x: 24, y: 44 }], [{ ship: 'BOMBER', x: 24, y: 20, id: 'REACTIVE_PLATES' }]);
    const mark = side(s, 'DEFENSE')[0]!;
    still(mark);
    const plates = MODULES.REACTIVE_PLATES.effect.plates![0];
    expect(mark.plates).toBe(plates);
    let lost = 0;
    run(s, 30, (events) => {
      for (const e of events) if (e.kind === 'PLATE') { lost++; expect(e).toMatchObject({ to: mark.idx, left: plates - lost }); expect(mark.hp).toBe(mark.maxHp); }
    });
    expect(lost).toBe(plates);
    expect(mark.hp).toBeLessThan(mark.maxHp);
  });

  it('light, quick fire answers it: a drone’s blow takes a plate as surely as a Sniper’s', () => {
    const s = lab([{ ship: 'SWARM', x: 24, y: 38 }], [{ ship: 'BULWARK', x: 24, y: 26, id: 'REACTIVE_PLATES', level: 3 }]);
    const mark = side(s, 'DEFENSE')[0]!;
    still(mark);
    run(s, 12, () => undefined);
    expect(mark.plates).toBe(0);
  });
});

describe('Run-up: the way a ship has flown goes into its next blow', () => {
  const blowAfter = (startY: number, id?: ModuleId): number[] => {
    const s = lab([{ ship: 'HUNTER', x: 24, y: startY, ...(id ? { id } : {}) }], [{ ship: 'SNIPER', x: 24, y: 20 }]);
    const mark = side(s, 'DEFENSE')[0]!;
    still(mark); mark.maxHp = mark.hp = 1e6;
    const hits: number[] = [];
    run(s, 15, (events) => { for (const e of events) if (e.kind === 'HIT' && e.to === mark.idx) hits.push(e.amount); });
    return hits;
  };

  it('a long way in makes the first blow heavy, and only the first', () => {
    const plain = blowAfter(60), far = blowAfter(60, 'RUN_UP');
    expect(far[0]).toBeCloseTo(plain[0]! * (1 + MODULES.RUN_UP.effect.runUpPct![0] / 100), 6);
    expect(far[2]).toBeLessThan(plain[2]! * 1.1);
  });

  it('meeting it early answers it: a short way in carries only its share', () => {
    const plain = blowAfter(33)[0]!, near = blowAfter(33, 'RUN_UP')[0]!, far = blowAfter(60, 'RUN_UP')[0]!;
    expect(RUN_UP.tiles).toBeGreaterThan(6);
    expect(near).toBeGreaterThan(plain);
    expect(near).toBeLessThan(far);
  });

  it('moving up for those behind it is no run: only the way to its mark fills it', () => {
    const s = lab([{ ship: 'HUNTER', x: 24, y: 40, id: 'RUN_UP' }, { ship: 'HUNTER', x: 24, y: 43 }, { ship: 'HUNTER', x: 24, y: 46 }], [{ ship: 'BULWARK', x: 24, y: 20 }]);
    const u = side(s, 'ATTACK')[0]!, mark = side(s, 'DEFENSE')[0]!;
    still(mark); mark.maxHp = mark.hp = 1e6;
    let had = 0, at = u.sy, moved = 0, gained = 0;
    run(s, 15, () => {
      if (u.pressed) { moved += Math.abs(u.sy - at); gained += Math.max(0, u.run - had); }
      had = u.run; at = u.sy;
    });
    expect(moved).toBeGreaterThan(0.5);
    expect(gained).toBe(0);
  });
});

describe('Tether: linked ships share what one of them takes', () => {
  const linked = (gap: number, id?: ModuleId): { taken: number[]; links: number } => {
    const part = id ? { id } : {};
    const s = lab([{ ship: 'SNIPER', x: 24, y: 44 }], [{ ship: 'BULWARK', x: 24, y: 20, ...part }, { ship: 'BULWARK', x: 24 + gap, y: 20, ...part }]);
    side(s, 'DEFENSE').forEach(still);
    let links = 0;
    run(s, 10, (events) => { links += events.filter((e) => e.kind === 'TETHER').length; });
    return { taken: side(s, 'DEFENSE').map((u) => u.maxHp - u.hp), links };
  };

  it('moves its share to the partner, and neither makes nor saves damage', () => {
    const bare = linked(5), tied = linked(5, 'TETHER');
    const share = MODULES.TETHER.effect.tetherPct![0] / 100;
    const total = bare.taken[0]! + bare.taken[1]!;
    expect(tied.links).toBeGreaterThan(0);
    expect(tied.taken[0]! + tied.taken[1]!).toBeCloseTo(total, 6);
    expect(Math.min(...tied.taken)).toBeCloseTo(total * share, 6);
  });

  it('a linked Shield takes its share on its barrier while it stands', () => {
    const s = lab([{ ship: 'SNIPER', x: 24, y: 44 }], [{ ship: 'BULWARK', x: 24, y: 20, id: 'TETHER' }, { ship: 'SHIELD', x: 29, y: 16, id: 'TETHER' }]);
    side(s, 'DEFENSE').forEach(still);
    const [tank, shield] = side(s, 'DEFENSE');
    let links = 0, least = shield!.barrierMax;
    run(s, 10, (events) => { links += events.filter((e) => e.kind === 'TETHER').length; least = Math.min(least, shield!.barrier); });
    expect(links).toBeGreaterThan(0);
    expect(tank!.hp).toBeLessThan(tank!.maxHp);
    expect(least).toBeLessThan(shield!.barrierMax);
    expect(shield!.hp).toBe(shield!.maxHp);
  });

  it('parting them answers it: past its reach nothing is shared', () => {
    expect(linked(TETHER.radius + 2, 'TETHER').links).toBe(0);
  });
});

describe('Evade: hurt past its mark, a ship leaps back once', () => {
  it('leaps away from what struck it, once in a battle', () => {
    const s = lab([{ ship: 'HUNTER', x: 24, y: 44, id: 'EVADE' }], [{ ship: 'SNIPER', x: 24, y: 20 }]);
    const u = side(s, 'ATTACK')[0]!;
    u.maxHp = 1000; u.hp = 1000 * (MODULES.EVADE.effect.evadeAt![0] / 100) + 1;
    u.speed = 0;
    let leaps = 0, from = 0;
    run(s, 6, (events) => { for (const e of events) if (e.kind === 'EVADE') { leaps++; from = u.sy; } });
    expect(leaps).toBe(1);
    expect(u.sy - from).toBeGreaterThan(EVADE.tiles * 0.6);
  });

  it('leaps as far with a ship of its own side behind it', () => {
    const s = lab([{ ship: 'HUNTER', x: 24, y: 44, id: 'EVADE' }, { ship: 'BOMBER', x: 24.4, y: 47.5 }], [{ ship: 'SNIPER', x: 24, y: 20 }]);
    const u = side(s, 'ATTACK')[0]!, behind = side(s, 'ATTACK')[1]!;
    still(behind);
    u.maxHp = 1000; u.hp = 1000 * (MODULES.EVADE.effect.evadeAt![0] / 100) + 1; u.speed = 0;
    let from = Number.NaN;
    run(s, 6, (events) => { if (events.some((e) => e.kind === 'EVADE' && e.by === u.idx)) from = u.sy; });
    expect(u.sy - from).toBeGreaterThan(EVADE.tiles * 0.6);
  });

  it('shots already on their way to it miss as it leaps', () => {
    const s = lab([{ ship: 'HUNTER', x: 24, y: 44, id: 'EVADE' }], [{ ship: 'SNIPER', x: 22, y: 20 }, { ship: 'SNIPER', x: 26, y: 20 }]);
    const u = side(s, 'ATTACK')[0]!;
    u.maxHp = 1000; u.hp = 1000 * (MODULES.EVADE.effect.evadeAt![0] / 100) + 1; u.speed = 0;
    let after = -1;
    run(s, 6, (events) => {
      if (events.some((e) => e.kind === 'EVADE')) after = s.bolts.filter((b) => b.to === u.idx).length + u.incomingDmg;
    });
    expect(after).toBe(0);
  });

  it('one heavy blow answers it: a ship struck down outright never leaps', () => {
    const s = lab([{ ship: 'HUNTER', x: 24, y: 44, id: 'EVADE' }], [{ ship: 'SNIPER', x: 24, y: 20 }]);
    side(s, 'ATTACK')[0]!.hp = 5;
    expect(first(s, 8, 'EVADE')).toBeUndefined();
    expect(side(s, 'ATTACK')[0]!.alive).toBe(false);
  });
});

describe('Avenger: allies falling near it load one heavy blow', () => {
  const avenge = (gap: number, fallen: number): { heavy: number; plain: number } => {
    const s = lab(
      [{ ship: 'SNIPER', x: 24, y: 44, id: 'AVENGER' }, ...Array.from({ length: 3 }, (_, i): Put => ({ ship: 'BOMBER', x: 24 + gap, y: 40 + i * 3 }))],
      [{ ship: 'BULWARK', x: 24, y: 20 }],
    );
    const [gun, ...near] = side(s, 'ATTACK');
    const mark = side(s, 'DEFENSE')[0]!;
    s.ships.forEach((u) => { if (u !== gun) still(u); });
    mark.maxHp = mark.hp = 1e6;
    const hits: number[] = [];
    near.slice(0, fallen).forEach((u) => { u.hp = 0; u.alive = false; });
    run(s, 12, (events) => { for (const e of events) if (e.kind === 'HIT' && e.by === gun!.idx) hits.push(e.amount); });
    return { heavy: Math.max(...hits), plain: Math.min(...hits) };
  };

  it('fires one heavy blow once enough have fallen near it, then an ordinary one', () => {
    const { heavy, plain } = avenge(4, AVENGE.pips);
    const armor = FIELD_ROLE.BULWARK.armor;
    expect(heavy + armor).toBeCloseTo((plain + armor) * (1 + MODULES.AVENGER.effect.avengePct![0] / 100), 6);
  });

  it('a Swarm’s drones count as one ship together, in whatever order the fallen fall', () => {
    const drones = bodiesOf('SWARM');
    const load = (grief: number): boolean => avenges({ plates: 0, evadeAt: 0, runUpPct: 0, run: 0, avengePct: 50, grief });
    const fall = (whole: number, single: number, grief: number): void => {
      if (whole === 0 && single === 0) { expect(load(grief)).toBe(true); return; }
      expect(load(grief)).toBe(false);
      if (whole > 0) fall(whole - 1, single, grief + 1);
      if (single > 0) fall(whole, single - 1, grief + 1 / drones);
    };
    for (let whole = 0; whole <= AVENGE.pips; whole++) fall(whole, (AVENGE.pips - whole) * drones, 0);
  });

  it('too few, or too far off, load nothing', () => {
    const few = avenge(4, AVENGE.pips - 1), far = avenge(AVENGE.radius + 6, AVENGE.pips);
    expect(few.heavy).toBeCloseTo(few.plain, 6);
    expect(far.heavy).toBeCloseTo(far.plain, 6);
  });
});

describe('the field stays fair with the new parts', () => {
  it('the same fleet with the same parts on both sides draws, bit for bit', () => {
    const worn = (ship: ShipType, id: ModuleId): FleetShip[] => [0, 1].map(() => ({ ship, level: 1, hpLost: 0, modules: [{ id, level: 2 }] }));
    const f = [...worn('BULWARK', 'TETHER'), ...worn('SHIELD', 'REACTIVE_PLATES'), ...worn('HUNTER', 'RUN_UP'), ...worn('SNIPER', 'RICOCHET'), ...worn('SHREDDER', 'EVADE'), ...worn('BOMBER', 'AVENGER')];
    const places = f.map((_, i) => ({ x: 14 + (i % 4) * 6, y: 44 + Math.floor(i / 4) * 6 }));
    const s = createField({
      seed: 3, attack: { fleet: f, places },
      defence: { fleet: f, formation: 'STANDARD', places: places.map((p) => ({ x: p.x, y: MEYDAN.depth - p.y })) },
    });
    const seen = new Set<string>();
    run(s, MEYDAN.maxSeconds, (events) => { for (const e of events) seen.add(e.kind); });
    const left = (team: 'ATTACK' | 'DEFENSE'): number => side(s, team).reduce((n, u) => n + u.hp, 0);
    expect(left('ATTACK')).toBe(left('DEFENSE'));
    for (const kind of ['RICOCHET', 'PLATE', 'TETHER', 'EVADE']) expect(seen, kind).toContain(kind);
  });
});
