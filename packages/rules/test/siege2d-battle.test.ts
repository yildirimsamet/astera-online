import { describe, expect, it } from 'vitest';
import {
  BASE_SIDES, FORMATIONS, MEYDAN, SIEGE, battleResult, queueBattleCapsules, createBattle, fieldToWorld, fleetAfterBattle, formationPlaces, orderShips, packedPlaces, placeRoom,
  MAX_BATTLE_COMMANDS, STEALTH_SECONDS, hashBattle, runBattle, sampleKm5Base, sampleKm5Garrisons, sampleShips, stepBattle, surrenderBattle, takesCapsule, takesOrders, validateBattle, validatePlan,
  type BaseSide, type BattleState, type FleetShip, type SiegeLayoutItem, type SiegeUnit,
} from '../src/siege2d/index.js';
import { roomOf } from '../src/siege2d/ways.js';
import { SHIPS, SHIP_TYPES, type ShipType } from '../src/base2d/ships.js';
import { CAPSULE_TYPES, levelsOf, limitAt } from '../src/base2d/index.js';
import { homeLine } from './homeLine.js';

/** The most room any base's hangars ever hold: every one it may have, at its Command Center's top level. */
const FULL_ROOM = Math.max(...Array.from({ length: 10 }, (_, i) => i + 1)
  .map((km) => limitAt('FLEET_HANGAR', km) * levelsOf('FLEET_HANGAR').filter((l) => l.km <= km).at(-1)!.housing!));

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

/** Owner 2026-12-31: "Saldıra bastığımda yere ne kadar filo koyduysam sadece onlar savaşa girer". */
describe('ships kept back from the battle', () => {
  const held = [{ buildingId: 'fh', ships: sampleShips('SNIPER', 1, 1) }];
  /** Every second ship stays out. */
  const half = (fleet: readonly FleetShip[]) => ({ side: 'S' as const, places: formationPlaces(fleet, 'STANDARD', 'ATTACK').map((p, k) => (k % 2 === 0 ? p : null)) });
  const fight = (fleet: readonly FleetShip[], p: Parameters<typeof validatePlan>[0], commander?: { hull: 'AKINCI'; level: number }) => runAll(createBattle({
    layout: sampleKm5Base(), seed: 9, fleet, plan: p, held, formation: 'STANDARD', ...(commander ? { attackerCommander: commander } : {}),
  }));

  it('a plan may leave ships out, never all of them, and the rest still keep the line-up rule', () => {
    const { places } = half(FLEET);
    expect(validatePlan({ side: 'S', places }, FLEET)).toBeNull();
    expect(validatePlan({ side: 'S', places: FLEET.map(() => null) }, FLEET)).toBe('BAD_PLAN');
    expect(validatePlan({ side: 'S', places: places.slice(1) }, FLEET), 'one entry per ship, out or not').toBe('BAD_PLAN');
    expect(validatePlan({ side: 'S', places: places.map((p) => p && places[0]!) }, FLEET), 'stacked').toBe('BAD_PLAN');
  });
  it('the Commander Ship alone is no attack: it does not go alone', () => {
    const at = { x: MEYDAN.width / 2, y: MEYDAN.depth - 8 };
    expect(validatePlan({ side: 'S', places: FLEET.map(() => null), commanderPlace: at }, FLEET, { hull: 'AKINCI', level: 1 })).toBe('BAD_PLAN');
  });
  it('only the ships on the ground fight, on the field and in the siege, under their own fleet numbers', () => {
    const b = createBattle({ layout: sampleKm5Base(), seed: 9, fleet: FLEET, plan: half(FLEET), held, formation: 'STANDARD' });
    const out = FLEET.flatMap((_, k) => (k % 2 === 0 ? [k] : []));
    expect([...new Set(b.field.ships.filter((u) => u.team === 'ATTACK').map((u) => u.fleetIdx))]).toEqual(out);
    runTo(b, 'SIEGE');
    expect([...new Set(b.siege.units.map((u) => u.drop))]).toEqual(out);
    for (const u of b.siege.units) expect(u.ship).toBe(FLEET[u.drop]!.ship);
  });
  it('they come home as they came, whatever became of the others', () => {
    const fleet = FLEET.map((f, k) => ({ ...f, hpLost: k % 2 === 1 ? 7 : 0 }));
    const lost = [{ buildingId: 'fh', ships: sampleShips('SHIELD', 8, 30) }];
    const beaten = battleResult(runAll(createBattle({ layout: sampleKm5Base(), seed: 9, fleet, plan: half(fleet), held: lost, formation: 'STANDARD' })));
    expect(beaten.stars).toBe(0);
    expect(fleetAfterBattle(fleet, beaten)).toEqual(fleet.filter((_, k) => k % 2 === 1));
    const over = fight(fleet, half(fleet));
    expect(over.phase, 'as it ended over the base').toBe('SIEGE');
    const won = battleResult(over);
    const home = fleetAfterBattle(fleet, won);
    expect(home.filter((f) => f.hpLost === 7)).toHaveLength(fleet.filter((_, k) => k % 2 === 1).length);
    expect(home.length).toBe(fleet.length - won.ships.filter((o) => !o.alive).length);
  });
  it('a Commander Ship kept back is not in the battle and has no fate in it; one with no place named still comes', () => {
    const hull = { hull: 'AKINCI' as const, level: 2 };
    const kept = fight(FLEET, { ...half(FLEET), commanderPlace: null }, hull);
    expect(kept.field.ships.some((u) => u.commander)).toBe(false);
    expect(battleResult(kept).attackerCommanderSurvived).toBeUndefined();
    expect(battleResult(fight(FLEET, half(FLEET), hull)).attackerCommanderSurvived).toBeDefined();
  });
});

