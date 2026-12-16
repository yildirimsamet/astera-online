import { describe, expect, it } from 'vitest';
import {
  BASE_SIDES, FORMATIONS, MEYDAN, SIEGE, battleResult, queueBattleCapsules, createBattle, fieldToWorld, formationPlaces, orderShips, packedPlaces, placeRoom,
  MAX_BATTLE_COMMANDS, runBattle, sampleKm5Base, sampleKm5Garrisons, sampleShips, stepBattle, surrenderBattle, validateBattle, validatePlan,
  type BaseSide, type BattleState, type FleetShip, type SiegeLayoutItem,
} from '../src/siege2d/index.js';
import { roomOf } from '../src/siege2d/ways.js';
import { SHIPS, SHIP_TYPES, type ShipType } from '../src/base2d/ships.js';

/** Two phases (owner 2026-12-06, docs/meydan-kusatma-plani-2026-12-06.md §2): the field, the flight in, the siege. */
const FLEET: FleetShip[] = [...sampleShips('SHIELD', 3, 2), ...sampleShips('SNIPER', 3, 6), ...sampleShips('SWARM', 3, 2), ...sampleShips('BOMBER', 3, 2)];
const plan = (fleet: readonly FleetShip[], side: BaseSide = 'S') => ({ side, places: formationPlaces(fleet, 'STANDARD', 'ATTACK') });

function battle(opts: { fleet?: FleetShip[]; side?: BaseSide; held?: { buildingId: string; ships: FleetShip[] }[]; layout?: SiegeLayoutItem[]; seed?: number } = {}): BattleState {
  const fleet = opts.fleet ?? FLEET;
  return createBattle({ layout: opts.layout ?? sampleKm5Base(), seed: opts.seed ?? 9, fleet, plan: plan(fleet, opts.side), held: opts.held ?? [], formation: 'STANDARD' });
}
const runTo = (b: BattleState, phase: BattleState['phase']) => { while (b.phase !== phase && !b.finished) stepBattle(b); return b; };
const runAll = (b: BattleState) => { while (!b.finished) stepBattle(b); return b; };

describe('where the field lies', () => {
  it('each side\'s field is outside the base, its defender line nearer the base than its attacker line', () => {
    for (const side of BASE_SIDES) {
      for (const [x, y] of [[0, 0], [MEYDAN.width, 0], [0, MEYDAN.depth], [MEYDAN.width, MEYDAN.depth]] as const) {
        const w = fieldToWorld(side, x, y);
        expect(w.x < 0 || w.y < 0 || w.x > SIEGE.size || w.y > SIEGE.size).toBe(true);
      }
      const dist = (p: { x: number; y: number }) => Math.hypot(p.x - SIEGE.size / 2, p.y - SIEGE.size / 2);
      expect(dist(fieldToWorld(side, MEYDAN.width / 2, 0))).toBeLessThan(dist(fieldToWorld(side, MEYDAN.width / 2, MEYDAN.depth)));
    }
  });
});

describe('the plan the attacker sends', () => {
  it('takes one place per fleet ship, each inside its own strip', () => {
    expect(validatePlan(plan(FLEET), FLEET)).toBeNull();
    expect(validatePlan({ side: 'S', places: plan(FLEET).places.slice(1) }, FLEET)).toBe('BAD_PLAN');
    expect(validatePlan({ side: 'S', places: plan(FLEET).places.map((p, i) => (i === 0 ? { x: p.x, y: 2 } : p)) }, FLEET)).toBe('BAD_PLAN');
    expect(validatePlan({ side: 'S', places: plan(FLEET).places.map((p, i) => (i === 0 ? { x: Number.NaN, y: p.y } : p)) }, FLEET)).toBe('BAD_PLAN');
    expect(validatePlan({ side: 'Q' as BaseSide, places: plan(FLEET).places }, FLEET)).toBe('BAD_PLAN');
  });
});

describe('the two phases', () => {
  it('no building is touched while the fleets fight on the field', () => {
    const b = battle({ held: sampleKm5Garrisons() });
    runTo(b, 'ENTRY');
    expect(b.siege.buildings.every((x) => x.hp === x.maxHp)).toBe(true);
    expect(b.field.finished).toBe(true);
  });
  it('with no fleet at home the field is over at once and the ships fly in from the side chosen', () => {
    for (const side of BASE_SIDES) {
      const b = battle({ side });
      expect(b.field.finished || (stepBattle(b), b.field.finished)).toBe(true);
      runTo(b, 'SIEGE');
      expect(b.entryAt).toBeLessThanOrEqual(2);
      const near = (x: number, y: number) => (side === 'S' ? SIEGE.size - y : side === 'N' ? y : side === 'E' ? SIEGE.size - x : x);
      for (const u of b.siege.units.filter((u) => u.alive)) expect(near(u.x, u.y)).toBeLessThanOrEqual(4.5); // 3.4 tiles in at most (two rows), plus a Swarm drone's ring
    }
  });
  it('a fleet left with only ships that cannot fight is beaten on the field: no siege, no capsule thrown (R2-F3)', () => {
    const layout: SiegeLayoutItem[] = [
      { id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', level: 1, x: 19, y: 19 },
      { id: 'hut', kind: 'BUILDING', type: 'BUILDER_DOCK', level: 1, x: 10, y: 10 },
    ];
    const b = battle({ fleet: sampleShips('REPAIR', 1, 1), layout, held: [{ buildingId: 'fh', ships: sampleShips('SHIELD', 5, 5) }] });
    queueBattleCapsules(b, [{ tick: 0, capsule: 'PLASMA', x: 11, y: 11 }]);
    runAll(b);
    expect(b.field.winner).toBe('DEFENSE');
    expect(b.phase).toBe('FIELD');
    expect(battleResult(b).percent).toBe(0);
  });
  it('a fleet beaten on the field never reaches the base: 0 %, every ship lost', () => {
    const fleet = sampleShips('SNIPER', 1, 2);
    const b = runAll(battle({ fleet, held: [{ buildingId: 'x', ships: sampleShips('HUNTER', 3, 6) }] }));
    const r = battleResult(b);
    expect(b.phase).toBe('FIELD');
    expect(r.percent).toBe(0);
    expect(r.ships.map((s) => s.alive)).toEqual([false, false]);
    expect(r.defenders).toHaveLength(6);
  });
  it('walls from the layout stand in the siege with their hit points', () => {
    const walls: SiegeLayoutItem[] = Array.from({ length: 10 }, (_, i) => ({ id: `w${i}`, kind: 'WALL', type: 'ENERGY_WALL', level: 1, x: 10 + i, y: 30 }));
    const layout = [...sampleKm5Base(), ...walls];
    const b = battle({ layout });
    const standing = layout.filter((i) => i.kind === 'WALL').length;
    expect(b.siege.walls.filter((w) => w > 0)).toHaveLength(standing);
  });
  it('the whole battle, field and siege, lasts three minutes at most', () => {
    const b = runAll(battle({ fleet: sampleShips('SHIELD', 1, 1) }));
    expect(b.tick).toBeLessThanOrEqual(SIEGE.maxTicks);
  });
  it('is the same battle from the same seed, plan and orders', () => {
    const one = battle({ held: sampleKm5Garrisons(), seed: 4 });
    const two = battle({ held: sampleKm5Garrisons(), seed: 4 });
    for (const b of [one, two]) { runTo(b, 'SIEGE'); orderShips(b, { tick: b.tick, ships: [0, 1], building: 'ch' }); runAll(b); }
    expect(battleResult(one)).toEqual(battleResult(two));
  });
  it('the attacker can call it off on the field', () => {
    const b = battle({ held: sampleKm5Garrisons() });
    stepBattle(b);
    surrenderBattle(b);
    stepBattle(b);
    expect(b.finished).toBe(true);
  });
});

describe('the advance on the base (owner 2026-12-06: the fleet goes on from where it stands)', () => {
  const alive = (b: BattleState) => b.entries.filter((e) => Number.isFinite(e.x));
  it('keeps its line: nobody overtakes', () => {
    const b = runTo(battle({ held: sampleKm5Garrisons() }), 'ENTRY');
    const es = alive(b);
    expect(es.length).toBeGreaterThan(1);
    for (const a of es) for (const c of es) if (a.fromY < c.fromY - 0.01) expect(a.y).toBeLessThanOrEqual(c.y + 1e-6);
    // Its depth stays too: a ship a tile behind another still comes in behind it.
    for (const a of es) for (const c of es) if (a.fromY < c.fromY - 1) expect(a.y).toBeLessThan(c.y);
  });
  it('a ship with room keeps its lane', () => {
    const fleet = sampleShips('SNIPER', 1, 4);
    const b = createBattle({ layout: sampleKm5Base(), seed: 2, fleet, plan: { side: 'S', places: fleet.map((_, i) => ({ x: 14 + i * 4, y: MEYDAN.depth - 3 })) }, held: [], formation: 'STANDARD' });
    const es = alive(runTo(b, 'ENTRY'));
    expect(es).toHaveLength(4);
    for (const e of es) expect(e.x).toBeCloseTo(e.fromX, 6);
  });
  it('no two ships come in on top of one another: the strip is shallow, so a crowded line spreads along it (owner 2026-12-07)', () => {
    const fleet = [...sampleShips('SHIELD', 3, 4), ...sampleShips('SNIPER', 3, 8), ...sampleShips('BOMBER', 3, 6), ...sampleShips('HUNTER', 3, 6), ...sampleShips('SWARM', 3, 4)];
    for (const side of BASE_SIDES) {
      const b = runTo(battle({ fleet, side }), 'ENTRY');
      const room = (k: number) => (fleet[k]!.ship === 'SWARM' ? 0.8 : 0) + roomOf(fleet[k]!.ship);
      const es = b.entries.map((e, k) => ({ ...e, k })).filter((e) => Number.isFinite(e.x));
      expect(es.length).toBeGreaterThan(20);
      for (const e of es) {
        expect(e.x >= 1 && e.y >= 1 && e.x <= SIEGE.size - 1 && e.y <= SIEGE.size - 1).toBe(true);
        for (const o of es) if (o.k > e.k) expect(Math.hypot(e.x - o.x, e.y - o.y)).toBeGreaterThanOrEqual(room(e.k) + room(o.k) - 1e-6);
      }
    }
  });
  it('a ship coming in by a building at the edge lands beside it, not inside it (R2-F10)', () => {
    const layout: SiegeLayoutItem[] = [
      { id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', level: 5, x: 19, y: 19 },
      { id: 'edge', kind: 'BUILDING', type: 'ALLOY_STORAGE', level: 1, x: 20, y: 36 },
    ];
    for (const ship of ['SHIELD', 'SWARM'] as const) {
      const fleet = sampleShips(ship, 1, 1);
      const b = createBattle({ layout, seed: 1, fleet, plan: { side: 'S', places: [{ x: 24.5, y: 30 }] }, held: [], formation: 'STANDARD' });
      runTo(b, 'SIEGE');
      for (const u of b.siege.units) expect(u.x >= 20 - 0.01 && u.x < 23 && u.y >= 36 && u.y < 39, `${ship} ${u.x.toFixed(2)},${u.y.toFixed(2)}`).toBe(false);
    }
  });
  it('a crowded fleet comes in side by side, none on top of another (R2-F10)', () => {
    const fleet = sampleShips('SWARM', 1, 30);
    const b = runTo(battle({ fleet, layout: [{ id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', level: 1, x: 19, y: 19 }] }), 'ENTRY');
    const r = 0.8 + roomOf('SWARM');
    for (let i = 0; i < b.entries.length; i++) {
      for (let j = i + 1; j < b.entries.length; j++) {
        const a = b.entries[i]!, c = b.entries[j]!;
        expect(Math.hypot(a.x - c.x, a.y - c.y)).toBeGreaterThanOrEqual(2 * r - 1e-6);
      }
    }
  });
  it('flies at a speed the eye follows, so a fleet further out takes longer', () => {
    const at = (y: number) => {
      const fleet = sampleShips('SWARM', 1, 4);
      const b = createBattle({ layout: sampleKm5Base(), seed: 2, fleet, plan: { side: 'S', places: fleet.map((_, i) => ({ x: 18 + i * 3, y })) }, held: [], formation: 'STANDARD' });
      runTo(b, 'ENTRY');
      const seconds = (b.siegeAt - b.entryAt) / 30;
      for (const e of alive(b)) expect(Math.hypot(e.x - e.fromX, e.y - e.fromY) / seconds).toBeLessThanOrEqual(9);
      expect(seconds).toBeGreaterThanOrEqual(1);
      return seconds;
    };
    expect(at(MEYDAN.depth - 1)).toBeGreaterThan(at(MEYDAN.depth - MEYDAN.deploy + 1));
  });
});

describe('orders in the siege', () => {
  const pylonBase: SiegeLayoutItem[] = [
    { id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', level: 1, x: 30, y: 30 },
    { id: 'ap', kind: 'BUILDING', type: 'ARC_PYLON', level: 1, x: 3, y: 3 },
  ];
  it('a hidden pylon left alone shows itself: the fleet goes for it, it is not left waiting out the clock (R2-F4)', () => {
    const r = battleResult(runAll(battle({ fleet: sampleShips('LANCER', 4, 6), layout: pylonBase })));
    expect(r.percent).toBe(100);
    expect(r.stars).toBe(3);
  });
  it('an order to a building not yet seen is not taken (R2-F4)', () => {
    const b = battle({ fleet: sampleShips('LANCER', 4, 6), layout: pylonBase });
    orderShips(b, { tick: 0, ships: [0, 1, 2, 3, 4, 5], building: 'ap' });
    runTo(b, 'SIEGE');
    stepBattle(b);
    const ap = b.siege.buildings.find((x) => x.id === 'ap')!;
    expect(ap.revealed).toBe(false);
    expect(b.siege.units.some((u) => u.order === ap.idx)).toBe(false);
  });
  it('ships told to strike a building go for it before anything else', () => {
    const b = runTo(battle(), 'SIEGE');
    const far = b.siege.buildings.filter((x) => x.alive).sort((p, q) => q.cy - p.cy || p.idx - q.idx).at(-1)!;
    orderShips(b, { tick: b.tick, ships: [0, 1], building: far.id });
    const first = new Map<number, number>();
    for (let i = 0; i < 60 * 30 && !b.finished; i++) {
      stepBattle(b);
      for (const u of b.siege.units) if (u.drop <= 1 && u.target?.kind === 'BUILDING' && !first.has(u.idx)) first.set(u.idx, u.target.idx);
    }
    expect([...first.values()].length).toBeGreaterThan(0);
    for (const idx of first.values()) expect(idx).toBe(far.idx);
  });
  it('an order for a fallen building or a lost ship is ignored', () => {
    const b = runTo(battle(), 'SIEGE');
    expect(() => { orderShips(b, { tick: b.tick, ships: [99], building: 'nope' }); stepBattle(b); }).not.toThrow();
  });
});

describe('the result', () => {
  it('reports every fleet ship by its place in the fleet, losses from both phases, defenders by bay', () => {
    const held = sampleKm5Garrisons();
    const b = runAll(battle({ held }));
    const r = battleResult(b);
    expect(r.ships.map((s) => s.drop)).toEqual(FLEET.map((_, i) => i));
    expect(r.ships.map((s) => s.ship)).toEqual(FLEET.map((f) => f.ship));
    expect(r.defenders).toHaveLength(held.reduce((n, h) => n + h.ships.length, 0));
  });
});

describe('the stored commands (server and replay)', () => {
  const input = { layout: sampleKm5Base(), seed: 3, fleet: FLEET, held: sampleKm5Garrisons(), formation: 'STANDARD' as const };
  const planCmd = { tick: 0 as const, ...plan(FLEET) };
  it('a battle is one plan first, then orders and capsules in time order', () => {
    expect(validateBattle([planCmd], FLEET, {})).toEqual({ ok: true });
    expect(validateBattle([], FLEET, {})).toEqual({ ok: false, index: 0, code: 'NO_PLAN' });
    expect(validateBattle([{ tick: 5, ships: [0], building: 'ch' }], FLEET, {})).toEqual({ ok: false, index: 0, code: 'NO_PLAN' });
    expect(validateBattle([planCmd, planCmd], FLEET, {})).toMatchObject({ ok: false, index: 1, code: 'BAD_PLAN' });
    expect(validateBattle([planCmd, { tick: 90, ships: [0], building: 'ch' }, { tick: 30, ships: [1], building: 'ch' }], FLEET, {}))
      .toMatchObject({ ok: false, index: 2, code: 'OUT_OF_ORDER' });
    expect(validateBattle([planCmd, { tick: 30, ships: [FLEET.length], building: 'ch' }], FLEET, {})).toMatchObject({ ok: false, index: 1, code: 'BAD_ORDER' });
    expect(validateBattle([planCmd, { tick: 30, ships: [], building: 'ch' }], FLEET, {})).toMatchObject({ ok: false, index: 1, code: 'BAD_ORDER' });
    expect(validateBattle([planCmd, { tick: 30, capsule: 'RAGE', x: 5, y: 5 }], FLEET, {})).toMatchObject({ ok: false, index: 1, code: 'NO_CAPSULE_LEFT' });
    expect(validateBattle([planCmd, { tick: 30, capsule: 'RAGE', x: 5, y: 5 }], FLEET, { RAGE: 1 })).toEqual({ ok: true });
  });
  it('a battle holds a bounded number of commands, and an order names each ship once (R2 S1)', () => {
    expect(validateBattle([planCmd, { tick: 30, ships: [0, 0], building: 'ch' }], FLEET, {})).toMatchObject({ ok: false, index: 1, code: 'BAD_ORDER' });
    const many = Array.from({ length: MAX_BATTLE_COMMANDS }, (_, k) => ({ tick: k, ships: [0], building: 'ch' }));
    expect(validateBattle([planCmd, ...many], FLEET, {})).toEqual({ ok: true });
    expect(validateBattle([planCmd, ...many, { tick: MAX_BATTLE_COMMANDS, ships: [0], building: 'ch' }], FLEET, {}))
      .toMatchObject({ ok: false, index: MAX_BATTLE_COMMANDS + 1, code: 'TOO_MANY' });
  });
  it('runs the same battle the live screen runs', () => {
    const live = createBattle({ ...input, plan: plan(FLEET) });
    runTo(live, 'SIEGE');
    const order = { tick: live.tick + 15, ships: [0, 1, 2], building: 'ch' };
    orderShips(live, order);
    runAll(live);
    const again = runBattle(input, [planCmd, order], null);
    expect(battleResult(again)).toEqual(battleResult(live));
  });
  it('a battle called off at a tick ends there', () => {
    const b = runBattle(input, [planCmd], 200);
    expect(b.finished).toBe(true);
    expect(b.tick).toBeLessThanOrEqual(201);
  });
});

describe('capsules in both phases (owner 2026-12-06)', () => {
  const input = { layout: sampleKm5Base(), seed: 3, fleet: FLEET, held: [{ buildingId: 'x', ships: sampleShips('SHIELD', 3, 3) }], formation: 'STANDARD' as const };
  const planCmd = { tick: 0 as const, ...plan(FLEET) };
  const fieldMid = fieldToWorld('S', MEYDAN.width / 2, MEYDAN.depth / 2);
  it('the battle ground is the base and the chosen side\'s field, nothing else', () => {
    const at = (x: number, y: number) => validateBattle([planCmd, { tick: 30, capsule: 'RAGE', x, y }], FLEET, { RAGE: 1 });
    expect(at(fieldMid.x, fieldMid.y)).toEqual({ ok: true });
    expect(at(20, 20)).toEqual({ ok: true });
    const north = fieldToWorld('N', MEYDAN.width / 2, MEYDAN.depth / 2);
    expect(at(north.x, north.y)).toMatchObject({ ok: false, code: 'BAD_POSITION' });
    expect(at(Number.NaN, 3)).toMatchObject({ ok: false, code: 'BAD_POSITION' });
  });
  it('plasma thrown on the field strikes the defenders standing in it', () => {
    const b = createBattle({ ...input, plan: plan(FLEET) });
    for (let i = 0; i < 30; i++) stepBattle(b);
    const shield = b.field.ships.find((u) => u.team === 'DEFENSE')!;
    const at = fieldToWorld('S', shield.x, shield.y);
    const before = shield.hp;
    queueBattleCapsules(b, [{ tick: b.tick, capsule: 'PLASMA', x: at.x, y: at.y }]);
    for (let i = 0; i < 20; i++) stepBattle(b);
    expect(before - shield.hp).toBeGreaterThanOrEqual(shield.maxHp * 0.24 - 1e-6);   // two bolts in 20 ticks, 12 % of max hp each (Faz 5)
    expect(battleResult(b).capsulesUsed).toEqual({ PLASMA: 1 });
  });
  it('a ship comes into the siege as hurt as the field left it, as a share of its hull (owner 2026-12-07)', () => {
    const fleet = sampleShips('SHIELD', 3, 2);
    const b = createBattle({ layout: sampleKm5Base(), seed: 4, fleet, plan: plan(fleet), held: [], formation: 'STANDARD' });
    const [one] = b.field.ships.filter((u) => u.team === 'ATTACK');
    one!.hp = one!.maxHp * 0.4;
    runTo(b, 'SIEGE');
    const u = b.siege.units.find((x) => x.team === 'ATTACK' && x.drop === one!.fleetIdx)!;
    expect(u.hp / u.maxHp).toBeCloseTo(one!.hp / one!.maxHp, 6);
  });
  it('rage on the field makes the attackers in it strike harder', () => {
    const hits = (rage: boolean) => {
      const b = createBattle({ ...input, plan: plan(FLEET) });
      // Thrown when the first shot flies, on the attacker with the most of its own side within the capsule's reach, so it
      // catches them however deep they lined up (their middle can fall between two rows).
      let shooterIdx = -1;
      while (b.phase === 'FIELD' && shooterIdx < 0) {
        stepBattle(b);
        const h = b.field.events.find((e) => e.kind === 'HIT' && b.field.ships[e.by]!.team === 'ATTACK');
        if (h?.kind === 'HIT') shooterIdx = h.by;
      }
      if (rage && shooterIdx >= 0) {
        const shooter = b.field.ships[shooterIdx]!;
        const mid = fieldToWorld('S', shooter.x, shooter.y);
        queueBattleCapsules(b, [{ tick: b.tick, capsule: 'RAGE', x: mid.x, y: mid.y }]);
      }
      let dealt = 0;
      for (let i = 0; i < 6 * 30 && b.phase === 'FIELD'; i++) {
        stepBattle(b);
        for (const e of b.field.events) if (e.kind === 'HIT' && e.by === shooterIdx) dealt += e.amount;
      }
      return dealt;
    };
    expect(hits(true)).toBeGreaterThan(hits(false));
  });
  it('a capsule thrown at the base while the fleets still fight waits for the siege', () => {
    const b = createBattle({ ...input, plan: plan(FLEET) });
    queueBattleCapsules(b, [{ tick: 5, capsule: 'PLASMA', x: 20, y: 20 }]);
    runTo(b, 'SIEGE');
    expect(b.field.zones).toHaveLength(0);
    for (let i = 0; i < 3; i++) stepBattle(b);
    expect(b.siege.capsulesUsed).toEqual({ PLASMA: 1 });
  });
});

describe('the four fields', () => {
  it('no two fields share ground, not even at a corner', () => {
    const box = (side: (typeof BASE_SIDES)[number]) => {
      const a = fieldToWorld(side, 0, 0), b = fieldToWorld(side, MEYDAN.width, MEYDAN.depth);
      return { x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y) };
    };
    for (const p of BASE_SIDES) for (const q of BASE_SIDES) {
      if (p === q) continue;
      const a = box(p), b = box(q);
      expect(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1, `${p}/${q}`).toBe(false);
    }
  });
});

/** R2 S3 (P14): the server holds a plan to the rule the line-up screen keeps: every ship's room inside the strip, none on another. */
describe('a plan is held to the line-up rule', () => {
  const HOUSING_CAP = 240;
  const full = (ship: ShipType): FleetShip[] => sampleShips(ship, 1, Math.floor(HOUSING_CAP / SHIPS[ship].housing));
  it('ships stacked on one spot, or a room over the strip front, are refused', () => {
    const stacked = sampleShips('SHIELD', 1, 20);
    expect(validatePlan({ side: 'S', places: stacked.map(() => ({ x: 24, y: 40 })) }, stacked)).toBe('BAD_PLAN');
    const one = sampleShips('SHIELD', 1, 1);
    expect(validatePlan({ side: 'S', places: [{ x: 24, y: MEYDAN.depth - MEYDAN.deploy }] }, one), 'its room crosses the front').toBe('BAD_PLAN');
    expect(validatePlan({ side: 'S', places: [{ x: 24, y: MEYDAN.depth - MEYDAN.deploy + placeRoom('SHIELD') }] }, one)).toBeNull();
  });
  it('every line-up the game lays itself passes, up to a full fleet of any one kind or a mix', () => {
    const fleets = [
      ...SHIP_TYPES.map(full),
      [...sampleShips('SWARM', 1, 3), ...sampleShips('HUNTER', 1, 4)],
      [...sampleShips('SHIELD', 1, 6), ...sampleShips('SWARM', 1, 10), ...sampleShips('SNIPER', 1, 30), ...sampleShips('BOMBER', 1, 10), ...sampleShips('LANCER', 1, 4)],
    ];
    for (const fleet of fleets) for (const f of FORMATIONS) {
      expect(validatePlan({ side: 'S', places: formationPlaces(fleet, f, 'ATTACK') }, fleet), `${fleet[0]!.ship}×${String(fleet.length)} ${f}`).toBeNull();
    }
  });
});


describe('a full fleet always has a line-up (R2 S3)', () => {
  it('any full fleet of two kinds, in any share, packs into the strip', () => {
    for (const a of SHIP_TYPES) for (const b of SHIP_TYPES) for (const share of [0.25, 0.5, 0.75, 0.9]) {
      const na = Math.floor((240 * share) / SHIPS[a].housing), nb = Math.floor((240 - na * SHIPS[a].housing) / SHIPS[b].housing);
      const fleet = [...sampleShips(a, 1, na), ...sampleShips(b, 1, nb)];
      expect(validatePlan({ side: 'S', places: packedPlaces(fleet) }, fleet), `${a}×${String(na)} ${b}×${String(nb)}`).toBeNull();
    }
  });
});