describe('the two phases', () => {
  it('no building is touched while the fleets fight on the field', () => {
    const b = battle({ held: sampleKm5Garrisons() });
    runTo(b, 'SIEGE');
    expect(b.siege.buildings.every((x) => x.hp === x.maxHp)).toBe(true);
    expect(b.field.finished).toBe(true);
  });
  it('with no fleet at home the field is over at once and the siege begins there and then, the ships off the side chosen', () => {
    for (const side of BASE_SIDES) {
      const b = battle({ side });
      expect(b.field.finished || (stepBattle(b), b.field.finished)).toBe(true);
      runTo(b, 'SIEGE');
      expect(b.siegeAt).toBeLessThanOrEqual(2);
      // how far outside the base, on its side: they stand where the field left them, none of them inside yet
      const out = (x: number, y: number) => (side === 'S' ? y - SIEGE.size : side === 'N' ? -y : side === 'E' ? x - SIEGE.size : -x);
      for (const u of b.siege.units.filter((u) => u.alive)) expect(out(u.x, u.y)).toBeGreaterThan(0);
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

describe('on from where it stands (owner 2026-12-17: the siege begins as the field is won; no gathering at the edge)', () => {
  /** Field (x, y) of each attacking body, in base tiles, and its share of hull, by fleet ship. */
  const fieldBodies = (b: BattleState) => b.fleet.map((_, k) => b.field.ships.filter((u) => u.team === 'ATTACK' && u.fleetIdx === k));
  const siegeBodies = (b: BattleState, k: number) => b.siege.units.filter((u) => u.team === 'ATTACK' && u.drop === k);
  /** The first tick each fleet ship strikes in the siege (its blow sets its cooldown), run to the end. */
  const firstBlows = (b: BattleState): number[] => {
    const first = b.fleet.map(() => -1);
    while (!b.finished) {
      stepBattle(b);
      if (b.phase !== 'SIEGE') continue;
      for (const u of b.siege.units) if (u.team === 'ATTACK' && u.cooldown > 0 && first[u.drop] === -1) first[u.drop] = b.tick;
    }
    return first;
  };
  const far = (fleet: FleetShip[], xs: readonly number[], ys: readonly number[], layout?: SiegeLayoutItem[]) =>
    createBattle({ layout: layout ?? sampleKm5Base(), seed: 2, fleet, plan: { side: 'S', places: fleet.map((_, i) => ({ x: xs[i]!, y: ys[i]! })) }, held: [], formation: 'STANDARD' });

  it('the siege begins the tick the field is won: there is no flight in between', () => {
    const b = battle({ held: sampleKm5Garrisons() });
    while (!b.field.finished) stepBattle(b);
    expect(b.field.winner).toBe('ATTACK');
    expect(b.phase).toBe('SIEGE');
    expect(b.siegeAt).toBe(b.tick);
  });

  it('every body starts the siege where it stood on the field, its nose as it was, its hull as it was', () => {
    for (const side of BASE_SIDES) {
      const b = runTo(battle({ side, held: sampleKm5Garrisons() }), 'SIEGE');
      fieldBodies(b).forEach((mine, k) => {
        const there = siegeBodies(b, k);
        expect(there).toHaveLength(mine.length);
        mine.forEach((f, i) => {
          const u = there[i]!, w = fieldToWorld(side, f.x, f.y);
          expect(u.alive).toBe(f.alive);
          if (!f.alive) return;
          expect(u.x).toBeCloseTo(w.x, 9);
          expect(u.y).toBeCloseTo(w.y, 9);
          expect(u.hp / u.maxHp).toBeCloseTo(f.hp / f.maxHp, 9);
          // the same heading on the base's map: a step along the nose on the field is a step along it in the siege
          const a = fieldToWorld(side, f.x + Math.cos(f.face), f.y + Math.sin(f.face));
          expect(Math.atan2(a.y - w.y, a.x - w.x)).toBeCloseTo(Math.atan2(Math.sin(u.face), Math.cos(u.face)), 6);
        });
      });
    }
  });

  it('each flies on at its own pace, with no common one: a fast ship gains on a slow one', () => {
    const b = far([...sampleShips('HUNTER', 1, 1), ...sampleShips('BOMBER', 1, 1)], [20, 28], [MEYDAN.depth - 2, MEYDAN.depth - 2]);
    runTo(b, 'SIEGE');
    const from = b.siege.units.map((u) => ({ x: u.x, y: u.y }));
    for (let i = 0; i < 30; i++) stepBattle(b);
    const moved = b.siege.units.map((u, i) => Math.hypot(u.x - from[i]!.x, u.y - from[i]!.y));
    b.siege.units.forEach((u, i) => { expect(moved[i]).toBeCloseTo(u.speed * u.pace, 1); });
    expect(moved[0]).toBeGreaterThan(moved[1]! * 1.5);
  });

  it('the ships ahead strike first: one nearer the base hits a building before one further out', () => {
    const b = far(sampleShips('SNIPER', 1, 2), [18, 30], [12, MEYDAN.depth - 2], [{ id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', level: 5, x: 19, y: 19 }]);
    const [near, back] = firstBlows(b);
    expect(near).toBeGreaterThan(0);
    expect(back).toBeGreaterThan(near!);
  });

  it('a ship off the base flies straight on to it, it does not stop at the edge: it reaches the building it goes for', () => {
    const layout: SiegeLayoutItem[] = [{ id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', level: 1, x: 19, y: 19 }];
    const b = far(sampleShips('SNIPER', 1, 1), [24], [MEYDAN.depth - 2], layout);
    runTo(b, 'SIEGE');
    const u = b.siege.units[0]!;
    const cc = b.siege.buildings[0]!;
    // straight from where it stood to the building's reach: no detour, no wait
    const road = Math.hypot(u.x - cc.cx, u.y - cc.cy) - cc.w / 2 - u.range;
    const [blow] = firstBlows(b);
    expect(blow).toBeGreaterThan(0);
    expect((blow! - b.siegeAt) / 30).toBeLessThan(road / (u.speed * u.pace) + 2);
  });

  it('flying on to the base, no two ships fly inside one another: a ship passing another moves round it within a second', () => {
    const fleet = [...sampleShips('SHIELD', 3, 3), ...sampleShips('SNIPER', 3, 6), ...sampleShips('BOMBER', 3, 3), ...sampleShips('HUNTER', 3, 4), ...sampleShips('SWARM', 3, 4)];
    for (const side of ['S', 'W'] as const) {
      const b = runTo(createBattle({ layout: sampleKm5Base(), seed: 9, fleet, plan: { side, places: homeLine(fleet) }, held: [], formation: 'STANDARD' }), 'SIEGE');
      const off = (u: SiegeUnit): boolean => u.alive && (u.x < 0 || u.y < 0 || u.x >= SIEGE.size || u.y >= SIEGE.size);
      const run = new Map<string, number>();
      const piled = new Set<string>();
      for (let t = 0; t < 40 * 30 && !b.finished; t++) {
        stepBattle(b);
        const out = b.siege.units.filter(off);
        const now = new Set<string>();
        for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
          const a = out[i]!, o = out[j]!;
          if (Math.hypot(a.x - o.x, a.y - o.y) >= 0.5 * (roomOf(a.ship) + roomOf(o.ship))) continue;
          const key = `${a.ship}#${String(a.idx)}+${o.ship}#${String(o.idx)}`;
          now.add(key);
          run.set(key, (run.get(key) ?? 0) + 1);
          if (run.get(key)! > 30) piled.add(key);
        }
        for (const key of run.keys()) if (!now.has(key)) run.delete(key);
      }
      expect([...piled], side).toEqual([]);
    }
  });

  it('a ship coming in by a building at the edge goes round it, never through it (R2-F10)', () => {
    const layout: SiegeLayoutItem[] = [
      { id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', level: 5, x: 19, y: 19 },
      { id: 'edge', kind: 'BUILDING', type: 'ALLOY_STORAGE', level: 1, x: 20, y: SIEGE.size - 3 },
    ];
    for (const ship of ['SHIELD', 'SWARM'] as const) {
      const b = far(sampleShips(ship, 1, 1), [24.5], [30], layout);
      const edge = b.siege.buildings.find((x) => x.id === 'edge')!;
      for (let i = 0; i < 60 * 30 && !b.finished; i++) {
        stepBattle(b);
        if (b.phase !== 'SIEGE') continue;
        for (const u of b.siege.units) {
          if (!u.alive) continue;
          expect(u.x > edge.x + 0.01 && u.x < edge.x + edge.w - 0.01 && u.y > edge.y + 0.01 && u.y < edge.y + edge.h - 0.01, `${ship} ${u.x.toFixed(2)},${u.y.toFixed(2)}`).toBe(false);
        }
      }
    }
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
  it('the building they were sent at down, they drop the order and strike on (nothing noticed when they did not: M12)', () => {
    const b = runTo(battle({ fleet: sampleShips('SNIPER', 3, 6) }), 'SIEGE');
    const near = b.siege.buildings.filter((x) => x.alive && x.revealed).sort((p, q) => q.cy - p.cy || p.idx - q.idx)[0]!;
    orderShips(b, { tick: b.tick, ships: [0, 1, 2, 3, 4, 5], building: near.id });
    stepBattle(b);
    expect(b.siege.units.every((u) => u.order === near.idx)).toBe(true);
    while (near.alive && !b.finished) stepBattle(b);
    expect(b.finished).toBe(false);
    for (let i = 0; i < 5; i++) stepBattle(b);
    for (const u of b.siege.units.filter((x) => x.alive)) {
      expect(u.order).toBe(-1);
      expect(u.target?.kind === 'BUILDING' && u.target.idx === near.idx).toBe(false);
      expect(u.target).not.toBeNull();
    }
  });
  /** Owner 2026-12-24: what does a fleet do when the building it is sent at is walled in by other buildings? It stood still for the whole siege. */
  const sealed = (rings: number): SiegeLayoutItem[] => {
    const out: SiegeLayoutItem[] = [{ id: 'core', kind: 'BUILDING', type: 'CRYSTAL_STORAGE', level: 3, x: 20, y: 20 }];
    for (let i = -rings; i <= rings; i++) for (let j = -rings; j <= rings; j++) {
      if (i !== 0 || j !== 0) out.push({ id: `r${String(i)}_${String(j)}`, kind: 'BUILDING', type: 'ALLOY_REFINERY', level: 3, x: 20 + i * 3, y: 20 + j * 3 });
    }
    return out;
  };
  const sentAtCore = (ship: ShipType, rings: number): BattleState => {
    const b = runTo(battle({ fleet: sampleShips(ship, 3, 4), layout: sealed(rings) }), 'SIEGE');
    orderShips(b, { tick: b.tick, ships: [0, 1, 2, 3], building: 'core' });
    while (!b.finished && b.siege.buildings[0]!.alive) stepBattle(b);
    return b;
  };
  it.each(['BULWARK', 'SWARM', 'BOMBER'] as const)('sent at a building with no gap round it, %s breaks through what stands in the way, then strikes it', (ship) => {
    const b = sentAtCore(ship, 2);
    const fallen = b.siege.buildings.filter((x) => !x.alive).map((x) => x.id);
    expect(fallen).toContain('core');
    // Through the ring, not all round it.
    expect(fallen.length).toBeLessThanOrEqual(1 + 2 * 4);
    expect(b.siege.units.filter((u) => u.alive).every((u) => u.order === 0 || u.order === -1)).toBe(true);
  });
  it('a ship whose reach goes over the ring strikes the building it was sent at, and nothing else', () => {
    const b = sentAtCore('SNIPER', 1);
    expect(b.siege.buildings.filter((x) => !x.alive || x.hp < x.maxHp).map((x) => x.id)).toEqual(['core']);
  });

  it('a Repair ship takes no order: it strikes nothing (owner 2026-12-22)', () => {
    const fleet = [...sampleShips('SNIPER', 3, 2), ...sampleShips('REPAIR', 3, 1)];
    const b = runTo(battle({ fleet }), 'SIEGE');
    orderShips(b, { tick: b.tick, ships: [0, 1, 2], building: 'cc' });
    stepBattle(b);
    const cc = b.siege.buildings.find((x) => x.id === 'cc')!;
    expect(b.siege.units.map((u) => [u.ship, u.order])).toEqual([['SNIPER', cc.idx], ['SNIPER', cc.idx], ['REPAIR', -1]]);
    expect(SHIP_TYPES.filter((t) => !takesOrders(t))).toEqual(['REPAIR']);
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
  it('a barrier or a dome comes into the siege as the field left it: its pool, broken or not, and its clock (owner 2026-12-18)', () => {
    const fleet = [...sampleShips('SHIELD', 3, 1), ...sampleShips('GUARDIAN', 3, 1)];
    const b = createBattle({ layout: sampleKm5Base(), seed: 4, fleet, plan: plan(fleet), held: [], formation: 'STANDARD' });
    const [shield, guardian] = b.field.ships.filter((u) => u.team === 'ATTACK');
    shield!.barrier = shield!.barrierMax * 0.17;
    guardian!.barrier = 0; guardian!.down = 120;
    runTo(b, 'SIEGE');
    for (const f of [shield!, guardian!]) {
      const u = b.siege.units.find((x) => x.team === 'ATTACK' && x.drop === f.fleetIdx)!;
      expect(u.barrierMax).toBeCloseTo(f.barrierMax, 9);
      expect(u.barrier).toBeCloseTo(f.barrier, 9);
      expect([u.down, u.calm]).toEqual([f.down, f.calm]);
    }
    expect(b.siege.units.find((x) => x.ship === 'GUARDIAN')!.down).toBeGreaterThan(0);
  });
  it('an Assassin comes into the siege unseen again, its first blow a first strike again: the towers have not seen it (owner 2026-12-18)', () => {
    const fleet = sampleShips('ASSASSIN', 3, 1);
    const b = createBattle({ layout: sampleKm5Base(), seed: 4, fleet, plan: plan(fleet), held: [], formation: 'STANDARD' });
    const [f] = b.field.ships.filter((u) => u.team === 'ATTACK');
    f!.stealth = 0; f!.struck = true;
    runTo(b, 'SIEGE');
    const u = b.siege.units.find((x) => x.team === 'ATTACK')!;
    expect(u.stealth).toBeGreaterThan(0);
    expect(u.struck).toBe(false);
  });
  /** docs/gemi-zekasi-incelemesi-2026-12-22.md M5: it ran out on the road, and the ship came to the guns in plain sight. */
  it('an Assassin\'s cloak clock waits for it to come in over the base (owner 2026-12-22)', () => {
    const b = runTo(battle({ fleet: sampleShips('ASSASSIN', 3, 1) }), 'SIEGE');
    const u = b.siege.units.find((x) => x.team === 'ATTACK')!;
    const over = () => u.x >= 0 && u.y >= 0 && u.x < SIEGE.size && u.y < SIEGE.size;
    let road = 0;
    while (!over() && !b.finished) { expect(u.stealth).toBe(STEALTH_SECONDS * SIEGE.tickRate); stepBattle(b); road++; }
    expect(road, 'it has a road to fly').toBeGreaterThan(SIEGE.tickRate);
    const came = u.stealth;
    for (let i = 0; i < 15; i++) stepBattle(b);
    expect(u.stealth, 'over the base it runs').toBeLessThanOrEqual(Math.max(0, came - 14));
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
  it('the base takes no capsule while the fleets fight on the field: it is not thrown, and not spent (owner 2026-12-22)', () => {
    const b = createBattle({ ...input, plan: plan(FLEET) });
    expect(takesCapsule(b, 'RAGE', 20, 20)).toBe(false);
    expect(takesCapsule(b, 'RAGE', fieldMid.x, fieldMid.y)).toBe(true);
    queueBattleCapsules(b, [{ tick: 5, capsule: 'PLASMA', x: 20, y: 20 }, { tick: 6, capsule: 'RAGE', x: fieldMid.x, y: fieldMid.y }]);
    runTo(b, 'SIEGE');
    expect(takesCapsule(b, 'RAGE', 20, 20)).toBe(true);
    for (let i = 0; i < 3; i++) stepBattle(b);
    expect(b.siege.zones).toHaveLength(0);
    expect(battleResult(b).capsulesUsed, 'the one behind it in line still goes').toEqual({ RAGE: 1 });
    queueBattleCapsules(b, [{ tick: b.tick, capsule: 'PLASMA', x: 20, y: 20 }]);
    stepBattle(b);
    expect(battleResult(b).capsulesUsed).toEqual({ PLASMA: 1, RAGE: 1 });
  });
  it('a Shield Breaker strikes walls and buildings only, so the field takes none: not thrown, not spent (audit 2026-12-24, P4)', () => {
    const b = createBattle({ ...input, plan: plan(FLEET) });
    const field = CAPSULE_TYPES.filter((c) => takesCapsule(b, c, fieldMid.x, fieldMid.y));
    expect(field).toEqual(CAPSULE_TYPES.filter((c) => c !== 'BREAKER'));
    expect(takesCapsule(b, 'BREAKER', 20, 20)).toBe(false);
    queueBattleCapsules(b, [{ tick: 5, capsule: 'BREAKER', x: fieldMid.x, y: fieldMid.y }]);
    runTo(b, 'SIEGE');
    expect(battleResult(b).capsulesUsed).toEqual({});
    expect(takesCapsule(b, 'BREAKER', 20, 20)).toBe(true);
    queueBattleCapsules(b, [{ tick: b.tick, capsule: 'BREAKER', x: 20, y: 20 }]);
    stepBattle(b);
    expect(battleResult(b).capsulesUsed).toEqual({ BREAKER: 1 });
  });
  it('thrown at the base in the very tick the siege begins, it lands live and in the replay alike', () => {
    for (const held of [[], input.held]) {
      const live = runTo(createBattle({ ...input, held, plan: plan(FLEET) }), 'SIEGE');
      const c = { tick: live.tick, capsule: 'PLASMA' as const, x: 20, y: 20 };
      queueBattleCapsules(live, [c]);
      runAll(live);
      expect(battleResult(live).capsulesUsed).toEqual({ PLASMA: 1 });
      expect(hashBattle(runBattle({ ...input, held }, [planCmd, c], null))).toBe(hashBattle(live));
    }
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
  const full = (ship: ShipType): FleetShip[] => sampleShips(ship, 1, Math.floor(FULL_ROOM / SHIPS[ship].housing));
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
  it('any full fleet of two kinds, in any share, packs into the strip at the biggest base’s room', () => {
    expect(FULL_ROOM).toBe(336);
    for (const a of SHIP_TYPES) for (const b of SHIP_TYPES) for (const share of [0.25, 0.5, 0.75, 0.9]) {
      const na = Math.floor((FULL_ROOM * share) / SHIPS[a].housing), nb = Math.floor((FULL_ROOM - na * SHIPS[a].housing) / SHIPS[b].housing);
      const fleet = [...sampleShips(a, 1, na), ...sampleShips(b, 1, nb)];
      expect(validatePlan({ side: 'S', places: packedPlaces(fleet) }, fleet), `${a}×${String(na)} ${b}×${String(nb)}`).toBeNull();
    }
  });
  /** The fleet that attacks on its own (owner 2026-12-26) has nobody to correct its places. */
  it('the ready line-up of any full fleet of two kinds is a plan the battle takes', () => {
    for (const a of SHIP_TYPES) for (const b of SHIP_TYPES) for (const share of [0.25, 0.5, 0.75]) {
      const na = Math.floor((FULL_ROOM * share) / SHIPS[a].housing), nb = Math.floor((FULL_ROOM - na * SHIPS[a].housing) / SHIPS[b].housing);
      const fleet = [...sampleShips(a, 1, na), ...sampleShips(b, 1, nb)];
      expect(validatePlan({ side: 'S', places: formationPlaces(fleet, 'STANDARD', 'ATTACK') }, fleet), `${a}×${String(na)} ${b}×${String(nb)}`).toBeNull();
    }
  });
});
